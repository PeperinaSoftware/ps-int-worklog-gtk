import React, { useState, useRef, useEffect } from 'react';
import {
  AppConfig,
  WorklogEntry,
  ClockifyEntry,
  GoogleEvent
} from '../types';
import { getJiraIssueUrl } from '../services/jira';
import { openExternalUrl } from '../services/http';
import { ArrowRight, Copy, Trash2, Edit2, Plus, ExternalLink } from 'lucide-react';

interface CalendarGridProps {
  config: AppConfig;
  weekStart: Date;
  jiraWorklogs: WorklogEntry[];
  clockifyEntries: ClockifyEntry[];
  googleEvents: GoogleEvent[];
  onCreateJira: (startMs: number, endMs: number) => void;
  onCreateClockify: (startMs: number, endMs: number) => void;
  onEditJira: (entry: WorklogEntry) => void;
  onEditClockify: (entry: ClockifyEntry) => void;
  onSendClockifyToJira: (entry: ClockifyEntry) => void;
  onDuplicateJira: (entry: WorklogEntry) => void;
  onDuplicateClockify: (entry: ClockifyEntry) => void;
  onDeleteJira: (entry: WorklogEntry) => void;
  onDeleteClockify: (entry: ClockifyEntry) => void;
  onMoveJira: (entry: WorklogEntry, newStartMs: number, newDurationSec: number) => void;
  onMoveClockify: (entry: ClockifyEntry, newStartMs: number, newDurationSec: number) => void;
}

const SLOT_HEIGHT = 24; // px per 30 min slot

