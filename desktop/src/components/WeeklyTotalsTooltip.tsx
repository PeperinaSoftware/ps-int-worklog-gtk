import React from 'react';
import { AppConfig, WorklogEntry, ClockifyEntry } from '../types';
import { getJiraIssueUrl } from '../services/jira';
import { openExternalUrl } from '../services/http';
import { ExternalLink } from 'lucide-react';

interface WeeklyTotalsTooltipProps {
  config: AppConfig;
  jiraWorklogs: WorklogEntry[];
  clockifyEntries: ClockifyEntry[];
}

export const WeeklyTotalsTooltip: React.FC<WeeklyTotalsTooltipProps> = ({
  config,
  jiraWorklogs,
  clockifyEntries,
}) => {
  const formatHoursMinutes = (sec: number) => {
    const h = Math.floor(sec / 3600);
    const m = Math.floor((sec % 3600) / 60);
    if (h > 0 && m > 0) return `${h}h ${m}m`;
    if (h > 0) return `${h}h`;
    return `${m}m`;
  };

  // Aggregate Jira 1
  const j1Map: Record<string, { summary: string; sec: number }> = {};
  let j1Total = 0;
  for (const w of jiraWorklogs) {
    if (w.instance === 1) {
      j1Total += w.durationSec;
      if (!j1Map[w.issueKey]) j1Map[w.issueKey] = { summary: w.issueSummary || '', sec: 0 };
      j1Map[w.issueKey].sec += w.durationSec;
    }
  }

  // Aggregate Jira 2
  const j2Map: Record<string, { summary: string; sec: number }> = {};
  let j2Total = 0;
  for (const w of jiraWorklogs) {
    if (w.instance === 2) {
      j2Total += w.durationSec;
      if (!j2Map[w.issueKey]) j2Map[w.issueKey] = { summary: w.issueSummary || '', sec: 0 };
      j2Map[w.issueKey].sec += w.durationSec;
    }
  }

  // Aggregate Clockify
  const cMap: Record<string, number> = {};
  let cTotal = 0;
  for (const c of clockifyEntries) {
    cTotal += c.durationSec;
    const name = c.projectName || '(Sin proyecto)';
    cMap[name] = (cMap[name] || 0) + c.durationSec;
  }

  const grandTotal = j1Total + j2Total + cTotal;

  return (
    <div className="w-80 bg-[#181825] border border-[#313244] rounded-xl shadow-2xl p-3 text-xs space-y-3 select-none">
      <div className="flex items-center justify-between border-b border-[#313244] pb-1.5 font-bold text-[#cdd6f4]">
        <span>Desglose Semanal de Horas</span>
        <span className="text-[#89b4fa] font-mono">{formatHoursMinutes(grandTotal)}</span>
      </div>

      {/* Jira 1 breakdown */}
      {j1Total > 0 && (
        <div className="space-y-1">
          <div className="flex items-center justify-between text-[11px] font-bold" style={{ color: config.jira1BlockColor || '#42a5f5' }}>
            <span>{config.jira1Name || 'Jira 1'}</span>
            <span className="font-mono">{formatHoursMinutes(j1Total)}</span>
          </div>
          <div className="space-y-0.5 pl-2">
            {Object.entries(j1Map)
              .sort((a, b) => b[1].sec - a[1].sec)
              .map(([key, item]) => (
                <div key={key} className="flex items-center justify-between text-[10px] text-[#a6adc8] group/item">
                  <div className="flex items-center gap-1 truncate max-w-[200px]">
                    <button
                      type="button"
                      onClick={() => {
                        const url = getJiraIssueUrl(config.jira1Site, key);
                        if (url) openExternalUrl(url);
                      }}
                      className="font-bold text-[#cdd6f4] hover:text-[#89b4fa] hover:underline font-mono shrink-0 flex items-center gap-0.5"
                      title={`Abrir ${key} en ${config.jira1Name || 'Jira 1'}`}
                    >
                      <span>{key}</span>
                      <ExternalLink size={9} className="opacity-0 group-hover/item:opacity-100" />
                    </button>
                    <span className="truncate">: {item.summary}</span>
                  </div>
                  <span className="font-mono shrink-0">{formatHoursMinutes(item.sec)}</span>
                </div>
              ))}
          </div>
        </div>
      )}

      {/* Jira 2 breakdown */}
      {config.jira2Enabled && j2Total > 0 && (
        <div className="space-y-1">
          <div className="flex items-center justify-between text-[11px] font-bold" style={{ color: config.jira2BlockColor || '#26a69a' }}>
            <span>{config.jira2Name || 'Jira 2'}</span>
            <span className="font-mono">{formatHoursMinutes(j2Total)}</span>
          </div>
          <div className="space-y-0.5 pl-2">
            {Object.entries(j2Map)
              .sort((a, b) => b[1].sec - a[1].sec)
              .map(([key, item]) => (
                <div key={key} className="flex items-center justify-between text-[10px] text-[#a6adc8] group/item">
                  <div className="flex items-center gap-1 truncate max-w-[200px]">
                    <button
                      type="button"
                      onClick={() => {
                        const url = getJiraIssueUrl(config.jira2Site, key);
                        if (url) openExternalUrl(url);
                      }}
                      className="font-bold text-[#cdd6f4] hover:text-[#89b4fa] hover:underline font-mono shrink-0 flex items-center gap-0.5"
                      title={`Abrir ${key} en ${config.jira2Name || 'Jira 2'}`}
                    >
                      <span>{key}</span>
                      <ExternalLink size={9} className="opacity-0 group-hover/item:opacity-100" />
                    </button>
                    <span className="truncate">: {item.summary}</span>
                  </div>
                  <span className="font-mono shrink-0">{formatHoursMinutes(item.sec)}</span>
                </div>
              ))}
          </div>
        </div>
      )}

      {/* Clockify breakdown */}
      {cTotal > 0 && (
        <div className="space-y-1">
          <div className="flex items-center justify-between text-[11px] font-bold" style={{ color: config.clockifyBlockColor || '#66bb6a' }}>
            <button
              type="button"
              onClick={() => openExternalUrl('https://app.clockify.me/tracker')}
              className="hover:underline flex items-center gap-1"
              title="Abrir Clockify Tracker"
            >
              <span>Clockify</span>
              <ExternalLink size={10} />
            </button>
            <span className="font-mono">{formatHoursMinutes(cTotal)}</span>
          </div>
          <div className="space-y-0.5 pl-2">
            {Object.entries(cMap)
              .sort((a, b) => b[1] - a[1])
              .map(([proj, sec]) => (
                <div key={proj} className="flex items-center justify-between text-[10px] text-[#a6adc8]">
                  <span className="truncate max-w-[180px]">{proj}</span>
                  <span className="font-mono">{formatHoursMinutes(sec)}</span>
                </div>
              ))}
          </div>
        </div>
      )}
    </div>
  );
};
