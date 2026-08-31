export interface AppConfig {
  jira1Name: string;
  jira1Site: string;
  jira1Email: string;
  jira1Token: string;
  jira1BlockColor: string;
  jira1ClockifyProjectId: string;

  jira2Enabled: boolean;
  jira2Name: string;
  jira2Site: string;
  jira2Email: string;
  jira2Token: string;
  jira2BlockColor: string;
  jira2ClockifyProjectId: string;

  clockifyApiKey: string;
  clockifyWorkspaceId: string;
  clockifyUserId: string;
  clockifyDefaultProjectId: string;
  clockifyBillableDefault: boolean;
  clockifyBlockColor: string;

  googleCalEnabled: boolean;
  googleClientId: string;
  googleClientSecret: string;
  googleRefreshToken: string;
  googleCalendarIds: string;
  googleCalendarColors: string;

  worklogViewMode: '9h' | '24h';
  worklogSource: 'jira' | 'clockify' | 'jira-clockify';
  worklogAutoSyncInterval: number;
  worklogDailyTargetHours: number;
  worklogPickerPreset: 'my-open' | 'my-all' | 'all-open' | 'all-recent' | 'custom';
  worklogIssueJql: string;
  worklogSubtaskJql: string;
  jira2SubtaskJql: string;
  worklogShowSprintGauges: boolean;
  worklogShowSubtaskTable: boolean;
  worklogBottomView: 'rings' | 'subtasks' | 'heatmap';
  worklogBottomJiraInstance: 1 | 2;
  worklogShowIssueSummary: boolean;
  theme: 'dark' | 'light' | 'system';
}

export interface WorklogEntry {
  id: string;
  issueKey: string;
  issueSummary?: string;
  started: number; // timestamp ms
  durationSec: number;
  comment?: string;
  instance: 1 | 2;
}

export interface ClockifyEntry {
  id: string;
  description: string;
  projectName?: string;
  projectId?: string;
  tagIds?: string[];
  billable: boolean;
  started: number; // timestamp ms
  durationSec: number;
  projectColor?: string;
}

export interface GoogleEvent {
  id: string;
  summary: string;
  startMs: number;
  endMs: number;
  color: string;
}

export interface JiraIssue {
  key: string;
  summary: string;
  issuetype: string;
  status: string;
  remainingSec: number;
  originalEstimateSec?: number;
  spentSec?: number;
  parentKey?: string;
  parentSummary?: string;
}

export interface SprintInfo {
  id: number;
  name: string;
  startDate: string;
  endDate: string;
  availableSec: number;
  consumedSec: number;
  breakdown: Array<{ key: string; summary: string; remainingSec: number }>;
}

export interface ClockifyProject {
  id: string;
  name: string;
  color: string;
}

export interface ClockifyTag {
  id: string;
  name: string;
}
