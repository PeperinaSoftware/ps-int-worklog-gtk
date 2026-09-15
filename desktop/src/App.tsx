import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  AppConfig,
  WorklogEntry,
  ClockifyEntry,
  GoogleEvent,
  ClockifyProject,
  ClockifyTag
} from './types';
import { DEFAULT_CONFIG, loadAppConfig, saveAppConfig } from './services/config';
import {
  fetchWeekWorklogs,
  createWorklog,
  updateWorklog,
  deleteWorklog,
  validateIssueKey,
  cleanSite
} from './services/jira';
import {
  fetchWeekEntries,
  getProjects,
  getTags,
  createEntry,
  updateEntry,
  deleteEntry,
  syncFromJira
} from './services/clockify';
import { fetchGoogleCalendarEvents } from './services/googleCalendar';
import { openExternalUrl } from './services/http';

import { Header } from './components/Header';
import { CalendarGrid } from './components/CalendarGrid';
import { WorklogModal } from './components/WorklogModal';
import { ClockifyModal } from './components/ClockifyModal';
import { BottomPanel } from './components/BottomPanel';
import { SettingsModal } from './components/SettingsModal';
import { WeeklyTotalsTooltip } from './components/WeeklyTotalsTooltip';
import { APP_VERSION } from './version';

export function App() {
  const [config, setConfig] = useState<AppConfig>(DEFAULT_CONFIG);
  const [isReady, setIsReady] = useState(false);

  // Week selection
  const getSunday = (d: Date) => {
    const c = new Date(d);
    c.setHours(0, 0, 0, 0);
    c.setDate(c.getDate() - c.getDay());
    return c;
  };

  const [weekStart, setWeekStart] = useState<Date>(getSunday(new Date()));

  // Data states
  const [jiraWorklogs, setJiraWorklogs] = useState<WorklogEntry[]>([]);
  const [clockifyEntries, setClockifyEntries] = useState<ClockifyEntry[]>([]);
  const [googleEvents, setGoogleEvents] = useState<GoogleEvent[]>([]);
  const [projects, setProjects] = useState<ClockifyProject[]>([]);
  const [tags, setTags] = useState<ClockifyTag[]>([]);

  // UI / Modal states
  const [loading, setLoading] = useState<boolean>(false);
  const [syncStatus, setSyncStatus] = useState<string>('Listo');
  const [showSettings, setShowSettings] = useState<boolean>(false);
  const [showTotalsTooltip, setShowTotalsTooltip] = useState<boolean>(false);

  // Jira Modal state
  const [isJiraModalOpen, setIsJiraModalOpen] = useState(false);
  const [editingJiraEntry, setEditingJiraEntry] = useState<WorklogEntry | null>(null);
  const [jiraModalTimes, setJiraModalTimes] = useState<{ startMs: number; endMs: number } | null>(null);
  const [detectedClockifyInfo, setDetectedClockifyInfo] = useState<{
    key: string;
    description: string;
    summary?: string;
    targetInstance?: 1 | 2;
  } | null>(null);

  // Clockify Modal state
  const [isClockifyModalOpen, setIsClockifyModalOpen] = useState(false);
  const [editingClockifyEntry, setEditingClockifyEntry] = useState<ClockifyEntry | null>(null);
  const [clockifyModalTimes, setClockifyModalTimes] = useState<{ startMs: number; endMs: number } | null>(null);

  // Load config on startup
  useEffect(() => {
    loadAppConfig().then((cfg) => {
      setConfig(cfg);
      setIsReady(true);
    });
  }, []);

  // Apply visual theme (dark, light, or system)
  useEffect(() => {
    const root = document.documentElement;
    const body = document.body;

    const applyTheme = (isDark: boolean) => {
      if (isDark) {
        root.classList.add('dark');
        root.classList.remove('light');
        body.style.backgroundColor = '#11111b';
        body.style.color = '#cdd6f4';
      } else {
        root.classList.add('light');
        root.classList.remove('dark');
        body.style.backgroundColor = '#eff1f5';
        body.style.color = '#4c4f69';
      }
    };

    if (config.theme === 'light') {
      applyTheme(false);
    } else if (config.theme === 'system') {
      const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
      applyTheme(mediaQuery.matches);
      const listener = (e: MediaQueryListEvent) => applyTheme(e.matches);
      mediaQuery.addEventListener('change', listener);
      return () => mediaQuery.removeEventListener('change', listener);
    } else {
      applyTheme(true);
    }
  }, [config.theme]);

  const handleUpdateConfig = async (partial: Partial<AppConfig>) => {
    const next = { ...config, ...partial };
    setConfig(next);
    await saveAppConfig(next);
  };

  // Sync / Refresh all data
  const syncAll = useCallback(async () => {
    if (!isReady) return;
    setLoading(true);
    setSyncStatus('Sincronizando...');

    const projectsMap: Record<string, ClockifyProject> = {};
    if (config.clockifyApiKey && config.clockifyWorkspaceId) {
      const pRes = await getProjects(config.clockifyApiKey, config.clockifyWorkspaceId);
      if (pRes.ok) {
        setProjects(pRes.projects);
        pRes.projects.forEach((p) => (projectsMap[p.id] = p));
      }
      const tRes = await getTags(config.clockifyApiKey, config.clockifyWorkspaceId);
      if (tRes.ok) setTags(tRes.tags);
    }

    const promises: Promise<any>[] = [];

    // Jira 1
    if (config.jira1Site && config.jira1Email && config.jira1Token) {
      promises.push(
        fetchWeekWorklogs(config.jira1Site, config.jira1Email, config.jira1Token, null, weekStart, 1)
      );
    } else {
      promises.push(Promise.resolve({ ok: true, worklogs: [] }));
    }

    // Jira 2
    if (config.jira2Enabled && config.jira2Site && config.jira2Email && config.jira2Token) {
      promises.push(
        fetchWeekWorklogs(config.jira2Site, config.jira2Email, config.jira2Token, null, weekStart, 2)
      );
    } else {
      promises.push(Promise.resolve({ ok: true, worklogs: [] }));
    }

    // Clockify
    if (config.clockifyApiKey && config.clockifyWorkspaceId && config.clockifyUserId) {
      promises.push(
        fetchWeekEntries(
          config.clockifyApiKey,
          config.clockifyWorkspaceId,
          config.clockifyUserId,
          weekStart,
          projectsMap
        )
      );
    } else {
      promises.push(Promise.resolve({ ok: true, entries: [] }));
    }

    // Google Calendar
    if (config.googleCalEnabled && config.googleClientId && config.googleRefreshToken) {
      promises.push(
        fetchGoogleCalendarEvents(
          config.googleCalendarIds,
          config.googleCalendarColors,
          config.googleClientId,
          config.googleClientSecret,
          config.googleRefreshToken,
          weekStart
        )
      );
    } else {
      promises.push(Promise.resolve({ ok: true, events: [] }));
    }

    try {
      const [j1Res, j2Res, cRes, gRes] = await Promise.all(promises);

      const allJira = [
        ...(j1Res.ok ? j1Res.worklogs : []),
        ...(j2Res.ok ? j2Res.worklogs : []),
      ];
      setJiraWorklogs(allJira);

      if (cRes.ok) setClockifyEntries(cRes.entries);
      if (gRes.ok) setGoogleEvents(gRes.events);

      setSyncStatus('Actualizado');
    } catch (e: any) {
      setSyncStatus(`Error: ${e.message || e}`);
    } finally {
      setLoading(false);
    }
  }, [isReady, config, weekStart]);

  useEffect(() => {
    if (isReady) {
      syncAll();
    }
  }, [isReady, weekStart, config.worklogSource, config.googleCalEnabled]);

  // Auto-sync timer
  useEffect(() => {
    if (!isReady || config.worklogAutoSyncInterval <= 0) return;
    const intervalMs = Math.max(10, config.worklogAutoSyncInterval) * 1000;
    const timer = setInterval(() => {
      syncAll();
    }, intervalMs);
    return () => clearInterval(timer);
  }, [isReady, config.worklogAutoSyncInterval, syncAll]);

  // Recent issues for Jira modal
  const recentIssues = useMemo(() => {
    const seen: Record<string, boolean> = {};
    const list: Array<{ key: string; summary: string }> = [];
    const sorted = [...jiraWorklogs].sort((a, b) => b.started - a.started);
    for (const w of sorted) {
      if (!seen[w.issueKey]) {
        seen[w.issueKey] = true;
        list.push({ key: w.issueKey, summary: w.issueSummary || '' });
        if (list.length >= 6) break;
      }
    }
    return list;
  }, [jiraWorklogs]);

  // Interactive 1-to-1 Impute Clockify → Jira
  const handleSendClockifyToJira = async (entry: ClockifyEntry) => {
    const text = `${entry.description || ''} ${entry.projectName || ''}`;
    const m = text.match(/\b([A-Za-z][A-Za-z0-9_]+-\d+)\b/);
    const detectedKey = m ? m[1].toUpperCase() : '';

    let targetInstance: 1 | 2 = 1;
    if (config.jira2Enabled && config.jira2ClockifyProjectId && entry.projectId === config.jira2ClockifyProjectId) {
      targetInstance = 2;
    }

    let summary = '';
    if (detectedKey) {
      // Validate ticket dynamically across Jira instances
      if (targetInstance === 1 && config.jira1Site) {
        const v1 = await validateIssueKey(config.jira1Site, config.jira1Email, config.jira1Token, detectedKey);
        if (v1.ok) {
          summary = v1.summary;
        } else if (config.jira2Enabled && config.jira2Site) {
          const v2 = await validateIssueKey(config.jira2Site, config.jira2Email, config.jira2Token, detectedKey);
          if (v2.ok) {
            targetInstance = 2;
            summary = v2.summary;
          }
        }
      } else if (targetInstance === 2 && config.jira2Site) {
        const v2 = await validateIssueKey(config.jira2Site, config.jira2Email, config.jira2Token, detectedKey);
        if (v2.ok) {
          summary = v2.summary;
        }
      }
    }

    setEditingJiraEntry(null);
    setJiraModalTimes({
      startMs: entry.started,
      endMs: entry.started + entry.durationSec * 1000,
    });
    setDetectedClockifyInfo({
      key: detectedKey,
      description: entry.description,
      summary,
      targetInstance,
    });
    setIsJiraModalOpen(true);
  };

  // Jira Actions
  const handleSaveJiraWorklog = async (data: {
    instance: 1 | 2;
    issueKey: string;
    issueSummary: string;
    started: Date;
    durationSec: number;
    comment: string;
    worklogId?: string;
  }) => {
    const site = data.instance === 2 ? config.jira2Site : config.jira1Site;
    const email = data.instance === 2 ? config.jira2Email : config.jira1Email;
    const token = data.instance === 2 ? config.jira2Token : config.jira1Token;

    if (data.worklogId) {
      await updateWorklog(
        site,
        email,
        token,
        data.issueKey,
        data.worklogId,
        data.started,
        data.durationSec,
        data.comment
      );
    } else {
      await createWorklog(
        site,
        email,
        token,
        data.issueKey,
        data.started,
        data.durationSec,
        data.comment
      );
    }
    await syncAll();
  };

  const handleDeleteJiraWorklog = async (instance: 1 | 2, issueKey: string, worklogId: string) => {
    const site = instance === 2 ? config.jira2Site : config.jira1Site;
    const email = instance === 2 ? config.jira2Email : config.jira1Email;
    const token = instance === 2 ? config.jira2Token : config.jira1Token;

    await deleteWorklog(site, email, token, issueKey, worklogId);
    await syncAll();
  };

  const handleDuplicateJiraWorklog = async (entry: WorklogEntry) => {
    const site = entry.instance === 2 ? config.jira2Site : config.jira1Site;
    const email = entry.instance === 2 ? config.jira2Email : config.jira1Email;
    const token = entry.instance === 2 ? config.jira2Token : config.jira1Token;

    const newStart = new Date(entry.started + entry.durationSec * 1000);
    await createWorklog(site, email, token, entry.issueKey, newStart, entry.durationSec, entry.comment || '');
    await syncAll();
  };

  // Clockify Actions
  const handleSaveClockifyEntry = async (data: {
    start: Date;
    end: Date;
    description: string;
    projectId: string;
    tagIds: string[];
    billable: boolean;
    entryId?: string;
  }) => {
    if (!config.clockifyApiKey || !config.clockifyWorkspaceId) return;

    if (data.entryId) {
      await updateEntry(
        config.clockifyApiKey,
        config.clockifyWorkspaceId,
        data.entryId,
        data.start,
        data.end,
        data.description,
        data.projectId,
        data.tagIds,
        data.billable
      );
    } else {
      await createEntry(
        config.clockifyApiKey,
        config.clockifyWorkspaceId,
        data.start,
        data.end,
        data.description,
        data.projectId,
        data.tagIds,
        data.billable
      );
    }
    // Refresh both entries and projects list so new color/names map immediately
    await syncAll();
  };

  const handleDeleteClockifyEntry = async (entryId: string) => {
    if (!config.clockifyApiKey || !config.clockifyWorkspaceId) return;
    await deleteEntry(config.clockifyApiKey, config.clockifyWorkspaceId, entryId);
    await syncAll();
  };

  const handleDuplicateClockifyEntry = async (entry: ClockifyEntry) => {
    if (!config.clockifyApiKey || !config.clockifyWorkspaceId) return;
    const newStart = new Date(entry.started + entry.durationSec * 1000);
    const newEnd = new Date(entry.started + entry.durationSec * 2000);
    await createEntry(
      config.clockifyApiKey,
      config.clockifyWorkspaceId,
      newStart,
      newEnd,
      entry.description,
      entry.projectId || '',
      entry.tagIds || [],
      entry.billable
    );
    await syncAll();
  };

  // Jira → Clockify bulk sync (per-instance mapped Clockify project, no duplicates)
  const handleSyncJiraToClockify = async () => {
    if (!config.clockifyApiKey || !config.clockifyWorkspaceId) {
      setSyncStatus('Configurá Clockify (API key + workspace) antes de sincronizar.');
      return;
    }

    const j1 = jiraWorklogs.filter((w) => w.instance === 1);
    const j2 = jiraWorklogs.filter((w) => w.instance === 2);
    const proj1 = (config.jira1ClockifyProjectId || '').trim();
    const proj2 = (config.jira2ClockifyProjectId || '').trim();
    const billable = config.clockifyBillableDefault !== false;

    if (j1.length > 0 && !proj1 && j2.length > 0 && !proj2) {
      setSyncStatus(
        'Sync cancelado: mapeá un proyecto Clockify en Ajustes → Jira 1 / Jira 2 (ID Proyecto Clockify asociado).'
      );
      return;
    }
    if (j1.length > 0 && !proj1 && j2.length === 0) {
      setSyncStatus(
        `Sync cancelado: mapeá un proyecto Clockify para ${config.jira1Name || 'Jira 1'} en Ajustes.`
      );
      return;
    }
    if (j2.length > 0 && !proj2 && j1.length === 0) {
      setSyncStatus(
        `Sync cancelado: mapeá un proyecto Clockify para ${config.jira2Name || 'Jira 2'} en Ajustes.`
      );
      return;
    }

    setLoading(true);
    setSyncStatus('Sincronizando Jira → Clockify (sin duplicar)...');

    try {
      let created = 0;
      let skipped = 0;
      let failed = 0;
      const errorBits: string[] = [];

      // Refresh Clockify entries first so dedup uses the latest data
      const projectsMap: Record<string, ClockifyProject> = {};
      projects.forEach((p) => (projectsMap[p.id] = p));
      let freshClockify = clockifyEntries;
      if (config.clockifyUserId) {
        const fresh = await fetchWeekEntries(
          config.clockifyApiKey,
          config.clockifyWorkspaceId,
          config.clockifyUserId,
          weekStart,
          projectsMap
        );
        if (fresh.ok) {
          freshClockify = fresh.entries;
          setClockifyEntries(fresh.entries);
        }
      }

      if (j1.length > 0 && proj1) {
        const r1 = await syncFromJira(
          config.clockifyApiKey,
          config.clockifyWorkspaceId,
          freshClockify,
          j1,
          proj1,
          billable
        );
        created += r1.created;
        skipped += r1.skipped;
        failed += r1.failed;
        if (r1.errors.length) errorBits.push(...r1.errors.slice(0, 2));
        // Include newly created in fresh list for jira2 pass if same project
        if (r1.created > 0) {
          const again = await fetchWeekEntries(
            config.clockifyApiKey,
            config.clockifyWorkspaceId,
            config.clockifyUserId,
            weekStart,
            projectsMap
          );
          if (again.ok) freshClockify = again.entries;
        }
      } else if (j1.length > 0 && !proj1) {
        skipped += j1.length;
        errorBits.push(`${config.jira1Name || 'Jira 1'}: sin proyecto Clockify mapeado`);
      }

      if (j2.length > 0 && proj2) {
        const r2 = await syncFromJira(
          config.clockifyApiKey,
          config.clockifyWorkspaceId,
          freshClockify,
          j2,
          proj2,
          billable
        );
        created += r2.created;
        skipped += r2.skipped;
        failed += r2.failed;
        if (r2.errors.length) errorBits.push(...r2.errors.slice(0, 2));
      } else if (j2.length > 0 && !proj2) {
        skipped += j2.length;
        errorBits.push(`${config.jira2Name || 'Jira 2'}: sin proyecto Clockify mapeado`);
      }

      const extra = errorBits.length ? ` · ${errorBits.join(' | ')}` : '';
      setSyncStatus(
        `Sync Jira→Clockify: ${created} creados, ${skipped} ya existían/omitidos, ${failed} fallaron.${extra}`
      );
      await syncAll();
    } catch (e: any) {
      setSyncStatus(`Error sync: ${e.message || e}`);
      setLoading(false);
    }
  };

  // Total hours calculation for footer
  const totalWeeklySeconds = useMemo(() => {
    let sec = 0;
    if (config.worklogSource === 'jira' || config.worklogSource === 'jira-clockify') {
      for (const w of jiraWorklogs) sec += w.durationSec;
    }
    if (config.worklogSource === 'clockify') {
      for (const c of clockifyEntries) sec += c.durationSec;
    }
    return sec;
  }, [jiraWorklogs, clockifyEntries, config.worklogSource]);

  const formatHoursMinutes = (sec: number) => {
    const h = Math.floor(sec / 3600);
    const m = Math.floor((sec % 3600) / 60);
    if (h > 0 && m > 0) return `${h}h ${m}m`;
    if (h > 0) return `${h}h`;
    return `${m}m`;
  };

  if (!isReady) {
    return (
      <div className="h-screen w-screen flex items-center justify-center bg-[#11111b] text-[#cdd6f4]">
        <div className="flex flex-col items-center gap-3">
          <div className="w-8 h-8 border-2 border-[#89b4fa] border-t-transparent rounded-full animate-spin" />
          <span className="text-xs font-semibold">Iniciando Worklog Calendar...</span>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col h-screen w-screen overflow-hidden bg-[#11111b] text-[#cdd6f4]">
      {/* Top Header */}
      <Header
        config={config}
        onUpdateConfig={handleUpdateConfig}
        weekStart={weekStart}
        onChangeWeek={(newStart) => setWeekStart(newStart)}
        onSyncNow={syncAll}
        onSyncJiraToClockify={handleSyncJiraToClockify}
        onOpenSettings={() => setShowSettings(true)}
        loading={loading}
        syncStatus={syncStatus}
      />

      {/* Main Weekly Calendar Grid */}
      <CalendarGrid
        config={config}
        weekStart={weekStart}
        jiraWorklogs={jiraWorklogs}
        clockifyEntries={clockifyEntries}
        googleEvents={googleEvents}
        onCreateJira={(startMs, endMs) => {
          setEditingJiraEntry(null);
          setJiraModalTimes({ startMs, endMs });
          setDetectedClockifyInfo(null);
          setIsJiraModalOpen(true);
        }}
        onCreateClockify={(startMs, endMs) => {
          setEditingClockifyEntry(null);
          setClockifyModalTimes({ startMs, endMs });
          setIsClockifyModalOpen(true);
        }}
        onEditJira={(entry) => {
          setEditingJiraEntry(entry);
          setJiraModalTimes(null);
          setDetectedClockifyInfo(null);
          setIsJiraModalOpen(true);
        }}
        onEditClockify={(entry) => {
          setEditingClockifyEntry(entry);
          setClockifyModalTimes(null);
          setIsClockifyModalOpen(true);
        }}
        onSendClockifyToJira={handleSendClockifyToJira}
        onDuplicateJira={handleDuplicateJiraWorklog}
        onDuplicateClockify={handleDuplicateClockifyEntry}
        onDeleteJira={(entry) => handleDeleteJiraWorklog(entry.instance, entry.issueKey, entry.id)}
        onDeleteClockify={(entry) => handleDeleteClockifyEntry(entry.id)}
        onMoveJira={(entry, newStart, newDur) => {
          handleSaveJiraWorklog({
            instance: entry.instance,
            issueKey: entry.issueKey,
            issueSummary: entry.issueSummary || '',
            started: new Date(newStart),
            durationSec: newDur,
            comment: entry.comment || '',
            worklogId: entry.id,
          });
        }}
        onMoveClockify={(entry, newStart, newDur) => {
          handleSaveClockifyEntry({
            start: new Date(newStart),
            end: new Date(newStart + newDur * 1000),
            description: entry.description,
            projectId: entry.projectId || '',
            tagIds: entry.tagIds || [],
            billable: entry.billable,
            entryId: entry.id,
          });
        }}
      />

      {/* Bottom Panel (Sprint Rings, Subtasks, Heatmap) */}
      <BottomPanel
        config={config}
        onUpdateConfig={handleUpdateConfig}
        onSelectDate={(newDate) => setWeekStart(newDate)}
      />

      {/* Footer Status Bar with Quick Links & Weekly Breakdown Tooltip */}
      <footer className="relative flex items-center justify-between px-4 py-1.5 bg-[#181825] border-t border-[#313244] text-[11px] text-[#a6adc8]">
        <div className="flex items-center gap-3 truncate">
          <span className="text-[#6c7086]">Worklog Calendar v{APP_VERSION}</span>
          <span className="text-[#313244]">|</span>

          {/* Quick External Links */}
          <div className="flex items-center gap-2">
            {config.jira1Site && (
              <button
                type="button"
                onClick={() => openExternalUrl(cleanSite(config.jira1Site))}
                className="hover:underline flex items-center gap-0.5 font-semibold"
                style={{ color: config.jira1BlockColor || '#42a5f5' }}
                title={`Abrir ${config.jira1Name || 'Jira 1'} (${cleanSite(config.jira1Site)})`}
              >
                <span>{config.jira1Name || 'Jira 1'} ↗</span>
              </button>
            )}

            {config.jira2Enabled && config.jira2Site && (
              <button
                type="button"
                onClick={() => openExternalUrl(cleanSite(config.jira2Site))}
                className="hover:underline flex items-center gap-0.5 font-semibold"
                style={{ color: config.jira2BlockColor || '#26a69a' }}
                title={`Abrir ${config.jira2Name || 'Jira 2'} (${cleanSite(config.jira2Site)})`}
              >
                <span>{config.jira2Name || 'Jira 2'} ↗</span>
              </button>
            )}

            {config.clockifyApiKey && (
              <button
                type="button"
                onClick={() => openExternalUrl('https://app.clockify.me/tracker')}
                className="hover:underline flex items-center gap-0.5 font-semibold"
                style={{ color: config.clockifyBlockColor || '#66bb6a' }}
                title="Abrir Clockify Tracker en el navegador"
              >
                <span>Clockify ↗</span>
              </button>
            )}

            {config.googleCalEnabled && (
              <button
                type="button"
                onClick={() => openExternalUrl('https://calendar.google.com')}
                className="text-[#f38ba8] hover:underline flex items-center gap-0.5 font-semibold"
                title="Abrir Google Calendar en el navegador"
              >
                <span>Google Cal ↗</span>
              </button>
            )}

            <span className="text-[#313244]">|</span>
            <button
              onClick={() => openExternalUrl('https://github.com/PeperinaSoftware/ps-int-worklog-gtk')}
              className="text-[#89b4fa] hover:underline flex items-center gap-1 cursor-pointer font-medium"
              title="Ver repositorio en GitHub"
            >
              Peperina Software ↗
            </button>
          </div>
        </div>

        {/* Weekly Total Trigger */}
        <div
          className="relative flex items-center gap-1.5 cursor-pointer hover:text-[#89b4fa] transition"
          onMouseEnter={() => setShowTotalsTooltip(true)}
          onMouseLeave={() => setShowTotalsTooltip(false)}
        >
          <span className="font-semibold">Total Semanal:</span>
          <span className="font-bold text-[#89b4fa] font-mono">
            {formatHoursMinutes(totalWeeklySeconds)}
          </span>

          {/* Floating Tooltip */}
          {showTotalsTooltip && (
            <div className="absolute right-0 bottom-full mb-2 z-50">
              <WeeklyTotalsTooltip
                config={config}
                jiraWorklogs={jiraWorklogs}
                clockifyEntries={clockifyEntries}
              />
            </div>
          )}
        </div>
      </footer>

      {/* Modals */}
      <WorklogModal
        isOpen={isJiraModalOpen}
        onClose={() => setIsJiraModalOpen(false)}
        config={config}
        initialEntry={editingJiraEntry}
        initialTimes={jiraModalTimes}
        detectedClockifyInfo={detectedClockifyInfo}
        onSave={handleSaveJiraWorklog}
        onDelete={handleDeleteJiraWorklog}
        recentIssues={recentIssues}
      />

      <ClockifyModal
        isOpen={isClockifyModalOpen}
        onClose={() => setIsClockifyModalOpen(false)}
        config={config}
        initialEntry={editingClockifyEntry}
        initialTimes={clockifyModalTimes}
        projects={projects}
        tags={tags}
        onSave={handleSaveClockifyEntry}
        onDelete={handleDeleteClockifyEntry}
        onSendToJira={handleSendClockifyToJira}
      />

      <SettingsModal
        isOpen={showSettings}
        onClose={() => setShowSettings(false)}
        config={config}
        projects={projects}
        onSave={async (newCfg) => {
          setConfig(newCfg);
          await saveAppConfig(newCfg);
          await syncAll();
        }}
      />
    </div>
  );
}
export default App;
