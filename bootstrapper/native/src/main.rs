#![windows_subsystem = "windows"]

use std::ffi::c_void;
use std::fs::File;
use std::io::Write;
use std::mem::{size_of, zeroed};
use std::os::windows::process::CommandExt;
use std::path::PathBuf;
use std::process::Command;
use std::ptr::{null, null_mut};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Arc;
use std::thread;

use windows_sys::Win32::Foundation::*;
use windows_sys::Win32::Graphics::Gdi::*;
use windows_sys::Win32::Networking::WinHttp::*;
use windows_sys::Win32::System::LibraryLoader::GetModuleHandleW;
use windows_sys::Win32::UI::WindowsAndMessaging::*;

const MANIFEST_URL: &str = "https://sklzy.org/ropanel/updates/stable/latest.json";
const WINDOW_WIDTH: i32 = 760;
const WINDOW_HEIGHT: i32 = 520;
const WM_BOOTSTRAP_UPDATE: u32 = WM_APP + 1;
const CREATE_NO_WINDOW: u32 = 0x08000000;

#[derive(Clone)]
struct AppState {
    status: String,
    detail: String,
    button: String,
    progress: Option<f32>,
    setup_url: Option<String>,
    version: Option<String>,
    busy: bool,
    cancel: Arc<AtomicBool>,
}

impl Default for AppState {
    fn default() -> Self {
        Self {
            status: "Checking for updates...".to_string(),
            detail: "Contacting sklzy.org".to_string(),
            button: "Checking".to_string(),
            progress: None,
            setup_url: None,
            version: None,
            busy: true,
            cancel: Arc::new(AtomicBool::new(false)),
        }
    }
}

enum UiUpdate {
    Ready { version: String, setup_url: String },
    Status { status: String, detail: String, progress: Option<f32>, busy: bool },
    Progress { percent: f32, detail: String },
    Failed(String),
    Installed(String),
}

fn main() {
    unsafe {
        let instance = GetModuleHandleW(null());
        let class_name = wide("RoPanelBootstrapperWindow");
        let wnd = WNDCLASSW {
            hCursor: LoadCursorW(null_mut(), IDC_ARROW),
            hInstance: instance,
            lpszClassName: class_name.as_ptr(),
            lpfnWndProc: Some(window_proc),
            ..zeroed()
        };
        RegisterClassW(&wnd);

        let state = Box::new(AppState::default());
        let hwnd = CreateWindowExW(
            0,
            class_name.as_ptr(),
            wide("RoPanel Bootstrapper").as_ptr(),
            WS_POPUP | WS_VISIBLE,
            CW_USEDEFAULT,
            CW_USEDEFAULT,
            WINDOW_WIDTH,
            WINDOW_HEIGHT,
            null_mut(),
            null_mut(),
            instance,
            Box::into_raw(state) as *const c_void,
        );

        if hwnd.is_null() {
            return;
        }

        center_window(hwnd);
        ShowWindow(hwnd, SW_SHOW);
        UpdateWindow(hwnd);
        start_manifest_check(hwnd);

        let mut msg: MSG = zeroed();
        while GetMessageW(&mut msg, null_mut(), 0, 0) > 0 {
            TranslateMessage(&msg);
            DispatchMessageW(&msg);
        }
    }
}

