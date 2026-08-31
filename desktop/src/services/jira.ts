import { request } from './http';
import { WorklogEntry, JiraIssue, SprintInfo } from '../types';

function authHeader(email: string, token: string): Record<string, string> {
  const cleanEmail = email.trim();
  const cleanToken = token.trim();
  const encoded = btoa(`${cleanEmail}:${cleanToken}`);
  return {
    Authorization: `Basic ${encoded}`,
    Accept: 'application/json',
    'Content-Type': 'application/json',
  };
}

export function cleanSite(site: string): string {
  let s = (site || '').trim();
  while (s.endsWith('/')) s = s.slice(0, -1);
  if (s && !s.startsWith('http://') && !s.startsWith('https://')) {
    s = 'https://' + s;
  }
  return s;
}

export function getJiraIssueUrl(site: string, issueKey: string): string {
  if (!site || !issueKey) return '';
  const s = cleanSite(site);
  return `${s}/browse/${encodeURIComponent(issueKey.trim())}`;
}

function formatJqlDate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function formatJiraStarted(d: Date): string {
  const y = d.getFullYear();
  const mo = String(d.getMonth() + 1).padStart(2, '0');
  const da = String(d.getDate()).padStart(2, '0');
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  const ss = String(d.getSeconds()).padStart(2, '0');
  const off = -d.getTimezoneOffset();
  const sign = off >= 0 ? '+' : '-';
  const ao = Math.abs(off);
  const oh = String(Math.floor(ao / 60)).padStart(2, '0');
  const om = String(ao % 60).padStart(2, '0');
  return `${y}-${mo}-${da}T${hh}:${mm}:${ss}.000${sign}${oh}${om}`;
}

function commentAdf(text: string) {
  return {
    type: 'doc',
    version: 1,
    content: [
      {
        type: 'paragraph',
        content: [{ type: 'text', text }],
      },
    ],
  };
}

function parseAdfText(doc: any): string {
  if (!doc) return '';
  if (typeof doc === 'string') return doc;
  const out: string[] = [];
  function walk(node: any) {
    if (!node) return;
    if (node.type === 'text' && node.text) out.push(node.text);
    if (Array.isArray(node.content)) {
      for (const child of node.content) walk(child);
      if (node.type === 'paragraph') out.push('\n');
    }
  }
  walk(doc);
  return out.join('').trim();
}

export async function getMyself(site: string, email: string, token: string): Promise<string | null> {
  const s = cleanSite(site);
  if (!s || !email || !token) return null;
  const res = await request(`${s}/rest/api/3/myself`, {
    headers: authHeader(email, token),
  });
  if (res.ok && res.json && res.json.accountId) {
    return res.json.accountId;
  }
  return null;
}

export async function testJiraConnection(
  site: string,
  email: string,
  token: string
): Promise<{ ok: boolean; accountId?: string; displayName?: string; error?: string }> {
  const s = cleanSite(site);
  if (!s || !email || !token) {
    return { ok: false, error: 'Completá URL, Email y Token antes de probar.' };
  }
  const res = await request(`${s}/rest/api/3/myself`, {
    headers: authHeader(email, token),
  });
  if (res.ok && res.json && res.json.accountId) {
    return {
      ok: true,
      accountId: res.json.accountId,
      displayName: res.json.displayName || res.json.emailAddress || 'Usuario Jira',
    };
  }
  const errDetail = res.status ? `HTTP ${res.status}: ${res.text || 'Credenciales inválidas o no autorizado'}` : res.text;
  return {
    ok: false,
    error: errDetail || 'Error de conexión',
  };
}

