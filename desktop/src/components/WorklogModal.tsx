import React, { useState, useEffect } from 'react';
import { AppConfig, WorklogEntry, JiraIssue } from '../types';
import { fetchAssignableIssues, validateIssueKey, getJiraIssueUrl } from '../services/jira';
import { openExternalUrl } from '../services/http';
import { X, Search, Check, RefreshCw, Clock, Plus, Minus, Info, ExternalLink } from 'lucide-react';

interface WorklogModalProps {
  isOpen: boolean;
  onClose: () => void;
  config: AppConfig;
  initialEntry?: WorklogEntry | null;
  initialTimes?: { startMs: number; endMs: number } | null;
  detectedClockifyInfo?: { key: string; description: string; summary?: string; targetInstance?: 1 | 2 } | null;
  onSave: (entry: {
    instance: 1 | 2;
    issueKey: string;
    issueSummary: string;
    started: Date;
    durationSec: number;
    comment: string;
    worklogId?: string;
  }) => Promise<void>;
  onDelete?: (instance: 1 | 2, issueKey: string, worklogId: string) => Promise<void>;
  recentIssues: Array<{ key: string; summary: string }>;
}

export const WorklogModal: React.FC<WorklogModalProps> = ({
  isOpen,
  onClose,
  config,
  initialEntry,
  initialTimes,
  detectedClockifyInfo,
  onSave,
  onDelete,
  recentIssues,
}) => {
  if (!isOpen) return null;

  const isEdit = !!initialEntry;
  const [activeTab, setActiveTab] = useState<1 | 2>(
    initialEntry ? initialEntry.instance : (detectedClockifyInfo?.targetInstance || 1)
  );

  const [startMs, setStartMs] = useState<number>(
    initialEntry ? initialEntry.started : (initialTimes?.startMs || Date.now())
  );
  const [endMs, setEndMs] = useState<number>(
    initialEntry
      ? initialEntry.started + initialEntry.durationSec * 1000
      : (initialTimes?.endMs || startMs + 3600000)
  );

  const [selectedKey, setSelectedKey] = useState<string>(
    initialEntry ? initialEntry.issueKey : (detectedClockifyInfo?.key || '')
  );
  const [selectedSummary, setSelectedSummary] = useState<string>(
    initialEntry ? (initialEntry.issueSummary || '') : (detectedClockifyInfo?.summary || '')
  );
  const [comment, setComment] = useState<string>(
    initialEntry ? (initialEntry.comment || '') : (detectedClockifyInfo?.description || '')
  );

  const [scopeFilter, setScopeFilter] = useState<string>(config.worklogPickerPreset || 'my-open');
  const [searchTerm, setSearchTerm] = useState<string>('');
  const [issuesList, setIssuesList] = useState<JiraIssue[]>([]);
  const [loadingIssues, setLoadingIssues] = useState<boolean>(false);
  const [saving, setSaving] = useState<boolean>(false);
  const [statusMessage, setStatusMessage] = useState<string>('');

  const activeSite = activeTab === 2 ? config.jira2Site : config.jira1Site;
  const activeEmail = activeTab === 2 ? config.jira2Email : config.jira1Email;
  const activeToken = activeTab === 2 ? config.jira2Token : config.jira1Token;

  const loadIssues = async () => {
    if (!activeSite || !activeEmail || !activeToken) {
      setIssuesList([]);
      return;
    }
    setLoadingIssues(true);
    const res = await fetchAssignableIssues(activeSite, activeEmail, activeToken, scopeFilter);
    setLoadingIssues(false);
    if (res.ok) {
      setIssuesList(res.issues);
    } else {
      setStatusMessage(`Error cargando issues: ${res.error}`);
    }
  };

  useEffect(() => {
    loadIssues();
  }, [activeTab, scopeFilter]);

  // If detected ticket key, validate and auto-fill summary
  useEffect(() => {
    if (detectedClockifyInfo?.key && !selectedSummary) {
      validateIssueKey(activeSite, activeEmail, activeToken, detectedClockifyInfo.key).then((res) => {
        if (res.ok) {
          setSelectedKey(res.key);
          setSelectedSummary(res.summary);
        }
      });
    }
  }, [detectedClockifyInfo, activeTab]);

  // Sync state whenever modal opens or initialEntry/initialTimes changes
  useEffect(() => {
    if (initialEntry) {
      setActiveTab(initialEntry.instance);
      setStartMs(initialEntry.started);
      setEndMs(initialEntry.started + initialEntry.durationSec * 1000);
      setSelectedKey(initialEntry.issueKey);
      setSelectedSummary(initialEntry.issueSummary || '');
      setComment(initialEntry.comment || '');
    } else {
      if (detectedClockifyInfo?.targetInstance) {
        setActiveTab(detectedClockifyInfo.targetInstance);
      }
      const s = initialTimes?.startMs || Date.now();
      const e = initialTimes?.endMs || s + 3600000;
      setStartMs(s);
      setEndMs(e);
      setSelectedKey(detectedClockifyInfo?.key || '');
      setSelectedSummary(detectedClockifyInfo?.summary || '');
      setComment(detectedClockifyInfo?.description || '');
    }
    setStatusMessage('');
  }, [isOpen, initialEntry, initialTimes, detectedClockifyInfo]);

  const handleSearchEnter = async () => {
    const q = searchTerm.trim().toUpperCase();
    const match = q.match(/\b([A-Za-z][A-Za-z0-9_]+-\d+)\b/);
    if (match) {
      const key = match[1];
      const res = await validateIssueKey(activeSite, activeEmail, activeToken, key);
      if (res.ok) {
        setSelectedKey(res.key);
        setSelectedSummary(res.summary);
      }
    }
  };

  const durationSec = Math.max(60, Math.round((endMs - startMs) / 1000));
  const formatDuration = (sec: number) => {
    const h = Math.floor(sec / 3600);
    const m = Math.floor((sec % 3600) / 60);
    if (h > 0 && m > 0) return `${h}h ${m}m`;
    if (h > 0) return `${h}h`;
    return `${m}m`;
  };

  const formatHM = (ms: number) => {
    const d = new Date(ms);
    return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  };

  const handleTimeChange = (timeStr: string, isStart: boolean) => {
    const [hStr, mStr] = timeStr.split(':');
    const h = parseInt(hStr, 10);
    const m = parseInt(mStr, 10);
    if (isNaN(h) || isNaN(m)) return;

    const d = new Date(isStart ? startMs : endMs);
    d.setHours(h, m, 0, 0);
    const newMs = d.getTime();

    if (isStart) {
      if (newMs < endMs) setStartMs(newMs);
    } else {
      if (newMs > startMs) setEndMs(newMs);
    }
  };

  const handleSubmit = async () => {
    if (!selectedKey || endMs <= startMs) return;
    setSaving(true);
    setStatusMessage('');
    try {
      await onSave({
        instance: activeTab,
        issueKey: selectedKey,
        issueSummary: selectedSummary,
        started: new Date(startMs),
        durationSec,
        comment,
        worklogId: initialEntry?.id,
      });
      onClose();
    } catch (e: any) {
      setStatusMessage(`Error guardando: ${e.message || e}`);
    } finally {
      setSaving(false);
    }
  };

  const filteredIssues = issuesList.filter((it) => {
    const q = searchTerm.toLowerCase();
    return (
      it.key.toLowerCase().includes(q) ||
      it.summary.toLowerCase().includes(q) ||
      it.status.toLowerCase().includes(q)
    );
  });

  return (
    <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-50 p-4">
      <div className="bg-[#181825] border border-[#313244] rounded-xl shadow-2xl w-full max-w-2xl max-h-[90vh] flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-150">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-[#313244] bg-[#1e1e2e]">
          <h2 className="text-sm font-bold text-[#cdd6f4]">
            {isEdit
              ? 'Editar Worklog Jira'
              : detectedClockifyInfo
              ? 'Imputar en Jira desde Clockify'
              : 'Nuevo Worklog Jira'}
          </h2>
          <button
            onClick={onClose}
            className="p-1 text-[#a6adc8] hover:text-white rounded-lg hover:bg-[#313244] transition"
          >
            <X size={18} />
          </button>
        </div>

        {/* Smart Detection Banner */}
        {detectedClockifyInfo && (
          <div className="bg-[#89b4fa]/15 border-b border-[#89b4fa]/30 px-5 py-2.5 flex items-center justify-between gap-2.5">
            <div className="flex items-center gap-2.5">
              <Info size={18} className="text-[#89b4fa] shrink-0" />
              <div className="text-xs text-[#cdd6f4]">
                <span className="font-semibold text-[#89b4fa]">
                  💡 Se detectó el ticket {detectedClockifyInfo.key}
                </span>{' '}
                para {activeTab === 2 ? config.jira2Name || 'Jira 2' : config.jira1Name || 'Jira 1'}.
                Verificá los datos antes de confirmar:
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                const url = getJiraIssueUrl(activeSite, detectedClockifyInfo.key);
                if (url) openExternalUrl(url);
              }}
              className="px-2 py-1 bg-[#89b4fa]/20 hover:bg-[#89b4fa]/30 border border-[#89b4fa]/40 rounded text-[#89b4fa] text-[11px] font-semibold flex items-center gap-1 shrink-0"
              title="Abrir ticket en el navegador"
            >
              <span>Ver en Jira</span>
              <ExternalLink size={11} />
            </button>
          </div>
        )}

        <div className="p-5 flex-1 overflow-y-auto space-y-4">
          {/* Time and Duration Row */}
          <div className="flex flex-wrap items-center justify-between gap-3 bg-[#11111b] p-3 rounded-lg border border-[#313244]">
            <div className="flex items-center gap-2">
              <span className="text-xs text-[#a6adc8]">Inicio:</span>
              <button
                onClick={() => setStartMs((prev) => Math.min(prev - 1800000, endMs - 1800000))}
                className="p-1 text-[#a6adc8] hover:text-white hover:bg-[#313244] rounded"
              >
                <Minus size={12} />
              </button>
              <input
                type="time"
                value={formatHM(startMs)}
                onChange={(e) => handleTimeChange(e.target.value, true)}
                className="bg-[#181825] border border-[#313244] text-xs font-mono px-2 py-1 rounded text-[#cdd6f4] w-20 text-center"
              />
              <button
                onClick={() => setStartMs((prev) => Math.min(prev + 1800000, endMs - 1800000))}
                className="p-1 text-[#a6adc8] hover:text-white hover:bg-[#313244] rounded"
              >
                <Plus size={12} />
              </button>
            </div>

            <div className="flex items-center gap-2">
              <span className="text-xs text-[#a6adc8]">Fin:</span>
              <button
                onClick={() => setEndMs((prev) => Math.max(prev - 1800000, startMs + 1800000))}
                className="p-1 text-[#a6adc8] hover:text-white hover:bg-[#313244] rounded"
              >
                <Minus size={12} />
              </button>
              <input
                type="time"
                value={formatHM(endMs)}
                onChange={(e) => handleTimeChange(e.target.value, false)}
                className="bg-[#181825] border border-[#313244] text-xs font-mono px-2 py-1 rounded text-[#cdd6f4] w-20 text-center"
              />
              <button
                onClick={() => setEndMs((prev) => prev + 1800000)}
                className="p-1 text-[#a6adc8] hover:text-white hover:bg-[#313244] rounded"
              >
                <Plus size={12} />
              </button>
            </div>

            <div className="text-xs font-bold text-[#89b4fa] bg-[#89b4fa]/10 px-2.5 py-1 rounded border border-[#89b4fa]/20">
              Duración: {formatDuration(durationSec)}
            </div>
          </div>

          {/* Jira Instance Tabs (if 2nd Jira enabled) */}
          {config.jira2Enabled && !isEdit && (
            <div className="flex border-b border-[#313244]">
              <button
                onClick={() => setActiveTab(1)}
                className={`flex-1 py-2 text-xs font-bold border-b-2 transition ${
                  activeTab === 1
                    ? 'border-[#42a5f5] text-[#42a5f5]'
                    : 'border-transparent text-[#a6adc8] hover:text-[#cdd6f4]'
                }`}
              >
                {config.jira1Name || 'Jira 1'}
              </button>
              <button
                onClick={() => setActiveTab(2)}
                className={`flex-1 py-2 text-xs font-bold border-b-2 transition ${
                  activeTab === 2
                    ? 'border-[#26a69a] text-[#26a69a]'
                    : 'border-transparent text-[#a6adc8] hover:text-[#cdd6f4]'
                }`}
              >
                {config.jira2Name || 'Jira 2'}
              </button>
            </div>
          )}

          {/* Issue Picker Controls */}
          {!isEdit && (
            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                {/* Search Bar */}
                <div className="relative flex-1 min-w-[200px]">
                  <Search size={14} className="absolute left-2.5 top-2.5 text-[#6c7086]" />
                  <input
                    type="text"
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && handleSearchEnter()}
                    placeholder="Filtrar o escribir ticket (ej. PS-215)..."
                    className="w-full bg-[#11111b] border border-[#313244] rounded-lg pl-8 pr-3 py-1.5 text-xs text-[#cdd6f4] placeholder-[#6c7086] focus:outline-none focus:border-[#89b4fa]"
                  />
                </div>

                {/* Scope selector */}
                <select
                  value={scopeFilter}
                  onChange={(e) => setScopeFilter(e.target.value)}
                  className="bg-[#11111b] border border-[#313244] text-xs text-[#cdd6f4] px-2.5 py-1.5 rounded-lg focus:outline-none"
                >
                  <option value="my-open">Mis abiertas</option>
                  <option value="my-all">Mis tareas (todas)</option>
                  <option value="all-open">Todas abiertas (equipo)</option>
                  <option value="all-recent">Recientes de todos</option>
                  <option value="custom">JQL Configurado</option>
                </select>

                <button
                  onClick={loadIssues}
                  disabled={loadingIssues}
                  className="p-1.5 bg-[#11111b] border border-[#313244] hover:bg-[#313244] rounded-lg text-[#a6adc8] hover:text-white transition"
                  title="Recargar tickets"
                >
                  <RefreshCw size={14} className={loadingIssues ? 'animate-spin' : ''} />
                </button>
              </div>

              {/* Recent Issues Chips */}
              {recentIssues.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5 pt-1">
                  <span className="text-[11px] text-[#6c7086]">Recientes:</span>
                  {recentIssues.map((r) => (
                    <button
                      key={r.key}
                      onClick={() => {
                        setSelectedKey(r.key);
                        setSelectedSummary(r.summary);
                      }}
                      className={`text-[11px] font-mono px-2 py-0.5 rounded border transition ${
                        selectedKey === r.key
                          ? 'bg-[#89b4fa]/30 border-[#89b4fa] text-white font-bold'
                          : 'bg-[#11111b] border-[#313244] text-[#a6adc8] hover:text-[#cdd6f4]'
                      }`}
                      title={r.summary}
                    >
                      {r.key}
                    </button>
                  ))}
                </div>
              )}

              {/* Issues List Scrollbox */}
              <div className="max-h-44 overflow-y-auto border border-[#313244] rounded-lg bg-[#11111b] divide-y divide-[#313244]/40">
                {loadingIssues ? (
                  <div className="p-4 text-xs text-[#6c7086] text-center">Cargando tickets...</div>
                ) : filteredIssues.length === 0 ? (
                  <div className="p-4 text-xs text-[#6c7086] text-center">
                    No se encontraron tickets. Probá cambiando el filtro o escribí el código y presioná Enter.
                  </div>
                ) : (
                  filteredIssues.map((issue) => (
                    <div
                      key={issue.key}
                      onClick={() => {
                        setSelectedKey(issue.key);
                        setSelectedSummary(issue.summary);
                      }}
                      className={`flex items-center justify-between p-2 cursor-pointer text-xs transition ${
                        selectedKey === issue.key
                          ? 'bg-[#89b4fa]/20 text-white font-semibold'
                          : 'hover:bg-[#181825] text-[#cdd6f4]'
                      }`}
                    >
                      <div className="flex items-center gap-2 truncate flex-1">
                        <span className="font-mono text-[11px] text-[#89b4fa] font-bold">{issue.key}</span>
                        <span className="truncate">{issue.summary}</span>
                      </div>
                      <div className="flex items-center gap-2 shrink-0 text-[11px] text-[#a6adc8]">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            const url = getJiraIssueUrl(activeSite, issue.key);
                            if (url) openExternalUrl(url);
                          }}
                          className="p-1 hover:bg-[#313244] hover:text-[#89b4fa] rounded transition"
                          title="Abrir en Jira (navegador)"
                        >
                          <ExternalLink size={12} />
                        </button>
                        <span className="bg-[#313244] px-1.5 py-0.5 rounded text-[10px]">
                          {issue.status}
                        </span>
                        {selectedKey === issue.key && <Check size={14} className="text-[#a6e3a1]" />}
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {/* Selected Ticket Echo with External Link */}
          {selectedKey && (
            <div className="p-2.5 bg-[#89b4fa]/10 border border-[#89b4fa]/30 rounded-lg text-xs flex items-center justify-between gap-2">
              <div className="truncate">
                <span className="font-bold text-[#89b4fa] font-mono">{selectedKey}:</span>{' '}
                <span className="text-[#cdd6f4]">{selectedSummary || '(Sin título)'}</span>
              </div>
              <button
                type="button"
                onClick={() => {
                  const url = getJiraIssueUrl(activeSite, selectedKey);
                  if (url) openExternalUrl(url);
                }}
                className="px-2 py-1 bg-[#89b4fa]/20 hover:bg-[#89b4fa]/30 text-[#89b4fa] rounded text-[11px] font-semibold flex items-center gap-1 shrink-0 border border-[#89b4fa]/40 transition"
                title="Abrir ticket en el navegador"
              >
                <span>Abrir en Jira</span>
                <ExternalLink size={11} />
              </button>
            </div>
          )}

          {/* Comment / Description */}
          <div className="space-y-1">
            <label className="text-xs text-[#a6adc8] font-medium">Comentario / Descripción:</label>
            <textarea
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              rows={3}
              placeholder="Notas opcionales sobre lo que hiciste..."
              className="w-full bg-[#11111b] border border-[#313244] rounded-lg p-2.5 text-xs text-[#cdd6f4] placeholder-[#6c7086] focus:outline-none focus:border-[#89b4fa]"
            />
          </div>

          {statusMessage && (
            <div className="text-xs text-red-400 bg-red-950/40 p-2 rounded border border-red-800">
              {statusMessage}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between px-5 py-3 border-t border-[#313244] bg-[#1e1e2e]">
          <div>
            {isEdit && onDelete && (
              <button
                onClick={async () => {
                  if (initialEntry) {
                    setSaving(true);
                    await onDelete(initialEntry.instance, initialEntry.issueKey, initialEntry.id);
                    onClose();
                  }
                }}
                disabled={saving}
                className="px-3 py-1.5 text-xs font-medium text-red-400 hover:bg-red-500/20 rounded-lg transition"
              >
                Eliminar
              </button>
            )}
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={onClose}
              className="px-3.5 py-1.5 text-xs font-medium text-[#a6adc8] hover:text-white hover:bg-[#313244] rounded-lg transition"
            >
              Cancelar
            </button>
            <button
              onClick={handleSubmit}
              disabled={saving || !selectedKey || endMs <= startMs}
              className="px-4 py-1.5 text-xs font-bold bg-[#89b4fa] hover:bg-[#b4befe] text-[#11111b] rounded-lg shadow transition disabled:opacity-50"
            >
              {saving
                ? 'Guardando...'
                : isEdit
                ? 'Guardar'
                : detectedClockifyInfo
                ? 'Imputar en Jira'
                : 'Crear Worklog'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
