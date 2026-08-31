import React, { useState, useEffect } from 'react';
import { AppConfig, SprintInfo, JiraIssue } from '../types';
import { fetchSprintInfo, fetchSubtasks, fetchMonthTotals, getJiraIssueUrl, cleanSite } from '../services/jira';
import { fetchClockifyMonthTotals } from '../services/clockify';
import { openExternalUrl } from '../services/http';
import { CircleGauge, ListTodo, Calendar as CalendarIcon, ChevronLeft, ChevronRight, Clock, CheckSquare, ExternalLink } from 'lucide-react';

interface BottomPanelProps {
  config: AppConfig;
  onUpdateConfig: (newConfig: Partial<AppConfig>) => void;
  onSelectDate: (date: Date) => void;
}

export const BottomPanel: React.FC<BottomPanelProps> = ({
  config,
  onUpdateConfig,
  onSelectDate,
}) => {
  const activeInstance = config.worklogBottomJiraInstance === 2 && config.jira2Enabled ? 2 : 1;
  const activeName = activeInstance === 2 ? config.jira2Name || 'Jira 2' : config.jira1Name || 'Jira 1';
  const activeColor = activeInstance === 2 ? config.jira2BlockColor || '#26a69a' : config.jira1BlockColor || '#42a5f5';

  const activeSite = activeInstance === 2 ? config.jira2Site : config.jira1Site;
  const activeEmail = activeInstance === 2 ? config.jira2Email : config.jira1Email;
  const activeToken = activeInstance === 2 ? config.jira2Token : config.jira1Token;
  const activeSubtaskJql = activeInstance === 2 ? config.jira2SubtaskJql : config.worklogSubtaskJql;

  const [sprint, setSprint] = useState<SprintInfo | null>(null);
  const [subtasks, setSubtasks] = useState<JiraIssue[]>([]);
  const [jiraMonthTotals, setJiraMonthTotals] = useState<Record<number, number>>({});
  const [clkMonthTotals, setClkMonthTotals] = useState<Record<number, number>>({});
  const [currentMonthDate, setCurrentMonthDate] = useState<Date>(new Date());
  const [loading, setLoading] = useState<boolean>(false);

  useEffect(() => {
    if (config.worklogBottomView === 'rings') {
      if (activeSite && activeEmail && activeToken) {
        setLoading(true);
        fetchSprintInfo(activeSite, activeEmail, activeToken, null).then((res) => {
          setLoading(false);
          if (res.ok) setSprint(res.sprint);
        });
      }
    } else if (config.worklogBottomView === 'subtasks') {
      if (activeSite && activeEmail && activeToken) {
        setLoading(true);
        fetchSubtasks(activeSite, activeEmail, activeToken, activeSubtaskJql).then((res) => {
          setLoading(false);
          if (res.ok) setSubtasks(res.subtasks);
        });
      }
    } else if (config.worklogBottomView === 'heatmap') {
      setLoading(true);
      const y = currentMonthDate.getFullYear();
      const m = currentMonthDate.getMonth();

      const promises: Promise<any>[] = [];

      if (activeSite && activeEmail && activeToken) {
        promises.push(fetchMonthTotals(activeSite, activeEmail, activeToken, null, y, m));
      } else {
        promises.push(Promise.resolve({ ok: true, totals: {} }));
      }

      if (config.clockifyApiKey && config.clockifyWorkspaceId && config.clockifyUserId) {
        promises.push(fetchClockifyMonthTotals(config.clockifyApiKey, config.clockifyWorkspaceId, config.clockifyUserId, y, m));
      } else {
        promises.push(Promise.resolve({ ok: true, totals: {} }));
      }

      Promise.all(promises).then(([jRes, cRes]) => {
        setLoading(false);
        if (jRes.ok) setJiraMonthTotals(jRes.totals);
        if (cRes.ok) setClkMonthTotals(cRes.totals);
      });
    }
  }, [
    activeInstance,
    config.worklogBottomView,
    activeSite,
    activeEmail,
    activeToken,
    activeSubtaskJql,
    config.clockifyApiKey,
    config.clockifyWorkspaceId,
    config.clockifyUserId,
    currentMonthDate,
  ]);

  if (!config.worklogShowSprintGauges) return null;

  // Format Helpers
  const formatHours = (sec: number) => {
    const h = Math.floor(sec / 3600);
    const m = Math.floor((sec % 3600) / 60);
    return `${h}h${m > 0 ? ` ${m}m` : ''}`;
  };

  const formatDecHours = (sec: number) => {
    if (!sec || sec <= 0) return '-';
    const num = sec / 3600;
    return num.toFixed(1).replace('.0', '');
  };

  const getCellColor = (hours: number) => {
    if (hours >= 4) return 'bg-[#a6e3a1]/30 text-[#a6e3a1] font-bold border-[#a6e3a1]/50';
    if (hours >= 2) return 'bg-[#89b4fa]/25 text-[#89b4fa] font-semibold border-[#89b4fa]/40';
    if (hours > 0) return 'bg-[#fab387]/25 text-[#fab387] border-[#fab387]/40';
    return 'bg-[#11111b]/40 text-[#6c7086] border-[#313244]/40';
  };

  const daysInMonth = new Date(
    currentMonthDate.getFullYear(),
    currentMonthDate.getMonth() + 1,
    0
  ).getDate();

  const dowLetters = ['D', 'L', 'M', 'Mi', 'J', 'V', 'S'];

  // Calculate month totals
  let totalClkMonthSec = 0;
  Object.values(clkMonthTotals).forEach((s) => (totalClkMonthSec += s));
  let totalJiraMonthSec = 0;
  Object.values(jiraMonthTotals).forEach((s) => (totalJiraMonthSec += s));

  // Compute Sprint Hours Percentage (consumed / (available + consumed) * 100)
  const totalSprintEstimate = sprint ? (sprint.availableSec + sprint.consumedSec) : 0;
  const hoursPct = totalSprintEstimate > 0 ? Math.min(100, Math.round((sprint!.consumedSec / totalSprintEstimate) * 100)) : 0;

  return (
    <div className="bg-[#181825] border-t border-[#313244] p-2.5 flex items-center justify-between gap-3 select-none h-44">
      {/* Main View Area */}
      <div className="flex-1 h-full overflow-hidden flex items-center">
        {/* RINGS VIEW */}
        {config.worklogBottomView === 'rings' && (
          <div className="flex items-center justify-around w-full h-full px-4">
            {sprint ? (
              <>
                {/* Sprint Time Gauge */}
                <div className="flex items-center gap-3">
                  <div className="relative w-20 h-20 flex items-center justify-center">
                    <svg className="w-full h-full -rotate-90" viewBox="0 0 36 36">
                      <path
                        className="text-[#313244]"
                        strokeWidth="3.5"
                        stroke="currentColor"
                        fill="none"
                        d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831"
                      />
                      <path
                        style={{ color: activeColor }}
                        strokeDasharray={`${Math.min(
                          100,
                          Math.max(
                            0,
                            Math.round(
                              ((Date.now() - new Date(sprint.startDate).getTime()) /
                                (new Date(sprint.endDate).getTime() - new Date(sprint.startDate).getTime())) *
                                100
                            )
                          )
                        )}, 100`}
                        strokeWidth="3.5"
                        strokeLinecap="round"
                        stroke="currentColor"
                        fill="none"
                        d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831"
                      />
                    </svg>
                    <div className="absolute text-center flex flex-col items-center">
                      <span className="text-[11px] font-bold text-[#cdd6f4]">
                        {Math.max(
                          0,
                          Math.round(
                            ((Date.now() - new Date(sprint.startDate).getTime()) /
                              (new Date(sprint.endDate).getTime() - new Date(sprint.startDate).getTime())) *
                              100
                          )
                        )}
                        %
                      </span>
                      <span className="text-[9px] text-[#a6adc8]">Sprint</span>
                    </div>
                  </div>
                  <div className="flex flex-col text-xs">
                    <span className="font-bold text-[#cdd6f4] truncate max-w-[150px]">{sprint.name}</span>
                    <span className="text-[11px] text-[#a6adc8]">
                      {new Date(sprint.startDate).toLocaleDateString()} — {new Date(sprint.endDate).toLocaleDateString()}
                    </span>
                  </div>
                </div>

                {/* Instance Badge (Clickable to open Jira site) */}
                <button
                  type="button"
                  onClick={() => {
                    const url = cleanSite(activeSite);
                    if (url) openExternalUrl(url);
                  }}
                  className="px-3 py-1 rounded-full text-xs font-bold border flex items-center gap-1 hover:brightness-125 transition"
                  style={{
                    backgroundColor: `${activeColor}20`,
                    borderColor: activeColor,
                    color: activeColor,
                  }}
                  title={`Abrir sitio de ${activeName} en el navegador`}
                >
                  <span>{activeName}</span>
                  <ExternalLink size={10} />
                </button>

                {/* Hours Gauge */}
                <div className="flex items-center gap-3">
                  <div className="relative w-20 h-20 flex items-center justify-center">
                    <svg className="w-full h-full -rotate-90" viewBox="0 0 36 36">
                      <path
                        className="text-[#313244]"
                        strokeWidth="3.5"
                        stroke="currentColor"
                        fill="none"
                        d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831"
                      />
                      <path
                        className="text-[#a6e3a1]"
                        strokeDasharray={`${hoursPct}, 100`}
                        strokeWidth="3.5"
                        strokeLinecap="round"
                        stroke="currentColor"
                        fill="none"
                        d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831"
                      />
                    </svg>
                    <div className="absolute text-center flex flex-col items-center">
                      <span className="text-[11px] font-bold text-[#a6e3a1]">
                        {hoursPct}%
                      </span>
                      <span className="text-[9px] text-[#a6adc8]">Horas</span>
                    </div>
                  </div>
                  <div className="flex flex-col text-xs">
                    <span className="text-[#a6e3a1] font-semibold">
                      Imputadas: {formatHours(sprint.consumedSec)}
                    </span>
                    <span className="text-[#a6adc8] text-[11px]">
                      Pendientes: {formatHours(sprint.availableSec)}
                    </span>
                    <span className="text-[#6c7086] text-[10px]">
                      Total: {formatHours(totalSprintEstimate)}
                    </span>
                  </div>
                </div>
              </>
            ) : (
              <div className="text-xs text-[#a6adc8] text-center w-full">
                {loading
                  ? 'Cargando información de Sprint...'
                  : `${activeName} no tiene sprints activos o configurados.`}
              </div>
            )}
          </div>
        )}

        {/* SUBTASKS VIEW */}
        {config.worklogBottomView === 'subtasks' && (
          <div className="w-full h-full flex flex-col overflow-hidden">
            <div className="flex items-center justify-between pb-1 border-b border-[#313244] text-xs font-bold text-[#cdd6f4]">
              <span>
                {subtasks.length > 0
                  ? subtasks.every((s) => (s.issuetype || '').toLowerCase().includes('sub'))
                    ? `${activeName}: Subtareas del Sprint`
                    : `${activeName}: Tickets / Tareas asignadas`
                  : activeSubtaskJql.includes('subTaskIssueTypes')
                  ? `${activeName}: Subtareas del Sprint`
                  : `${activeName}: Tickets / Tareas asignadas`}
              </span>
              <span className="text-[11px] text-[#a6adc8]">
                {subtasks.length} {subtasks.length === 1 ? 'tarea' : 'tareas'}
              </span>
            </div>
            <div className="flex-1 overflow-y-auto divide-y divide-[#313244]/40 mt-1">
              {subtasks.length === 0 ? (
                <div className="p-3 text-xs text-[#6c7086] text-center">
                  {loading ? 'Cargando tareas...' : 'Sin tareas pendientes en este momento.'}
                </div>
              ) : (
                subtasks.map((st) => (
                  <div key={st.key} className="flex items-center justify-between py-1 text-xs hover:bg-[#11111b]/50 px-1.5 rounded group/st">
                    <div className="flex items-center gap-2 truncate flex-1">
                      <button
                        type="button"
                        onClick={() => {
                          const url = getJiraIssueUrl(activeSite, st.key);
                          if (url) openExternalUrl(url);
                        }}
                        className="font-mono text-[#89b4fa] font-bold text-[11px] hover:underline flex items-center gap-0.5 shrink-0"
                        title={`Abrir ${st.key} en Jira`}
                      >
                        <span>{st.key}</span>
                        <ExternalLink size={9} className="opacity-0 group-hover/st:opacity-100 transition-opacity" />
                      </button>
                      <span className="truncate text-[#cdd6f4]">{st.summary}</span>
                    </div>
                    <div className="flex items-center gap-2 shrink-0 text-[11px]">
                      {st.remainingSec > 0 && (
                        <span className="text-[#fab387] font-mono">{formatHours(st.remainingSec)}</span>
                      )}
                      <span className="bg-[#313244] px-1.5 py-0.5 rounded text-[10px] text-[#a6adc8]">
                        {st.status}
                      </span>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        )}

        {/* MONTHLY HEATMAP VIEW (CLOCKIFY + JIRA COMBINED MATRIX) */}
        {config.worklogBottomView === 'heatmap' && (
          <div className="w-full h-full flex flex-col overflow-hidden justify-between">
            {/* Header: navigation + totals */}
            <div className="flex items-center justify-between pb-1 border-b border-[#313244]">
              <div className="flex items-center gap-2">
                <span className="text-xs font-bold text-[#cdd6f4]">Horas del mes</span>
                <div className="flex items-center gap-1 bg-[#11111b] px-1.5 py-0.5 rounded border border-[#313244]">
                  <button
                    onClick={() => {
                      const prev = new Date(currentMonthDate);
                      prev.setMonth(prev.getMonth() - 1);
                      setCurrentMonthDate(prev);
                    }}
                    className="p-0.5 hover:bg-[#313244] rounded text-[#a6adc8] hover:text-white"
                    title="Mes anterior"
                  >
                    <ChevronLeft size={13} />
                  </button>
                  <span className="text-xs font-semibold text-[#89b4fa] px-1 capitalize">
                    {currentMonthDate.toLocaleString('es', { month: 'long', year: 'numeric' })}
                  </span>
                  <button
                    onClick={() => {
                      const next = new Date(currentMonthDate);
                      next.setMonth(next.getMonth() + 1);
                      setCurrentMonthDate(next);
                    }}
                    className="p-0.5 hover:bg-[#313244] rounded text-[#a6adc8] hover:text-white"
                    title="Mes siguiente"
                  >
                    <ChevronRight size={13} />
                  </button>
                </div>
              </div>

              {/* Month totals per source (Clickable to open web apps) */}
              <div className="flex items-center gap-3 text-[11px]">
                <button
                  type="button"
                  onClick={() => openExternalUrl('https://app.clockify.me/tracker')}
                  className="flex items-center gap-1 text-[#66bb6a] font-semibold hover:underline"
                  title="Abrir Clockify Tracker en el navegador"
                >
                  <Clock size={12} />
                  <span>Clockify: {formatHours(totalClkMonthSec)}</span>
                  <ExternalLink size={9} />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const url = cleanSite(activeSite);
                    if (url) openExternalUrl(url);
                  }}
                  className="flex items-center gap-1 font-semibold hover:underline"
                  style={{ color: activeColor }}
                  title={`Abrir ${activeName} en el navegador`}
                >
                  <CheckSquare size={12} />
                  <span>{activeName}: {formatHours(totalJiraMonthSec)}</span>
                  <ExternalLink size={9} />
                </button>
              </div>
            </div>

            {/* Complete Heatmap Matrix */}
            <div className="flex items-center w-full overflow-x-auto gap-0.5 py-1">
              {/* Row Icons on left */}
              <div className="flex flex-col gap-1 pr-1.5 border-r border-[#313244] shrink-0 text-center">
                <div className="h-3 text-[10px] text-[#6c7086] font-semibold flex items-center justify-center">Día</div>
                <div className="h-3 text-[10px] text-[#6c7086] font-bold flex items-center justify-center">N°</div>
                <div className="h-4 flex items-center justify-center text-[#66bb6a]" title="Clockify">
                  <Clock size={12} />
                </div>
                <div className="h-4 flex items-center justify-center" style={{ color: activeColor }} title={activeName}>
                  <CheckSquare size={12} />
                </div>
              </div>

              {/* Day Columns */}
              {Array.from({ length: daysInMonth }).map((_, idx) => {
                const dayNum = idx + 1;
                const date = new Date(currentMonthDate.getFullYear(), currentMonthDate.getMonth(), dayNum);
                const dayOfWeek = date.getDay();
                const isWk = dayOfWeek === 0 || dayOfWeek === 6;

                const clkSec = clkMonthTotals[dayNum] || 0;
                const jiraSec = jiraMonthTotals[dayNum] || 0;

                const clkHours = Math.round((clkSec / 3600) * 10) / 10;
                const jiraHours = Math.round((jiraSec / 3600) * 10) / 10;

                return (
                  <div
                    key={dayNum}
                    onClick={() => {
                      const sun = new Date(date);
                      sun.setDate(sun.getDate() - sun.getDay());
                      onSelectDate(sun);
                    }}
                    className="flex-1 flex flex-col gap-1 items-center min-w-[20px] max-w-[32px] cursor-pointer group"
                    title={`${dayNum} de ${currentMonthDate.toLocaleString('es', { month: 'long' })}:\nClockify: ${clkHours}h\n${activeName}: ${jiraHours}h\nClic para saltar a esta semana`}
                  >
                    {/* Day letter */}
                    <div className={`h-3 text-[10px] font-semibold ${isWk ? 'text-[#6c7086]' : 'text-[#cdd6f4]'}`}>
                      {dowLetters[dayOfWeek]}
                    </div>
                    {/* Day number */}
                    <div className={`h-3 text-[10px] ${isWk ? 'text-[#6c7086]' : 'text-[#89b4fa] font-bold'}`}>
                      {dayNum}
                    </div>

                    {/* Clockify Cell */}
                    <div
                      className={`w-full h-4 rounded text-[9px] font-mono flex items-center justify-center border transition group-hover:brightness-125 ${getCellColor(
                        clkHours
                      )}`}
                    >
                      {formatDecHours(clkSec)}
                    </div>

                    {/* Jira Cell */}
                    <div
                      className={`w-full h-4 rounded text-[9px] font-mono flex items-center justify-center border transition group-hover:brightness-125 ${getCellColor(
                        jiraHours
                      )}`}
                    >
                      {formatDecHours(jiraSec)}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* Right Controls: Instance Switch + View Switch */}
      <div className="flex flex-col items-center gap-2 pl-2.5 border-l border-[#313244]">
        {/* Jira 1 / Jira 2 switch */}
        {config.jira2Enabled && (
          <div className="flex flex-col gap-1">
            <button
              onClick={() => onUpdateConfig({ worklogBottomJiraInstance: 1 })}
              className={`px-2 py-0.5 text-[10px] font-bold rounded border transition ${
                activeInstance === 1
                  ? 'bg-[#42a5f5] text-[#11111b] border-[#42a5f5]'
                  : 'bg-[#11111b] text-[#a6adc8] border-[#313244]'
              }`}
              title={`Panel inferior: ${config.jira1Name || 'Jira 1'}`}
            >
              {(config.jira1Name || 'J1').substring(0, 4)}
            </button>
            <button
              onClick={() => onUpdateConfig({ worklogBottomJiraInstance: 2 })}
              className={`px-2 py-0.5 text-[10px] font-bold rounded border transition ${
                activeInstance === 2
                  ? 'bg-[#26a69a] text-[#11111b] border-[#26a69a]'
                  : 'bg-[#11111b] text-[#a6adc8] border-[#313244]'
              }`}
              title={`Panel inferior: ${config.jira2Name || 'Jira 2'}`}
            >
              {(config.jira2Name || 'J2').substring(0, 4)}
            </button>
          </div>
        )}

        <div className="w-6 h-px bg-[#313244]" />

        {/* View mode icons */}
        <div className="flex flex-col gap-1">
          <button
            onClick={() => onUpdateConfig({ worklogBottomView: 'rings' })}
            className={`p-1.5 rounded transition ${
              config.worklogBottomView === 'rings'
                ? 'bg-[#89b4fa] text-[#11111b]'
                : 'text-[#a6adc8] hover:bg-[#313244]'
            }`}
            title="Anillos de Sprint y Horas"
          >
            <CircleGauge size={14} />
          </button>
          <button
            onClick={() => onUpdateConfig({ worklogBottomView: 'subtasks' })}
            className={`p-1.5 rounded transition ${
              config.worklogBottomView === 'subtasks'
                ? 'bg-[#89b4fa] text-[#11111b]'
                : 'text-[#a6adc8] hover:bg-[#313244]'
            }`}
            title="Tabla de Subtareas y Tickets"
          >
            <ListTodo size={14} />
          </button>
          <button
            onClick={() => onUpdateConfig({ worklogBottomView: 'heatmap' })}
            className={`p-1.5 rounded transition ${
              config.worklogBottomView === 'heatmap'
                ? 'bg-[#89b4fa] text-[#11111b]'
                : 'text-[#a6adc8] hover:bg-[#313244]'
            }`}
            title="Heatmap Mensual (Clockify / Jira)"
          >
            <CalendarIcon size={14} />
          </button>
        </div>
      </div>
    </div>
  );
};
