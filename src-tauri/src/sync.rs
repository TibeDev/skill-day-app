use std::net::{IpAddr, Ipv4Addr, UdpSocket};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex, OnceLock};
use std::thread;
use std::time::{Duration, SystemTime, UNIX_EPOCH};

use base64::{engine::general_purpose::URL_SAFE_NO_PAD, Engine as _};
use ed25519_dalek::{Signer, SigningKey};
use rand_core::{OsRng, RngCore};
use serde::Serialize;
use tiny_http::{Header, Method, Response, Server};

use crate::qr_signing_key;

const SYNC_TTL_SECONDS: u64 = 300;
const SYNC_PORT: u16 = 47821;

#[derive(Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum SyncPhase {
    Idle,
    Listening,
    Served,
    Expired,
}

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SyncStatus {
    status: SyncPhase,
    url: Option<String>,
    expires_at: Option<u64>,
    public_key: Option<String>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SyncQr {
    payload: String,
    url: String,
    expires_at: u64,
    public_key: String,
}

struct SyncInner {
    phase: SyncPhase,
    generation: u64,
    url: Option<String>,
    expires_at: Option<u64>,
    public_key: Option<String>,
    stop: Option<Arc<AtomicBool>>,
}

fn inner() -> &'static Arc<Mutex<SyncInner>> {
    static SYNC: OnceLock<Arc<Mutex<SyncInner>>> = OnceLock::new();
    SYNC.get_or_init(|| {
        Arc::new(Mutex::new(SyncInner {
            phase: SyncPhase::Idle,
            generation: 0,
            url: None,
            expires_at: None,
            public_key: None,
            stop: None,
        }))
    })
}

fn now_seconds() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|duration| duration.as_secs())
        .unwrap_or(0)
}

fn random_token() -> String {
    let mut bytes = [0_u8; 32];
    OsRng.fill_bytes(&mut bytes);
    URL_SAFE_NO_PAD.encode(bytes)
}

fn lan_ip() -> Result<IpAddr, String> {
    let socket = UdpSocket::bind((Ipv4Addr::UNSPECIFIED, 0))
        .map_err(|error| format!("Could not open a local socket: {error}"))?;
    socket
        .connect((Ipv4Addr::new(8, 8, 8, 8), 80))
        .map_err(|_| "No local Wi-Fi address found. Connect to Wi-Fi and try again.".to_string())?;
    let address = socket
        .local_addr()
        .map_err(|error| error.to_string())?
        .ip();
    if address.is_loopback() {
        return Err("No local Wi-Fi address found. Connect to Wi-Fi and try again.".to_string());
    }
    Ok(address)
}

fn sign_package(package: &str, key: &SigningKey) -> String {
    URL_SAFE_NO_PAD.encode(key.sign(package.as_bytes()).to_bytes())
}

fn is_expired(expires_at: u64, now: u64) -> bool {
    now >= expires_at
}

