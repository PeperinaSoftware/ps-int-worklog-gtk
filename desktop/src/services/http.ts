// Universal HTTP client wrapper for Tauri and Web runtime
let tauriFetch: any = null;

async function getFetch() {
  if (tauriFetch) return tauriFetch;
  try {
    const httpPlugin = await import('@tauri-apps/plugin-http');
    if (httpPlugin && typeof httpPlugin.fetch === 'function') {
      tauriFetch = httpPlugin.fetch;
      return tauriFetch;
    }
  } catch (e) {
    // Fallback to window.fetch
  }
  return window.fetch.bind(window);
}

export async function request(
  url: string,
  options: {
    method?: string;
    headers?: Record<string, string>;
    body?: string;
  } = {}
): Promise<{ status: number; text: string; json: any; ok: boolean }> {
  const customFetch = await getFetch();
  try {
    const res = await customFetch(url, {
      method: options.method || 'GET',
      headers: options.headers || {},
      body: options.body,
    });

    const text = await res.text();
    let json = null;
    try {
      json = JSON.parse(text);
    } catch {
      // not json
    }

    return {
      status: res.status,
      text,
      json,
      ok: res.ok,
    };
  } catch (err: any) {
    console.error('HTTP request failed:', url, err);
    return {
      status: 0,
      text: err.message || 'Network error',
      json: null,
      ok: false,
    };
  }
}