export async function fetchWeekWorklogs(
  site: string,
  email: string,
  token: string,
  accountId: string | null,
  weekStart: Date,
  instance: 1 | 2
): Promise<{ ok: boolean; worklogs: WorklogEntry[]; error?: string }> {
  const s = cleanSite(site);
  if (!s || !email || !token) return { ok: true, worklogs: [] };

  let myAccountId = accountId;
  if (!myAccountId) {
    myAccountId = await getMyself(site, email, token);
  }

  const startMs = new Date(weekStart).setHours(0, 0, 0, 0);
  const endMs = startMs + 7 * 24 * 60 * 60 * 1000;
  const startJql = formatJqlDate(new Date(startMs));
  const endJql = formatJqlDate(new Date(endMs - 1));

  const jql = `worklogAuthor = currentUser() AND worklogDate >= "${startJql}" AND worklogDate <= "${endJql}"`;
  const url = `${s}/rest/api/3/search/jql?jql=${encodeURIComponent(jql)}&maxResults=200&fields=summary,worklog`;

  const res = await request(url, { headers: authHeader(email, token) });
  if (!res.ok) {
    return { ok: false, worklogs: [], error: `HTTP ${res.status}: ${res.text}` };
  }

  const issues = (res.json && res.json.issues) || [];
  const entries: WorklogEntry[] = [];

  for (const issue of issues) {
    const f = issue.fields || {};
    const summary = f.summary || '';
    const wls = (f.worklog && f.worklog.worklogs) || [];

    for (const w of wls) {
      const startedMs = new Date(w.started).getTime();
      if (isNaN(startedMs) || startedMs < startMs || startedMs >= endMs) continue;

      if (myAccountId && w.author && w.author.accountId && w.author.accountId !== myAccountId) {
        continue;
      }

      entries.push({
        id: String(w.id || ''),
        issueKey: issue.key || '',
        issueSummary: summary,
        started: startedMs,
        durationSec: w.timeSpentSeconds || 0,
        comment: parseAdfText(w.comment),
        instance,
      });
    }
  }

  return { ok: true, worklogs: entries };
}

export async function fetchAssignableIssues(
  site: string,
  email: string,
  token: string,
  scopeOrJql: string,
  max: number = 60
): Promise<{ ok: boolean; issues: JiraIssue[]; error?: string }> {
  const s = cleanSite(site);
  if (!s || !email || !token) return { ok: true, issues: [] };

  let jql = '';
  if (scopeOrJql === 'my-all') {
    jql = 'assignee = currentUser() ORDER BY updated DESC';
  } else if (scopeOrJql === 'all-open') {
    jql = 'statusCategory != Done ORDER BY updated DESC';
  } else if (scopeOrJql === 'all-recent') {
    jql = 'updated >= -30d ORDER BY updated DESC';
  } else if (scopeOrJql === 'my-open') {
    jql = 'assignee = currentUser() AND statusCategory != Done ORDER BY updated DESC';
  } else {
    jql = scopeOrJql || 'assignee = currentUser() AND statusCategory != Done ORDER BY updated DESC';
  }

  const url = `${s}/rest/api/3/search/jql?jql=${encodeURIComponent(jql)}&maxResults=${max}&fields=summary,status,issuetype,timeoriginalestimate,timeestimate,timetracking`;
  const res = await request(url, { headers: authHeader(email, token) });

  if (!res.ok) {
    return { ok: false, issues: [], error: `HTTP ${res.status}: ${res.text}` };
  }

  const raw = (res.json && res.json.issues) || [];
  const out: JiraIssue[] = raw.map((r: any) => {
    const f = r.fields || {};
    const remaining = typeof f.timeestimate === 'number'
      ? f.timeestimate
      : (f.timetracking && typeof f.timetracking.remainingEstimateSeconds === 'number')
        ? f.timetracking.remainingEstimateSeconds
        : 0;

    return {
      key: r.key || '',
      summary: f.summary || '',
      issuetype: (f.issuetype && f.issuetype.name) || '',
      status: (f.status && f.status.name) || '',
      remainingSec: remaining,
    };
  });

  return { ok: true, issues: out };
}

export async function validateIssueKey(
  site: string,
  email: string,
  token: string,
  key: string
): Promise<{ ok: boolean; key: string; summary: string }> {
  const s = cleanSite(site);
  if (!s || !email || !token || !key) return { ok: false, key, summary: '' };

  const url = `${s}/rest/api/3/issue/${encodeURIComponent(key)}?fields=summary`;
  const res = await request(url, { headers: authHeader(email, token) });

  if (res.ok && res.json) {
    return {
      ok: true,
      key: res.json.key || key,
      summary: (res.json.fields && res.json.fields.summary) || '',
    };
  }
  return { ok: false, key, summary: '' };
}

