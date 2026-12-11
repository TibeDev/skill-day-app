use std::time::Duration;

use serde::{Deserialize, Serialize};

const KEYRING_SERVICE: &str = "com.skillday.app";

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
    .invoke_handler(tauri::generate_handler![
      ai_set_key,
      ai_has_key,
      ai_delete_key,
      ai_chat,
      ai_cli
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
