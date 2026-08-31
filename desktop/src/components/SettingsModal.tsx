import React, { useState } from 'react';
import { AppConfig } from '../types';
import { getMyself } from '../services/jira';
import { getUser } from '../services/clockify';
import { testGoogleCalendar } from '../services/googleCalendar';
import { X, Check, Save, Key, Globe, Sparkles, Calendar as CalendarIcon, ShieldCheck } from 'lucide-react';

interface SettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  config: AppConfig;
  onSave: (newConfig: AppConfig) => Promise<void>;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  isOpen,
  onClose,
  config,
  onSave,
}) => {
  if (!isOpen) return null;

  const [activeTab, setActiveTab] = useState<'general' | 'jira1' | 'jira2' | 'clockify' | 'google'>('general');
  const [form, setForm] = useState<AppConfig>({ ...config });
  const [saving, setSaving] = useState(false);
  const [testResult, setTestResult] = useState<{ msg: string; ok: boolean } | null>(null);

  const colorsPalette = [
    '#42a5f5', '#26a69a', '#ab47bc', '#ec407a', '#ef5350',
    '#ffa726', '#8d6e63', '#78909c', '#66bb6a', '#5c6bc0'
  ];

  const handleTestJira = async (instance: 1 | 2) => {
    setTestResult(null);
    const site = instance === 1 ? form.jira1Site : form.jira2Site;
    const email = instance === 1 ? form.jira1Email : form.jira2Email;
    const token = instance === 1 ? form.jira1Token : form.jira2Token;
    const name = instance === 1 ? (form.jira1Name || 'Jira 1') : (form.jira2Name || 'Jira 2');

    if (!site || !email || !token) {
      setTestResult({ msg: `Completá URL, Email y Token de ${name} antes de probar.`, ok: false });
      return;
    }

    const accountId = await getMyself(site, email, token);
    if (accountId) {
      setTestResult({ msg: `✓ Conexión exitosa con ${name}. Account ID: ${accountId}`, ok: true });
    } else {
      setTestResult({ msg: `✗ Error al conectar con ${name}. Revisá la URL, el Email y el Token.`, ok: false });
    }
  };

  const handleTestClockify = async () => {
    setTestResult(null);
    if (!form.clockifyApiKey) {
      setTestResult({ msg: 'Completá la API key de Clockify antes de probar.', ok: false });
      return;
    }
    const res = await getUser(form.clockifyApiKey);
    if (res.ok) {
      setForm((prev) => ({
        ...prev,
        clockifyUserId: res.userId || prev.clockifyUserId,
        clockifyWorkspaceId: res.defaultWorkspace || prev.clockifyWorkspaceId,
      }));
      setTestResult({ msg: `✓ Conexión exitosa con Clockify. Workspace ID: ${res.defaultWorkspace || 'detectado'}`, ok: true });
    } else {
      setTestResult({ msg: `✗ Error al conectar con Clockify: ${res.error}`, ok: false });
    }
  };

  const handleTestGoogle = async () => {
    setTestResult(null);
    const res = await testGoogleCalendar(
      form.googleClientId,
      form.googleClientSecret,
      form.googleRefreshToken,
      form.googleCalendarIds
    );
    setTestResult({ msg: res.msg, ok: res.ok });
  };

  const calColors = (form.googleCalendarColors || '#e74c3c,#3498db,#2ecc71')
    .split(',')
    .map((s) => s.trim() || '#e74c3c');

  const updateCalColor = (index: number, color: string) => {
    const arr = [...calColors];
    while (arr.length < 3) arr.push('#e74c3c');
    arr[index] = color;
    setForm({ ...form, googleCalendarColors: arr.join(',') });
  };

  const handleSave = async () => {
    setSaving(true);
    await onSave(form);
    setSaving(false);
    onClose();
  };

  return (
    <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-50 p-4">
      <div className="bg-[#181825] border border-[#313244] rounded-xl shadow-2xl w-full max-w-2xl max-h-[90vh] flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-150">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-[#313244] bg-[#1e1e2e]">
          <h2 className="text-sm font-bold text-[#cdd6f4]">Configuración</h2>
          <button
            onClick={onClose}
            className="p-1 text-[#a6adc8] hover:text-white rounded-lg hover:bg-[#313244] transition"
          >
            <X size={18} />
          </button>
        </div>

        {/* Navigation Tabs */}
        <div className="flex border-b border-[#313244] bg-[#11111b] px-4 text-xs font-semibold overflow-x-auto">
          <button
            onClick={() => { setActiveTab('general'); setTestResult(null); }}
            className={`py-2.5 px-3 border-b-2 transition whitespace-nowrap ${
              activeTab === 'general'
                ? 'border-[#89b4fa] text-[#89b4fa]'
                : 'border-transparent text-[#a6adc8] hover:text-[#cdd6f4]'
            }`}
          >
            General
          </button>
          <button
            onClick={() => { setActiveTab('jira1'); setTestResult(null); }}
            className={`py-2.5 px-3 border-b-2 transition whitespace-nowrap ${
              activeTab === 'jira1'
                ? 'border-[#42a5f5] text-[#42a5f5]'
                : 'border-transparent text-[#a6adc8] hover:text-[#cdd6f4]'
            }`}
          >
            Jira 1 ({form.jira1Name || 'Sin etiqueta'})
          </button>
          <button
            onClick={() => { setActiveTab('jira2'); setTestResult(null); }}
            className={`py-2.5 px-3 border-b-2 transition whitespace-nowrap ${
              activeTab === 'jira2'
                ? 'border-[#26a69a] text-[#26a69a]'
                : 'border-transparent text-[#a6adc8] hover:text-[#cdd6f4]'
            }`}
          >
            Jira 2 ({form.jira2Name || 'Sin etiqueta'})
          </button>
          <button
            onClick={() => { setActiveTab('clockify'); setTestResult(null); }}
            className={`py-2.5 px-3 border-b-2 transition whitespace-nowrap ${
              activeTab === 'clockify'
                ? 'border-[#66bb6a] text-[#66bb6a]'
                : 'border-transparent text-[#a6adc8] hover:text-[#cdd6f4]'
            }`}
          >
            Clockify
          </button>
          <button
            onClick={() => { setActiveTab('google'); setTestResult(null); }}
            className={`py-2.5 px-3 border-b-2 transition whitespace-nowrap ${
              activeTab === 'google'
                ? 'border-[#f38ba8] text-[#f38ba8]'
                : 'border-transparent text-[#a6adc8] hover:text-[#cdd6f4]'
            }`}
          >
            Google Cal
          </button>
        </div>

        {/* Tab Contents */}
        <div className="p-5 flex-1 overflow-y-auto space-y-4 text-xs">
          {/* GENERAL TAB */}
          {activeTab === 'general' && (
            <div className="space-y-3">
              <div>
                <label className="block text-[#a6adc8] font-medium mb-1">Modo de vista:</label>
                <div className="flex gap-4">
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="radio"
                      name="viewMode"
                      checked={form.worklogViewMode === '9h'}
                      onChange={() => setForm({ ...form, worklogViewMode: '9h' })}
                      className="text-[#89b4fa]"
                    />
                    <span>9h (09:00 – 18:00)</span>
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="radio"
                      name="viewMode"
                      checked={form.worklogViewMode === '24h'}
                      onChange={() => setForm({ ...form, worklogViewMode: '24h' })}
                      className="text-[#89b4fa]"
                    />
                    <span>24h (00:00 – 24:00)</span>
                  </label>
                </div>
              </div>

              <div>
                <label className="block text-[#a6adc8] font-medium mb-1">Objetivo diario de horas:</label>
                <input
                  type="number"
                  min="0"
                  max="24"
                  value={form.worklogDailyTargetHours}
                  onChange={(e) => setForm({ ...form, worklogDailyTargetHours: parseFloat(e.target.value) || 8 })}
                  className="w-32 bg-[#11111b] border border-[#313244] rounded px-2.5 py-1.5 text-[#cdd6f4]"
                />
              </div>

              <div>
                <label className="block text-[#a6adc8] font-medium mb-1">Filtro de tareas en modal:</label>
                <select
                  value={form.worklogPickerPreset}
                  onChange={(e: any) => setForm({ ...form, worklogPickerPreset: e.target.value })}
                  className="w-full bg-[#11111b] border border-[#313244] rounded p-2 text-[#cdd6f4]"
                >
                  <option value="my-open">Mis tareas abiertas (por defecto)</option>
                  <option value="my-all">Mis tareas (abiertas + cerradas históricas)</option>
                  <option value="all-open">Todas las tareas abiertas (cualquier asignado)</option>
                  <option value="all-recent">Todas las tareas recientes (últimos 30 días)</option>
                  <option value="custom">JQL Personalizado</option>
                </select>
              </div>

              {form.worklogPickerPreset === 'custom' && (
                <div>
                  <label className="block text-[#a6adc8] font-medium mb-1">JQL Personalizado:</label>
                  <input
                    type="text"
                    value={form.worklogIssueJql}
                    onChange={(e) => setForm({ ...form, worklogIssueJql: e.target.value })}
                    className="w-full bg-[#11111b] border border-[#313244] rounded p-2 text-[#cdd6f4]"
                  />
                </div>
              )}

              <div className="pt-2 border-t border-[#313244] space-y-2">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.worklogShowSprintGauges}
                    onChange={(e) => setForm({ ...form, worklogShowSprintGauges: e.target.checked })}
                    className="text-[#89b4fa]"
                  />
                  <span>Mostrar panel inferior (anillos de sprint, tabla de tareas y heatmap)</span>
                </label>
              </div>
            </div>
          )}

          {/* JIRA 1 TAB */}
          {activeTab === 'jira1' && (
            <div className="space-y-3">
              <div>
                <label className="block text-[#a6adc8] font-medium mb-1">Nombre / Etiqueta personalizada (Jira 1):</label>
                <input
                  type="text"
                  value={form.jira1Name}
                  onChange={(e) => setForm({ ...form, jira1Name: e.target.value })}
                  placeholder="ej. COMARB"
                  className="w-full bg-[#11111b] border border-[#313244] rounded p-2 text-[#cdd6f4]"
                />
              </div>

              <div>
                <label className="block text-[#a6adc8] font-medium mb-1">URL del sitio Jira 1:</label>
                <input
                  type="text"
                  value={form.jira1Site}
                  onChange={(e) => setForm({ ...form, jira1Site: e.target.value })}
                  placeholder="https://comarb.atlassian.net"
                  className="w-full bg-[#11111b] border border-[#313244] rounded p-2 text-[#cdd6f4]"
                />
              </div>

              <div>
                <label className="block text-[#a6adc8] font-medium mb-1">Email:</label>
                <input
                  type="email"
                  value={form.jira1Email}
                  onChange={(e) => setForm({ ...form, jira1Email: e.target.value })}
                  placeholder="tu.usuario@peperina.io"
                  className="w-full bg-[#11111b] border border-[#313244] rounded p-2 text-[#cdd6f4]"
                />
              </div>

              <div>
                <label className="block text-[#a6adc8] font-medium mb-1">API Token:</label>
                <input
                  type="password"
                  value={form.jira1Token}
                  onChange={(e) => setForm({ ...form, jira1Token: e.target.value })}
                  placeholder="ATATT3xFf..."
                  className="w-full bg-[#11111b] border border-[#313244] rounded p-2 text-[#cdd6f4] font-mono"
                />
              </div>

              <div>
                <label className="block text-[#a6adc8] font-medium mb-1">Color de bloques ({form.jira1Name || 'Jira 1'}):</label>
                <div className="flex items-center gap-2">
                  <input
                    type="color"
                    value={form.jira1BlockColor}
                    onChange={(e) => setForm({ ...form, jira1BlockColor: e.target.value })}
                    className="w-8 h-8 rounded border border-[#313244] cursor-pointer bg-transparent"
                  />
                  <div className="flex gap-1">
                    {colorsPalette.map((c) => (
                      <button
                        key={c}
                        type="button"
                        onClick={() => setForm({ ...form, jira1BlockColor: c })}
                        className="w-5 h-5 rounded-full border border-white/20"
                        style={{ backgroundColor: c }}
                      />
                    ))}
                  </div>
                </div>
              </div>

              <div>
                <label className="block text-[#a6adc8] font-medium mb-1">ID Proyecto Clockify asociado ({form.jira1Name || 'Jira 1'} →):</label>
                <input
                  type="text"
                  value={form.jira1ClockifyProjectId}
                  onChange={(e) => setForm({ ...form, jira1ClockifyProjectId: e.target.value })}
                  placeholder="ID opcional para sync Jira → Clockify"
                  className="w-full bg-[#11111b] border border-[#313244] rounded p-2 text-[#cdd6f4]"
                />
              </div>

              <div className="pt-2">
                <button
                  type="button"
                  onClick={() => handleTestJira(1)}
                  className="px-3 py-1.5 bg-[#42a5f5]/20 hover:bg-[#42a5f5]/30 border border-[#42a5f5]/50 text-[#42a5f5] rounded font-semibold transition"
                >
                  Probar Conexión Jira 1 ({form.jira1Name || 'Jira 1'})
                </button>
              </div>
            </div>
          )}

          {/* JIRA 2 TAB */}
          {activeTab === 'jira2' && (
            <div className="space-y-3">
              <label className="flex items-center gap-2 cursor-pointer pb-2 border-b border-[#313244]">
                <input
                  type="checkbox"
                  checked={form.jira2Enabled}
                  onChange={(e) => setForm({ ...form, jira2Enabled: e.target.checked })}
                  className="text-[#26a69a]"
                />
                <span className="font-bold text-[#cdd6f4]">Habilitar segunda instancia de Jira (Jira 2)</span>
              </label>

              {form.jira2Enabled && (
                <>
                  <div>
                    <label className="block text-[#a6adc8] font-medium mb-1">Nombre / Etiqueta personalizada (Jira 2):</label>
                    <input
                      type="text"
                      value={form.jira2Name}
                      onChange={(e) => setForm({ ...form, jira2Name: e.target.value })}
                      placeholder="ej. TOYOTA o Peperina"
                      className="w-full bg-[#11111b] border border-[#313244] rounded p-2 text-[#cdd6f4]"
                    />
                  </div>

                  <div>
                    <label className="block text-[#a6adc8] font-medium mb-1">URL del sitio Jira 2:</label>
                    <input
                      type="text"
                      value={form.jira2Site}
                      onChange={(e) => setForm({ ...form, jira2Site: e.target.value })}
                      placeholder="https://peperina-software.atlassian.net"
                      className="w-full bg-[#11111b] border border-[#313244] rounded p-2 text-[#cdd6f4]"
                    />
                  </div>

                  <div>
                    <label className="block text-[#a6adc8] font-medium mb-1">Email:</label>
                    <input
                      type="email"
                      value={form.jira2Email}
                      onChange={(e) => setForm({ ...form, jira2Email: e.target.value })}
                      placeholder="tu.usuario@peperina.io"
                      className="w-full bg-[#11111b] border border-[#313244] rounded p-2 text-[#cdd6f4]"
                    />
                  </div>

                  <div>
                    <label className="block text-[#a6adc8] font-medium mb-1">API Token:</label>
                    <input
                      type="password"
                      value={form.jira2Token}
                      onChange={(e) => setForm({ ...form, jira2Token: e.target.value })}
                      placeholder="ATATT3xFf..."
                      className="w-full bg-[#11111b] border border-[#313244] rounded p-2 text-[#cdd6f4] font-mono"
                    />
                  </div>

                  <div>
                    <label className="block text-[#a6adc8] font-medium mb-1">Color de bloques ({form.jira2Name || 'Jira 2'}):</label>
                    <div className="flex items-center gap-2">
                      <input
                        type="color"
                        value={form.jira2BlockColor}
                        onChange={(e) => setForm({ ...form, jira2BlockColor: e.target.value })}
                        className="w-8 h-8 rounded border border-[#313244] cursor-pointer bg-transparent"
                      />
                      <div className="flex gap-1">
                        {colorsPalette.map((c) => (
                          <button
                            key={c}
                            type="button"
                            onClick={() => setForm({ ...form, jira2BlockColor: c })}
                            className="w-5 h-5 rounded-full border border-white/20"
                            style={{ backgroundColor: c }}
                          />
                        ))}
                      </div>
                    </div>
                  </div>

                  <div>
                    <label className="block text-[#a6adc8] font-medium mb-1">ID Proyecto Clockify asociado ({form.jira2Name || 'Jira 2'} →):</label>
                    <input
                      type="text"
                      value={form.jira2ClockifyProjectId}
                      onChange={(e) => setForm({ ...form, jira2ClockifyProjectId: e.target.value })}
                      placeholder="ID opcional para sync Jira 2 → Clockify"
                      className="w-full bg-[#11111b] border border-[#313244] rounded p-2 text-[#cdd6f4]"
                    />
                  </div>

                  <div className="pt-2">
                    <button
                      type="button"
                      onClick={() => handleTestJira(2)}
                      className="px-3 py-1.5 bg-[#26a69a]/20 hover:bg-[#26a69a]/30 border border-[#26a69a]/50 text-[#26a69a] rounded font-semibold transition"
                    >
                      Probar Conexión Jira 2 ({form.jira2Name || 'Jira 2'})
                    </button>
                  </div>
                </>
              )}
            </div>
          )}

          {/* CLOCKIFY TAB */}
          {activeTab === 'clockify' && (
            <div className="space-y-3">
              <div>
                <label className="block text-[#a6adc8] font-medium mb-1">API Key de Clockify:</label>
                <input
                  type="password"
                  value={form.clockifyApiKey}
                  onChange={(e) => setForm({ ...form, clockifyApiKey: e.target.value })}
                  placeholder="Generada en Clockify -> Perfil -> Settings -> API"
                  className="w-full bg-[#11111b] border border-[#313244] rounded p-2 text-[#cdd6f4] font-mono"
                />
              </div>

              <div>
                <label className="block text-[#a6adc8] font-medium mb-1">Color de bloques Clockify:</label>
                <div className="flex items-center gap-2">
                  <input
                    type="color"
                    value={form.clockifyBlockColor}
                    onChange={(e) => setForm({ ...form, clockifyBlockColor: e.target.value })}
                    className="w-8 h-8 rounded border border-[#313244] cursor-pointer bg-transparent"
                  />
                  <div className="flex gap-1">
                    {colorsPalette.map((c) => (
                      <button
                        key={c}
                        type="button"
                        onClick={() => setForm({ ...form, clockifyBlockColor: c })}
                        className="w-5 h-5 rounded-full border border-white/20"
                        style={{ backgroundColor: c }}
                      />
                    ))}
                  </div>
                </div>
              </div>

              <div className="pt-2">
                <button
                  type="button"
                  onClick={handleTestClockify}
                  className="px-3 py-1.5 bg-[#66bb6a]/20 hover:bg-[#66bb6a]/30 border border-[#66bb6a]/50 text-[#66bb6a] rounded font-semibold transition"
                >
                  Probar Conexión Clockify
                </button>
              </div>
            </div>
          )}

          {/* GOOGLE CALENDAR TAB */}
          {activeTab === 'google' && (
            <div className="space-y-3">
              <label className="flex items-center gap-2 cursor-pointer pb-2 border-b border-[#313244]">
                <input
                  type="checkbox"
                  checked={form.googleCalEnabled}
                  onChange={(e) => setForm({ ...form, googleCalEnabled: e.target.checked })}
                  className="text-[#f38ba8]"
                />
                <span className="font-bold text-[#cdd6f4]">Habilitar proyección de Google Calendar</span>
              </label>

              {form.googleCalEnabled && (
                <>
                  <div>
                    <label className="block text-[#a6adc8] font-medium mb-1">Client ID:</label>
                    <input
                      type="text"
                      value={form.googleClientId}
                      onChange={(e) => setForm({ ...form, googleClientId: e.target.value })}
                      className="w-full bg-[#11111b] border border-[#313244] rounded p-2 text-[#cdd6f4]"
                    />
                  </div>

                  <div>
                    <label className="block text-[#a6adc8] font-medium mb-1">Client Secret:</label>
                    <input
                      type="password"
                      value={form.googleClientSecret}
                      onChange={(e) => setForm({ ...form, googleClientSecret: e.target.value })}
                      className="w-full bg-[#11111b] border border-[#313244] rounded p-2 text-[#cdd6f4] font-mono"
                    />
                  </div>

                  <div>
                    <label className="block text-[#a6adc8] font-medium mb-1">Refresh Token:</label>
                    <input
                      type="password"
                      value={form.googleRefreshToken}
                      onChange={(e) => setForm({ ...form, googleRefreshToken: e.target.value })}
                      className="w-full bg-[#11111b] border border-[#313244] rounded p-2 text-[#cdd6f4] font-mono"
                    />
                  </div>

                  <div>
                    <label className="block text-[#a6adc8] font-medium mb-1">ID de Calendarios (hasta 3, separados por coma):</label>
                    <input
                      type="text"
                      value={form.googleCalendarIds}
                      onChange={(e) => setForm({ ...form, googleCalendarIds: e.target.value })}
                      placeholder="ej. tu.usuario@peperina.io, personal@gmail.com"
                      className="w-full bg-[#11111b] border border-[#313244] rounded p-2 text-[#cdd6f4]"
                    />
                  </div>

                  {/* Calendar Colors */}
                  <div className="space-y-2 pt-1">
                    <label className="block text-[#a6adc8] font-medium">Colores de Calendarios:</label>
                    <div className="grid grid-cols-3 gap-2">
                      {[0, 1, 2].map((idx) => (
                        <div key={idx} className="flex items-center gap-2 bg-[#11111b] p-2 rounded border border-[#313244]">
                          <input
                            type="color"
                            value={calColors[idx] || '#e74c3c'}
                            onChange={(e) => updateCalColor(idx, e.target.value)}
                            className="w-6 h-6 rounded border border-[#313244] cursor-pointer bg-transparent"
                          />
                          <span className="text-[11px] text-[#cdd6f4] font-medium">Cal {idx + 1}</span>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="pt-2">
                    <button
                      type="button"
                      onClick={handleTestGoogle}
                      className="px-3 py-1.5 bg-[#f38ba8]/20 hover:bg-[#f38ba8]/30 border border-[#f38ba8]/50 text-[#f38ba8] rounded font-semibold transition"
                    >
                      Probar Conexión Google Calendar
                    </button>
                  </div>
                </>
              )}
            </div>
          )}

          {/* Test connection alert message */}
          {testResult && (
            <div
              className={`p-3 rounded border text-xs font-medium ${
                testResult.ok
                  ? 'bg-emerald-950/40 border-emerald-700 text-emerald-300'
                  : 'bg-red-950/40 border-red-700 text-red-300'
              }`}
            >
              {testResult.msg}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-2 px-5 py-3 border-t border-[#313244] bg-[#1e1e2e]">
          <button
            onClick={onClose}
            className="px-4 py-1.5 text-xs font-medium text-[#a6adc8] hover:text-white hover:bg-[#313244] rounded-lg transition"
          >
            Cancelar
          </button>
          <button
            onClick={handleSave}
            disabled={saving}
            className="flex items-center gap-1.5 px-4 py-1.5 text-xs font-bold bg-[#89b4fa] hover:bg-[#b4befe] text-[#11111b] rounded-lg shadow transition"
          >
            <Save size={14} />
            {saving ? 'Guardando...' : 'Guardar Ajustes'}
          </button>
        </div>
      </div>
    </div>
  );
};
