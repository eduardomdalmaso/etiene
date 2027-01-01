use crate::db::DbState;
use serde::Serialize;
use tauri::State;

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SystemInfo {
    pub disk_total_bytes: u64,
    pub disk_free_bytes: u64,
    pub ram_total_bytes: u64,
    pub ram_available_bytes: u64,
}

#[cfg(target_os = "windows")]
fn query_system_info(path: &std::path::Path) -> SystemInfo {
    use std::ffi::OsStr;
    use std::os::windows::ffi::OsStrExt;

    #[repr(C)]
    struct MemoryStatusEx {
        dw_length: u32,
        dw_memory_load: u32,
        ull_total_phys: u64,
        ull_avail_phys: u64,
        ull_total_page_file: u64,
        ull_avail_page_file: u64,
        ull_total_virtual: u64,
        ull_avail_virtual: u64,
        ull_avail_extended_virtual: u64,
    }

    extern "system" {
        fn GetDiskFreeSpaceExW(
            lp_directory_name: *const u16,
            lp_free_bytes_available_to_caller: *mut u64,
            lp_total_number_of_bytes: *mut u64,
            lp_total_number_of_free_bytes: *mut u64,
        ) -> i32;
        fn GlobalMemoryStatusEx(lp_buffer: *mut MemoryStatusEx) -> i32;
    }

    let dir = path.parent().unwrap_or(path);
    let wide: Vec<u16> = OsStr::new(dir).encode_wide().chain(std::iter::once(0)).collect();
    let mut free_avail: u64 = 0;
    let mut total: u64 = 0;
    let mut total_free: u64 = 0;
    let disk_ok = unsafe { GetDiskFreeSpaceExW(wide.as_ptr(), &mut free_avail, &mut total, &mut total_free) };

    let mut mem = MemoryStatusEx {
        dw_length: std::mem::size_of::<MemoryStatusEx>() as u32,
        dw_memory_load: 0,
        ull_total_phys: 0,
        ull_avail_phys: 0,
        ull_total_page_file: 0,
        ull_avail_page_file: 0,
        ull_total_virtual: 0,
        ull_avail_virtual: 0,
        ull_avail_extended_virtual: 0,
    };
    let ram_ok = unsafe { GlobalMemoryStatusEx(&mut mem) };

    SystemInfo {
        disk_total_bytes: if disk_ok != 0 { total } else { 0 },
        disk_free_bytes: if disk_ok != 0 { free_avail } else { 0 },
        ram_total_bytes: if ram_ok != 0 { mem.ull_total_phys } else { 0 },
        ram_available_bytes: if ram_ok != 0 { mem.ull_avail_phys } else { 0 },
    }
}

#[cfg(not(target_os = "windows"))]
fn query_system_info(_path: &std::path::Path) -> SystemInfo {
    SystemInfo {
        disk_total_bytes: 0,
        disk_free_bytes: 0,
        ram_total_bytes: 0,
        ram_available_bytes: 0,
    }
}

#[tauri::command]
pub fn sys_get_disk_info(state: State<'_, DbState>) -> Result<SystemInfo, String> {
    Ok(query_system_info(&state.db_path))
}
