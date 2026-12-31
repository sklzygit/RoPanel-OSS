pub async fn join_group(security_token: &str, group_id: i64) -> Result<(), String> {
    let csrf = crate::api::auth::get_csrf_token(security_token).await?;
    let client = reqwest::Client::new();

    let response = client
        .post(format!("https://groups.roblox.com/v1/groups/{}/users", group_id))
        .header(COOKIE, cookie_header(security_token))
        .header("X-CSRF-TOKEN", &csrf)
        .header("Content-Type", "application/json")
        .body("{}")
        .send()
        .await
        .map_err(|e| format!("Request failed: {}", e))?;

    if response.status().is_success() {
        Ok(())
    } else {
        let body = response.text().await.unwrap_or_default();
        Err(format!("Failed to join group: {}", body))
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct UserPresence {
    #[serde(rename = "userPresenceType")]
    pub user_presence_type: i32,
    #[serde(rename = "lastLocation", default)]
    pub last_location: Option<String>,
    #[serde(rename = "placeId")]
    pub place_id: Option<i64>,
    #[serde(rename = "rootPlaceId")]
    pub root_place_id: Option<i64>,
    #[serde(rename = "gameId")]
    pub game_id: Option<String>,
    #[serde(rename = "universeId")]
    pub universe_id: Option<i64>,
    #[serde(rename = "userId")]
    pub user_id: i64,
    #[serde(rename = "lastOnline", default)]
    pub last_online: Option<String>,
}

pub async fn get_presence(user_ids: &[i64]) -> Result<Vec<UserPresence>, String> {
    request_presence(user_ids, None).await
}

async fn request_presence(user_ids: &[i64], token: Option<&str>) -> Result<Vec<UserPresence>, String> {
    let client = no_redirect_client();
    let mut request = client.post("https://presence.roblox.com/v1/presence/users");
    if let Some(token) = token {
        request = request.header(COOKIE, cookie_header(token));
    }
    let response = request
        .timeout(Duration::from_secs(15))
        .json(&serde_json::json!({ "userIds": user_ids }))
        .send()
        .await
        .map_err(|e| format!("Request failed: {}", e))?;

    if !response.status().is_success() {
        return Err(format!("Failed to get presence (status {})", response.status().as_u16()));
    }

    let body: serde_json::Value = response.json().await.map_err(|e| format!("Failed to parse: {}", e))?;

    Ok(body["userPresences"]
        .as_array()
        .map(|arr| arr.iter().filter_map(|v| serde_json::from_value(v.clone()).ok()).collect())
        .unwrap_or_default())
}

#[derive(Deserialize)]
struct FriendId {
    id: i64,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct FriendPage {
    #[serde(alias = "PageItems", alias = "pageItems")]
    data: Vec<FriendId>,
    #[serde(alias = "NextPageCursor", alias = "NextCursor", alias = "nextCursor")]
    next_page_cursor: Option<String>,
}

pub async fn list_friends(token: &str, user_id: i64) -> Result<Vec<UserLookupResult>, String> {
    let client = no_redirect_client();
    let url = format!("https://friends.roblox.com/v1/users/{user_id}/friends/find");
    let mut cursor = String::new();
    let mut ids = Vec::new();
    let mut seen = std::collections::HashSet::new();
    loop {
        let mut request = client.get(&url)
            .timeout(Duration::from_secs(15))
            .header(COOKIE, cookie_header(token))
            .query(&[("limit", "50")]);
        if !cursor.is_empty() {
            request = request.query(&[("cursor", &cursor)]);
        }
        let response = request.send().await.map_err(|_| "Could not reach Roblox")?;
        if !response.status().is_success() {
            return Err(format!("Friends request failed (status {})", response.status().as_u16()));
        }
        let page: FriendPage = response.json().await.map_err(|_| "Invalid friends response")?;
        ids.extend(page.data.into_iter().map(|friend| friend.id));
        cursor = page.next_page_cursor.unwrap_or_default();
        if cursor.is_empty() { break; }
        if !seen.insert(cursor.clone()) || seen.len() > 40 {
            return Err("Incomplete friends list".into());
        }
    }
    ids.sort_unstable();
    ids.dedup();
    let users = lookup_user_names(&ids).await?;
    if !ids.is_empty() && users.is_empty() {
        return Err("Could not load friend names".into());
    }
    Ok(users)
}

pub async fn friend_presence(token: &str, ids: &[i64]) -> Result<Vec<UserPresence>, String> {
    let mut rows = Vec::new();
    for chunk in ids.chunks(50) {
        rows.extend(request_presence(chunk, Some(token)).await?);
    }
    Ok(rows)
}

#[cfg(test)]
mod friends_tests {
    use super::*;

    #[test]
    fn parses_friends_cursor_and_id() {
        let page: FriendPage = serde_json::from_str(
            r#"{"PageItems":[{"id":123}],"NextCursor":"more","HasMore":true}"#
        ).unwrap();
        assert_eq!(page.next_page_cursor.as_deref(), Some("more"));
        assert_eq!(page.data[0].id, 123);
    }

    #[test]
    fn handles_hidden_activity() {
        let row: UserPresence = serde_json::from_str(
            r#"{"userPresenceType":2,"userId":123,"lastLocation":null,"lastOnline":null}"#
        ).unwrap();
        assert_eq!(row.place_id, None);
    }
}
