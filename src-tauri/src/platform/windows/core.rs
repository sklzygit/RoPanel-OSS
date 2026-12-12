struct SendHandle(HANDLE);
unsafe impl Send for SendHandle {}

static MULTI_ROBLOX_HANDLE: Mutex<Option<SendHandle>> = Mutex::new(None);
static COOKIES_LOCK_HANDLE: Mutex<Option<SendHandle>> = Mutex::new(None);
static TRACKER: LazyLock<ProcessTracker> = LazyLock::new(ProcessTracker::new);
const PROCESS_SYNCHRONIZE_ACCESS: u32 = 0x0010_0000;
const WAIT_TIMEOUT_STATUS: u32 = 258;

fn encode_wide(s: impl AsRef<OsStr>) -> Vec<u16> {
    s.as_ref().encode_wide().chain(std::iter::once(0)).collect()
}

pub fn tracker() -> &'static ProcessTracker {
    &TRACKER
}

pub fn generate_browser_tracker_id() -> String {
    let now = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap_or_default()
        .as_nanos();
    let a = (now % 75000 + 100000) as u64;
    let b = ((now / 31) % 800000 + 100000) as u64;
    format!("{}{}", a, b)
}

fn multi_roblox_helper_dir() -> Option<PathBuf> {
    let local_app_data = std::env::var_os("LOCALAPPDATA")?;
    Some(PathBuf::from(local_app_data).join("RoPanel").join("multi-rbx-helper"))
}

fn process_is_running(pid: u32) -> bool {
    unsafe {
        let handle = OpenProcess(PROCESS_SYNCHRONIZE_ACCESS, 0, pid);
        if handle.is_null() {
            return false;
        }
        let wait = WaitForSingleObject(handle, 0);
        CloseHandle(handle);
        wait == WAIT_TIMEOUT_STATUS
    }
}

pub fn find_multi_roblox_helper_pids() -> Vec<u32> {
    let Some(dir) = multi_roblox_helper_dir() else {
        return Vec::new();
    };
    let Ok(entries) = std::fs::read_dir(dir) else {
        return Vec::new();
    };

    entries
        .flatten()
        .filter_map(|entry| {
            let name = entry.file_name().to_string_lossy().into_owned();
            let pid = name.strip_prefix("helper-")?.strip_suffix(".pid")?;
            pid.parse::<u32>().ok()
        })
        .filter(|pid| process_is_running(*pid))
        .collect()
}

fn cleanup_stale_multi_roblox_helper_files() {
    let Some(dir) = multi_roblox_helper_dir() else {
        return;
    };
    let Ok(entries) = std::fs::read_dir(&dir) else {
        return;
    };

    for entry in entries.flatten() {
        let path = entry.path();
        let Some(name) = path.file_name().and_then(|value| value.to_str()) else {
            continue;
        };
        let Some(pid) = name
            .strip_prefix("helper-")
            .and_then(|value| value.strip_suffix(".pid"))
            .and_then(|value| value.parse::<u32>().ok())
        else {
            continue;
        };
        if !process_is_running(pid) {
            let _ = std::fs::remove_file(path);
        }
    }
}

fn cleanup_orphaned_multi_roblox_helpers() {
    cleanup_stale_multi_roblox_helper_files();
}

fn multi_roblox_helper_active() -> bool {
    cleanup_stale_multi_roblox_helper_files();
    !find_multi_roblox_helper_pids().is_empty()
}

fn stop_multi_roblox_helper() {
    cleanup_stale_multi_roblox_helper_files();
}

fn try_acquire_multi_roblox_mutex(wait_ms: u32) -> Result<Option<SendHandle>, String> {
    let mutex_name = encode_wide("ROBLOX_singletonMutex");
    unsafe {
        let handle = CreateMutexW(std::ptr::null(), 0, mutex_name.as_ptr());
        if handle.is_null() {
            return Err("Failed to create or open the Roblox singleton mutex".into());
        }

        match WaitForSingleObject(handle, wait_ms) {
            WAIT_OBJECT_0 | WAIT_ABANDONED_0 => Ok(Some(SendHandle(handle))),
            WAIT_TIMEOUT_STATUS => {
                CloseHandle(handle);
                Ok(None)
            }
            status => {
                CloseHandle(handle);
                Err(format!(
                    "Failed while waiting for the Roblox singleton mutex (status {})",
                    status
                ))
            }
        }
    }
}

pub fn enable_multi_roblox() -> Result<bool, String> {
    cleanup_orphaned_multi_roblox_helpers();

    if multi_roblox_helper_active() {
        lock_roblox_cookies()?;
        return Ok(true);
    }

    let mut handle = MULTI_ROBLOX_HANDLE.lock().map_err(|e| e.to_string())?;
    if handle.is_some() {
        drop(handle);
        lock_roblox_cookies()?;
        return Ok(true);
    }

    if let Some(acquired) = try_acquire_multi_roblox_mutex(1500)? {
        *handle = Some(acquired);
        drop(handle);
        lock_roblox_cookies()?;
        return Ok(true);
    }

    drop(handle);
    Ok(false)
}