export async function createWorklog(
  site: string,
  email: string,
  token: string,
  issueKey: string,
  started: Date,
  durationSec: number,
  comment: string
): Promise<{ ok: boolean; error?: string }> {
  const s = cleanSite(site);
  const url = `${s}/rest/api/3/issue/${encodeURIComponent(issueKey)}/worklog`;
  const body: any = {
    started: formatJiraStarted(started),
    timeSpentSeconds: Math.max(60, Math.round(durationSec)),
  };
  if (comment && comment.trim().length > 0) {
    body.comment = commentAdf(comment.trim());
  }

  const res = await request(url, {
    method: 'POST',
    headers: authHeader(email, token),
    body: JSON.stringify(body),
  });

  if (res.ok) return { ok: true };
  return { ok: false, error: res.text };
}

export async function updateWorklog(
  site: string,
  email: string,
  token: string,
  issueKey: string,
  worklogId: string,
  started: Date,
  durationSec: number,
  comment?: string
): Promise<{ ok: boolean; error?: string }> {
  const s = cleanSite(site);
  const url = `${s}/rest/api/3/issue/${encodeURIComponent(issueKey)}/worklog/${encodeURIComponent(worklogId)}`;
  const body: any = {
    started: formatJiraStarted(started),
    timeSpentSeconds: Math.max(60, Math.round(durationSec)),
  };
  if (comment !== undefined) {
    body.comment = comment.trim().length > 0 ? commentAdf(comment.trim()) : null;
  }

  const res = await request(url, {
    method: 'PUT',
    headers: authHeader(email, token),
    body: JSON.stringify(body),
  });

  if (res.ok) return { ok: true };
  return { ok: false, error: res.text };
}

export async function deleteWorklog(
  site: string,
  email: string,
  token: string,
  issueKey: string,
  worklogId: string
): Promise<{ ok: boolean; error?: string }> {
  const s = cleanSite(site);
  const url = `${s}/rest/api/3/issue/${encodeURIComponent(issueKey)}/worklog/${encodeURIComponent(worklogId)}`;

  const res = await request(url, {
    method: 'DELETE',
    headers: authHeader(email, token),
  });

  if (res.ok) return { ok: true };
  return { ok: false, error: res.text };
}

export async function fetchSubtasks(
  site: string,
  email: string,
  token: string,
  jql: string
): Promise<{ ok: boolean; subtasks: JiraIssue[]; error?: string }> {
  const s = cleanSite(site);
  if (!s || !email || !token) return { ok: true, subtasks: [] };

  const finalJql = jql || 'issuetype in subTaskIssueTypes() AND assignee = currentUser() AND statusCategory != Done ORDER BY updated DESC';
  const url = `${s}/rest/api/3/search/jql?jql=${encodeURIComponent(finalJql)}&maxResults=100&fields=summary,status,parent,timeoriginalestimate,timeestimate,timetracking`;

  const res = await request(url, { headers: authHeader(email, token) });
  if (!res.ok) return { ok: false, subtasks: [], error: res.text };

  const raw = (res.json && res.json.issues) || [];
  const out: JiraIssue[] = raw.map((r: any) => {
    const f = r.fields || {};
    const remaining = typeof f.timeestimate === 'number'
      ? f.timeestimate
      : (f.timetracking && typeof f.timetracking.remainingEstimateSeconds === 'number')
        ? f.timetracking.remainingEstimateSeconds
        : 0;

    return {
      key: r.key || '',
      summary: f.summary || '',
      issuetype: (f.issuetype && f.issuetype.name) || '',
      status: (f.status && f.status.name) || '',
      remainingSec: remaining,
      parentKey: f.parent ? f.parent.key : undefined,
      parentSummary: f.parent && f.parent.fields ? f.parent.fields.summary : undefined,
    };
  });

  return { ok: true, subtasks: out };
}

