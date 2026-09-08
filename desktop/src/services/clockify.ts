import { request } from './http';
import { ClockifyEntry, ClockifyProject, ClockifyTag, WorklogEntry } from '../types';

const BASE_URL = 'https://api.clockify.me/api/v1';

function authHeader(apiKey: string): Record<string, string> {
  return {
    'X-Api-Key': apiKey.trim(),
    'Content-Type': 'application/json',
    Accept: 'application/json',
  };
}

export async function getUser(apiKey: string): Promise<{ ok: boolean; userId?: string; defaultWorkspace?: string; error?: string }> {
  if (!apiKey) return { ok: false, error: 'No API key' };
  const res = await request(`${BASE_URL}/user`, {
    headers: authHeader(apiKey),
  });

  if (res.ok && res.json) {
    return {
      ok: true,
      userId: res.json.id,
      defaultWorkspace: res.json.defaultWorkspace || (res.json.activeWorkspace ? res.json.activeWorkspace : ''),
    };
  }
  return { ok: false, error: res.text || 'HTTP ' + res.status };
}

export async function getProjects(apiKey: string, workspaceId: string): Promise<{ ok: boolean; projects: ClockifyProject[] }> {
  if (!apiKey || !workspaceId) return { ok: true, projects: [] };
  const res = await request(`${BASE_URL}/workspaces/${workspaceId}/projects?archived=false&page-size=500`, {
    headers: authHeader(apiKey),
  });

  if (res.ok && Array.isArray(res.json)) {
    return {
      ok: true,
      projects: res.json.map((p: any) => ({
        id: p.id,
        name: p.name || '',
        color: p.color || '#66bb6a',
      })),
    };
  }
  return { ok: false, projects: [] };
}

export async function getTags(apiKey: string, workspaceId: string): Promise<{ ok: boolean; tags: ClockifyTag[] }> {
  if (!apiKey || !workspaceId) return { ok: true, tags: [] };
  const res = await request(`${BASE_URL}/workspaces/${workspaceId}/tags?archived=false&page-size=500`, {
    headers: authHeader(apiKey),
  });

  if (res.ok && Array.isArray(res.json)) {
    return {
      ok: true,
      tags: res.json.map((t: any) => ({
        id: t.id,
        name: t.name || '',
      })),
    };
  }
  return { ok: false, tags: [] };
}

export async function fetchWeekEntries(
  apiKey: string,
  workspaceId: string,
  userId: string,
  weekStart: Date,
  projectsMap: Record<string, ClockifyProject> = {}
): Promise<{ ok: boolean; entries: ClockifyEntry[]; error?: string }> {
  if (!apiKey || !workspaceId || !userId) return { ok: true, entries: [] };

  const startMs = new Date(weekStart).setHours(0, 0, 0, 0);
  const endMs = startMs + 7 * 24 * 60 * 60 * 1000;
  const startIso = new Date(startMs).toISOString();
  const endIso = new Date(endMs).toISOString();

  const url = `${BASE_URL}/workspaces/${workspaceId}/user/${userId}/time-entries?start=${encodeURIComponent(startIso)}&end=${encodeURIComponent(endIso)}&page-size=500`;
  const res = await request(url, { headers: authHeader(apiKey) });

  if (!res.ok) {
    return { ok: false, entries: [], error: `HTTP ${res.status}: ${res.text}` };
  }

  const raw = Array.isArray(res.json) ? res.json : [];
  const entries: ClockifyEntry[] = [];

  for (const item of raw) {
    const timeInterval = item.timeInterval || {};
    const sIso = timeInterval.start;
    const eIso = timeInterval.end;
    if (!sIso) continue;

    const sMs = new Date(sIso).getTime();
    const eMs = eIso ? new Date(eIso).getTime() : Date.now();
    const durSec = Math.max(60, Math.round((eMs - sMs) / 1000));

    const pId = item.projectId || '';
    const proj = projectsMap[pId];

    entries.push({
      id: item.id || '',
      description: item.description || '',
      projectName: proj ? proj.name : undefined,
      projectId: pId,
      tagIds: item.tagIds || [],
      billable: item.billable === true,
      started: sMs,
      durationSec: durSec,
      projectColor: proj ? proj.color : undefined,
    });
  }

  return { ok: true, entries };
}

/**
 * Extract a Jira issue key from free text.
 * Matches: PS-221, [PS-221], [PS-221]:, PS-221:, "[PS-221]: summary", etc.
 */
export function extractIssueKey(text: string): string | null {
  if (!text) return null;
  const m = text.trim().match(/\[?\s*([A-Za-z][A-Za-z0-9_]+-\d+)\s*\]?/);
  return m ? m[1].toUpperCase() : null;
}

function rangesOverlap(aStart: number, aEnd: number, bStart: number, bEnd: number): boolean {
  // Half-open: touching edges (aEnd === bStart) do NOT count as overlap
  return aStart < bEnd && bStart < aEnd;
}

/**
 * Sync Jira worklogs → Clockify for ONE mapped project.
 *
 * Dedup (anti-duplicado fuerte):
 * - Detecta el mismo ticket aunque Clockify lo tenga como `[PS-221]:` (plugin)
 *   y nosotros lo creemos como `PS-221:` o `[PS-221]: summary`.
 * - Compara contra TODAS las entradas de la semana (cualquier proyecto),
 *   para no volver a crear si el plugin de Clockify en Jira ya lo cargó.
 * - Solo omite si hay solapamiento real de horario.
 */
