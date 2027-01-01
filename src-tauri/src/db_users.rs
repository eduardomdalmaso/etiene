use crate::db::DbState;
use rusqlite::params;
use serde::{Deserialize, Serialize};
use tauri::State;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct UserRow {
    pub id: i64,
    pub username: String,
    pub role: String,
    pub password_hash: String,
    pub password_salt: String,
    pub is_default_password: bool,
    pub created_at: String,
}

#[tauri::command]
pub fn db_load_users(state: State<'_, DbState>) -> Result<Vec<UserRow>, String> {
    let conn = state.conn.lock().map_err(|e| e.to_string())?;
    let mut stmt = conn
        .prepare("SELECT id, username, role, password_hash, password_salt, is_default_password, created_at FROM users ORDER BY id ASC")
        .map_err(|e| e.to_string())?;

    let users = stmt
        .query_map([], |row| {
            let is_default_int: i64 = row.get(5)?;
            Ok(UserRow {
                id: row.get(0)?,
                username: row.get(1)?,
                role: row.get(2)?,
                password_hash: row.get(3)?,
                password_salt: row.get(4)?,
                is_default_password: is_default_int != 0,
                created_at: row.get(6)?,
            })
        })
        .map_err(|e| e.to_string())?
        .collect::<Result<Vec<_>, _>>()
        .map_err(|e| e.to_string())?;

    Ok(users)
}

#[tauri::command]
pub fn db_save_users(state: State<'_, DbState>, items: Vec<UserRow>) -> Result<(), String> {
    let mut conn = state.conn.lock().map_err(|e| e.to_string())?;
    let tx = conn.transaction().map_err(|e| e.to_string())?;
    tx.execute("DELETE FROM users", []).map_err(|e| e.to_string())?;
    {
        let mut stmt = tx
            .prepare("INSERT OR REPLACE INTO users (id, username, role, password_hash, password_salt, is_default_password, created_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)")
            .map_err(|e| e.to_string())?;
        for item in items {
            let is_default_int: i64 = if item.is_default_password { 1 } else { 0 };
            stmt.execute(params![
                item.id,
                item.username,
                item.role,
                item.password_hash,
                item.password_salt,
                is_default_int,
                item.created_at
            ])
            .map_err(|e| e.to_string())?;
        }
    }
    tx.commit().map_err(|e| e.to_string())
}
