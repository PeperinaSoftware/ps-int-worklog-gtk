import React, { useState } from 'react';
import {
  Calendar as CalendarIcon,
  ChevronLeft,
  ChevronRight,
  RefreshCw,
  Settings,
  Clock,
  Layers,
  CalendarDays,
  Send,
  ChevronDown,
  Sun,
  Moon
} from 'lucide-react';
import { AppConfig } from '../types';

interface HeaderProps {
  config: AppConfig;
  onUpdateConfig: (newConfig: Partial<AppConfig>) => void;
  weekStart: Date;
  onChangeWeek: (newStart: Date) => void;
  onSyncNow: () => void;
  onSyncJiraToClockify: () => void;
  onOpenSettings: () => void;
  loading: boolean;
  syncStatus: string;
}

export const Header: React.FC<HeaderProps> = ({
  config,
  onUpdateConfig,
  weekStart,
  onChangeWeek,
  onSyncNow,
  onSyncJiraToClockify,
  onOpenSettings,
  loading,
  syncStatus,
}) => {
  const [showAutoSyncMenu, setShowAutoSyncMenu] = useState(false);

  const formatWeekLabel = (start: Date) => {
    const end = new Date(start.getTime() + 6 * 24 * 60 * 60 * 1000);
    const months = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];
    return `${start.getDate()} ${months[start.getMonth()]} — ${end.getDate()} ${months[end.getMonth()]} ${end.getFullYear()}`;
  };

  const getSunday = (d: Date) => {
    const c = new Date(d);
    c.setHours(0, 0, 0, 0);
    c.setDate(c.getDate() - c.getDay());
    return c;
  };

  const autoSyncOptions = [
    { label: 'Desactivada (solo manual)', seconds: 0 },
    { label: 'Cada 30 segundos', seconds: 30 },
    { label: 'Cada 60 segundos (1 min)', seconds: 60 },
    { label: 'Cada 2 minutos', seconds: 120 },
    { label: 'Cada 5 minutos', seconds: 300 },
    { label: 'Cada 15 minutos', seconds: 900 },
  ];

  return (
    <header className="flex flex-wrap items-center justify-between gap-2 px-4 py-2 bg-[#181825] border-b border-[#313244] shadow-sm">
      {/* Brand & Title */}
      <div className="flex items-center gap-2">
        <div className="p-1.5 bg-[#89b4fa]/15 rounded-lg text-[#89b4fa]">
          <CalendarIcon size={20} />
        </div>
        <div className="flex flex-col">
          <span className="text-sm font-bold tracking-tight text-[#cdd6f4]">
            Worklog Calendar
          </span>
          <span className="text-[11px] text-[#a6adc8]">
            {config.jira1Name || 'Jira'}
            {config.jira2Enabled ? ` + ${config.jira2Name || 'Jira 2'}` : ''}
            {config.clockifyApiKey ? ' + Clockify' : ''}
          </span>
        </div>
      </div>

      {/* Week Navigation */}
      <div className="flex items-center gap-1 bg-[#11111b] px-2 py-1 rounded-lg border border-[#313244]">
        <button
          onClick={() => {
            const prev = new Date(weekStart);
            prev.setDate(prev.getDate() - 7);
            onChangeWeek(prev);
          }}
          className="p-1 text-[#a6adc8] hover:text-[#cdd6f4] hover:bg-[#313244] rounded transition"
          title="Semana anterior"
        >
          <ChevronLeft size={16} />
        </button>

        <button
          onClick={() => onChangeWeek(getSunday(new Date()))}
          className={`w-28 py-0.5 text-xs font-medium rounded transition flex items-center justify-center ${
            weekStart.getTime() === getSunday(new Date()).getTime()
              ? 'bg-[#89b4fa]/20 text-[#89b4fa] font-bold border border-[#89b4fa]/40'
              : 'text-[#cdd6f4] bg-[#313244]/60 hover:bg-[#313244] hover:text-white'
          }`}
          title="Saltar a la semana actual"
        >
          {weekStart.getTime() === getSunday(new Date()).getTime() ? 'Semana actual' : '← Ir a Hoy'}
        </button>

        <button
          onClick={() => {
            const next = new Date(weekStart);
            next.setDate(next.getDate() + 7);
            onChangeWeek(next);
          }}
          className="p-1 text-[#a6adc8] hover:text-[#cdd6f4] hover:bg-[#313244] rounded transition"
          title="Semana siguiente"
        >
          <ChevronRight size={16} />
        </button>

        <span className="w-48 text-center text-xs font-semibold text-[#89b4fa]">
          {formatWeekLabel(weekStart)}
        </span>
      </div>

      {/* View Options & Actions */}
      <div className="flex items-center gap-2">
        {/* Source selector */}
        <div className="flex bg-[#11111b] p-0.5 rounded-lg border border-[#313244] text-xs">
          <button
            onClick={() => onUpdateConfig({ worklogSource: 'jira' })}
            className={`px-2 py-1 rounded transition ${
              config.worklogSource === 'jira'
                ? 'bg-[#42a5f5] text-white font-semibold'
                : 'text-[#a6adc8] hover:text-[#cdd6f4]'
            }`}
          >
            Jira
          </button>
          <button
            onClick={() => onUpdateConfig({ worklogSource: 'jira-clockify' })}
            className={`px-2 py-1 rounded transition ${
              config.worklogSource === 'jira-clockify'
                ? 'bg-[#cba6f7] text-[#11111b] font-semibold'
                : 'text-[#a6adc8] hover:text-[#cdd6f4]'
            }`}
          >
            Ambos
          </button>
          <button
            onClick={() => onUpdateConfig({ worklogSource: 'clockify' })}
            className={`px-2 py-1 rounded transition ${
              config.worklogSource === 'clockify'
                ? 'bg-[#66bb6a] text-white font-semibold'
                : 'text-[#a6adc8] hover:text-[#cdd6f4]'
            }`}
          >
            Clockify
          </button>
        </div>

        {/* View Mode (9h vs 24h) */}
        <button
          onClick={() =>
            onUpdateConfig({
              worklogViewMode: config.worklogViewMode === '9h' ? '24h' : '9h',
            })
          }
          className="flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium bg-[#11111b] border border-[#313244] hover:bg-[#313244] text-[#cdd6f4] rounded-lg transition"
          title="Alternar entre modo 09:00-18:00 y 24 horas"
        >
          <Clock size={14} className="text-[#89b4fa]" />
          {config.worklogViewMode === '9h' ? 'Modo 9h' : 'Modo 24h'}
        </button>

        {/* Google Calendar Toggle */}
        <button
          onClick={() =>
            onUpdateConfig({ googleCalEnabled: !config.googleCalEnabled })
          }
          className={`flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-lg border transition ${
            config.googleCalEnabled
              ? 'bg-[#f38ba8]/20 border-[#f38ba8]/50 text-[#f38ba8]'
              : 'bg-[#11111b] border-[#313244] text-[#a6adc8] hover:bg-[#313244]'
          }`}
          title="Mostrar/Ocultar eventos de Google Calendar"
        >
          <CalendarDays size={14} />
          Google Cal
        </button>

        {/* Jira → Clockify bulk sync button in combined mode */}
        {config.worklogSource === 'jira-clockify' && config.clockifyApiKey && (
          <button
            onClick={onSyncJiraToClockify}
            disabled={loading}
            className="flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold bg-[#a6e3a1]/20 hover:bg-[#a6e3a1]/30 border border-[#a6e3a1]/50 text-[#a6e3a1] rounded-lg transition"
            title="Copia worklogs de Jira a Clockify (proyecto mapeado por instancia). Nunca duplica existentes."
          >
            <Send size={13} />
            Jira → Clockify
          </button>
        )}

        {/* Sync Button with Auto-Sync Dropdown */}
        <div className="relative flex items-center bg-[#11111b] border border-[#313244] rounded-lg">
          <button
            onClick={onSyncNow}
            disabled={loading}
            className="flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium hover:bg-[#313244] text-[#cdd6f4] rounded-l-lg transition"
            title={`Sincronizar ahora (Auto-sync: cada ${
              config.worklogAutoSyncInterval > 0
                ? config.worklogAutoSyncInterval >= 60
                  ? `${Math.floor(config.worklogAutoSyncInterval / 60)}m`
                  : `${config.worklogAutoSyncInterval}s`
                : 'manual'
            })`}
          >
            <RefreshCw size={14} className={`text-[#89b4fa] ${loading ? 'animate-spin' : ''}`} />
            Sync
          </button>

          <button
            onClick={() => setShowAutoSyncMenu(!showAutoSyncMenu)}
            className="px-1.5 py-1 hover:bg-[#313244] text-[#a6adc8] hover:text-[#cdd6f4] rounded-r-lg border-l border-[#313244] transition"
            title="Configurar intervalo de auto-sincronización"
          >
            <ChevronDown size={13} />
          </button>

          {showAutoSyncMenu && (
            <div className="absolute right-0 top-full mt-1 w-52 bg-[#181825] border border-[#313244] rounded-lg shadow-xl z-50 py-1 text-xs">
              <div className="px-3 py-1 font-bold text-[#89b4fa] border-b border-[#313244]/50">
                Frecuencia de Auto-Sync
              </div>
              {autoSyncOptions.map((opt) => (
                <button
                  key={opt.seconds}
                  onClick={() => {
                    onUpdateConfig({ worklogAutoSyncInterval: opt.seconds });
                    setShowAutoSyncMenu(false);
                  }}
                  className={`w-full text-left px-3 py-1.5 hover:bg-[#313244] transition flex items-center justify-between ${
                    config.worklogAutoSyncInterval === opt.seconds
                      ? 'text-[#a6e3a1] font-semibold bg-[#313244]/40'
                      : 'text-[#cdd6f4]'
                  }`}
                >
                  <span>{opt.label}</span>
                  {config.worklogAutoSyncInterval === opt.seconds && (
                    <span className="text-[10px]">✓</span>
                  )}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Theme quick switch button */}
        <button
          onClick={() => {
            const nextTheme = config.theme === 'light' ? 'dark' : config.theme === 'dark' ? 'system' : 'light';
            onUpdateConfig({ theme: nextTheme });
          }}
          className="p-1.5 text-[#a6adc8] hover:text-[#cdd6f4] hover:bg-[#313244] bg-[#11111b] border border-[#313244] rounded-lg transition"
          title={`Tema visual: ${config.theme || 'dark'} (clic para alternar Oscuro/Claro/Sistema)`}
        >
          {config.theme === 'light' ? <Sun size={15} className="text-[#f9e2af]" /> : <Moon size={15} className="text-[#89b4fa]" />}
        </button>

        {/* Settings button */}
        <button
          onClick={onOpenSettings}
          className="p-1.5 text-[#a6adc8] hover:text-[#cdd6f4] hover:bg-[#313244] bg-[#11111b] border border-[#313244] rounded-lg transition"
          title="Configurar conexiones y cuentas"
        >
          <Settings size={16} />
        </button>
      </div>
    </header>
  );
};
