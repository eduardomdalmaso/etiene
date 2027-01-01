use futures_util::StreamExt;
use serde::{Deserialize, Serialize};
use std::fs::{self, File};
use std::io::Write;
use std::path::Path;
use std::process::Command;
use std::time::{Duration, Instant};
use tauri::{AppHandle, Emitter};

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct UpdateProgressPayload {
    pub downloaded: u64,
    pub total: u64,
    pub percent: u8,
}

fn is_allowed_github_url(url: &str) -> bool {
    url.starts_with("https://github.com/")
        || url.starts_with("https://objects.githubusercontent.com/")
}

fn sanitize_installer_name(file_name: &str) -> Result<String, String> {
    let base = Path::new(file_name)
        .file_name()
        .and_then(|s| s.to_str())
        .ok_or_else(|| "Nome de arquivo inválido.".to_string())?;
    let lower = base.to_lowercase();
    if !lower.ends_with(".exe") && !lower.ends_with(".msi") {
        return Err("Formato de instalador não suportado (use .exe ou .msi).".to_string());
    }
    Ok(base.to_string())
}

#[derive(Clone, Serialize, Deserialize)]
pub struct GithubAsset {
    pub name: String,
    pub browser_download_url: String,
    pub size: u64,
}

#[derive(Clone, Serialize, Deserialize)]
pub struct GithubReleasePayload {
    pub tag_name: String,
    #[serde(default)]
    pub published_at: String,
    #[serde(default)]
    pub body: String,
    pub html_url: String,
    #[serde(default)]
    pub draft: bool,
    #[serde(default)]
    pub prerelease: bool,
    #[serde(default)]
    pub assets: Vec<GithubAsset>,
}

#[tauri::command]
pub async fn update_check_latest(repo: String) -> Result<Option<GithubReleasePayload>, String> {
    let url = format!("https://api.github.com/repos/{repo}/releases/latest");
    let client = reqwest::Client::builder()
        .user_agent("TempoTrack-Updater/1.2.0")
        .build()
        .map_err(|e| format!("CLIENT_ERROR:{e}"))?;
    let response = client
        .get(&url)
        .header("Accept", "application/vnd.github+json")
        .send()
        .await
        .map_err(|e| format!("NETWORK_ERROR:{e}"))?;

    let status = response.status();
    if status.as_u16() == 404 {
        return Ok(None);
    }
    if status.as_u16() == 403 || status.as_u16() == 429 {
        return Err("RATE_LIMIT".to_string());
    }
    if !status.is_success() {
        return Err(format!("HTTP_{}", status.as_u16()));
    }
    let payload = response
        .json::<GithubReleasePayload>()
        .await
        .map_err(|e| format!("PARSE_ERROR:{e}"))?;
    Ok(Some(payload))
}

#[tauri::command]
pub async fn update_download_and_launch(
    app: AppHandle,
    url: String,
    file_name: String,
) -> Result<(), String> {
    if !is_allowed_github_url(&url) {
        return Err("URL de download não autorizada.".to_string());
    }
    let safe_name = sanitize_installer_name(&file_name)?;

    let temp_dir = std::env::temp_dir().join("TempoTrack-Update");
    fs::create_dir_all(&temp_dir).map_err(|e| format!("Falha ao criar pasta temporária: {e}"))?;
    let dest_path = temp_dir.join(&safe_name);

    let client = reqwest::Client::builder()
        .user_agent("TempoTrack-Updater")
        .build()
        .map_err(|e| format!("Falha ao iniciar cliente HTTP: {e}"))?;

    let response = client
        .get(&url)
        .send()
        .await
        .map_err(|e| format!("Falha ao conectar ao GitHub: {e}"))?;

    if !response.status().is_success() {
        return Err(format!("GitHub retornou erro HTTP {}.", response.status()));
    }

    let total = response.content_length().unwrap_or(0);
    let mut file =
        File::create(&dest_path).map_err(|e| format!("Falha ao criar instalador local: {e}"))?;

    let mut downloaded: u64 = 0;
    let mut last_emit = Instant::now() - Duration::from_secs(1);
    let mut stream = response.bytes_stream();

    while let Some(chunk_res) = stream.next().await {
        let chunk = chunk_res.map_err(|e| format!("Erro durante o download: {e}"))?;
        file.write_all(&chunk)
            .map_err(|e| format!("Erro ao gravar arquivo: {e}"))?;
        downloaded += chunk.len() as u64;

        if last_emit.elapsed() >= Duration::from_millis(100) || (total > 0 && downloaded >= total) {
            let percent = if total > 0 {
                ((downloaded as f64 / total as f64) * 100.0).min(100.0) as u8
            } else {
                0
            };
            let _ = app.emit(
                "update-download-progress",
                UpdateProgressPayload {
                    downloaded,
                    total,
                    percent,
                },
            );
            last_emit = Instant::now();
        }
    }

    file.flush()
        .map_err(|e| format!("Erro ao finalizar arquivo: {e}"))?;
    drop(file);

    let lower = safe_name.to_lowercase();
    let launch_res = if lower.ends_with(".msi") {
        Command::new("msiexec").arg("/i").arg(&dest_path).spawn()
    } else {
        Command::new(&dest_path).spawn()
    };

    launch_res.map_err(|e| format!("Falha ao iniciar o instalador: {e}"))?;
    app.exit(0);
    Ok(())
}
