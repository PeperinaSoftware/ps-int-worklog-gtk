import { AppConfig } from '../types';

let tauriCore: any = null;

async function getTauriCore() {
  if (tauriCore) return tauriCore;
  try {
    const core = await import('@tauri-apps/api/core');
    if (core && typeof core.invoke === 'function') {
      tauriCore = core;
      return tauriCore;
    }
  } catch {
    // Not running inside Tauri webview
  }
  return null;
}

const LOCAL_STORAGE_KEY = 'peperina_worklog_config_v1';

export const DEFAULT_CONFIG: AppConfig = {
  jira1Name: 'COMARB',
  jira1Site: '',
  jira1Email: '',
  jira1Token: '',
  jira1BlockColor: '#42a5f5',
  jira1ClockifyProjectId: '',

  jira2Enabled: false,
  jira2Name: 'TOYOTA',
  jira2Site: '',
  jira2Email: '',
  jira2Token: '',
  jira2BlockColor: '#78909c',
  jira2ClockifyProjectId: '',

  clockifyApiKey: '',
  clockifyWorkspaceId: '',
  clockifyUserId: '',
  clockifyDefaultProjectId: '',
  clockifyBillableDefault: true,
  clockifyBlockColor: '#66bb6a',

  googleCalEnabled: false,
  googleClientId: '',
  googleClientSecret: '',
  googleRefreshToken: '',
  googleCalendarIds: '',
  googleCalendarColors: '#e74c3c,#3498db,#2ecc71',

  worklogViewMode: '9h',
  worklogSource: 'jira-clockify',
  worklogAutoSyncInterval: 60,
  worklogDailyTargetHours: 8.0,
  worklogPickerPreset: 'my-open',
  worklogIssueJql: 'assignee = currentUser() AND statusCategory != Done ORDER BY updated DESC',
  worklogSubtaskJql: 'issuetype in subTaskIssueTypes() AND assignee = currentUser() AND statusCategory != Done ORDER BY updated DESC',
  jira2SubtaskJql: 'assignee = currentUser() AND statusCategory != Done ORDER BY updated DESC',
  worklogShowSprintGauges: true,
  worklogShowSubtaskTable: true,
  worklogBottomView: 'rings',
  worklogBottomJiraInstance: 1,
  worklogShowIssueSummary: false,
  theme: 'dark',
};

export async function loadAppConfig(): Promise<AppConfig> {
  const core = await getTauriCore();
  if (core) {
    try {
      const config = await core.invoke('load_config');
      if (config) return { ...DEFAULT_CONFIG, ...config };
    } catch (e) {
      console.warn('Failed to load config via Tauri invoke, using localStorage', e);
    }
  }

  try {
    const raw = localStorage.getItem(LOCAL_STORAGE_KEY);
    if (raw) {
      return { ...DEFAULT_CONFIG, ...JSON.parse(raw) };
    }
  } catch {
    // ignore
  }

  return DEFAULT_CONFIG;
}

export async function saveAppConfig(config: AppConfig): Promise<boolean> {
  const core = await getTauriCore();
  if (core) {
    try {
      await core.invoke('save_config', { config });
      return true;
    } catch (e) {
      console.warn('Failed to save config via Tauri invoke, writing to localStorage', e);
    }
  }

  try {
    localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(config));
    return true;
  } catch {
    return false;
  }
}
