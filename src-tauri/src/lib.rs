mod db;
mod db_backup;
mod db_invoices;
mod db_maintenance;
mod db_receipts;
mod db_users;
mod sys_info;
mod updater;

use std::fs::File;
use std::io::Write;
use tauri::Manager;

#[tauri::command]
fn greet(name: &str) -> String {
    format!("Hello, {}! You've been greeted from Rust!", name)
}

#[tauri::command]
fn save_file_dialog(default_name: String, content: String) -> Result<String, String> {
    let file_path = rfd::FileDialog::new()
        .set_file_name(&default_name)
        .add_filter("CSV (*.csv)", &["csv"])
        .save_file();

    match file_path {
        Some(path) => {
            let mut file = File::create(&path).map_err(|e| e.to_string())?;
            file.write_all(content.as_bytes()).map_err(|e| e.to_string())?;
            Ok(path.to_string_lossy().to_string())
        }
        None => Err("CANCELLED".to_string()),
    }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    #[cfg(target_os = "linux")]
    std::env::set_var("WEBKIT_DISABLE_DMABUF_RENDERER", "1");

    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .setup(|app| {
            let db_state = db::init_db(app.handle()).map_err(|e| e.to_string())?;
            app.manage(db_state);
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            greet,
            save_file_dialog,
            db::db_load_snapshot,
            db::db_save_activities,
            db::db_save_holidays,
            db::db_save_categories,
            db::db_save_settings,
            db::db_save_logs,
            db::db_get_info,
            db_users::db_load_users,
            db_users::db_save_users,
            db_maintenance::db_create_safety_backup,
            db_backup::db_export_sqlite_file,
            db_backup::db_import_sqlite_file,
            db_backup::db_list_safety_backups,
            db_backup::db_restore_safety_backup,
            db_backup::db_open_backups_folder,
            db_invoices::db_load_clients,
            db_invoices::db_save_clients,
            db_invoices::db_load_invoices,
            db_invoices::db_save_invoices,
            db_invoices::invoice_pick_and_parse_pdf,
            db_invoices::invoice_copy_pdf_to_storage,
            db_invoices::invoice_read_pdf_bytes,
            db_invoices::invoice_open_pdf,
            db_receipts::invoice_pick_and_copy_receipt,
            db_receipts::invoice_remove_receipt,
            db_receipts::invoice_open_receipt,
            sys_info::sys_get_disk_info,
            updater::update_check_latest,
            updater::update_download_and_launch
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
