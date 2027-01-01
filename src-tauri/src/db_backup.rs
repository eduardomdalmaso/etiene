use crate::db::DbState;
use crate::db_maintenance::{apply_wal_limits, db_create_safety_backup};
use rusqlite::{Connection, OpenFlags};
use serde::Serialize;
use std::fs;
use std::path::{Path, PathBuf};
use std::time::UNIX_EPOCH;
use tauri::State;

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct BackupSnapshot {
    pub name: String,
    pub path: String,
    pub size_bytes: u64,
    pub modified_unix: u64,
}

fn backups_dir_of(db_path: &Path) -> PathBuf {
    db_path.parent().unwrap_or(db_path).join("backups")
}

fn validate_sqlite_backup(path: &Path) -> Result<(), String> {
    if !path.exists() {
        return Err("Arquivo de backup não encontrado.".to_string());
    }
    let conn = Connection::open_with_flags(path, OpenFlags::SQLITE_OPEN_READ_ONLY)
        .map_err(|_| "O arquivo selecionado não é um banco SQLite válido.".to_string())?;
    let integrity: String = conn
        .query_row("PRAGMA integrity_check;", [], |r| r.get(0))
        .map_err(|e| format!("Falha ao verificar integridade: {e}"))?;
    if integrity.to_lowercase() != "ok" {
        return Err(format!("Banco de backup corrompido (integrity_check: {integrity})."));
    }
    let has_activities: i64 = conn
        .query_row(
            "SELECT COUNT(*) FROM sqlite_master WHERE type='table' AND name='activities'",
            [],
            |r| r.get(0),
        )
        .unwrap_or(0);
    if has_activities == 0 {
        return Err("O arquivo não contém a tabela 'activities' do TempoTrack.".to_string());
    }
    Ok(())
}

fn replace_active_db(state: &State<'_, DbState>, source_path: &Path, reason: &str) -> Result<(), String> {
    validate_sqlite_backup(source_path)?;
    if source_path == state.db_path {
        return Err("Não é possível restaurar o próprio banco ativo sobre ele mesmo.".to_string());
    }

    let _ = db_create_safety_backup(state.clone(), reason.to_string());

    let mut conn = state.conn.lock().map_err(|e| e.to_string())?;
    let _ = conn.execute_batch("PRAGMA wal_checkpoint(TRUNCATE);");

    let temp_conn = Connection::open_in_memory().map_err(|e| e.to_string())?;
    let _ = std::mem::replace(&mut *conn, temp_conn);

    for ext in ["db-wal", "db-shm"] {
        let p = state.db_path.with_extension(ext);
        if p.exists() {
            let _ = fs::remove_file(p);
        }
    }

    fs::copy(source_path, &state.db_path)
        .map_err(|e| format!("Falha ao substituir o banco de dados: {e}"))?;

    let new_conn = Connection::open(&state.db_path).map_err(|e| e.to_string())?;
    apply_wal_limits(&new_conn)?;
    *conn = new_conn;
    Ok(())
}

#[tauri::command]
pub fn db_export_sqlite_file(state: State<'_, DbState>) -> Result<String, String> {
    {
        let conn = state.conn.lock().map_err(|e| e.to_string())?;
        let _ = conn.execute_batch("PRAGMA wal_checkpoint(TRUNCATE);");
    }
    let default_name = format!(
        "tempotrack_backup_{}.db",
        std::time::SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .map(|d| d.as_secs())
            .unwrap_or(0)
    );
    let dest = rfd::FileDialog::new()
        .set_file_name(&default_name)
        .add_filter("Banco SQLite (*.db)", &["db"])
        .save_file()
        .ok_or_else(|| "CANCELLED".to_string())?;

    fs::copy(&state.db_path, &dest).map_err(|e| e.to_string())?;
    Ok(dest.to_string_lossy().to_string())
}

#[tauri::command]
pub fn db_import_sqlite_file(state: State<'_, DbState>) -> Result<String, String> {
    let src = rfd::FileDialog::new()
        .add_filter("Banco SQLite (*.db)", &["db"])
        .pick_file()
        .ok_or_else(|| "CANCELLED".to_string())?;

    replace_active_db(&state, &src, "pre_db_import")?;
    Ok(src.to_string_lossy().to_string())
}

#[tauri::command]
pub fn db_list_safety_backups(state: State<'_, DbState>) -> Result<Vec<BackupSnapshot>, String> {
    let dir = backups_dir_of(&state.db_path);
    if !dir.exists() {
        return Ok(Vec::new());
    }
    let mut items: Vec<BackupSnapshot> = fs::read_dir(&dir)
        .map_err(|e| e.to_string())?
        .filter_map(|e| e.ok())
        .filter(|e| e.path().extension().and_then(|s| s.to_str()) == Some("db"))
        .map(|e| {
            let path = e.path();
            let meta = e.metadata().ok();
            let size_bytes = meta.as_ref().map(|m| m.len()).unwrap_or(0);
            let modified_unix = meta
                .and_then(|m| m.modified().ok())
                .and_then(|t| t.duration_since(UNIX_EPOCH).ok())
                .map(|d| d.as_secs())
                .unwrap_or(0);
            let name = path.file_name().and_then(|s| s.to_str()).unwrap_or("backup.db").to_string();
            BackupSnapshot {
                name,
                path: path.to_string_lossy().to_string(),
                size_bytes,
                modified_unix,
            }
        })
        .collect();
    items.sort_by(|a, b| b.modified_unix.cmp(&a.modified_unix));
    Ok(items)
}

#[tauri::command]
pub fn db_restore_safety_backup(state: State<'_, DbState>, path: String) -> Result<(), String> {
    let src = PathBuf::from(&path);
    replace_active_db(&state, &src, "pre_snapshot_restore")
}

#[tauri::command]
pub fn db_open_backups_folder(state: State<'_, DbState>) -> Result<(), String> {
    let dir = backups_dir_of(&state.db_path);
    fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    #[cfg(target_os = "windows")]
    {
        std::process::Command::new("explorer")
            .arg(&dir)
            .spawn()
            .map_err(|e| e.to_string())?;
    }
    Ok(())
}