extern "system" fn window_proc(hwnd: HWND, msg: u32, wparam: WPARAM, lparam: LPARAM) -> LRESULT {
    unsafe {
        match msg {
            WM_NCCREATE => {
                let createstruct = lparam as *const CREATESTRUCTW;
                SetWindowLongPtrW(hwnd, GWLP_USERDATA, (*createstruct).lpCreateParams as isize);
                1
            }
            WM_CREATE | WM_SIZE => {
                apply_window_region(hwnd);
                0
            }
            WM_PAINT => {
                if let Some(state) = state_mut(hwnd) {
                    paint(hwnd, state);
                }
                0
            }
            WM_LBUTTONDOWN => {
                let x = loword(lparam as u32) as i32;
                let y = hiword(lparam as u32) as i32;

                if point_in_rect(x, y, minimize_rect()) {
                    ShowWindow(hwnd, SW_MINIMIZE);
                    return 0;
                }

                if point_in_rect(x, y, close_rect()) {
                    DestroyWindow(hwnd);
                    return 0;
                }

                if point_in_rect(x, y, primary_button_rect()) {
                    if let Some(state) = state_mut(hwnd) {
                        if !state.busy {
                            start_install(hwnd, state.clone());
                        }
                    }
                    return 0;
                }

                if point_in_rect(x, y, cancel_button_rect()) {
                    DestroyWindow(hwnd);
                    return 0;
                }

                SendMessageW(hwnd, WM_NCLBUTTONDOWN, HTCAPTION as usize, 0);
                0
            }
            WM_BOOTSTRAP_UPDATE => {
                let update = Box::from_raw(wparam as *mut UiUpdate);
                if let Some(state) = state_mut(hwnd) {
                    apply_update(state, *update);
                    InvalidateRect(hwnd, null(), 1);
                }
                0
            }
            WM_DESTROY => {
                if let Some(state) = state_mut(hwnd) {
                    state.cancel.store(true, Ordering::Relaxed);
                }
                let ptr = GetWindowLongPtrW(hwnd, GWLP_USERDATA) as *mut AppState;
                if !ptr.is_null() {
                    drop(Box::from_raw(ptr));
                    SetWindowLongPtrW(hwnd, GWLP_USERDATA, 0);
                }
                PostQuitMessage(0);
                0
            }
            _ => DefWindowProcW(hwnd, msg, wparam, lparam),
        }
    }
}

fn start_manifest_check(hwnd: HWND) {
    let hwnd_value = hwnd as isize;
    thread::spawn(move || {
        let hwnd = hwnd_value as HWND;
        let result = get_url(MANIFEST_URL, None);
        match result.and_then(|bytes| String::from_utf8(bytes).map_err(|e| e.to_string())) {
            Ok(manifest) => {
                let version = extract_json_string(&manifest, "version").unwrap_or_else(|| "latest".to_string());
                match extract_platform_url(&manifest) {
                    Some(setup_url) => post_update(hwnd, UiUpdate::Ready { version, setup_url }),
                    None => post_update(hwnd, UiUpdate::Failed("No Windows setup URL was found.".to_string())),
                }
            }
            Err(err) => post_update(hwnd, UiUpdate::Failed(err)),
        }
    });
}

fn start_install(hwnd: HWND, state: AppState) {
    let Some(setup_url) = state.setup_url.clone() else {
        start_manifest_check(hwnd);
        return;
    };

    let version = state.version.clone().unwrap_or_else(|| "latest".to_string());
    post_update(
        hwnd,
        UiUpdate::Status {
            status: "Downloading".to_string(),
            detail: version.clone(),
            progress: Some(0.0),
            busy: true,
        },
    );

    let hwnd_value = hwnd as isize;
    thread::spawn(move || {
        let hwnd = hwnd_value as HWND;
        let temp_path = installer_temp_path(&version);
        let progress_hwnd = hwnd;
        let progress = move |downloaded: u64, total: Option<u64>| {
            if let Some(total) = total {
                if total > 0 {
                    let percent = (downloaded as f32 / total as f32).clamp(0.0, 1.0);
                    post_update(
                        progress_hwnd,
                        UiUpdate::Progress {
                            percent,
                            detail: format!("{} / {}", format_bytes(downloaded), format_bytes(total)),
                        },
                    );
                }
            }
        };

        match download_to_file(&setup_url, &temp_path, Some(&progress)) {
            Ok(()) => {
                post_update(
                    hwnd,
                    UiUpdate::Status {
                        status: "Installing".to_string(),
                        detail: "Finishing setup...".to_string(),
                        progress: Some(1.0),
                        busy: true,
                    },
                );

                let result = Command::new(&temp_path)
                    .args(["/S", "/R"])
                    .creation_flags(CREATE_NO_WINDOW)
                    .status();

                match result {
                    Ok(status) if status.success() => post_update(hwnd, UiUpdate::Installed(version)),
                    Ok(status) => post_update(hwnd, UiUpdate::Failed(format!("Installer exited with code {}.", status.code().unwrap_or(-1)))),
                    Err(err) => post_update(hwnd, UiUpdate::Failed(err.to_string())),
                }
            }
            Err(err) => post_update(hwnd, UiUpdate::Failed(err)),
        }
    });
}

