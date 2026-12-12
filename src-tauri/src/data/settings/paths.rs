fn get_runtime_data_dir() -> PathBuf {
    let modern = std::env::var_os("LOCALAPPDATA").map(|local| PathBuf::from(local).join("RoPanel"));
    if let Some(modern) = modern {
        if !modern.exists() {
            let _ = std::fs::create_dir_all(&modern);
        }
        return modern;
    }

    std::env::current_exe()
        .ok()
        .and_then(|p| p.parent().map(|p| p.to_path_buf()))
        .unwrap_or_else(|| std::env::current_dir().unwrap_or_default())
}

pub fn get_settings_path() -> PathBuf {
    let modern = get_runtime_data_dir().join("RAMSettings.ini");
    if !modern.exists() {
        let legacy = std::env::current_exe()
            .ok()
            .and_then(|p| p.parent().map(|p| p.join("RAMSettings.ini")));
        if let Some(legacy) = legacy {
            if legacy.exists() {
                let _ = std::fs::copy(legacy, &modern);
            }
        }
    }
    modern
}

pub fn get_theme_path() -> PathBuf {
    let modern = get_runtime_data_dir().join("RAMTheme.ini");
    if !modern.exists() {
        let legacy = std::env::current_exe()
            .ok()
            .and_then(|p| p.parent().map(|p| p.join("RAMTheme.ini")));
        if let Some(legacy) = legacy {
            if legacy.exists() {
                let _ = std::fs::copy(legacy, &modern);
            }
        }
    }
    modern
}

pub fn get_theme_presets_path() -> PathBuf {
    let modern = get_runtime_data_dir().join("RAMThemePresets.json");
    if !modern.exists() {
        let legacy = std::env::current_exe()
            .ok()
            .and_then(|p| p.parent().map(|p| p.join("RAMThemePresets.json")));
        if let Some(legacy) = legacy {
            if legacy.exists() {
                let _ = std::fs::copy(legacy, &modern);
            }
        }
    }
    modern
}

pub fn get_theme_fonts_dir() -> PathBuf {
    let modern = get_runtime_data_dir().join("RAMThemeFonts");
    if !modern.exists() {
        let _ = std::fs::create_dir_all(&modern);
        let legacy = std::env::current_exe()
            .ok()
            .and_then(|p| p.parent().map(|p| p.join("RAMThemeFonts")));
        if let Some(legacy) = legacy {
            if legacy.exists() {
                if let Ok(entries) = std::fs::read_dir(legacy) {
                    for entry in entries.flatten() {
                        let src = entry.path();
                        if let Some(name) = src.file_name() {
                            let dest = modern.join(name);
                            if !dest.exists() {
                                let _ = std::fs::copy(src, dest);
                            }
                        }
                    }
                }
            }
        }
    }
    modern
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ThemeFontAssetImportResult {
    pub file: String,
    pub suggested_family: String,
}

fn sanitize_font_family_from_path(path: &Path) -> String {
    let stem = path
        .file_stem()
        .and_then(|s| s.to_str())
        .unwrap_or("Custom Font")
        .trim();
    if stem.is_empty() {
        return "Custom Font".to_string();
    }
    stem.to_string()
}

fn is_allowed_font_ext(ext: &str) -> bool {
    matches!(ext, "ttf" | "otf" | "woff" | "woff2")
}

fn to_hex(bytes: &[u8]) -> String {
    const HEX: &[u8; 16] = b"0123456789abcdef";
    let mut out = String::with_capacity(bytes.len() * 2);
    for b in bytes {
        out.push(HEX[(b >> 4) as usize] as char);
        out.push(HEX[(b & 0x0f) as usize] as char);
    }
    out
}