pub fn release_multi_roblox_handle() {
    if let Ok(mut handle) = MULTI_ROBLOX_HANDLE.lock() {
        if let Some(SendHandle(h)) = handle.take() {
            unsafe {
                ReleaseMutex(h);
                CloseHandle(h);
            }
        }
    }
    stop_multi_roblox_helper();
    cleanup_orphaned_multi_roblox_helpers();
    if let Ok(mut cookie_handle) = COOKIES_LOCK_HANDLE.lock() {
        if let Some(SendHandle(h)) = cookie_handle.take() {
            unsafe {
                CloseHandle(h);
            }
        }
    }
}

pub fn this_process_holds_multi_roblox() -> bool {
    MULTI_ROBLOX_HANDLE
        .lock()
        .map(|g| g.is_some())
        .unwrap_or(false)
        || multi_roblox_helper_active()
}

pub fn disable_multi_roblox() -> Result<(), String> {
    let mut handle = MULTI_ROBLOX_HANDLE.lock().map_err(|e| e.to_string())?;
    if let Some(SendHandle(h)) = handle.take() {
        unsafe {
            ReleaseMutex(h);
            CloseHandle(h);
        }
    }
    drop(handle);
    stop_multi_roblox_helper();
    cleanup_orphaned_multi_roblox_helpers();

    lock_roblox_cookies()?;
    Ok(())
}

fn lock_roblox_cookies() -> Result<(), String> {
    let mut handle = COOKIES_LOCK_HANDLE.lock().map_err(|e| e.to_string())?;
    if handle.is_some() || is_773_fix_disabled() {
        return Ok(());
    }

    let Some(path) = get_roblox_cookies_path() else {
        return Ok(());
    };

    let wide = encode_wide(path.as_os_str());
    unsafe {
        let cookie_handle = CreateFileW(
            wide.as_ptr(),
            GENERIC_READ | GENERIC_WRITE,
            0,
            std::ptr::null(),
            OPEN_EXISTING,
            FILE_ATTRIBUTE_NORMAL,
            std::ptr::null_mut(),
        );
        if cookie_handle == INVALID_HANDLE_VALUE {
            eprintln!("Warning: Could not lock RobloxCookies.dat for the 773 fix");
            return Ok(());
        }
        *handle = Some(SendHandle(cookie_handle));
    }

    Ok(())
}

fn get_roblox_cookies_path() -> Option<PathBuf> {
    let local_app_data = std::env::var_os("LOCALAPPDATA")?;
    let path = PathBuf::from(local_app_data)
        .join("Roblox")
        .join("LocalStorage")
        .join("RobloxCookies.dat");
    path.exists().then_some(path)
}

fn is_773_fix_disabled() -> bool {
    std::env::current_exe()
        .ok()
        .and_then(|path| path.parent().map(|dir| dir.join("no773fix.txt")))
        .map(|path| path.exists())
        .unwrap_or(false)
}

pub fn get_roblox_path() -> Result<String, String> {
    unsafe {
        let key_name = encode_wide("roblox\\DefaultIcon");
        let mut hkey: windows_sys::Win32::System::Registry::HKEY = std::ptr::null_mut();

        if RegOpenKeyExW(HKEY_CLASSES_ROOT, key_name.as_ptr(), 0, KEY_READ, &mut hkey) == 0 {
            let mut buf = [0u16; 512];
            let mut buf_size = (buf.len() * 2) as u32;
            let mut value_type = 0u32;

            let result = RegQueryValueExW(
                hkey,
                std::ptr::null(),
                std::ptr::null_mut(),
                &mut value_type,
                buf.as_mut_ptr() as *mut u8,
                &mut buf_size,
            );

            RegCloseKey(hkey);

            if result == 0 && value_type == REG_SZ {
                let len = (buf_size as usize / 2).saturating_sub(1);
                let path = String::from_utf16_lossy(&buf[..len]);
                if let Some(parent) = std::path::Path::new(&path).parent() {
                    if parent.exists() {
                        return Ok(parent.to_string_lossy().into_owned());
                    }
                }
            }
        }
    }

    let local_app_data = std::env::var("LOCALAPPDATA").unwrap_or_default();
    let versions_dir = format!("{}\\Roblox\\Versions", local_app_data);

    if let Ok(entries) = std::fs::read_dir(&versions_dir) {
        let mut best: Option<(SystemTime, String)> = None;
        for entry in entries.flatten() {
            let name = entry.file_name().to_string_lossy().into_owned();
            if name.starts_with("version-") && entry.path().join("RobloxPlayerBeta.exe").exists() {
                if let Ok(meta) = entry.metadata() {
                    if let Ok(modified) = meta.modified() {
                        if best.as_ref().map_or(true, |(t, _)| modified > *t) {
                            best = Some((modified, entry.path().to_string_lossy().into_owned()));
                        }
                    }
                }
            }
        }
        if let Some((_, path)) = best {
            return Ok(path);
        }
    }

    Err("Roblox installation not found".into())
}

fn get_client_settings_file() -> Result<PathBuf, String> {
    let version_folder = get_roblox_path()?;
    let settings_dir = std::path::Path::new(&version_folder).join("ClientSettings");

    if !settings_dir.exists() {
        std::fs::create_dir_all(&settings_dir)
            .map_err(|e| format!("Failed to create ClientSettings: {}", e))?;
    }

    Ok(settings_dir.join("ClientAppSettings.json"))
}
