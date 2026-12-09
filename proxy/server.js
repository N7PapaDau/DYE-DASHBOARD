import http from 'node:http';
import https from 'node:https';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Load .env manually (zero external dependencies)
function loadEnvFile(envPath) {
  if (!fs.existsSync(envPath)) return;
  const lines = fs.readFileSync(envPath, 'utf8').split(/\r?\n/);
  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const eqIdx = line.indexOf('=');
    if (eqIdx === -1) continue;
    const key = line.slice(0, eqIdx).trim();
    let val = line.slice(eqIdx + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    if (!(key in process.env)) {
      process.env[key] = val;
    }
  }
}

loadEnvFile(path.join(__dirname, '.env'));

const ERP_BASE_URL = (process.env.ERP_BASE_URL || '').replace(/\/+$/, '');
const ERP_API_KEY = (process.env.ERP_API_KEY || '').trim();
const PROXY_HOST = process.env.PROXY_HOST || '127.0.0.1';
const PROXY_PORT = Number(process.env.PROXY_PORT || 8787);
const PROXY_ACCESS_TOKEN = (process.env.PROXY_ACCESS_TOKEN || '').trim();
const CACHE_TTL_MS = Math.max(0, Number(process.env.CACHE_TTL_SECONDS || 60)) * 1000;
const ALLOWED_ORIGINS = (process.env.ALLOWED_ORIGINS || '*')
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean);

const ALLOWED_REPORT_PARAMS = new Set([
  'SDATE', 'EDATE', 'InchargeSales', 'InchargeDyeingPPC', 'BuyerCode',
  'ProductName', 'cdProductType', 'PONO', 'Style', 'POCODE',
  'CheckTypeOrder1', 'CheckTypeOrder2', 'CheckTypeOrder3', 'CheckTypeOrder4',
  'CheckTypeOrder5', 'CheckTypeOrder6', 'CheckTypeOrder7', 'CheckTypeOrder8',
  'CheckTypeOrder9', 'CheckOrderSide1', 'CheckOrderSide2',
  'CheckProcessOrder1', 'CheckProcessOrder2', 'CheckMarketType1',
  'CheckMarketType2', 'CheckOutboundType1', 'CheckOutboundType2',
  'CheckOutboundType3', 'CheckOutboundType4',
]);

const ALLOWED_FABRIC_STOCK_PARAMS = new Set([
  'RequestInboundNo', 'MaterialName', 'Company', 'CustomerCode',
  'Site', 'Department', 'Factory', 'WareHouseGroup', 'CheckALL',
]);

const cache = new Map();

function getCorsOrigin(reqOrigin) {
  if (ALLOWED_ORIGINS.includes('*')) return reqOrigin || '*';
  if (reqOrigin && ALLOWED_ORIGINS.includes(reqOrigin)) return reqOrigin;
  return ALLOWED_ORIGINS[0] || '*';
}

function setCorsHeaders(req, res) {
  const origin = getCorsOrigin(req.headers.origin);
  res.setHeader('Access-Control-Allow-Origin', origin);
  res.setHeader('Vary', 'Origin');
  res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, X-Proxy-Token');
  // Required by Chromium browsers when an HTTPS site (GitHub Pages) calls http://localhost
  res.setHeader('Access-Control-Allow-Private-Network', 'true');
}

function sendJson(req, res, statusCode, payload) {
  setCorsHeaders(req, res);
  const body = JSON.stringify(payload);
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
  });
  res.end(body);
}

function isAuthorized(req, urlObj) {
  if (!PROXY_ACCESS_TOKEN) return true;
  const headerToken = (req.headers['x-proxy-token'] || '').toString().trim();
  const queryToken = (urlObj.searchParams.get('token') || '').trim();
  return headerToken === PROXY_ACCESS_TOKEN || queryToken === PROXY_ACCESS_TOKEN;
}

