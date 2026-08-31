import { request } from './http';
import { GoogleEvent } from '../types';

let cachedAccessToken: string | null = null;
let tokenExpiresAt: number = 0;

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

export async function testGoogleCalendar(
  clientId: string,
  clientSecret: string,
  refreshToken: string,
  calendarIdsStr: string
): Promise<{ ok: boolean; msg: string }> {
  if (!clientId || !clientSecret || !refreshToken) {
    return { ok: false, msg: 'Faltan credenciales (Client ID, Secret o Refresh Token).' };
  }

  const token = await refreshGoogleToken(clientId, clientSecret, refreshToken);
  if (!token) {
    return { ok: false, msg: 'Error autenticando con Google OAuth. Revisá Client ID, Secret o Refresh Token.' };
  }

  const calIds = (calendarIdsStr || '')
    .split(',')
    .map((s) => s.trim())
    .filter((s) => s.length > 0);

  if (calIds.length > 0) {
    const testId = calIds[0];
    const url = `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(testId)}/events?maxResults=1`;
    const res = await request(url, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (res.ok) {
      return { ok: true, msg: `✓ Conexión exitosa con Google Calendar (${testId}).` };
    } else {
      return { ok: false, msg: `Token OAuth válido, pero error al acceder al calendario ${testId}: HTTP ${res.status}` };
    }
  }

  return { ok: true, msg: '✓ Token OAuth de Google validado exitosamente.' };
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
