import React, { useState } from 'react';
import { AppConfig, ClockifyEntry, ClockifyProject, ClockifyTag } from '../types';
import { X, ArrowRight, Minus, Plus, Tag as TagIcon, Check } from 'lucide-react';

interface ClockifyModalProps {
  isOpen: boolean;
  onClose: () => void;
  config: AppConfig;
  initialEntry?: ClockifyEntry | null;
  initialTimes?: { startMs: number; endMs: number } | null;
  projects: ClockifyProject[];
  tags: ClockifyTag[];
  onSave: (entry: {
    start: Date;
    end: Date;
    description: string;
    projectId: string;
    tagIds: string[];
    billable: boolean;
    entryId?: string;
  }) => Promise<void>;
  onDelete?: (entryId: string) => Promise<void>;
  onSendToJira?: (entry: ClockifyEntry) => void;
}

export const ClockifyModal: React.FC<ClockifyModalProps> = ({
  isOpen,
  onClose,
  config,
  initialEntry,
  initialTimes,
  projects,
  tags,
  onSave,
  onDelete,
  onSendToJira,
}) => {
  if (!isOpen) return null;

  const isEdit = !!initialEntry;

  const [startMs, setStartMs] = useState<number>(
    initialEntry ? initialEntry.started : (initialTimes?.startMs || Date.now())
  );
  const [endMs, setEndMs] = useState<number>(
    initialEntry
      ? initialEntry.started + initialEntry.durationSec * 1000
      : (initialTimes?.endMs || startMs + 3600000)
  );

  const [description, setDescription] = useState<string>(initialEntry ? initialEntry.description : '');
  const [projectId, setProjectId] = useState<string>(
    initialEntry?.projectId || config.clockifyDefaultProjectId || ''
  );
  const [selectedTags, setSelectedTags] = useState<string[]>(initialEntry?.tagIds || []);
  const [billable, setBillable] = useState<boolean>(
    initialEntry ? initialEntry.billable : config.clockifyBillableDefault !== false
  );

  // Sync state whenever modal opens or initialEntry/initialTimes changes
  React.useEffect(() => {
    if (initialEntry) {
      setStartMs(initialEntry.started);
      setEndMs(initialEntry.started + initialEntry.durationSec * 1000);
      setDescription(initialEntry.description || '');
      setProjectId(initialEntry.projectId || config.clockifyDefaultProjectId || '');
      setSelectedTags(initialEntry.tagIds || []);
      setBillable(initialEntry.billable);
    } else {
      const s = initialTimes?.startMs || Date.now();
      const e = initialTimes?.endMs || s + 3600000;
      setStartMs(s);
      setEndMs(e);
      setDescription('');
      setProjectId(config.clockifyDefaultProjectId || '');
      setSelectedTags([]);
      setBillable(config.clockifyBillableDefault !== false);
    }
    setErrorMsg('');
  }, [isOpen, initialEntry, initialTimes, config]);

  const [saving, setSaving] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string>('');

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

  const toggleTag = (id: string) => {
    if (selectedTags.includes(id)) {
      setSelectedTags(selectedTags.filter((t) => t !== id));
    } else {
      setSelectedTags([...selectedTags, id]);
    }
  };

  const handleSubmit = async () => {
    if (endMs <= startMs) return;
    setSaving(true);
    setErrorMsg('');
    try {
      await onSave({
        start: new Date(startMs),
        end: new Date(endMs),
        description,
        projectId,
        tagIds: selectedTags,
        billable,
        entryId: initialEntry?.id,
      });
      onClose();
    } catch (e: any) {
      setErrorMsg(e.message || 'Error guardando en Clockify');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-50 p-4">
      <div className="bg-[#181825] border border-[#313244] rounded-xl shadow-2xl w-full max-w-xl max-h-[90vh] flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-150">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-[#313244] bg-[#1e1e2e]">
          <h2 className="text-sm font-bold text-[#cdd6f4]">
            {isEdit ? 'Editar Entrada Clockify' : 'Nueva Entrada Clockify'}
          </h2>
          <button
            onClick={onClose}
            className="p-1 text-[#a6adc8] hover:text-white rounded-lg hover:bg-[#313244] transition"
          >
            <X size={18} />
          </button>
        </div>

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

            <div className="text-xs font-bold text-[#a6e3a1] bg-[#a6e3a1]/10 px-2.5 py-1 rounded border border-[#a6e3a1]/20">
              Duración: {formatDuration(durationSec)}
            </div>
          </div>

          {/* Project Dropdown */}
          <div className="space-y-1">
            <label className="text-xs text-[#a6adc8] font-medium">Proyecto:</label>
            <select
              value={projectId}
              onChange={(e) => setProjectId(e.target.value)}
              className="w-full bg-[#11111b] border border-[#313244] rounded-lg p-2.5 text-xs text-[#cdd6f4] focus:outline-none focus:border-[#a6e3a1]"
            >
              <option value="">(Sin proyecto)</option>
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </div>

          {/* Tags Chips */}
          {tags.length > 0 && (
            <div className="space-y-1.5">
              <label className="text-xs text-[#a6adc8] font-medium flex items-center gap-1">
                <TagIcon size={12} /> Tags:
              </label>
              <div className="flex flex-wrap gap-1.5">
                {tags.map((t) => {
                  const isSelected = selectedTags.includes(t.id);
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => toggleTag(t.id)}
                      className={`text-xs px-2.5 py-1 rounded-full border transition flex items-center gap-1 ${
                        isSelected
                          ? 'bg-[#89b4fa]/20 border-[#89b4fa] text-[#89b4fa] font-semibold'
                          : 'bg-[#11111b] border-[#313244] text-[#a6adc8] hover:text-white'
                      }`}
                    >
                      {t.name}
                      {isSelected && <Check size={11} />}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Billable Checkbox */}
          <div className="flex items-center gap-2">
            <input
              type="checkbox"
              id="billableCheck"
              checked={billable}
              onChange={(e) => setBillable(e.target.checked)}
              className="rounded bg-[#11111b] border-[#313244] text-[#a6e3a1] focus:ring-0"
            />
            <label htmlFor="billableCheck" className="text-xs text-[#cdd6f4] cursor-pointer">
              Facturable (Billable)
            </label>
          </div>

          {/* Description */}
          <div className="space-y-1">
            <label className="text-xs text-[#a6adc8] font-medium">Descripción / Ticket:</label>
            <textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              rows={3}
              placeholder="Qué hiciste en este intervalo (ej. PS-215: Corrección de bug)..."
              className="w-full bg-[#11111b] border border-[#313244] rounded-lg p-2.5 text-xs text-[#cdd6f4] placeholder-[#6c7086] focus:outline-none focus:border-[#a6e3a1]"
            />
          </div>

          {errorMsg && (
            <div className="text-xs text-red-400 bg-red-950/40 p-2 rounded border border-red-800">
              {errorMsg}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between px-5 py-3 border-t border-[#313244] bg-[#1e1e2e]">
          <div className="flex items-center gap-2">
            {isEdit && onSendToJira && (
              <button
                onClick={() => {
                  if (initialEntry) {
                    onClose();
                    onSendToJira(initialEntry);
                  }
                }}
                className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold bg-[#89b4fa]/20 hover:bg-[#89b4fa]/30 border border-[#89b4fa]/50 text-[#89b4fa] rounded-lg transition"
                title="Abrir modal para imputar en Jira"
              >
                <ArrowRight size={13} />
                Imputar en Jira…
              </button>
            )}

            {isEdit && onDelete && (
              <button
                onClick={async () => {
                  if (initialEntry) {
                    setSaving(true);
                    await onDelete(initialEntry.id);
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
              disabled={saving || endMs <= startMs}
              className="px-4 py-1.5 text-xs font-bold bg-[#a6e3a1] hover:bg-[#94e2d5] text-[#11111b] rounded-lg shadow transition disabled:opacity-50"
            >
              {saving ? 'Guardando...' : isEdit ? 'Guardar' : 'Crear Entrada'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