function fetchUpstreamJson(targetUrl, timeoutMs = 30000) {
  return new Promise((resolve, reject) => {
    const parsed = new URL(targetUrl);
    const transport = parsed.protocol === 'https:' ? https : http;
    const request = transport.request(
      {
        protocol: parsed.protocol,
        hostname: parsed.hostname,
        port: parsed.port || (parsed.protocol === 'https:' ? 443 : 80),
        path: `${parsed.pathname}${parsed.search}`,
        method: 'GET',
        headers: {
          Accept: 'application/json',
          'User-Agent': 'DyePlanProxy/1.0',
        },
        timeout: timeoutMs,
      },
      (response) => {
        const chunks = [];
        response.on('data', (chunk) => chunks.push(chunk));
        response.on('end', () => {
          const raw = Buffer.concat(chunks).toString('utf8');
          if (response.statusCode < 200 || response.statusCode >= 300) {
            return reject(
              Object.assign(new Error(`Upstream ERP error (${response.statusCode})`), {
                statusCode: response.statusCode,
              })
            );
          }
          try {
            const data = JSON.parse(raw);
            resolve(data);
          } catch {
            reject(new Error('Upstream ERP returned invalid JSON'));
          }
        });
      }
    );

    request.on('timeout', () => {
      request.destroy();
      reject(Object.assign(new Error('Upstream ERP request timed out'), { statusCode: 504 }));
    });
    request.on('error', (err) => {
      reject(Object.assign(new Error(`Cannot reach internal ERP server (${err.code || 'NETWORK_ERROR'})`), { statusCode: 502 }));
    });
    request.end();
  });
}

function isValidYmd(str) {
  return /^\d{8}$/.test(str || '');
}

