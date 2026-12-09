// Intermediary Proxy API Client (stores ONLY proxy URL & optional token in localStorage — ZERO secrets in source code)

const STORAGE_KEYS = {
  proxyUrl: 'dye_dashboard_proxy_url',
  proxyToken: 'dye_dashboard_proxy_token',
  autoRefreshMin: 'dye_dashboard_auto_refresh_min',
  lang: 'dye_dashboard_lang',
  alertDays: 'dye_dashboard_alert_days',
};

export function loadSavedSettings() {
  try {
    return {
      proxyUrl: localStorage.getItem(STORAGE_KEYS.proxyUrl) || '',
      proxyToken: localStorage.getItem(STORAGE_KEYS.proxyToken) || '',
      autoRefreshMin: Number(localStorage.getItem(STORAGE_KEYS.autoRefreshMin) || 0),
      lang: localStorage.getItem(STORAGE_KEYS.lang) || 'vi',
      alertDays: Number(localStorage.getItem(STORAGE_KEYS.alertDays) || 9),
    };
  } catch {
    return { proxyUrl: '', proxyToken: '', autoRefreshMin: 0, lang: 'vi', alertDays: 9 };
  }
}

export function saveSettings(partial) {
  try {
    if ('proxyUrl' in partial) localStorage.setItem(STORAGE_KEYS.proxyUrl, partial.proxyUrl || '');
    if ('proxyToken' in partial) localStorage.setItem(STORAGE_KEYS.proxyToken, partial.proxyToken || '');
    if ('autoRefreshMin' in partial) localStorage.setItem(STORAGE_KEYS.autoRefreshMin, String(partial.autoRefreshMin || 0));
    if ('lang' in partial) localStorage.setItem(STORAGE_KEYS.lang, partial.lang || 'vi');
    if ('alertDays' in partial) localStorage.setItem(STORAGE_KEYS.alertDays, String(partial.alertDays || 9));
  } catch {
    // Ignore storage quota errors
  }
}

function cleanBaseUrl(url) {
  return String(url || '').trim().replace(/\/+$/, '');
}

function buildHeaders(token) {
  const headers = { Accept: 'application/json' };
  if (token && token.trim()) {
    headers['X-Proxy-Token'] = token.trim();
  }
  return headers;
}

export async function checkProxyHealth(baseUrl, token) {
  const base = cleanBaseUrl(baseUrl);
  if (!base) throw new Error('Proxy URL is empty');
  const res = await fetch(`${base}/api/health`, {
    method: 'GET',
    headers: buildHeaders(token),
  });
  if (!res.ok) {
    throw new Error(`HTTP ${res.status}`);
  }
  return res.json();
}

export async function fetchDyePlanFromProxy({ baseUrl, token, sdate, edate, refresh = false }) {
  const base = cleanBaseUrl(baseUrl);
  if (!base) throw new Error('Proxy URL is empty');

  const params = new URLSearchParams({
    SDATE: sdate.replace(/-/g, ''),
    EDATE: edate.replace(/-/g, ''),
  });
  if (refresh) params.set('refresh', '1');

  const res = await fetch(`${base}/api/dye-plan?${params.toString()}`, {
    method: 'GET',
    headers: buildHeaders(token),
  });

  if (!res.ok) {
    let errText = `HTTP ${res.status}`;
    try {
      const body = await res.json();
      if (body.error) errText = body.error;
    } catch {
      // ignore
    }
    throw new Error(errText);
  }

  return res.json();
}

export async function fetchFabricStockFromProxy({ baseUrl, token, refresh = false }) {
  const base = cleanBaseUrl(baseUrl);
  if (!base) throw new Error('Proxy URL is empty');

  const params = new URLSearchParams();
  if (refresh) params.set('refresh', '1');
  const qs = params.toString();

  const res = await fetch(`${base}/api/fabric-stock${qs ? `?${qs}` : ''}`, {
    method: 'GET',
    headers: buildHeaders(token),
  });

  if (!res.ok) {
    let errText = `HTTP ${res.status}`;
    try {
      const body = await res.json();
      if (body.error) errText = body.error;
    } catch {
      // ignore
    }
    throw new Error(errText);
  }

  return res.json();
}
