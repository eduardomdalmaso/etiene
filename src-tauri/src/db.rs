use rusqlite::{params, Connection};
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::fs;
use std::path::PathBuf;
use std::sync::Mutex;
use tauri::{AppHandle, Manager, State};

pub struct DbState {
    pub conn: Mutex<Connection>,
    pub db_path: PathBuf,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ActivityRow {
    pub id: i64,
    pub date: String,
    pub description: String,
    pub start_time: String,
    pub end_time: String,
    pub observation: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct HolidayRow {
    pub id: i64,
    pub date: String,
    pub name: String,
    pub is_custom: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LogRow {
    pub id: String,
    pub timestamp: String,
    #[serde(rename = "type")]
    pub log_type: String,
    pub description: String,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AppSnapshot {
    pub activities: Vec<ActivityRow>,
    pub holidays: Vec<HolidayRow>,
    pub categories: Vec<String>,
    pub settings: HashMap<String, String>,
    pub logs: Vec<LogRow>,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DbCounts {
    pub activities: i64,
    pub holidays: i64,
    pub categories: i64,
    pub logs: i64,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DbInfo {
    pub path: String,
    pub db_size_bytes: u64,
    pub wal_size_bytes: u64,
    pub journal_mode: String,
    pub counts: DbCounts,
}

pub fn init_db(app: &AppHandle) -> Result<DbState, String> {
    let data_dir = app.path().app_data_dir().map_err(|e| e.to_string())?;
    fs::create_dir_all(&data_dir).map_err(|e| e.to_string())?;
    let db_path = data_dir.join("tempotrack.db");

    let conn = Connection::open(&db_path).map_err(|e| e.to_string())?;
    conn.execute_batch(crate::db_maintenance::INIT_SCHEMA_SQL)
        .map_err(|e| e.to_string())?;
    crate::db_maintenance::apply_wal_limits(&conn)?;

    Ok(DbState {
        conn: Mutex::new(conn),
        db_path,
    })
}

fn lock_conn<'a>(state: &'a State<'_, DbState>) -> Result<std::sync::MutexGuard<'a, Connection>, String> {
    state.conn.lock().map_err(|e| e.to_string())
}

#[tauri::command]
pub fn db_load_snapshot(state: State<'_, DbState>) -> Result<AppSnapshot, String> {
    let conn = lock_conn(&state)?;

    let mut stmt = conn
        .prepare("SELECT id, date, description, start_time, end_time, observation FROM activities ORDER BY date DESC, start_time DESC")
        .map_err(|e| e.to_string())?;
    let activities = stmt
        .query_map([], |row| {
            Ok(ActivityRow {
                id: row.get(0)?,
                date: row.get(1)?,
                description: row.get(2)?,
                start_time: row.get(3)?,
                end_time: row.get(4)?,
                observation: row.get(5)?,
            })
        })
        .map_err(|e| e.to_string())?
        .collect::<Result<Vec<_>, _>>()
        .map_err(|e| e.to_string())?;

    let mut stmt = conn
        .prepare("SELECT id, date, name, is_custom FROM holidays ORDER BY date ASC")
        .map_err(|e| e.to_string())?;
    let holidays = stmt
        .query_map([], |row| {
            let is_custom_int: i64 = row.get(3)?;
            Ok(HolidayRow {
                id: row.get(0)?,
                date: row.get(1)?,
                name: row.get(2)?,
                is_custom: is_custom_int != 0,
            })
        })
        .map_err(|e| e.to_string())?
        .collect::<Result<Vec<_>, _>>()
        .map_err(|e| e.to_string())?;

    let mut stmt = conn
        .prepare("SELECT name FROM categories ORDER BY rowid ASC")
        .map_err(|e| e.to_string())?;
    let categories = stmt
        .query_map([], |row| row.get::<_, String>(0))
        .map_err(|e| e.to_string())?
        .collect::<Result<Vec<_>, _>>()
        .map_err(|e| e.to_string())?;

    let mut stmt = conn
        .prepare("SELECT key, value FROM settings")
        .map_err(|e| e.to_string())?;
    let mut settings = HashMap::new();
    let rows = stmt
        .query_map([], |row| Ok((row.get::<_, String>(0)?, row.get::<_, String>(1)?)))
        .map_err(|e| e.to_string())?;
    for r in rows {
        let (k, v) = r.map_err(|e| e.to_string())?;
        settings.insert(k, v);
    }

    let mut stmt = conn
        .prepare("SELECT id, timestamp, type, description FROM system_logs ORDER BY sort_order ASC LIMIT 1000")
        .map_err(|e| e.to_string())?;
    let logs = stmt
        .query_map([], |row| {
            Ok(LogRow {
                id: row.get(0)?,
                timestamp: row.get(1)?,
                log_type: row.get(2)?,
                description: row.get(3)?,
            })
        })
        .map_err(|e| e.to_string())?
        .collect::<Result<Vec<_>, _>>()
        .map_err(|e| e.to_string())?;

    Ok(AppSnapshot {
        activities,
        holidays,
        categories,
        settings,
        logs,
    })
}

#[tauri::command]
pub fn db_save_activities(state: State<'_, DbState>, items: Vec<ActivityRow>) -> Result<(), String> {
    let mut conn = lock_conn(&state)?;
    let tx = conn.transaction().map_err(|e| e.to_string())?;
    tx.execute("DELETE FROM activities", []).map_err(|e| e.to_string())?;
    {
        let mut stmt = tx
            .prepare("INSERT OR REPLACE INTO activities (id, date, description, start_time, end_time, observation) VALUES (?1, ?2, ?3, ?4, ?5, ?6)")
            .map_err(|e| e.to_string())?;
        for item in items {
            stmt.execute(params![item.id, item.date, item.description, item.start_time, item.end_time, item.observation])
                .map_err(|e| e.to_string())?;
        }
    }
    tx.commit().map_err(|e| e.to_string())
}

#[tauri::command]
pub fn db_save_holidays(state: State<'_, DbState>, items: Vec<HolidayRow>) -> Result<(), String> {
    let mut conn = lock_conn(&state)?;
    let tx = conn.transaction().map_err(|e| e.to_string())?;
    tx.execute("DELETE FROM holidays", []).map_err(|e| e.to_string())?;
    {
        let mut stmt = tx
            .prepare("INSERT OR REPLACE INTO holidays (id, date, name, is_custom) VALUES (?1, ?2, ?3, ?4)")
            .map_err(|e| e.to_string())?;
        for item in items {
            let is_custom_int: i64 = if item.is_custom { 1 } else { 0 };
            stmt.execute(params![item.id, item.date, item.name, is_custom_int])
                .map_err(|e| e.to_string())?;
        }
    }
    tx.commit().map_err(|e| e.to_string())
}

#[tauri::command]
pub fn db_save_categories(state: State<'_, DbState>, items: Vec<String>) -> Result<(), String> {
    let mut conn = lock_conn(&state)?;
    let tx = conn.transaction().map_err(|e| e.to_string())?;
    tx.execute("DELETE FROM categories", []).map_err(|e| e.to_string())?;
    {
        let mut stmt = tx
            .prepare("INSERT OR IGNORE INTO categories (name) VALUES (?1)")
            .map_err(|e| e.to_string())?;
        for name in items {
            stmt.execute(params![name]).map_err(|e| e.to_string())?;
        }
    }
    tx.commit().map_err(|e| e.to_string())
}

#[tauri::command]
pub fn db_save_settings(state: State<'_, DbState>, entries: HashMap<String, String>) -> Result<(), String> {
    let mut conn = lock_conn(&state)?;
    let tx = conn.transaction().map_err(|e| e.to_string())?;
    {
        let mut stmt = tx
            .prepare("INSERT OR REPLACE INTO settings (key, value) VALUES (?1, ?2)")
            .map_err(|e| e.to_string())?;
        for (k, v) in entries {
            stmt.execute(params![k, v]).map_err(|e| e.to_string())?;
        }
    }
    tx.commit().map_err(|e| e.to_string())
}

#[tauri::command]
pub fn db_save_logs(state: State<'_, DbState>, items: Vec<LogRow>) -> Result<(), String> {
    let limited = crate::db_maintenance::enforce_log_limits(items);
    let commit_res = {
        let mut conn = lock_conn(&state)?;
        let tx = conn.transaction().map_err(|e| e.to_string())?;
        tx.execute("DELETE FROM system_logs", []).map_err(|e| e.to_string())?;
        {
            let mut stmt = tx
                .prepare("INSERT OR REPLACE INTO system_logs (id, timestamp, type, description, sort_order) VALUES (?1, ?2, ?3, ?4, ?5)")
                .map_err(|e| e.to_string())?;
            for (idx, item) in limited.into_iter().enumerate() {
                stmt.execute(params![item.id, item.timestamp, item.log_type, item.description, idx as i64])
                    .map_err(|e| e.to_string())?;
            }
        }
        tx.commit().map_err(|e| e.to_string())
    };
    crate::db_maintenance::maybe_checkpoint_wal(&state);
    commit_res
}

#[tauri::command]
pub fn db_get_info(state: State<'_, DbState>) -> Result<DbInfo, String> {
    let conn = lock_conn(&state)?;
    let journal_mode: String = conn
        .query_row("PRAGMA journal_mode;", [], |row| row.get(0))
        .unwrap_or_else(|_| "unknown".to_string());
    let activities: i64 = conn.query_row("SELECT COUNT(*) FROM activities", [], |r| r.get(0)).unwrap_or(0);
    let holidays: i64 = conn.query_row("SELECT COUNT(*) FROM holidays", [], |r| r.get(0)).unwrap_or(0);
    let categories: i64 = conn.query_row("SELECT COUNT(*) FROM categories", [], |r| r.get(0)).unwrap_or(0);
    let logs: i64 = conn.query_row("SELECT COUNT(*) FROM system_logs", [], |r| r.get(0)).unwrap_or(0);

    let db_size_bytes = fs::metadata(&state.db_path).map(|m| m.len()).unwrap_or(0);
    let wal_path = state.db_path.with_extension("db-wal");
    let wal_size_bytes = fs::metadata(&wal_path).map(|m| m.len()).unwrap_or(0);

    Ok(DbInfo {
        path: state.db_path.to_string_lossy().to_string(),
        db_size_bytes,
        wal_size_bytes,
        journal_mode: journal_mode.to_uppercase(),
        counts: DbCounts { activities, holidays, categories, logs },
    })
}