fn apply_update(state: &mut AppState, update: UiUpdate) {
    match update {
        UiUpdate::Ready { version, setup_url } => {
            state.status = "Ready to download".to_string();
            state.detail = format!("Latest build: {version}");
            state.button = "Download".to_string();
            state.version = Some(version);
            state.setup_url = Some(setup_url);
            state.progress = Some(0.0);
            state.busy = false;
        }
        UiUpdate::Status { status, detail, progress, busy } => {
            state.status = status;
            state.detail = detail;
            state.progress = progress;
            state.busy = busy;
        }
        UiUpdate::Progress { percent, detail } => {
            state.status = "Downloading".to_string();
            state.detail = detail;
            state.progress = Some(percent);
            state.busy = true;
        }
        UiUpdate::Failed(err) => {
            state.status = "Download failed".to_string();
            state.detail = err;
            state.button = "Try Again".to_string();
            state.progress = Some(0.0);
            state.busy = false;
        }
        UiUpdate::Installed(version) => {
            state.status = "Installed".to_string();
            state.detail = version;
            state.button = "Installed".to_string();
            state.progress = Some(1.0);
            state.busy = true;
        }
    }
}

fn paint(hwnd: HWND, state: &AppState) {
    unsafe {
        let mut ps: PAINTSTRUCT = zeroed();
        let hdc = BeginPaint(hwnd, &mut ps);
        let mut rect: RECT = zeroed();
        GetClientRect(hwnd, &mut rect);

        let bg = CreateSolidBrush(rgb(5, 12, 20));
        FillRect(hdc, &rect, bg);
        DeleteObject(bg);

        draw_round_rect(hdc, rect_from(10, 10, WINDOW_WIDTH - 10, WINDOW_HEIGHT - 10), 28, rgb(37, 80, 113), rgb(7, 17, 27));
        draw_glow(hdc);
        draw_titlebar(hdc);
        draw_center(hdc, state);
        draw_buttons(hdc, state);
        draw_window_controls(hdc);

        EndPaint(hwnd, &ps);
    }
}

fn draw_titlebar(hdc: HDC) {
    draw_text(hdc, "R", 34, 34, 52, 52, 22, true, rgb(32, 216, 255), DT_LEFT | DT_VCENTER | DT_SINGLELINE);
    draw_text(hdc, "RoPanel Bootstrapper", 58, 28, 260, 58, 13, true, rgb(245, 250, 255), DT_LEFT | DT_VCENTER | DT_SINGLELINE);
}

fn draw_center(hdc: HDC, state: &AppState) {
    draw_text(hdc, "R", 0, 96, WINDOW_WIDTH, 196, 94, true, rgb(32, 216, 255), DT_CENTER | DT_VCENTER | DT_SINGLELINE);
    draw_text(hdc, "RoPanel", 0, 235, WINDOW_WIDTH, 290, 42, true, rgb(245, 250, 255), DT_CENTER | DT_VCENTER | DT_SINGLELINE);
    draw_text(hdc, &state.status, 0, 302, WINDOW_WIDTH, 334, 18, true, rgb(245, 250, 255), DT_CENTER | DT_VCENTER | DT_SINGLELINE);

    let track = progress_rect();
    draw_round_rect(hdc, track, 4, rgb(39, 64, 90), rgb(10, 18, 32));
    if let Some(progress) = state.progress {
        let width = ((track.right - track.left - 2) as f32 * progress).round() as i32;
        if width > 0 {
            draw_round_rect(
                hdc,
                rect_from(track.left + 1, track.top + 1, track.left + 1 + width, track.bottom - 1),
                3,
                rgb(36, 216, 255),
                rgb(36, 216, 255),
            );
        }
        draw_text(
            hdc,
            &format!("{}%", (progress * 100.0).round() as i32),
            track.right + 16,
            track.top - 8,
            track.right + 80,
            track.bottom + 8,
            14,
            true,
            rgb(32, 216, 255),
            DT_LEFT | DT_VCENTER | DT_SINGLELINE,
        );
    } else {
        draw_text(hdc, "--", track.right + 16, track.top - 8, track.right + 80, track.bottom + 8, 14, true, rgb(32, 216, 255), DT_LEFT | DT_VCENTER | DT_SINGLELINE);
    }

    draw_text(hdc, &state.detail, 0, 378, WINDOW_WIDTH, 410, 13, false, rgb(162, 177, 198), DT_CENTER | DT_VCENTER | DT_SINGLELINE);
}