export async function syncFromJira(
  apiKey: string,
  workspaceId: string,
  existingEntries: ClockifyEntry[],
  jiraWorklogs: WorklogEntry[],
  targetProjectId: string,
  billable: boolean = true
): Promise<{ created: number; skipped: number; failed: number; errors: string[] }> {
  let created = 0;
  let skipped = 0;
  let failed = 0;
  const errors: string[] = [];

  if (!jiraWorklogs.length) {
    return { created: 0, skipped: 0, failed: 0, errors: [] };
  }

  const targetProject = (targetProjectId || '').trim();
  // Working copy so same-batch creates also block later duplicates
  const known = [...existingEntries];

  for (const wl of jiraWorklogs) {
    const issueKey = (wl.issueKey || '').trim().toUpperCase();
    if (!issueKey) {
      skipped++;
      continue;
    }

    // Prefer plugin-compatible format: [PS-221]: Summary
    const targetDesc = wl.issueSummary
      ? `[${issueKey}]: ${wl.issueSummary}`
      : `[${issueKey}]`;

    const jStart = wl.started;
    const jEnd = wl.started + Math.max(60, wl.durationSec) * 1000;

    const exists = known.some((e) => {
      const eKey = extractIssueKey(e.description || '');
      if (!eKey || eKey !== issueKey) return false;
      const cStart = e.started;
      const cEnd = e.started + Math.max(60, e.durationSec) * 1000;
      return rangesOverlap(jStart, jEnd, cStart, cEnd);
    });

    if (exists) {
      skipped++;
      continue;
    }

    const res = await createEntry(
      apiKey,
      workspaceId,
      new Date(jStart),
      new Date(jEnd),
      targetDesc,
      targetProject,
      [],
      billable
    );

    if (res.ok) {
      created++;
      known.push({
        id: `pending-${created}`,
        description: targetDesc,
        projectId: targetProject,
        tagIds: [],
        billable,
        started: jStart,
        durationSec: Math.max(60, wl.durationSec),
      });
    } else {
      failed++;
      errors.push(`${issueKey}: ${res.error || 'create failed'}`);
    }
  }

  return { created, skipped, failed, errors };
}

export async function createEntry(
  apiKey: string,
  workspaceId: string,
  start: Date,
  end: Date,
  description: string,
  projectId: string,
  tagIds: string[] = [],
  billable: boolean = true
): Promise<{ ok: boolean; error?: string }> {
  const url = `${BASE_URL}/workspaces/${workspaceId}/time-entries`;
  const body: any = {
    start: start.toISOString(),
    end: end.toISOString(),
    description: description.trim(),
    billable,
  };
  if (projectId) body.projectId = projectId;
  if (tagIds.length > 0) body.tagIds = tagIds;

  const res = await request(url, {
    method: 'POST',
    headers: authHeader(apiKey),
    body: JSON.stringify(body),
  });

  if (res.ok) return { ok: true };
  return { ok: false, error: res.text };
}

export async function updateEntry(
  apiKey: string,
  workspaceId: string,
  entryId: string,
  start: Date,
  end: Date,
  description: string,
  projectId: string,
  tagIds: string[] = [],
  billable: boolean = true
): Promise<{ ok: boolean; error?: string }> {
  const url = `${BASE_URL}/workspaces/${workspaceId}/time-entries/${entryId}`;
  const body: any = {
    start: start.toISOString(),
    end: end.toISOString(),
    description: description.trim(),
    billable,
  };
  if (projectId) body.projectId = projectId;
  if (tagIds) body.tagIds = tagIds;

  const res = await request(url, {
    method: 'PUT',
    headers: authHeader(apiKey),
    body: JSON.stringify(body),
  });

  if (res.ok) return { ok: true };
  return { ok: false, error: res.text };
}

export async function deleteEntry(
  apiKey: string,
  workspaceId: string,
  entryId: string
): Promise<{ ok: boolean; error?: string }> {
  const url = `${BASE_URL}/workspaces/${workspaceId}/time-entries/${entryId}`;
  const res = await request(url, {
    method: 'DELETE',
    headers: authHeader(apiKey),
  });

  if (res.ok) return { ok: true };
  return { ok: false, error: res.text };
}

export async function fetchClockifyMonthTotals(
  apiKey: string,
  workspaceId: string,
  userId: string,
  year: number,
  monthIndex: number
): Promise<{ ok: boolean; totals: Record<number, number> }> {
  if (!apiKey || !workspaceId || !userId) return { ok: true, totals: {} };

  const startD = new Date(year, monthIndex, 1, 0, 0, 0, 0);
  const endD = new Date(year, monthIndex + 1, 1, 0, 0, 0, 0);
  const totals: Record<number, number> = {};

  const url = `${BASE_URL}/workspaces/${workspaceId}/user/${userId}/time-entries?start=${encodeURIComponent(
    startD.toISOString()
  )}&end=${encodeURIComponent(endD.toISOString())}&page-size=500`;

  const res = await request(url, { headers: authHeader(apiKey) });
  if (!res.ok || !Array.isArray(res.json)) return { ok: false, totals: {} };

  for (const item of res.json) {
    const ti = item.timeInterval || {};
    if (!ti.start || !ti.end) continue;
    const s = new Date(ti.start).getTime();
    const en = new Date(ti.end).getTime();
    if (isNaN(s) || isNaN(en) || en <= s) continue;
    const d = new Date(s);
    if (d.getFullYear() === year && d.getMonth() === monthIndex) {
      const day = d.getDate();
      totals[day] = (totals[day] || 0) + Math.round((en - s) / 1000);
    }
  }

  return { ok: true, totals };
}
