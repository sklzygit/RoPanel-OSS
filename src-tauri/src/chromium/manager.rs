use std::collections::HashMap;
use std::path::PathBuf;
use std::process::Child;
use std::sync::{Arc, Mutex};

use tauri::AppHandle;
use tokio::sync::{OwnedSemaphorePermit, Semaphore};

use super::download;

pub const LOGIN_KEY: i64 = i64::MIN;

pub struct ChromiumManager {
    children: Mutex<HashMap<i64, Child>>,
    login_cookie: Mutex<Option<String>>,
    // Browser commands are asynchronous and can be invoked more than once before
    // a newly-created child has been registered. Gates are keyed by profile so a
    // profile is never opened twice, while different account browsers can still
    // launch concurrently.
    launch_gates: Mutex<HashMap<i64, Arc<Semaphore>>>,
}

impl Default for ChromiumManager {
    fn default() -> Self {
        Self {
            children: Mutex::new(HashMap::new()),
            login_cookie: Mutex::new(None),
            launch_gates: Mutex::new(HashMap::new()),
        }
    }
}

impl ChromiumManager {
    pub fn new() -> Self {
        Self::default()
    }

    fn profiles_root(app: &AppHandle) -> Result<PathBuf, String> {
        Ok(download::chromium_dir(app)?
            .parent()
            .ok_or("Could not resolve data directory")?
            .join("chromium-profiles"))
    }

    pub fn account_profile(app: &AppHandle, user_id: i64) -> Result<PathBuf, String> {
        Ok(Self::profiles_root(app)?.join(user_id.to_string()))
    }

    pub fn login_profile(app: &AppHandle) -> Result<PathBuf, String> {
        Ok(Self::profiles_root(app)?.join("_login"))
    }

    pub fn is_alive(&self, user_id: i64) -> bool {
        let mut children = self.children.lock().unwrap();
        let alive = children
            .get_mut(&user_id)
            .map(|child| matches!(child.try_wait(), Ok(None)))
            .unwrap_or(false);
        if !alive {
            children.remove(&user_id);
        }
        alive
    }

    pub async fn acquire_launch_permit(&self, user_id: i64) -> OwnedSemaphorePermit {
        let gate = self
            .launch_gates
            .lock()
            .unwrap()
            .entry(user_id)
            .or_insert_with(|| Arc::new(Semaphore::new(1)))
            .clone();
        gate
            .acquire_owned()
            .await
            .expect("browser launch gate was unexpectedly closed")
    }

    pub fn track(&self, user_id: i64, child: Child) {
        let mut children = self.children.lock().unwrap();
        if let Some(mut old) = children.insert(user_id, child) {
            let _ = old.kill();
            let _ = old.wait();
        }
    }

    pub fn kill(&self, user_id: i64) {
        let child = self.children.lock().unwrap().remove(&user_id);
        if let Some(mut child) = child {
            let _ = child.kill();
            let _ = child.wait();
        }
    }

    pub fn close_login_session(&self) {
        self.kill(LOGIN_KEY);
        *self.login_cookie.lock().unwrap() = None;
    }

    pub fn close_all_sessions(&self) {
        let user_ids: Vec<i64> = self.children.lock().unwrap().keys().copied().collect();
        for user_id in user_ids {
            self.kill(user_id);
        }
        *self.login_cookie.lock().unwrap() = None;
    }

    pub fn set_login_cookie(&self, cookie: Option<String>) {
        *self.login_cookie.lock().unwrap() = cookie;
    }

    pub fn login_cookie(&self) -> Option<String> {
        self.login_cookie.lock().unwrap().clone()
    }
}