fn draw_buttons(hdc: HDC, state: &AppState) {
    let primary = primary_button_rect();
    let cancel = cancel_button_rect();
    draw_round_rect(hdc, primary, 6, rgb(183, 247, 255), rgb(36, 216, 255));
    draw_text(hdc, &state.button, primary.left, primary.top, primary.right, primary.bottom, 14, true, rgb(6, 18, 29), DT_CENTER | DT_VCENTER | DT_SINGLELINE);

    draw_round_rect(hdc, cancel, 6, rgb(69, 96, 126), rgb(37, 50, 71));
    draw_text(hdc, "Cancel", cancel.left, cancel.top, cancel.right, cancel.bottom, 13, true, rgb(210, 220, 235), DT_CENTER | DT_VCENTER | DT_SINGLELINE);
}

fn draw_window_controls(hdc: HDC) {
    let min = minimize_rect();
    let close = close_rect();
    draw_round_rect(hdc, min, 8, rgb(38, 66, 94), rgb(11, 21, 34));
    draw_text(hdc, "-", min.left, min.top - 1, min.right, min.bottom, 16, false, rgb(162, 177, 198), DT_CENTER | DT_VCENTER | DT_SINGLELINE);
    draw_round_rect(hdc, close, 8, rgb(38, 66, 94), rgb(11, 21, 34));
    draw_text(hdc, "x", close.left, close.top, close.right, close.bottom, 15, false, rgb(162, 177, 198), DT_CENTER | DT_VCENTER | DT_SINGLELINE);
}

fn draw_glow(hdc: HDC) {
    unsafe {
        let brush = CreateSolidBrush(rgb(8, 29, 43));
        let old = SelectObject(hdc, brush);
        Ellipse(hdc, 250, -160, 510, 120);
        SelectObject(hdc, old);
        DeleteObject(brush);
    }
}

fn draw_round_rect(hdc: HDC, rect: RECT, radius: i32, border: COLORREF, fill: COLORREF) {
    unsafe {
        let brush = CreateSolidBrush(fill);
        let pen = CreatePen(PS_SOLID, 1, border);
        let old_brush = SelectObject(hdc, brush);
        let old_pen = SelectObject(hdc, pen);
        RoundRect(hdc, rect.left, rect.top, rect.right, rect.bottom, radius * 2, radius * 2);
        SelectObject(hdc, old_brush);
        SelectObject(hdc, old_pen);
        DeleteObject(brush);
        DeleteObject(pen);
    }
}

fn draw_text(hdc: HDC, text: &str, left: i32, top: i32, right: i32, bottom: i32, size: i32, bold: bool, color: COLORREF, format: u32) {
    unsafe {
        let font = CreateFontW(
            -size,
            0,
            0,
            0,
            if bold { FW_BOLD as i32 } else { FW_NORMAL as i32 },
            0,
            0,
            0,
            DEFAULT_CHARSET as u32,
            OUT_DEFAULT_PRECIS as u32,
            CLIP_DEFAULT_PRECIS as u32,
            CLEARTYPE_QUALITY as u32,
            (DEFAULT_PITCH | FF_DONTCARE) as u32,
            wide("Segoe UI").as_ptr(),
        );
        let old_font = SelectObject(hdc, font);
        SetTextColor(hdc, color);
        SetBkMode(hdc, TRANSPARENT as i32);
        let mut rect = rect_from(left, top, right, bottom);
        let text = wide(text);
        DrawTextW(hdc, text.as_ptr(), -1, &mut rect, format);
        SelectObject(hdc, old_font);
        DeleteObject(font);
    }
}

