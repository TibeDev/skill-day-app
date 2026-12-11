use std::time::{Duration, SystemTime, UNIX_EPOCH};

use base64::{engine::general_purpose::URL_SAFE_NO_PAD, Engine as _};
use ed25519_dalek::{Signer, SigningKey};
use rand_core::OsRng;
use serde::{Deserialize, Serialize};

mod sync;

const KEYRING_SERVICE: &str = "com.skillday.app";
const QR_KEY_ENTRY: &str = "qr.private";

#[derive(Deserialize, Serialize)]
struct ChatMessage {
  role: String,
  content: String,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct AiChatRequest {
  provider: String,
  base_url: String,
  model: String,
  messages: Vec<ChatMessage>,
}

#[derive(Serialize)]
struct AiChatResponse {
  content: String,
}

#[derive(Deserialize)]
struct AiCliRequest {
  command: String,
  args: Vec<String>,
  prompt: String,
}

fn keyring_entry(provider: &str) -> Result<keyring::Entry, String> {
  keyring::Entry::new(KEYRING_SERVICE, provider).map_err(|error| error.to_string())
}

fn tail(text: &str, limit: usize) -> String {
  let count = text.chars().count();
  if count <= limit {
    return text.to_string();
  }
  text.chars().skip(count - limit).collect()
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct QrIdentity {
  public_key: String,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct QrSignRequest {
  task_id: String,
  date: String,
  nonce: String,
  score: Option<f64>,
  score_max: Option<f64>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct QrSigned {
  payload: String,
  signature: String,
  public_key: String,
}

pub(crate) fn qr_signing_key() -> Result<SigningKey, String> {
  let entry = keyring_entry(QR_KEY_ENTRY)?;
  match entry.get_password() {
    Ok(encoded) => {
      let bytes = URL_SAFE_NO_PAD
        .decode(encoded)
        .map_err(|error| error.to_string())?;
      let secret: [u8; 32] = bytes
        .try_into()
        .map_err(|_| "Stored QR key has the wrong length".to_string())?;
      Ok(SigningKey::from_bytes(&secret))
    }
    Err(keyring::Error::NoEntry) => {
      let key = SigningKey::generate(&mut OsRng);
      entry
        .set_password(&URL_SAFE_NO_PAD.encode(key.to_bytes()))
        .map_err(|error| error.to_string())?;
      Ok(key)
    }
    Err(error) => Err(error.to_string()),
  }
}

#[tauri::command]
fn qr_identity() -> Result<QrIdentity, String> {
  let key = qr_signing_key()?;
  Ok(QrIdentity {
    public_key: URL_SAFE_NO_PAD.encode(key.verifying_key().to_bytes()),
  })
}

#[tauri::command]
fn qr_rotate() -> Result<QrIdentity, String> {
  match keyring_entry(QR_KEY_ENTRY)?.delete_credential() {
    Ok(()) | Err(keyring::Error::NoEntry) => {}
    Err(error) => return Err(error.to_string()),
  }
  qr_identity()
}

#[tauri::command]
fn qr_sign(request: QrSignRequest) -> Result<QrSigned, String> {
  let key = qr_signing_key()?;
  let exp = SystemTime::now()
    .duration_since(UNIX_EPOCH)
    .map_err(|error| error.to_string())?
    .as_secs()
    + 600;
  let mut payload = serde_json::json!({
    "type": "complete",
    "taskId": request.task_id,
    "date": request.date,
    "nonce": request.nonce,
    "exp": exp,
  });
  if let Some(score) = request.score {
    payload["score"] = serde_json::json!(score);
  }
  if let Some(score_max) = request.score_max {
    payload["scoreMax"] = serde_json::json!(score_max);
  }
  let payload = payload.to_string();
  let signature = key.sign(payload.as_bytes());
  Ok(QrSigned {
    payload,
    signature: URL_SAFE_NO_PAD.encode(signature.to_bytes()),
    public_key: URL_SAFE_NO_PAD.encode(key.verifying_key().to_bytes()),
  })
}

#[tauri::command]
fn sync_start(package_json: String, device_id: String) -> Result<sync::SyncQr, String> {
  sync::start(package_json, device_id)
}

#[tauri::command]
fn sync_status() -> sync::SyncStatus {
  sync::status()
}

#[tauri::command]
fn sync_stop() {
  sync::stop();
}

#[tauri::command]
fn ai_set_key(provider: String, key: String) -> Result<(), String> {
  keyring_entry(&provider)?.set_password(&key).map_err(|error| error.to_string())
}

#[tauri::command]
fn ai_has_key(provider: String) -> bool {
  keyring_entry(&provider)
    .and_then(|entry| entry.get_password().map_err(|error| error.to_string()))
    .is_ok()
}

#[tauri::command]
fn ai_delete_key(provider: String) -> Result<(), String> {
  match keyring_entry(&provider)?.delete_credential() {
    Ok(()) => Ok(()),
    Err(keyring::Error::NoEntry) => Ok(()),
    Err(error) => Err(error.to_string()),
  }
}

#[tauri::command]
async fn ai_chat(request: AiChatRequest) -> Result<AiChatResponse, String> {
  let key = keyring_entry(&request.provider)
    .and_then(|entry| entry.get_password().map_err(|error| error.to_string()))
    .ok();

  let url = format!("{}/chat/completions", request.base_url.trim_end_matches('/'));
  let body = serde_json::json!({
    "model": request.model,
    "messages": request.messages,
    "temperature": 0.4
  });

  let client = reqwest::Client::builder()
    .timeout(Duration::from_secs(120))
    .build()
    .map_err(|error| error.to_string())?;

  let mut builder = client.post(&url).json(&body);
  if let Some(key) = key {
    builder = builder.bearer_auth(key);
  }

  let response = builder
    .send()
    .await
    .map_err(|error| format!("AI request failed: {error}"))?;

  let status = response.status();
  let text = response
    .text()
    .await
    .map_err(|error| format!("AI response read failed: {error}"))?;

  if !status.is_success() {
    return Err(format!(
      "AI request failed ({status}): {}",
      tail(&text, 500)
    ));
  }

  let parsed: serde_json::Value = serde_json::from_str(&text)
    .map_err(|error| format!("AI response was not JSON: {error}"))?;
  let content = parsed["choices"][0]["message"]["content"]
    .as_str()
    .ok_or_else(|| format!("AI response had no message content: {}", tail(&text, 300)))?;

  Ok(AiChatResponse {
    content: content.to_string(),
  })
}

#[tauri::command]
async fn ai_cli(request: AiCliRequest) -> Result<AiChatResponse, String> {
  let sandbox = std::env::temp_dir().join("skillday-agent");
  std::fs::create_dir_all(&sandbox).map_err(|error| error.to_string())?;

  let child = tokio::process::Command::new(&request.command)
    .args(&request.args)
    .arg(&request.prompt)
    .current_dir(&sandbox)
    .stdin(std::process::Stdio::null())
    .stdout(std::process::Stdio::piped())
    .stderr(std::process::Stdio::piped())
    .kill_on_drop(true)
    .spawn()
    .map_err(|error| format!("Could not start {}: {error}", request.command))?;

  let result = tokio::time::timeout(Duration::from_secs(180), child.wait_with_output()).await;

  match result {
    Ok(Ok(output)) if output.status.success() => {
      let content = String::from_utf8_lossy(&output.stdout).to_string();
      if content.trim().is_empty() {
        let stderr = String::from_utf8_lossy(&output.stderr);
        return Err(format!("CLI agent returned no output: {}", tail(&stderr, 500)));
      }
      Ok(AiChatResponse { content })
    }
    Ok(Ok(output)) => {
      let stderr = String::from_utf8_lossy(&output.stderr);
      Err(format!(
        "CLI agent failed ({}): {}",
        output.status,
        tail(&stderr, 800)
      ))
    }
    Ok(Err(error)) => Err(format!("CLI agent failed: {error}")),
    Err(_) => Err("CLI agent timed out after 180 seconds".to_string()),
  }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
  tauri::Builder::default()
    .plugin(tauri_plugin_dialog::init())
    .plugin(tauri_plugin_fs::init())
    .invoke_handler(tauri::generate_handler![
      ai_set_key,
      ai_has_key,
      ai_delete_key,
      ai_chat,
      ai_cli,
      qr_identity,
      qr_rotate,
      qr_sign,
      sync_start,
      sync_status,
      sync_stop
    ])
    .setup(|app| {
      if cfg!(debug_assertions) {
        app.handle().plugin(
          tauri_plugin_log::Builder::default()
            .level(log::LevelFilter::Info)
            .build(),
        )?;
      }
      Ok(())
    })
    .run(tauri::generate_context!())
    .expect("error while building tauri application");
}
