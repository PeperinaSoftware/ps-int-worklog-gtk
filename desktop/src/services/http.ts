// Universal HTTP client wrapper using native Rust backend (reqwest) or Web fetch
let tauriCore: any = null;

async function getTauriCore() {
  if (tauriCore) return tauriCore;
  try {
    const core = await import('@tauri-apps/api/core');
    if (core && typeof core.invoke === 'function') {
      tauriCore = core;
      return tauriCore;
    }
  } catch {
    // Not in Tauri runtime
  }
  return null;
}

export async function request(
  url: string,
  options: {
    method?: string;
    headers?: Record<string, string>;
    body?: string;
  } = {}
): Promise<{ status: number; text: string; json: any; ok: boolean }> {
  // 1. Try native Rust HTTP invocation (zero CORS, zero webview restrictions)
  const core = await getTauriCore();
  if (core) {
    try {
      const res: any = await core.invoke('http_request', {
        options: {
          method: options.method || 'GET',
          url,
          headers: options.headers || null,
          body: options.body || null,
        },
      });

      let json = null;
      try {
        json = JSON.parse(res.text);
      } catch {
        // not json
      }

      return {
        status: res.status,
        text: res.text,
        json,
        ok: res.ok,
      };
    } catch (err: any) {
      console.warn('Native http_request error, falling back:', err);
    }
  }

  // 2. Web runtime fallback
  try {
    const res = await fetch(url, {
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

export async function openExternalUrl(url: string): Promise<void> {
  if (!url) return;
  try {
    const core = await getTauriCore();
    if (core) {
      await core.invoke('open_external_url', { url });
      return;
    }
  } catch (err) {
    console.warn('Native open_external_url failed, falling back:', err);
  }
  window.open(url, '_blank');
}

