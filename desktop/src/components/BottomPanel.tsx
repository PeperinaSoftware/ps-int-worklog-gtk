import React, { useState, useEffect } from 'react';
import { AppConfig, SprintInfo, JiraIssue } from '../types';
import { fetchSprintInfo, fetchSubtasks, fetchMonthTotals } from '../services/jira';
import { CircleGauge, ListTodo, Calendar as CalendarIcon, ChevronLeft, ChevronRight } from 'lucide-react';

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
  const [monthTotals, setMonthTotals] = useState<Record<number, number>>({});
  const [currentMonthDate, setCurrentMonthDate] = useState<Date>(new Date());
  const [loading, setLoading] = useState<boolean>(false);

  useEffect(() => {
    if (!activeSite || !activeEmail || !activeToken) return;

    if (config.worklogBottomView === 'rings') {
      setLoading(true);
      fetchSprintInfo(activeSite, activeEmail, activeToken, null).then((res) => {
        setLoading(false);
        if (res.ok) setSprint(res.sprint);
      });
    } else if (config.worklogBottomView === 'subtasks') {
      setLoading(true);
      fetchSubtasks(activeSite, activeEmail, activeToken, activeSubtaskJql).then((res) => {
        setLoading(false);
        if (res.ok) setSubtasks(res.subtasks);
      });
    } else if (config.worklogBottomView === 'heatmap') {
      setLoading(true);
      const y = currentMonthDate.getFullYear();
      const m = currentMonthDate.getMonth();
      fetchMonthTotals(activeSite, activeEmail, activeToken, null, y, m).then((res) => {
        setLoading(false);
        if (res.ok) setMonthTotals(res.totals);
      });
    }
  }, [
    activeInstance,
    config.worklogBottomView,
    activeSite,
    activeEmail,
    activeToken,
    activeSubtaskJql,
    currentMonthDate,
  ]);

  if (!config.worklogShowSprintGauges) return null;

  // Format Helpers
  const formatHours = (sec: number) => {
    const h = Math.floor(sec / 3600);
    const m = Math.floor((sec % 3600) / 60);
    return `${h}h${m > 0 ? ` ${m}m` : ''}`;
  };

  return (
    <div className="bg-[#181825] border-t border-[#313244] p-3 flex items-center justify-between gap-4 select-none h-40">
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
                          Math.round(
                            ((Date.now() - new Date(sprint.startDate).getTime()) /
                              (new Date(sprint.endDate).getTime() - new Date(sprint.startDate).getTime())) *
                              100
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

                {/* Instance Badge */}
                <div
                  className="px-3 py-1 rounded-full text-xs font-bold border"
                  style={{
                    backgroundColor: `${activeColor}20`,
                    borderColor: activeColor,
                    color: activeColor,
                  }}
                >
                  {activeName}
                </div>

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
                        strokeDasharray={`${
                          sprint.availableSec > 0
                            ? Math.min(100, Math.round((sprint.consumedSec / sprint.availableSec) * 100))
                            : 0
                        }, 100`}
                        strokeWidth="3.5"
                        strokeLinecap="round"
                        stroke="currentColor"
                        fill="none"
                        d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831"
                      />
                    </svg>
                    <div className="absolute text-center flex flex-col items-center">
                      <span className="text-[11px] font-bold text-[#a6e3a1]">
                        {sprint.availableSec > 0
                          ? Math.round((sprint.consumedSec / sprint.availableSec) * 100)
                          : 0}
                        %
                      </span>
                      <span className="text-[9px] text-[#a6adc8]">Horas</span>
                    </div>
                  </div>
                  <div className="flex flex-col text-xs">
                    <span className="text-[#a6e3a1] font-semibold">
                      Imputadas: {formatHours(sprint.consumedSec)}
                    </span>
                    <span className="text-[#a6adc8] text-[11px]">
                      Disponibles: {formatHours(sprint.availableSec)}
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
              <span>{activeInstance === 2 ? 'Tickets / Tareas asignadas' : 'Subtareas del Sprint'}</span>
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
                  <div key={st.key} className="flex items-center justify-between py-1 text-xs hover:bg-[#11111b]/50 px-1 rounded">
                    <div className="flex items-center gap-2 truncate">
                      <span className="font-mono text-[#89b4fa] font-bold text-[11px]">{st.key}</span>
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

        {/* MONTHLY HEATMAP VIEW */}
        {config.worklogBottomView === 'heatmap' && (
          <div className="w-full h-full flex flex-col overflow-hidden">
            <div className="flex items-center justify-between pb-1 border-b border-[#313244]">
              <div className="flex items-center gap-2">
                <button
                  onClick={() => {
                    const prev = new Date(currentMonthDate);
                    prev.setMonth(prev.getMonth() - 1);
                    setCurrentMonthDate(prev);
                  }}
                  className="p-1 hover:bg-[#313244] rounded text-[#a6adc8]"
                >
                  <ChevronLeft size={14} />
                </button>
                <span className="text-xs font-bold text-[#cdd6f4]">
                  {currentMonthDate.toLocaleString('es', { month: 'long', year: 'numeric' })}
                </span>
                <button
                  onClick={() => {
                    const next = new Date(currentMonthDate);
                    next.setMonth(next.getMonth() + 1);
                    setCurrentMonthDate(next);
                  }}
                  className="p-1 hover:bg-[#313244] rounded text-[#a6adc8]"
                >
                  <ChevronRight size={14} />
                </button>
              </div>
              <span className="text-[11px] text-[#a6adc8]">
                Clic en un día para saltar a esa semana
              </span>
            </div>

            {/* Days row */}
            <div className="flex-1 flex items-center justify-between gap-1 overflow-x-auto py-1">
              {Array.from({
                length: new Date(
                  currentMonthDate.getFullYear(),
                  currentMonthDate.getMonth() + 1,
                  0
                ).getDate(),
              }).map((_, idx) => {
                const dayNum = idx + 1;
                const sec = monthTotals[dayNum] || 0;
                const hours = Math.round((sec / 3600) * 10) / 10;

                let tileBg = 'bg-[#11111b] text-[#6c7086] border-[#313244]';
                if (hours >= 8) tileBg = 'bg-[#a6e3a1]/25 text-[#a6e3a1] font-bold border-[#a6e3a1]/50';
                else if (hours >= 4) tileBg = 'bg-[#89b4fa]/25 text-[#89b4fa] font-semibold border-[#89b4fa]/50';
                else if (hours > 0) tileBg = 'bg-[#fab387]/25 text-[#fab387] border-[#fab387]/50';

                return (
                  <button
                    key={dayNum}
                    onClick={() => {
                      const d = new Date(currentMonthDate.getFullYear(), currentMonthDate.getMonth(), dayNum);
                      const sun = new Date(d);
                      sun.setDate(sun.getDate() - sun.getDay());
                      onSelectDate(sun);
                    }}
                    className={`flex flex-col items-center justify-center min-w-[28px] h-12 rounded border transition hover:scale-105 ${tileBg}`}
                    title={`${dayNum} de ${currentMonthDate.toLocaleString('es', { month: 'long' })}: ${hours}h`}
                  >
                    <span className="text-[10px]">{dayNum}</span>
                    <span className="text-[9px] font-mono">{hours > 0 ? `${hours}h` : '-'}</span>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* Right Controls: Instance Switch + View Switch */}
      <div className="flex flex-col items-center gap-2 pl-3 border-l border-[#313244]">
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
            title="Heatmap Mensual"
          >
            <CalendarIcon size={14} />
          </button>
        </div>
      </div>
    </div>
  );
};