fn get_url(url: &str, progress: Option<&dyn Fn(u64, Option<u64>)>) -> Result<Vec<u8>, String> {
    let parsed = ParsedUrl::parse(url)?;
    unsafe {
        let session = WinHttpOpen(wide("RoPanel Bootstrapper").as_ptr(), WINHTTP_ACCESS_TYPE_DEFAULT_PROXY, null(), null(), 0);
        if session.is_null() {
            return Err("Failed to open WinHTTP session.".to_string());
        }
        let connect = WinHttpConnect(session, wide(&parsed.host).as_ptr(), parsed.port, 0);
        if connect.is_null() {
            WinHttpCloseHandle(session);
            return Err("Failed to connect to download server.".to_string());
        }
        let request = WinHttpOpenRequest(
            connect,
            wide("GET").as_ptr(),
            wide(&parsed.path).as_ptr(),
            null(),
            null(),
            null(),
            if parsed.secure { WINHTTP_FLAG_SECURE } else { 0 },
        );
        if request.is_null() {
            WinHttpCloseHandle(connect);
            WinHttpCloseHandle(session);
            return Err("Failed to create download request.".to_string());
        }
        if WinHttpSendRequest(request, null(), 0, null_mut(), 0, 0, 0) == 0 || WinHttpReceiveResponse(request, null_mut()) == 0 {
            WinHttpCloseHandle(request);
            WinHttpCloseHandle(connect);
            WinHttpCloseHandle(session);
            return Err("Download request failed.".to_string());
        }

        let total = query_content_length(request);
        let mut bytes = Vec::new();
        let mut downloaded = 0_u64;
        loop {
            let mut available = 0_u32;
            if WinHttpQueryDataAvailable(request, &mut available) == 0 {
                break;
            }
            if available == 0 {
                break;
            }
            let start = bytes.len();
            bytes.resize(start + available as usize, 0);
            let mut read = 0_u32;
            if WinHttpReadData(request, bytes[start..].as_mut_ptr() as *mut c_void, available, &mut read) == 0 {
                break;
            }
            bytes.truncate(start + read as usize);
            downloaded += read as u64;
            if let Some(callback) = progress {
                callback(downloaded, total);
            }
        }

        WinHttpCloseHandle(request);
        WinHttpCloseHandle(connect);
        WinHttpCloseHandle(session);
        Ok(bytes)
    }
}

fn download_to_file(url: &str, path: &PathBuf, progress: Option<&dyn Fn(u64, Option<u64>)>) -> Result<(), String> {
    let bytes = get_url(url, progress)?;
    let mut file = File::create(path).map_err(|e| e.to_string())?;
    file.write_all(&bytes).map_err(|e| e.to_string())
}

fn query_content_length(request: *mut c_void) -> Option<u64> {
    unsafe {
        let mut buffer = [0_u16; 64];
        let mut size = (buffer.len() * size_of::<u16>()) as u32;
        let ok = WinHttpQueryHeaders(
            request,
            WINHTTP_QUERY_CONTENT_LENGTH,
            null(),
            buffer.as_mut_ptr() as *mut c_void,
            &mut size,
            null_mut(),
        );
        if ok == 0 {
            return None;
        }
        let chars = (size as usize / size_of::<u16>()).min(buffer.len());
        String::from_utf16_lossy(&buffer[..chars]).trim_end_matches('\0').parse().ok()
    }
}

struct ParsedUrl {
    host: String,
    path: String,
    port: u16,
    secure: bool,
}

impl ParsedUrl {
    fn parse(url: &str) -> Result<Self, String> {
        let secure = url.starts_with("https://");
        let without_scheme = url
            .strip_prefix("https://")
            .or_else(|| url.strip_prefix("http://"))
            .ok_or_else(|| "Only HTTP and HTTPS URLs are supported.".to_string())?;
        let mut parts = without_scheme.splitn(2, '/');
        let host = parts.next().unwrap_or_default().to_string();
        let path = format!("/{}", parts.next().unwrap_or_default());
        if host.is_empty() {
            return Err("Download URL is missing a host.".to_string());
        }
        Ok(Self { host, path, port: if secure { 443 } else { 80 }, secure })
    }
}

