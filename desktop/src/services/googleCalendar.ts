import { request, openExternalUrl } from './http';
import { GoogleEvent } from '../types';

const CALENDAR_SCOPE = 'https://www.googleapis.com/auth/calendar.readonly';

let cachedAccessToken: string | null = null;
let tokenExpiresAt: number = 0;

function formBody(obj: Record<string, string>): string {
  return Object.entries(obj)
    .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`)
    .join('&');
}

export interface DeviceAuthStart {
  ok: boolean;
  deviceCode?: string;
  userCode?: string;
  verificationUrl?: string;
  intervalSec?: number;
  expiresInSec?: number;
  error?: string;
}

export interface DeviceAuthPoll {
  ok: boolean;
  pending?: boolean;
  refreshToken?: string;
  accessToken?: string;
  error?: string;
  slowDown?: boolean;
}

/** Step 1: request a device code (Google OAuth "TV / Limited Input"). */
export async function startGoogleDeviceAuth(
  clientId: string
): Promise<DeviceAuthStart> {
  const id = (clientId || '').trim();
  if (!id) return { ok: false, error: 'Completá el Client ID primero.' };

  const res = await request('https://oauth2.googleapis.com/device/code', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: formBody({ client_id: id, scope: CALENDAR_SCOPE }),
  });

  if (!res.ok || !res.json) {
    return {
      ok: false,
      error: `Error solicitando código (HTTP ${res.status}): ${(res.text || '').slice(0, 200)}`,
    };
  }

  const d = res.json;
  return {
    ok: true,
    deviceCode: d.device_code || '',
    userCode: d.user_code || '',
    verificationUrl:
      d.verification_url || d.verification_uri || 'https://www.google.com/device',
    intervalSec: Math.max(2, Number(d.interval) || 5),
    expiresInSec: Number(d.expires_in) || 600,
  };
}

/** Step 2: poll until the user approves in the browser. */
export async function pollGoogleDeviceAuth(
  clientId: string,
  clientSecret: string,
  deviceCode: string
): Promise<DeviceAuthPoll> {
  const res = await request('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: formBody({
      client_id: clientId.trim(),
      client_secret: clientSecret.trim(),
      device_code: deviceCode,
      grant_type: 'urn:ietf:params:oauth:grant-type:device_code',
    }),
  });

  const d = res.json || {};
  if (res.ok && d.refresh_token) {
    return {
      ok: true,
      refreshToken: d.refresh_token,
      accessToken: d.access_token,
    };
  }
  // Sometimes Google returns access_token without refresh_token on re-auth;
  // treat that as incomplete for our config (we need refresh).
  if (res.ok && d.access_token && !d.refresh_token) {
    return {
      ok: false,
      error:
        'Google no devolvió refresh_token. Revocá el acceso de la app en tu cuenta Google y volvé a conectar.',
    };
  }

  const err = d.error || '';
  if (err === 'authorization_pending') return { ok: false, pending: true };
  if (err === 'slow_down') return { ok: false, pending: true, slowDown: true };
  if (err === 'access_denied') return { ok: false, error: 'Acceso denegado en Google.' };
  if (err === 'expired_token') return { ok: false, error: 'El código expiró. Volvé a intentar.' };

  return {
    ok: false,
    error: `Error autorizando (HTTP ${res.status}): ${(err || res.text || '').slice(0, 160)}`,
  };
}

/** Full interactive connect: open browser, poll, return refresh token. */
export async function connectGoogleCalendarDeviceFlow(
  clientId: string,
  clientSecret: string,
  onStatus?: (msg: string) => void
): Promise<{ ok: boolean; refreshToken?: string; error?: string }> {
  if (!clientId.trim() || !clientSecret.trim()) {
    return { ok: false, error: 'Completá Client ID y Client Secret primero.' };
  }

  onStatus?.('Solicitando código de dispositivo…');
  const start = await startGoogleDeviceAuth(clientId);
  if (!start.ok || !start.deviceCode || !start.userCode) {
    return { ok: false, error: start.error || 'No se pudo iniciar OAuth.' };
  }

  const url = start.verificationUrl || 'https://www.google.com/device';
  onStatus?.(
    `Abrí Google e ingresá el código «${start.userCode}». Esperando aprobación…`
  );
  try {
    await openExternalUrl(url);
  } catch {
    // still show code even if browser open fails
  }

  const expiresAt = Date.now() + (start.expiresInSec || 600) * 1000;
  let intervalMs = (start.intervalSec || 5) * 1000;

  while (Date.now() < expiresAt) {
    await new Promise((r) => setTimeout(r, intervalMs));
    const poll = await pollGoogleDeviceAuth(clientId, clientSecret, start.deviceCode);
    if (poll.ok && poll.refreshToken) {
      onStatus?.('¡Listo! Google Calendar autorizado.');
      return { ok: true, refreshToken: poll.refreshToken };
    }
    if (poll.pending) {
      if (poll.slowDown) intervalMs += 2000;
      continue;
    }
    return { ok: false, error: poll.error || 'Autorización fallida.' };
  }

  return { ok: false, error: 'El código expiró. Volvé a intentar.' };
}

export async function refreshGoogleToken(
  clientId: string,
  clientSecret: string,
  refreshToken: string
): Promise<string | null> {
  if (cachedAccessToken && Date.now() < tokenExpiresAt - 60000) {
    return cachedAccessToken;
  }

  if (!clientId || !clientSecret || !refreshToken) return null;

  const url = 'https://oauth2.googleapis.com/token';
  const body = new URLSearchParams({
    client_id: clientId.trim(),
    client_secret: clientSecret.trim(),
    refresh_token: refreshToken.trim(),
    grant_type: 'refresh_token',
  }).toString();

  const res = await request(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body,
  });

  if (res.ok && res.json && res.json.access_token) {
    cachedAccessToken = res.json.access_token;
    tokenExpiresAt = Date.now() + (res.json.expires_in || 3600) * 1000;
    return cachedAccessToken;
  }

  return null;
}

export interface GoogleCalendarItem {
  id: string;
  summary: string;
  primary?: boolean;
  backgroundColor?: string;
}

export async function listGoogleCalendars(
  clientId: string,
  clientSecret: string,
  refreshToken: string
): Promise<{ ok: boolean; calendars: GoogleCalendarItem[]; error?: string }> {
  const token = await refreshGoogleToken(clientId, clientSecret, refreshToken);
  if (!token) return { ok: false, calendars: [], error: 'No se pudo autenticar con Google OAuth.' };

  const url = 'https://www.googleapis.com/calendar/v3/users/me/calendarList';
  const res = await request(url, {
    headers: { Authorization: `Bearer ${token}` },
  });

  if (res.ok && res.json && Array.isArray(res.json.items)) {
    const list: GoogleCalendarItem[] = res.json.items.map((it: any) => ({
      id: it.id || '',
      summary: it.summary || it.id || '(Sin nombre)',
      primary: it.primary === true,
      backgroundColor: it.backgroundColor,
    }));
    return { ok: true, calendars: list };
  }

  return { ok: false, calendars: [], error: `HTTP ${res.status}: ${res.text}` };
}

export async function testGoogleCalendar(
  clientId: string,
  clientSecret: string,
  refreshToken: string,
  calendarIdsStr: string
): Promise<{ ok: boolean; msg: string; calendars?: GoogleCalendarItem[] }> {
  if (!clientId || !clientSecret || !refreshToken) {
    return { ok: false, msg: 'Faltan credenciales (Client ID, Secret o Refresh Token).' };
  }

  const listRes = await listGoogleCalendars(clientId, clientSecret, refreshToken);
  if (listRes.ok) {
    return {
      ok: true,
      msg: `✓ Conexión exitosa. Se detectaron ${listRes.calendars.length} calendarios en tu cuenta de Google.`,
      calendars: listRes.calendars,
    };
  }

  return { ok: false, msg: `Error conectando con Google Calendar: ${listRes.error}` };
}

export async function fetchGoogleCalendarEvents(
  calendarIdsStr: string,
  colorsStr: string,
  clientId: string,
  clientSecret: string,
  refreshToken: string,
  weekStart: Date
): Promise<{ ok: boolean; events: GoogleEvent[] }> {
  const token = await refreshGoogleToken(clientId, clientSecret, refreshToken);
  if (!token) return { ok: false, events: [] };

  const calIds = (calendarIdsStr || '')
    .split(',')
    .map((s) => s.trim())
    .filter((s) => s.length > 0);

  const colors = (colorsStr || '#e74c3c,#3498db,#2ecc71')
    .split(',')
    .map((s) => s.trim());

  if (calIds.length === 0) return { ok: true, events: [] };

  const startMs = new Date(weekStart).setHours(0, 0, 0, 0);
  const endMs = startMs + 7 * 24 * 60 * 60 * 1000;
  const timeMin = new Date(startMs).toISOString();
  const timeMax = new Date(endMs).toISOString();

  const allEvents: GoogleEvent[] = [];

  for (let i = 0; i < calIds.length; i++) {
    const calId = calIds[i];
    const color = colors[i] || '#e74c3c';

    const url = `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(
      calId
    )}/events?timeMin=${encodeURIComponent(timeMin)}&timeMax=${encodeURIComponent(
      timeMax
    )}&singleEvents=true&orderBy=startTime&maxResults=250`;

    const res = await request(url, {
      headers: { Authorization: `Bearer ${token}` },
    });

    if (res.ok && res.json && Array.isArray(res.json.items)) {
      for (const item of res.json.items) {
        if (item.status === 'cancelled') continue;
        const s = item.start?.dateTime || item.start?.date;
        const e = item.end?.dateTime || item.end?.date;
        if (!s || !e) continue;

        const sMs = new Date(s).getTime();
        const eMs = new Date(e).getTime();

        allEvents.push({
          id: item.id || Math.random().toString(),
          summary: item.summary || '(Sin título)',
          startMs: sMs,
          endMs: eMs,
          color,
        });
      }
    }
  }

  return { ok: true, events: allEvents };
}
