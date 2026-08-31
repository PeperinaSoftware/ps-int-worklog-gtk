use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::fs;
use std::path::PathBuf;

#[derive(Debug, Serialize, Deserialize)]
pub struct HttpRequestOptions {
    pub method: String,
    pub url: String,
    pub headers: Option<HashMap<String, String>>,
    pub body: Option<String>,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct HttpResponse {
    pub status: u16,
    pub text: String,
    pub ok: bool,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct AppConfig {
    pub jira1_name: String,
    pub jira1_site: String,
    pub jira1_email: String,
    pub jira1_token: String,
    pub jira1_block_color: String,
    pub jira1_clockify_project_id: String,

    pub jira2_enabled: bool,
    pub jira2_name: String,
    pub jira2_site: String,
    pub jira2_email: String,
    pub jira2_token: String,
    pub jira2_block_color: String,
    pub jira2_clockify_project_id: String,

    pub clockify_api_key: String,
    pub clockify_workspace_id: String,
    pub clockify_user_id: String,
    pub clockify_default_project_id: String,
    pub clockify_billable_default: bool,
    pub clockify_block_color: String,

    pub google_cal_enabled: bool,
    pub google_client_id: String,
    pub google_client_secret: String,
    pub google_refresh_token: String,
    pub google_calendar_ids: String,
    pub google_calendar_colors: String,

    pub worklog_view_mode: String,        // "9h" or "24h"
    pub worklog_source: String,           // "jira", "clockify", "jira-clockify"
    pub worklog_auto_sync_interval: i32,  // 0, 30, 60, 120, 300, 900
    pub worklog_daily_target_hours: f64,  // 8.0
    pub worklog_picker_preset: String,    // "my-open", "my-all", "all-open", "all-recent", "custom"
    pub worklog_issue_jql: String,
    pub worklog_subtask_jql: String,
    pub jira2_subtask_jql: String,
    pub worklog_show_sprint_gauges: bool,
    pub worklog_show_subtask_table: bool,
    pub worklog_bottom_view: String,      // "rings", "subtasks", "heatmap"
    pub worklog_bottom_jira_instance: i32,// 1 or 2
    pub worklog_show_issue_summary: bool,
    pub theme: String,                    // "dark", "light", "system"
}

impl Default for AppConfig {
    fn default() -> Self {
        Self {
            jira1_name: "COMARB".to_string(),
            jira1_site: "".to_string(),
            jira1_email: "".to_string(),
            jira1_token: "".to_string(),
            jira1_block_color: "#42a5f5".to_string(),
            jira1_clockify_project_id: "".to_string(),

            jira2_enabled: false,
            jira2_name: "Jira 2".to_string(),
            jira2_site: "".to_string(),
            jira2_email: "".to_string(),
            jira2_token: "".to_string(),
            jira2_block_color: "#26a69a".to_string(),
            jira2_clockify_project_id: "".to_string(),

            clockify_api_key: "".to_string(),
            clockify_workspace_id: "".to_string(),
            clockify_user_id: "".to_string(),
            clockify_default_project_id: "".to_string(),
            clockify_billable_default: true,
            clockify_block_color: "#66bb6a".to_string(),

            google_cal_enabled: false,
            google_client_id: "".to_string(),
            google_client_secret: "".to_string(),
            google_refresh_token: "".to_string(),
            google_calendar_ids: "".to_string(),
            google_calendar_colors: "#e74c3c,#3498db,#2ecc71".to_string(),

            worklog_view_mode: "9h".to_string(),
            worklog_source: "jira-clockify".to_string(),
            worklog_auto_sync_interval: 60,
            worklog_daily_target_hours: 8.0,
            worklog_picker_preset: "my-open".to_string(),
            worklog_issue_jql: "assignee = currentUser() AND statusCategory != Done ORDER BY updated DESC".to_string(),
            worklog_subtask_jql: "issuetype in subTaskIssueTypes() AND assignee = currentUser() AND statusCategory != Done ORDER BY updated DESC".to_string(),
            jira2_subtask_jql: "assignee = currentUser() AND statusCategory != Done ORDER BY updated DESC".to_string(),
            worklog_show_sprint_gauges: true,
            worklog_show_subtask_table: true,
            worklog_bottom_view: "rings".to_string(),
            worklog_bottom_jira_instance: 1,
            worklog_show_issue_summary: false,
            theme: "dark".to_string(),
        }
    }
}

fn get_config_file_path() -> Option<PathBuf> {
    dirs::config_dir().map(|p| p.join("worklog-calendar").join("config.json"))
}

// Try auto-importing existing credentials from Plasma config if available
fn try_import_from_plasma() -> Option<AppConfig> {
    let home = dirs::home_dir()?;
    let plasma_file = home.join(".config").join("plasmawindowedrc");
    if !plasma_file.exists() {
        return None;
    }

    let content = fs::read_to_string(&plasma_file).ok()?;
    let mut config = AppConfig::default();
    let mut has_any = false;

    for line in content.lines() {
        let line = line.trim();
        if let Some((k, v)) = line.split_once('=') {
            let k = k.trim();
            let v = v.trim();
            match k {
                "jiraSite" => { config.jira1_site = v.to_string(); has_any = true; }
                "jiraEmail" => { config.jira1_email = v.to_string(); has_any = true; }
                "jiraToken" => { config.jira1_token = v.to_string(); has_any = true; }
                "jira1Name" => { if !v.is_empty() { config.jira1_name = v.to_string(); } }
                "jira1BlockColor" => { if !v.is_empty() { config.jira1_block_color = v.to_string(); } }
                "jira1ClockifyProjectId" => { config.jira1_clockify_project_id = v.to_string(); }

                "jira2Enabled" => { config.jira2_enabled = v == "true"; }
                "jira2Name" => { if !v.is_empty() { config.jira2_name = v.to_string(); } }
                "jira2Site" => { config.jira2_site = v.to_string(); if !v.is_empty() { config.jira2_enabled = true; } }
                "jira2Email" => { config.jira2_email = v.to_string(); }
                "jira2Token" => { config.jira2_token = v.to_string(); }
                "jira2BlockColor" => { if !v.is_empty() { config.jira2_block_color = v.to_string(); } }
                "jira2ClockifyProjectId" => { config.jira2_clockify_project_id = v.to_string(); }

                "clockifyApiKey" => { config.clockify_api_key = v.to_string(); has_any = true; }
                "clockifyWorkspaceId" => { config.clockify_workspace_id = v.to_string(); }
                "clockifyUserId" => { config.clockify_user_id = v.to_string(); }
                "clockifyBlockColor" => { if !v.is_empty() { config.clockify_block_color = v.to_string(); } }

                "googleCalEnabled" => { config.google_cal_enabled = v == "true"; }
                "googleClientId" => { config.google_client_id = v.to_string(); }
                "googleClientSecret" => { config.google_client_secret = v.to_string(); }
                "googleRefreshToken" => { config.google_refresh_token = v.to_string(); }
                "googleCalendarIds" => { config.google_calendar_ids = v.to_string(); }
                "googleCalendarColors" => { config.google_calendar_colors = v.to_string(); }

                "worklogViewMode" => { if !v.is_empty() { config.worklog_view_mode = v.to_string(); } }
                "worklogSource" => { if !v.is_empty() { config.worklog_source = v.to_string(); } }
                "worklogBottomJiraInstance" => { if let Ok(n) = v.parse::<i32>() { config.worklog_bottom_jira_instance = n; } }
                _ => {}
            }
        }
    }

    if has_any {
        Some(config)
    } else {
        None
    }
}

#[tauri::command]
fn load_config() -> Result<AppConfig, String> {
    let path = match get_config_file_path() {
        Some(p) => p,
        None => return Ok(AppConfig::default()),
    };

    if path.exists() {
        let content = fs::read_to_string(&path).map_err(|e| e.to_string())?;
        let config: AppConfig = serde_json::from_str(&content).unwrap_or_else(|_| AppConfig::default());
        Ok(config)
    } else if let Some(imported) = try_import_from_plasma() {
        let _ = save_config(imported.clone());
        Ok(imported)
    } else {
        Ok(AppConfig::default())
    }
}

#[tauri::command]
fn save_config(config: AppConfig) -> Result<(), String> {
    let path = get_config_file_path().ok_or("Cannot determine config directory")?;
    if let Some(parent) = path.parent() {
        let _ = fs::create_dir_all(parent);
    }
    let json = serde_json::to_string_pretty(&config).map_err(|e| e.to_string())?;
    fs::write(&path, json).map_err(|e| e.to_string())?;
    Ok(())
}

#[tauri::command]
async fn http_request(options: HttpRequestOptions) -> Result<HttpResponse, String> {
    let client = reqwest::Client::builder()
        .timeout(std::time::Duration::from_secs(30))
        .build()
        .map_err(|e| e.to_string())?;

    let method = match options.method.to_uppercase().as_str() {
        "POST" => reqwest::Method::POST,
        "PUT" => reqwest::Method::PUT,
        "DELETE" => reqwest::Method::DELETE,
        "PATCH" => reqwest::Method::PATCH,
        _ => reqwest::Method::GET,
    };

    let mut req = client.request(method, &options.url);

    if let Some(headers) = options.headers {
        for (k, v) in headers {
            req = req.header(&k, &v);
        }
    }

    if let Some(body) = options.body {
        req = req.body(body);
    }

    let res = req.send().await.map_err(|e| e.to_string())?;
    let status = res.status().as_u16();
    let ok = res.status().is_success();
    let text = res.text().await.map_err(|e| e.to_string())?;

    Ok(HttpResponse {
        status,
        text,
        ok,
    })
}

#[tauri::command]
fn open_external_url(url: String) -> Result<(), String> {
    #[cfg(target_os = "linux")]
    {
        std::process::Command::new("xdg-open")
            .arg(&url)
            .spawn()
            .map_err(|e| e.to_string())?;
    }
    #[cfg(target_os = "windows")]
    {
        std::process::Command::new("cmd")
            .args(["/C", "start", "", &url])
            .spawn()
            .map_err(|e| e.to_string())?;
    }
    #[cfg(target_os = "macos")]
    {
        std::process::Command::new("open")
            .arg(&url)
            .spawn()
            .map_err(|e| e.to_string())?;
    }
    Ok(())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_http::init())
        .plugin(tauri_plugin_fs::init())
        .plugin(tauri_plugin_process::init())
        .plugin(tauri_plugin_dialog::init())
        .invoke_handler(tauri::generate_handler![load_config, save_config, http_request, open_external_url])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