pub fn start(package_json: String, device_id: String) -> Result<SyncQr, String> {
    let key = qr_signing_key()?;
    let public_key = URL_SAFE_NO_PAD.encode(key.verifying_key().to_bytes());
    let signature = sign_package(&package_json, &key);
    let token = random_token();
    let server = Server::http((Ipv4Addr::UNSPECIFIED, SYNC_PORT)).map_err(|error| {
        format!("Could not start the sync server on port {SYNC_PORT}: {error}")
    })?;
    let port = server
        .server_addr()
        .to_ip()
        .ok_or_else(|| "Could not read the sync server address.".to_string())?
        .port();
    let ip = lan_ip()?;
    let url = format!("http://{ip}:{port}/package/{token}");
    let expires_at = now_seconds() + SYNC_TTL_SECONDS;
    let payload = serde_json::json!({
        "type": "sync",
        "deviceId": device_id,
        "publicKey": public_key,
        "url": url,
        "issuedAt": now_seconds(),
    })
    .to_string();
    let stop = Arc::new(AtomicBool::new(false));

    let generation = {
        let mut state = inner().lock().map_err(|error| error.to_string())?;
        if let Some(previous) = state.stop.take() {
            previous.store(true, Ordering::SeqCst);
        }
        state.generation += 1;
        state.phase = SyncPhase::Listening;
        state.url = Some(url.clone());
        state.expires_at = Some(expires_at);
        state.public_key = Some(public_key.clone());
        state.stop = Some(stop.clone());
        state.generation
    };

    let shared = inner().clone();
    let expected_path = format!("/package/{token}");
    let body = serde_json::json!({
        "package": package_json,
        "signature": signature,
        "publicKey": public_key,
    })
    .to_string();

    thread::spawn(move || {
        loop {
            if stop.load(Ordering::SeqCst) || is_expired(expires_at, now_seconds()) {
                break;
            }
            let request = match server.recv_timeout(Duration::from_millis(150)) {
                Ok(Some(request)) => request,
                Ok(None) => continue,
                Err(_) => break,
            };

            let path = request.url().split('?').next().unwrap_or("").to_string();
            if request.method() == &Method::Options {
                let _ = request.respond(Response::empty(204).with_header(
                    Header::from_bytes("Access-Control-Allow-Origin", "*").expect("static header"),
                ));
                continue;
            }
            if request.method() != &Method::Get || path != expected_path {
                let _ = request.respond(
                    Response::from_string("{\"error\":\"not found\"}")
                        .with_status_code(404)
                        .with_header(
                            Header::from_bytes("Access-Control-Allow-Origin", "*")
                                .expect("static header"),
                        ),
                );
                continue;
            }

            let already_served = {
                match shared.lock() {
                    Ok(mut state) => {
                        if state.generation != generation {
                            true
                        } else {
                            let served = state.phase == SyncPhase::Served;
                            if !served {
                                state.phase = SyncPhase::Served;
                            }
                            served
                        }
                    }
                    Err(_) => true,
                }
            };

            if already_served {
                let _ = request.respond(
                    Response::from_string("{\"error\":\"already used\"}")
                        .with_status_code(410)
                        .with_header(
                            Header::from_bytes("Access-Control-Allow-Origin", "*")
                                .expect("static header"),
                        ),
                );
                break;
            }

            let _ = request.respond(
                Response::from_string(body.clone())
                    .with_status_code(200)
                    .with_header(
                        Header::from_bytes("Access-Control-Allow-Origin", "*")
                            .expect("static header"),
                    )
                    .with_header(
                        Header::from_bytes("Content-Type", "application/json")
                            .expect("static header"),
                    ),
            );
            break;
        }

        if let Ok(mut state) = shared.lock() {
            if state.generation == generation {
                if state.phase == SyncPhase::Listening {
                    state.phase = SyncPhase::Expired;
                }
                if let Some(active) = state.stop.take() {
                    active.store(true, Ordering::SeqCst);
                }
            }
        }
    });

    Ok(SyncQr {
        payload,
        url,
        expires_at,
        public_key,
    })
}

pub fn status() -> SyncStatus {
    let mut state = match inner().lock() {
        Ok(state) => state,
        Err(_) => {
            return SyncStatus {
                status: SyncPhase::Idle,
                url: None,
                expires_at: None,
                public_key: None,
            };
        }
    };
    if state.phase == SyncPhase::Listening
        && state
            .expires_at
            .map(|expires_at| is_expired(expires_at, now_seconds()))
            .unwrap_or(false)
    {
        state.phase = SyncPhase::Expired;
        if let Some(stop) = state.stop.take() {
            stop.store(true, Ordering::SeqCst);
        }
    }
    SyncStatus {
        status: state.phase,
        url: state.url.clone(),
        expires_at: state.expires_at,
        public_key: state.public_key.clone(),
    }
}

pub fn stop() {
    if let Ok(mut state) = inner().lock() {
        if let Some(stop) = state.stop.take() {
            stop.store(true, Ordering::SeqCst);
        }
        state.phase = SyncPhase::Idle;
        state.url = None;
        state.expires_at = None;
        state.public_key = None;
    }
}

#[cfg(test)]
mod tests {
    use ed25519_dalek::Verifier;

    use super::*;

    #[test]
    fn token_is_256_bits() {
        let token = random_token();
        assert_eq!(token.len(), 43);
        assert_ne!(token, random_token());
    }

    #[test]
    fn signature_covers_exact_package() {
        let key = SigningKey::generate(&mut OsRng);
        let package = "{\"version\":1,\"plan\":{\"days\":[]}}";
        let signature = sign_package(package, &key);
        let bytes = URL_SAFE_NO_PAD.decode(signature).expect("signature");
        assert!(key
            .verifying_key()
            .verify(package.as_bytes(), &ed25519_dalek::Signature::from_slice(&bytes).expect("sig"))
            .is_ok());
        assert!(key
            .verifying_key()
            .verify(b"{\"version\":2}", &ed25519_dalek::Signature::from_slice(&bytes).expect("sig"))
            .is_err());
    }

    #[test]
    fn expiry_is_not_before_deadline() {
        assert!(!is_expired(100, 99));
        assert!(is_expired(100, 100));
        assert!(is_expired(100, 101));
    }
}