export const CalendarGrid: React.FC<CalendarGridProps> = ({
  config,
  weekStart,
  jiraWorklogs,
  clockifyEntries,
  googleEvents,
  onCreateJira,
  onCreateClockify,
  onEditJira,
  onEditClockify,
  onSendClockifyToJira,
  onDuplicateJira,
  onDuplicateClockify,
  onDeleteJira,
  onDeleteClockify,
  onMoveJira,
  onMoveClockify,
}) => {
  const is24h = config.worklogViewMode === '24h';
  const startHour = is24h ? 0 : 9;
  const endHour = is24h ? 24 : 18;
  const totalSlots = (endHour - startHour) * 2;
  const isCombined = config.worklogSource === 'jira-clockify';
  const showJira = config.worklogSource === 'jira' || isCombined;
  const showClockify = config.worklogSource === 'clockify' || isCombined;

  const dayNames = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];

  const getDayMs = (dayIndex: number) => {
    const d = new Date(weekStart);
    d.setHours(0, 0, 0, 0);
    d.setDate(d.getDate() + dayIndex);
    return d.getTime();
  };

  const isWeekend = (dayIndex: number) => dayIndex === 0 || dayIndex === 6;
  const isPastOrToday = (dayIndex: number) => {
    const d = new Date(getDayMs(dayIndex));
    const now = new Date();
    d.setHours(0, 0, 0, 0);
    now.setHours(0, 0, 0, 0);
    return d.getTime() <= now.getTime();
  };

  // Group entries by day index (0..6)
  const jiraByDay: WorklogEntry[][] = [[], [], [], [], [], [], []];
  const clockifyByDay: ClockifyEntry[][] = [[], [], [], [], [], [], []];
  const googleByDay: GoogleEvent[][] = [[], [], [], [], [], [], []];

  const weekStartMs = new Date(weekStart).setHours(0, 0, 0, 0);
  const weekEndMs = weekStartMs + 7 * 86400000;

  if (showJira) {
    for (const w of jiraWorklogs) {
      if (w.started >= weekStartMs && w.started < weekEndMs) {
        const dIdx = Math.floor((w.started - weekStartMs) / 86400000);
        if (dIdx >= 0 && dIdx < 7) jiraByDay[dIdx].push(w);
      }
    }
  }

  if (showClockify) {
    for (const c of clockifyEntries) {
      if (c.started >= weekStartMs && c.started < weekEndMs) {
        const dIdx = Math.floor((c.started - weekStartMs) / 86400000);
        if (dIdx >= 0 && dIdx < 7) clockifyByDay[dIdx].push(c);
      }
    }
  }

  if (config.googleCalEnabled) {
    for (const g of googleEvents) {
      if (g.startMs >= weekStartMs && g.startMs < weekEndMs) {
        const dIdx = Math.floor((g.startMs - weekStartMs) / 86400000);
        if (dIdx >= 0 && dIdx < 7) googleByDay[dIdx].push(g);
      }
    }
  }

  const jiraSecForDay = (dayIndex: number) =>
    jiraByDay[dayIndex].reduce((acc, w) => acc + w.durationSec, 0);

  const clockifySecForDay = (dayIndex: number) =>
    clockifyByDay[dayIndex].reduce((acc, c) => acc + c.durationSec, 0);

  // Day total toward the daily goal
  const totalSecForDay = (dayIndex: number) => {
    let s = 0;
    if (showJira) s += jiraSecForDay(dayIndex);
    if (showClockify) s += clockifySecForDay(dayIndex);
    return s;
  };

  const formatHoursMinutes = (sec: number) => {
    const h = Math.floor(sec / 3600);
    const m = Math.floor((sec % 3600) / 60);
    if (h > 0 && m > 0) return `${h}h ${m}m`;
    if (h > 0) return `${h}h`;
    if (m > 0) return `${m}m`;
    return '0h';
  };

  const formatTimeHM = (ts: number) => {
    const d = new Date(ts);
    const hh = String(d.getHours()).padStart(2, '0');
    const mm = String(d.getMinutes()).padStart(2, '0');
    return `${hh}:${mm}`;
  };

  // Convert time to Y offset in pixels
  const getYForTime = (startMs: number, dayIndex: number) => {
    const dayBase = getDayMs(dayIndex) + startHour * 3600000;
    const diffMin = (startMs - dayBase) / 60000;
    return (diffMin / 30) * SLOT_HEIGHT;
  };

  const getHeightForDuration = (durationSec: number) => {
    const durMin = durationSec / 60;
    return Math.max(SLOT_HEIGHT, (durMin / 30) * SLOT_HEIGHT);
  };

  // Drag-to-create selection state
  const [dragSelection, setDragSelection] = useState<{
    dayIndex: number;
    startSlot: number;
    endSlot: number;
    isLeftHalf: boolean;
  } | null>(null);

  const isDragging = useRef(false);

  const handleMouseDownSlot = (dayIndex: number, slotIndex: number, isLeftHalf: boolean) => {
    isDragging.current = true;
    setDragSelection({
      dayIndex,
      startSlot: slotIndex,
      endSlot: slotIndex + 1,
      isLeftHalf,
    });
  };

  const handleMouseEnterSlot = (dayIndex: number, slotIndex: number) => {
    if (!isDragging.current || !dragSelection || dragSelection.dayIndex !== dayIndex) return;
    const start = Math.min(dragSelection.startSlot, slotIndex);
    const end = Math.max(dragSelection.startSlot, slotIndex) + 1;
    setDragSelection({
      ...dragSelection,
      startSlot: start,
      endSlot: end,
    });
  };

  const handleMouseUp = () => {
    if (isDragging.current && dragSelection) {
      isDragging.current = false;
      const dayBase = getDayMs(dragSelection.dayIndex);
      const startMs = dayBase + (startHour * 60 + dragSelection.startSlot * 30) * 60000;
      const endMs = dayBase + (startHour * 60 + dragSelection.endSlot * 30) * 60000;

      if (isCombined) {
        if (dragSelection.isLeftHalf) onCreateJira(startMs, endMs);
        else onCreateClockify(startMs, endMs);
      } else if (config.worklogSource === 'jira') {
        onCreateJira(startMs, endMs);
      } else {
        onCreateClockify(startMs, endMs);
      }
      setDragSelection(null);
    }
  };

  useEffect(() => {
    const onGlobalMouseUp = () => {
      if (isDragging.current) handleMouseUp();
    };
    window.addEventListener('mouseup', onGlobalMouseUp);
    return () => window.removeEventListener('mouseup', onGlobalMouseUp);
  }, [dragSelection]);

  return (
    <div className="flex flex-col flex-1 h-full overflow-hidden bg-[#11111b]">
      {/* Daily Header & Goal Row */}
      <div className="grid grid-cols-[56px_repeat(7,1fr)] border-b border-[#313244] bg-[#181825] z-10 shadow-sm">
        <div className="p-2 border-r border-[#313244] text-[11px] font-semibold text-[#a6adc8] flex items-center justify-center">
          Hora
        </div>

        {dayNames.map((name, idx) => {
          const d = new Date(getDayMs(idx));
          const isToday =
            d.getDate() === new Date().getDate() &&
            d.getMonth() === new Date().getMonth() &&
            d.getFullYear() === new Date().getFullYear();

          const jiraSec = showJira ? jiraSecForDay(idx) : 0;
          const clockSec = showClockify ? clockifySecForDay(idx) : 0;
          const totalSec = totalSecForDay(idx);
          const targetSec = (config.worklogDailyTargetHours || 8) * 3600;
          const isWk = isWeekend(idx);
          const isPastOrNow = isPastOrToday(idx);
          const combined = isCombined;

          let goalBg = 'bg-[#1e1e2e]/30';
          let goalBorder = 'border-[#313244]';
          let goalTextColor = 'text-[#a6adc8]';
          let goalMain = formatHoursMinutes(totalSec);
          let goalDelta = '';

          if (totalSec >= targetSec) {
            goalBg = 'bg-[#a6e3a1]/15';
            goalBorder = 'border-[#a6e3a1]/40';
            goalTextColor = 'text-[#a6e3a1] font-bold';
            goalMain = `✓ ${formatHoursMinutes(totalSec)}`;
          } else if (totalSec > 0 && !isWk && isPastOrNow) {
            goalBg = 'bg-[#fab387]/15';
            goalBorder = 'border-[#fab387]/40';
            goalTextColor = 'text-[#fab387] font-semibold';
            const diffH = Math.round(((totalSec - targetSec) / 3600) * 10) / 10;
            goalDelta = `(${diffH}h)`;
          } else if (totalSec === 0 && !isWk && isPastOrNow) {
            goalBg = 'bg-[#f38ba8]/10';
            goalBorder = 'border-[#f38ba8]/30';
            goalTextColor = 'text-[#f38ba8] font-medium';
            goalMain = '0h';
            goalDelta = `(-${config.worklogDailyTargetHours || 8}h)`;
          }

          return (
            <div
              key={idx}
              className={`flex flex-col p-2 border-r border-[#313244] text-center ${
                isToday ? 'bg-[#89b4fa]/10' : ''
              }`}
            >
              <div className="flex items-center justify-center gap-1">
                <span
                  className={`text-xs font-bold ${
                    isToday ? 'text-[#89b4fa]' : isWk ? 'text-[#6c7086]' : 'text-[#cdd6f4]'
                  }`}
                >
                  {name}
                </span>
                <span className="text-xs text-[#a6adc8]">
                  {d.getDate()}/{d.getMonth() + 1}
                </span>
                {isToday && (
                  <span className="bg-[#89b4fa] text-[#11111b] text-[9px] font-bold px-1.5 py-0.2 rounded-full">
                    Hoy
                  </span>
                )}
              </div>

              {/* Daily goal + Jira/Clockify split when both sources are enabled */}
              <div
                className={`mt-1 px-1.5 py-0.5 rounded text-[10px] leading-tight border ${goalBg} ${goalBorder} ${goalTextColor}`}
                title={
                  combined
                    ? `Total: ${formatHoursMinutes(totalSec)}\nJira: ${formatHoursMinutes(jiraSec)}\nClockify: ${formatHoursMinutes(clockSec)}`
                    : undefined
                }
              >
                <div className="flex items-center justify-center gap-1 font-semibold">
                  <span>{goalMain}</span>
                  {goalDelta && <span className="opacity-90">{goalDelta}</span>}
                </div>
                {combined && (
                  <div className="mt-0.5 flex items-center justify-center gap-1.5 text-[9px] font-medium opacity-90">
                    <span style={{ color: config.jira1BlockColor || '#89b4fa' }}>
                      J {formatHoursMinutes(jiraSec)}
                    </span>
                    <span className="text-[#6c7086]">·</span>
                    <span style={{ color: config.clockifyBlockColor || '#a6e3a1' }}>
                      C {formatHoursMinutes(clockSec)}
                    </span>
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Grid Content */}
      <div className="flex-1 overflow-y-auto overflow-x-hidden relative">
        <div
          className="grid grid-cols-[56px_repeat(7,1fr)] relative"
          style={{ height: `${totalSlots * SLOT_HEIGHT}px` }}
        >
          {/* Hour labels on left */}
          <div className="border-r border-[#313244] bg-[#181825]/60 select-none">
            {Array.from({ length: totalSlots / 2 }).map((_, i) => {
              const hour = startHour + i;
              return (
                <div
                  key={hour}
                  className="border-b border-[#313244]/40 text-[11px] text-[#6c7086] text-right pr-2 pt-0.5 font-mono"
                  style={{ height: `${SLOT_HEIGHT * 2}px` }}
                >
                  {String(hour).padStart(2, '0')}:00
                </div>
              );
            })}
          </div>

          {/* 7 Days Grid Columns */}
          {Array.from({ length: 7 }).map((_, dayIdx) => (
            <div
              key={dayIdx}
              className="border-r border-[#313244] relative h-full bg-[#11111b]/40 select-none group"
            >
              {/* Slot lines for drag-selection */}
              {Array.from({ length: totalSlots }).map((_, slotIdx) => (
                <div
                  key={slotIdx}
                  className={`border-b ${
                    slotIdx % 2 === 1 ? 'border-[#313244]/60' : 'border-[#313244]/25'
                  } h-[24px] flex`}
                >
                  {isCombined ? (
                    <>
                      <div
                        className="w-1/2 h-full cursor-pointer hover:bg-[#89b4fa]/10 transition-colors"
                        onMouseDown={() => handleMouseDownSlot(dayIdx, slotIdx, true)}
                        onMouseEnter={() => handleMouseEnterSlot(dayIdx, slotIdx)}
                      />
                      <div
                        className="w-1/2 h-full cursor-pointer hover:bg-[#a6e3a1]/10 border-l border-dashed border-[#313244]/40 transition-colors"
                        onMouseDown={() => handleMouseDownSlot(dayIdx, slotIdx, false)}
                        onMouseEnter={() => handleMouseEnterSlot(dayIdx, slotIdx)}
                      />
                    </>
                  ) : (
                    <div
                      className="w-full h-full cursor-pointer hover:bg-[#89b4fa]/10 transition-colors"
                      onMouseDown={() => handleMouseDownSlot(dayIdx, slotIdx, true)}
                      onMouseEnter={() => handleMouseEnterSlot(dayIdx, slotIdx)}
                    />
                  )}
                </div>
              ))}

              {/* Drag selection overlay */}
              {dragSelection && dragSelection.dayIndex === dayIdx && (
                <div
                  className={`absolute rounded border pointer-events-none z-20 ${
                    dragSelection.isLeftHalf
                      ? 'bg-[#89b4fa]/25 border-[#89b4fa] left-1'
                      : 'bg-[#a6e3a1]/25 border-[#a6e3a1] left-1/2'
                  } ${isCombined ? 'w-[calc(50%-4px)]' : 'w-[calc(100%-8px)]'}`}
                  style={{
                    top: `${dragSelection.startSlot * SLOT_HEIGHT}px`,
                    height: `${(dragSelection.endSlot - dragSelection.startSlot) * SLOT_HEIGHT}px`,
                  }}
                >
                  <div className="p-1 text-[10px] font-bold text-white flex items-center gap-1">
                    <Plus size={12} />
                    Crear ({(dragSelection.endSlot - dragSelection.startSlot) * 30}m)
                  </div>
                </div>
              )}

              {/* Google Calendar Events */}
              {googleByDay[dayIdx].map((g) => {
                const top = getYForTime(g.startMs, dayIdx);
                const height = getHeightForDuration(Math.max(1800, (g.endMs - g.startMs) / 1000));
                if (top + height <= 0 || top >= totalSlots * SLOT_HEIGHT) return null;

                const timeSpan = `${formatTimeHM(g.startMs)} - ${formatTimeHM(g.endMs)}`;

                return (
                  <div
                    key={g.id}
                    className="absolute left-1 right-1 rounded border border-dashed z-0 opacity-40 pointer-events-auto select-none overflow-hidden p-1"
                    title={`Google Calendar:\n${g.summary}\n${timeSpan}`}
                    style={{
                      top: `${Math.max(0, top)}px`,
                      height: `${height}px`,
                      backgroundColor: `${g.color}22`,
                      borderColor: g.color,
                    }}
                  >
                    <div className="text-[10px] font-semibold truncate" style={{ color: g.color }}>
                      {g.summary}
                    </div>
                  </div>
                );
              })}

              {/* Jira Worklog Blocks */}
              {showJira &&
                jiraByDay[dayIdx].map((w) => {
                  const top = getYForTime(w.started, dayIdx);
                  const height = getHeightForDuration(w.durationSec);
                  if (top + height <= 0 || top >= totalSlots * SLOT_HEIGHT) return null;

                  const color =
                    w.instance === 2
                      ? config.jira2BlockColor || '#26a69a'
                      : config.jira1BlockColor || '#42a5f5';

                  const widthClass = isCombined
                    ? 'left-1 w-[calc(50%-4px)]'
                    : 'left-1 right-1';

                  const timeSpan = `${formatTimeHM(w.started)} - ${formatTimeHM(w.started + w.durationSec * 1000)}`;
                  const fullTooltip = `Jira (${w.instance === 2 ? config.jira2Name || 'Jira 2' : config.jira1Name || 'Jira 1'}):\n${w.issueKey}${w.issueSummary ? `: ${w.issueSummary}` : ''}\n${timeSpan}${w.comment ? `\nComentario: ${w.comment}` : ''}`;

                  return (
                    <div
                      key={w.id}
                      onClick={() => onEditJira(w)}
                      title={fullTooltip}
                      className={`absolute rounded-md p-1.5 shadow border cursor-pointer group/card transition-all z-10 overflow-hidden ${widthClass}`}
                      style={{
                        top: `${Math.max(0, top)}px`,
                        height: `${height}px`,
                        backgroundColor: `${color}40`,
                        borderColor: color,
                      }}
                    >
                      {/* Card Content */}
                      <div className="flex flex-col h-full justify-between">
                        <div>
                          <div className="flex items-center justify-between gap-1">
                            <span className="text-[11px] font-bold tracking-wide truncate">
                              {w.issueKey}
                            </span>
                            <span className="text-[10px] opacity-90 font-mono">
                              {timeSpan}
                            </span>
                          </div>

                          {w.issueSummary && height > 36 && (
                            <div className="text-[10px] opacity-90 line-clamp-2 mt-0.5 leading-tight">
                              {w.issueSummary}
                            </div>
                          )}
                        </div>

                        {/* Card Hover Action Buttons */}
                        <div className="flex items-center justify-end gap-1 opacity-0 group-hover/card:opacity-100 transition-opacity">
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              const site = w.instance === 2 ? config.jira2Site : config.jira1Site;
                              const url = getJiraIssueUrl(site, w.issueKey);
                              if (url) openExternalUrl(url);
                            }}
                            className="p-1 bg-[#89b4fa]/80 hover:bg-[#89b4fa] rounded text-[#11111b]"
                            title={`Abrir ${w.issueKey} en Jira (navegador)`}
                          >
                            <ExternalLink size={11} />
                          </button>
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              onDuplicateJira(w);
                            }}
                            className="p-1 bg-black/50 hover:bg-black/80 rounded text-white"
                            title="Duplicar worklog"
                          >
                            <Copy size={11} />
                          </button>
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              onDeleteJira(w);
                            }}
                            className="p-1 bg-red-500/60 hover:bg-red-500 rounded text-white"
                            title="Eliminar worklog"
                          >
                            <Trash2 size={11} />
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}

              {/* Clockify Blocks */}
              {showClockify &&
                clockifyByDay[dayIdx].map((c) => {
                  const top = getYForTime(c.started, dayIdx);
                  const height = getHeightForDuration(c.durationSec);
                  if (top + height <= 0 || top >= totalSlots * SLOT_HEIGHT) return null;

                  const color = config.clockifyBlockColor || '#66bb6a';
                  const widthClass = isCombined
                    ? 'left-1/2 w-[calc(50%-4px)]'
                    : 'left-1 right-1';

                  const displayText = (c.description || '').trim() || (c.projectName ? `[${c.projectName}]` : 'Clockify');
                  const timeSpan = `${formatTimeHM(c.started)} - ${formatTimeHM(c.started + c.durationSec * 1000)}`;
                  const fullTooltip = `Clockify:\n${c.description || '(Sin descripción)'}${c.projectName ? `\nProyecto: ${c.projectName}` : ''}\n${timeSpan}`;

                  return (
                    <div
                      key={c.id}
                      onClick={() => onEditClockify(c)}
                      title={fullTooltip}
                      className={`absolute rounded-md p-1.5 shadow border cursor-pointer group/card transition-all z-10 overflow-hidden ${widthClass}`}
                      style={{
                        top: `${Math.max(0, top)}px`,
                        height: `${height}px`,
                        backgroundColor: `${color}40`,
                        borderColor: color,
                      }}
                    >
                      <div className="flex flex-col h-full justify-between">
                        <div>
                          <div className="flex items-center justify-between gap-1">
                            <span className="text-[11px] font-bold tracking-wide truncate">
                              {displayText}
                            </span>
                            <span className="text-[10px] opacity-90 font-mono shrink-0">
                              {timeSpan}
                            </span>
                          </div>

                          {c.projectName && c.description && height > 36 && (
                            <div className="text-[10px] opacity-90 line-clamp-1 mt-0.5 leading-tight font-medium">
                              {c.projectName}
                            </div>
                          )}
                        </div>

                        {/* Action buttons: Impute to Jira (→), Duplicate, Delete */}
                        <div className="flex items-center justify-end gap-1 opacity-0 group-hover/card:opacity-100 transition-opacity">
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              onSendClockifyToJira(c);
                            }}
                            className="p-1 bg-[#89b4fa]/80 hover:bg-[#89b4fa] rounded text-[#11111b] font-bold"
                            title="Imputar 1 a 1 en Jira…"
                          >
                            <ArrowRight size={12} />
                          </button>
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              onDuplicateClockify(c);
                            }}
                            className="p-1 bg-black/50 hover:bg-black/80 rounded text-white"
                            title="Duplicar entrada"
                          >
                            <Copy size={11} />
                          </button>
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              onDeleteClockify(c);
                            }}
                            className="p-1 bg-red-500/60 hover:bg-red-500 rounded text-white"
                            title="Eliminar entrada"
                          >
                            <Trash2 size={11} />
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
