use crate::db::DbState;
use std::fs;
use std::path::Path;
use tauri::State;

#[tauri::command]
pub fn invoice_pick_and_copy_receipt(
    state: State<'_, DbState>,
    year: String,
    number: String,
) -> Result<String, String> {
    let picked = rfd::FileDialog::new()
        .add_filter("Comprovante (PDF / Imagem)", &["pdf", "png", "jpg", "jpeg"])
        .pick_file()
        .ok_or_else(|| "CANCELLED".to_string())?;

    let ext = picked
        .extension()
        .and_then(|s| s.to_str())
        .map(|s| s.to_lowercase())
        .unwrap_or_else(|| "pdf".to_string());
    let safe_year: String = year.chars().filter(|c| c.is_ascii_digit()).take(4).collect();
    let safe_num: String = number
        .chars()
        .filter(|c| c.is_ascii_alphanumeric() || *c == '_' || *c == '-')
        .take(24)
        .collect();

    let folder = state
        .db_path
        .parent()
        .unwrap_or(&state.db_path)
        .join("notas_fiscais")
        .join(if safe_year.is_empty() { "sem_ano" } else { &safe_year });
    fs::create_dir_all(&folder).map_err(|e| e.to_string())?;

    let dest = folder.join(format!(
        "COMPROVANTE_NF_{}.{}",
        if safe_num.is_empty() { "sem_num" } else { &safe_num },
        ext
    ));
    fs::copy(&picked, &dest).map_err(|e| e.to_string())?;
    Ok(dest.to_string_lossy().to_string())
}

#[tauri::command]
pub fn invoice_remove_receipt(path: String) -> Result<(), String> {
    if path.trim().is_empty() {
        return Ok(());
    }
    let target = Path::new(&path);
    if target.exists() {
        fs::remove_file(target).map_err(|e| e.to_string())?;
    }
    Ok(())
}

#[tauri::command]
pub fn invoice_open_receipt(path: String) -> Result<(), String> {
    if !Path::new(&path).exists() {
        return Err("Arquivo de comprovante não encontrado no disco.".to_string());
    }
    #[cfg(target_os = "windows")]
    {
        std::process::Command::new("cmd")
            .args(["/C", "start", "", &path])
            .spawn()
            .map_err(|e| e.to_string())?;
    }
    Ok(())
}