fn extract_platform_url(manifest: &str) -> Option<String> {
    let platform_pos = manifest.find("\"windows-x86_64-nsis\"").or_else(|| manifest.find("\"windows-x86_64\""))?;
    extract_json_string(&manifest[platform_pos..], "url")
}

fn extract_json_string(source: &str, key: &str) -> Option<String> {
    let key_pattern = format!("\"{key}\"");
    let key_pos = source.find(&key_pattern)?;
    let after_key = &source[key_pos + key_pattern.len()..];
    let colon_pos = after_key.find(':')?;
    let after_colon = after_key[colon_pos + 1..].trim_start();
    let after_quote = after_colon.strip_prefix('"')?;
    let end = after_quote.find('"')?;
    Some(after_quote[..end].replace("\\/", "/"))
}

fn installer_temp_path(version: &str) -> PathBuf {
    let mut path = std::env::temp_dir();
    path.push("RoPanelBootstrapper");
    let _ = std::fs::create_dir_all(&path);
    path.push(format!("RoPanel-{version}.exe"));
    path
}

fn format_bytes(value: u64) -> String {
    let units = ["B", "KB", "MB", "GB"];
    let mut size = value as f64;
    let mut unit = 0;
    while size >= 1024.0 && unit < units.len() - 1 {
        size /= 1024.0;
        unit += 1;
    }
    format!("{size:.1} {}", units[unit])
}

fn post_update(hwnd: HWND, update: UiUpdate) {
    unsafe {
        PostMessageW(hwnd, WM_BOOTSTRAP_UPDATE, Box::into_raw(Box::new(update)) as WPARAM, 0);
    }
}

fn state_mut(hwnd: HWND) -> Option<&'static mut AppState> {
    unsafe {
        let ptr = GetWindowLongPtrW(hwnd, GWLP_USERDATA) as *mut AppState;
        ptr.as_mut()
    }
}

fn center_window(hwnd: HWND) {
    unsafe {
        let screen_w = GetSystemMetrics(SM_CXSCREEN);
        let screen_h = GetSystemMetrics(SM_CYSCREEN);
        SetWindowPos(hwnd, null_mut(), (screen_w - WINDOW_WIDTH) / 2, (screen_h - WINDOW_HEIGHT) / 2, WINDOW_WIDTH, WINDOW_HEIGHT, SWP_NOZORDER);
    }
}

fn apply_window_region(hwnd: HWND) {
    unsafe {
        let region = CreateRoundRectRgn(0, 0, WINDOW_WIDTH + 1, WINDOW_HEIGHT + 1, 56, 56);
        SetWindowRgn(hwnd, region, 1);
    }
}

fn progress_rect() -> RECT {
    rect_from(152, 350, 572, 360)
}

fn primary_button_rect() -> RECT {
    rect_from(220, 432, 396, 460)
}

fn cancel_button_rect() -> RECT {
    rect_from(408, 432, 540, 460)
}

fn minimize_rect() -> RECT {
    rect_from(659, 28, 691, 60)
}

fn close_rect() -> RECT {
    rect_from(700, 28, 732, 60)
}

fn point_in_rect(x: i32, y: i32, rect: RECT) -> bool {
    x >= rect.left && x <= rect.right && y >= rect.top && y <= rect.bottom
}

fn rect_from(left: i32, top: i32, right: i32, bottom: i32) -> RECT {
    RECT { left, top, right, bottom }
}

fn rgb(r: u8, g: u8, b: u8) -> COLORREF {
    (r as u32) | ((g as u32) << 8) | ((b as u32) << 16)
}

fn wide(value: &str) -> Vec<u16> {
    value.encode_utf16().chain([0]).collect()
}

fn loword(value: u32) -> u16 {
    (value & 0xffff) as u16
}

fn hiword(value: u32) -> u16 {
    ((value >> 16) & 0xffff) as u16
}
