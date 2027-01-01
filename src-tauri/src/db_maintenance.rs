use crate::db::{DbState, LogRow};
use rusqlite::Connection;
use std::fs;
use std::time::{SystemTime, UNIX_EPOCH};
use tauri::State;

const WAL_SIZE_LIMIT_BYTES: i64 = 64 * 1024 * 1024; // 64 MB
const WAL_CHECKPOINT_THRESHOLD_BYTES: u64 = 4 * 1024 * 1024; // 4 MB
const MAX_LOGS_COUNT: usize = 1000;
const MAX_LOGS_TOTAL_BYTES: usize = 1024 * 1024; // 1 MB
const MAX_LOG_DESC_CHARS: usize = 500;
const MAX_SAFETY_BACKUPS: usize = 5;

pub const INIT_SCHEMA_SQL: &str = "
PRAGMA journal_mode = WAL;
PRAGMA synchronous = NORMAL;
PRAGMA foreign_keys = ON;
PRAGMA busy_timeout = 5000;
CREATE TABLE IF NOT EXISTS activities (
    id INTEGER PRIMARY KEY, date TEXT NOT NULL, description TEXT NOT NULL,
    start_time TEXT NOT NULL, end_time TEXT NOT NULL, observation TEXT NOT NULL DEFAULT ''
);
CREATE TABLE IF NOT EXISTS holidays (
    id INTEGER PRIMARY KEY, date TEXT NOT NULL UNIQUE, name TEXT NOT NULL, is_custom INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS categories (name TEXT PRIMARY KEY);
CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS system_logs (
    id TEXT PRIMARY KEY, timestamp TEXT NOT NULL, type TEXT NOT NULL, description TEXT NOT NULL, sort_order INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY, username TEXT NOT NULL UNIQUE, role TEXT NOT NULL DEFAULT 'user',
    password_hash TEXT NOT NULL, password_salt TEXT NOT NULL, is_default_password INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS clients (
    id INTEGER PRIMARY KEY, name TEXT NOT NULL, short_name TEXT NOT NULL DEFAULT '',
    cnpj TEXT NOT NULL UNIQUE, city_state TEXT NOT NULL DEFAULT '', default_tax_rate REAL NOT NULL DEFAULT 5.0
);
CREATE TABLE IF NOT EXISTS invoices (
    id INTEGER PRIMARY KEY, client_id INTEGER, access_key TEXT NOT NULL UNIQUE, number TEXT NOT NULL,
    issue_date TEXT NOT NULL, competence_date TEXT NOT NULL DEFAULT '', model TEXT NOT NULL DEFAULT 'HR.MENSAL',
    company_name TEXT NOT NULL DEFAULT '', company_cnpj TEXT NOT NULL DEFAULT '',
    gross_value REAL NOT NULL DEFAULT 0, tax_rate REAL NOT NULL DEFAULT 5.0,
    tax_value REAL NOT NULL DEFAULT 0, net_value REAL NOT NULL DEFAULT 0,
    federal_tax REAL NOT NULL DEFAULT 0, state_tax REAL NOT NULL DEFAULT 0, municipal_tax REAL NOT NULL DEFAULT 0,
    paid INTEGER NOT NULL DEFAULT 0,
    receipt_path TEXT NOT NULL DEFAULT '',
    description TEXT NOT NULL DEFAULT '', pdf_path TEXT NOT NULL DEFAULT '',
    FOREIGN KEY(client_id) REFERENCES clients(id) ON DELETE SET NULL
);";

pub fn apply_wal_limits(conn: &Connection) -> Result<(), String> {
    for col in ["federal_tax", "state_tax", "municipal_tax"] {
        let _ = conn.execute(
            &format!("ALTER TABLE invoices ADD COLUMN {col} REAL NOT NULL DEFAULT 0"),
            [],
        );
    }
    let _ = conn.execute("ALTER TABLE invoices ADD COLUMN paid INTEGER NOT NULL DEFAULT 0", []);
    let _ = conn.execute("ALTER TABLE invoices ADD COLUMN receipt_path TEXT NOT NULL DEFAULT ''", []);
    let _ = conn.execute(
        "UPDATE invoices SET municipal_tax = tax_value WHERE federal_tax = 0 AND state_tax = 0 AND municipal_tax = 0 AND tax_value > 0",
        [],
    );
    conn.execute_batch(&format!(
        "PRAGMA journal_size_limit = {WAL_SIZE_LIMIT_BYTES};
         PRAGMA wal_checkpoint(TRUNCATE);"
    ))
    .map_err(|e| e.to_string())
}

pub fn maybe_checkpoint_wal(state: &DbState) {
    let wal_path = state.db_path.with_extension("db-wal");
    let wal_size = fs::metadata(&wal_path).map(|m| m.len()).unwrap_or(0);
    if wal_size > WAL_CHECKPOINT_THRESHOLD_BYTES {
        if let Ok(conn) = state.conn.lock() {
            let _ = conn.execute_batch("PRAGMA wal_checkpoint(TRUNCATE);");
        }
    }
}

pub fn enforce_log_limits(items: Vec<LogRow>) -> Vec<LogRow> {
    let mut out = Vec::new();
    let mut used_bytes: usize = 0;

    for mut item in items.into_iter().take(MAX_LOGS_COUNT) {
        if item.description.chars().count() > MAX_LOG_DESC_CHARS {
            item.description = item.description.chars().take(MAX_LOG_DESC_CHARS).collect();
        }
        let entry_bytes = item.id.len() + item.timestamp.len() + item.log_type.len() + item.description.len();
        if used_bytes + entry_bytes > MAX_LOGS_TOTAL_BYTES {
            break;
        }
        used_bytes += entry_bytes;
        out.push(item);
    }

    out
}

#[tauri::command]
pub fn db_create_safety_backup(state: State<'_, DbState>, reason: String) -> Result<String, String> {
    let conn = state.conn.lock().map_err(|e| e.to_string())?;
    let _ = conn.execute_batch("PRAGMA wal_checkpoint(PASSIVE);");

    let backups_dir = state
        .db_path
        .parent()
        .unwrap_or(&state.db_path)
        .join("backups");
    fs::create_dir_all(&backups_dir).map_err(|e| e.to_string())?;

    let ts = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_secs())
        .unwrap_or(0);
    let safe_reason: String = reason
        .chars()
        .filter(|c| c.is_ascii_alphanumeric() || *c == '_' || *c == '-')
        .take(24)
        .collect();
    let label = if safe_reason.is_empty() { "manual" } else { &safe_reason };
    let dest = backups_dir.join(format!("tempotrack_{ts}_{label}.db"));

    fs::copy(&state.db_path, &dest).map_err(|e| e.to_string())?;

    // Keep only the last MAX_SAFETY_BACKUPS snapshots
    let mut files: Vec<_> = fs::read_dir(&backups_dir)
        .map_err(|e| e.to_string())?
        .filter_map(|e| e.ok())
        .filter(|e| e.path().extension().and_then(|s| s.to_str()) == Some("db"))
        .collect();
    files.sort_by_key(|e| e.metadata().and_then(|m| m.modified()).ok());
    if files.len() > MAX_SAFETY_BACKUPS {
        let to_remove = files.len() - MAX_SAFETY_BACKUPS;
        for entry in files.into_iter().take(to_remove) {
            let _ = fs::remove_file(entry.path());
        }
    }

    Ok(dest.to_string_lossy().to_string())
}