const server = http.createServer(async (req, res) => {
  if (req.method === 'OPTIONS') {
    setCorsHeaders(req, res);
    res.writeHead(204);
    res.end();
    return;
  }

  if (req.method !== 'GET') {
    return sendJson(req, res, 405, { error: 'Method Not Allowed' });
  }

  const urlObj = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  const pathname = urlObj.pathname;

  if (pathname === '/' || pathname === '/api/health') {
    const configured = Boolean(ERP_BASE_URL && ERP_API_KEY);
    return sendJson(req, res, 200, {
      ok: true,
      service: 'dye-plan-proxy',
      configured,
      auth_required: Boolean(PROXY_ACCESS_TOKEN),
      cache_ttl_seconds: Math.round(CACHE_TTL_MS / 1000),
      server_time: new Date().toISOString(),
    });
  }

  if (!isAuthorized(req, urlObj)) {
    return sendJson(req, res, 401, { error: 'Unauthorized: invalid or missing proxy access token' });
  }

  if (!ERP_BASE_URL || !ERP_API_KEY) {
    return sendJson(req, res, 500, {
      error: 'Proxy is not configured. Copy proxy/.env.example to proxy/.env and set ERP_BASE_URL and ERP_API_KEY.',
    });
  }

  if (pathname === '/api/reports') {
    try {
      const upstreamUrl = `${ERP_BASE_URL}/?key=${encodeURIComponent(ERP_API_KEY)}`;
      const data = await fetchUpstreamJson(upstreamUrl);
      // Sanitize internal URLs before returning to frontend
      const sanitizedReports = Array.isArray(data.reports)
        ? data.reports.map(({ name, description, required, params }) => ({
            name,
            description,
            required,
            params,
          }))
        : [];
      return sendJson(req, res, 200, {
        dept: data.dept || 'dye',
        reports: sanitizedReports,
        fetched_at: new Date().toISOString(),
      });
    } catch (err) {
      return sendJson(req, res, err.statusCode || 502, { error: err.message });
    }
  }

  if (pathname === '/api/dye-plan') {
    const sdate = (urlObj.searchParams.get('SDATE') || '').trim();
    const edate = (urlObj.searchParams.get('EDATE') || '').trim();
    const forceRefresh = urlObj.searchParams.get('refresh') === '1';

    if (!isValidYmd(sdate) || !isValidYmd(edate)) {
      return sendJson(req, res, 400, {
        error: 'Invalid or missing SDATE / EDATE. Expected YYYYMMDD format (e.g. SDATE=20261101&EDATE=20261130).',
      });
    }

    const forwardParams = new URLSearchParams();
    for (const [key, value] of urlObj.searchParams.entries()) {
      if (ALLOWED_REPORT_PARAMS.has(key) && value.trim() !== '') {
        forwardParams.set(key, value.trim());
      }
    }

    const cacheKey = forwardParams.toString();
    const now = Date.now();
    const cachedEntry = cache.get(cacheKey);
    if (!forceRefresh && cachedEntry && now - cachedEntry.timestamp < CACHE_TTL_MS) {
      return sendJson(req, res, 200, {
        ...cachedEntry.payload,
        cached: true,
        cache_age_seconds: Math.round((now - cachedEntry.timestamp) / 1000),
      });
    }

    try {
      const upstreamParams = new URLSearchParams(forwardParams);
      upstreamParams.set('key', ERP_API_KEY);
      const upstreamUrl = `${ERP_BASE_URL}/report/dye-product-plan-state?${upstreamParams.toString()}`;
      const rawData = await fetchUpstreamJson(upstreamUrl);

      const payload = {
        report: rawData.report || 'dye-product-plan-state',
        columns: rawData.columns || [],
        row_count: rawData.row_count ?? (Array.isArray(rawData.rows) ? rawData.rows.length : 0),
        rows: Array.isArray(rawData.rows) ? rawData.rows : [],
        query: { SDATE: sdate, EDATE: edate },
        fetched_at: new Date().toISOString(),
        cache_ttl_seconds: Math.round(CACHE_TTL_MS / 1000),
      };

      cache.set(cacheKey, { timestamp: now, payload });
      // Keep cache bounded
      if (cache.size > 30) {
        const oldestKey = cache.keys().next().value;
        cache.delete(oldestKey);
      }

      return sendJson(req, res, 200, {
        ...payload,
        cached: false,
        cache_age_seconds: 0,
      });
    } catch (err) {
      return sendJson(req, res, err.statusCode || 502, { error: err.message });
    }
  }

  if (pathname === '/api/fabric-stock') {
    const forceRefresh = urlObj.searchParams.get('refresh') === '1';
    const forwardParams = new URLSearchParams();
    for (const [key, value] of urlObj.searchParams.entries()) {
      if (ALLOWED_FABRIC_STOCK_PARAMS.has(key) && value.trim() !== '') {
        forwardParams.set(key, value.trim());
      }
    }

    const cacheKey = `fabric-stock::${forwardParams.toString()}`;
    const now = Date.now();
    const cachedEntry = cache.get(cacheKey);
    if (!forceRefresh && cachedEntry && now - cachedEntry.timestamp < CACHE_TTL_MS) {
      return sendJson(req, res, 200, {
        ...cachedEntry.payload,
        cached: true,
        cache_age_seconds: Math.round((now - cachedEntry.timestamp) / 1000),
      });
    }

    try {
      const upstreamParams = new URLSearchParams(forwardParams);
      upstreamParams.set('key', ERP_API_KEY);
      upstreamParams.set('format', 'json');
      const upstreamUrl = `${ERP_BASE_URL}/report/dye-request-inbound?${upstreamParams.toString()}`;
      const rawData = await fetchUpstreamJson(upstreamUrl);

      const payload = {
        report: rawData.report || 'dye-request-inbound',
        columns: rawData.columns || [],
        row_count: rawData.row_count ?? (Array.isArray(rawData.rows) ? rawData.rows.length : 0),
        rows: Array.isArray(rawData.rows) ? rawData.rows : [],
        fetched_at: new Date().toISOString(),
        cache_ttl_seconds: Math.round(CACHE_TTL_MS / 1000),
      };

      cache.set(cacheKey, { timestamp: now, payload });
      if (cache.size > 30) {
        const oldestKey = cache.keys().next().value;
        cache.delete(oldestKey);
      }

      return sendJson(req, res, 200, {
        ...payload,
        cached: false,
        cache_age_seconds: 0,
      });
    } catch (err) {
      return sendJson(req, res, err.statusCode || 502, { error: err.message });
    }
  }

  return sendJson(req, res, 404, { error: 'Not Found' });
});

server.listen(PROXY_PORT, PROXY_HOST, () => {
  console.log('====================================================');
  console.log(' Dyeing Plan Intermediary Proxy Server is running');
  console.log(` Local URL   : http://${PROXY_HOST}:${PROXY_PORT}`);
  console.log(` Health Check: http://${PROXY_HOST}:${PROXY_PORT}/api/health`);
  console.log(` ERP Config  : ${ERP_BASE_URL && ERP_API_KEY ? 'Loaded from .env (hidden)' : 'MISSING (.env not configured)'}`);
  console.log(` Access Token: ${PROXY_ACCESS_TOKEN ? 'ENABLED' : 'Disabled (localhost mode)'}`);
  console.log(` Cache TTL   : ${Math.round(CACHE_TTL_MS / 1000)}s`);
  console.log('====================================================');
});