export async function fetchSprintInfo(
  site: string,
  email: string,
  token: string,
  accountId: string | null
): Promise<{ ok: boolean; sprint: SprintInfo | null }> {
  const s = cleanSite(site);
  if (!s || !email || !token) return { ok: true, sprint: null };

  let myAccountId = accountId;
  if (!myAccountId) myAccountId = await getMyself(site, email, token);

  const jql = 'issuetype in subTaskIssueTypes() AND assignee = currentUser() AND statusCategory != Done';
  const url = `${s}/rest/api/3/search/jql?jql=${encodeURIComponent(jql)}&maxResults=100&fields=summary,worklog,timeoriginalestimate,timeestimate,timetracking,customfield_10020`;

  const res = await request(url, { headers: authHeader(email, token) });
  if (!res.ok || !res.json || !res.json.issues) return { ok: false, sprint: null };

  const issues = res.json.issues;
  let activeSprint: any = null;

  for (const issue of issues) {
    const cf = (issue.fields && issue.fields.customfield_10020) || [];
    const arr = Array.isArray(cf) ? cf : [cf];
    for (const sp of arr) {
      if (sp && sp.state === 'active') {
        activeSprint = sp;
        break;
      }
    }
    if (activeSprint) break;
  }

  if (!activeSprint) return { ok: true, sprint: null };

  const sStart = new Date(activeSprint.startDate).getTime();
  const sEnd = new Date(activeSprint.endDate).getTime();
  let available = 0;
  let consumed = 0;
  const breakdown: Array<{ key: string; summary: string; remainingSec: number }> = [];

  for (const issue of issues) {
    const f = issue.fields || {};
    const cf = f.customfield_10020 || [];
    const arr = Array.isArray(cf) ? cf : [cf];
    const inSprint = arr.some((x: any) => x && x.id === activeSprint.id);
    if (!inSprint) continue;

    const rem = typeof f.timeestimate === 'number'
      ? f.timeestimate
      : (f.timetracking && typeof f.timetracking.remainingEstimateSeconds === 'number')
        ? f.timetracking.remainingEstimateSeconds
        : 0;

    available += rem;
    if (rem > 0) {
      breakdown.push({ key: issue.key, summary: f.summary || '', remainingSec: rem });
    }

    const wls = (f.worklog && f.worklog.worklogs) || [];
    for (const w of wls) {
      const wStart = new Date(w.started).getTime();
      if (wStart >= sStart && wStart <= sEnd) {
        if (!myAccountId || (w.author && w.author.accountId === myAccountId)) {
          consumed += (w.timeSpentSeconds || 0);
        }
      }
    }
  }

  breakdown.sort((a, b) => b.remainingSec - a.remainingSec);

  return {
    ok: true,
    sprint: {
      id: activeSprint.id,
      name: activeSprint.name || '',
      startDate: activeSprint.startDate,
      endDate: activeSprint.endDate,
      availableSec: available,
      consumedSec: consumed,
      breakdown,
    },
  };
}

export async function fetchMonthTotals(
  site: string,
  email: string,
  token: string,
  accountId: string | null,
  year: number,
  monthIndex: number
): Promise<{ ok: boolean; totals: Record<number, number> }> {
  const s = cleanSite(site);
  if (!s || !email || !token) return { ok: true, totals: {} };

  let myAccountId = accountId;
  if (!myAccountId) myAccountId = await getMyself(site, email, token);

  const start = new Date(year, monthIndex, 1, 0, 0, 0);
  const end = new Date(year, monthIndex + 1, 1, 0, 0, 0);

  const startJql = formatJqlDate(start);
  const endJql = formatJqlDate(new Date(end.getTime() - 1));

  const jql = `worklogAuthor = currentUser() AND worklogDate >= "${startJql}" AND worklogDate <= "${endJql}"`;
  const url = `${s}/rest/api/3/search/jql?jql=${encodeURIComponent(jql)}&maxResults=200&fields=summary,worklog`;

  const res = await request(url, { headers: authHeader(email, token) });
  if (!res.ok || !res.json) return { ok: false, totals: {} };

  const issues = res.json.issues || [];
  const totals: Record<number, number> = {};

  for (const issue of issues) {
    const wls = (issue.fields && issue.fields.worklog && issue.fields.worklog.worklogs) || [];
    for (const w of wls) {
      const sm = new Date(w.started).getTime();
      if (sm < start.getTime() || sm >= end.getTime()) continue;
      if (myAccountId && w.author && w.author.accountId !== myAccountId) continue;

      const day = new Date(sm).getDate();
      totals[day] = (totals[day] || 0) + (w.timeSpentSeconds || 0);
    }
  }

  return { ok: true, totals };
}
