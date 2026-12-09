import React, { useState, useMemo, useEffect, useCallback } from 'react';
import CarbonShell from './components/CarbonShell';
import ConnectionModal from './components/ConnectionModal';
import OrderOverviewCarbon from './components/OrderOverviewCarbon';
import BuyerReportCarbon from './components/BuyerReportCarbon';
import DelayAlertsCarbon from './components/DelayAlertsCarbon';
import DyedPendingSewingCarbon from './components/DyedPendingSewingCarbon';
import TimeReportCarbon from './components/TimeReportCarbon';
import { createTranslator } from './i18n/translations';
import {
  normalizeErpRows,
  normalizeFabricStockRows,
  computeFabricInventoryReconciliation,
  parseCsvText,
} from './utils/dataParser';
import { generateDemoRows, generateDemoFabricStock } from './utils/demoData';
import {
  loadSavedSettings,
  saveSettings,
  fetchDyePlanFromProxy,
  fetchFabricStockFromProxy,
} from './services/apiClient';

// Open-ended future date so ERP returns all orders from Start Date through the very last order (2028/2029+)
const OPEN_ENDED_EDATE = '2050-12-31';

function toInputDate(d) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function getFirstOfCurrentMonth() {
  const now = new Date();
  return toInputDate(new Date(now.getFullYear(), now.getMonth(), 1));
}

export default function App() {
  const saved = useMemo(() => loadSavedSettings(), []);
  const todayStr = useMemo(() => toInputDate(new Date()), []);
  const [sdate, setSdate] = useState(() => getFirstOfCurrentMonth());
  const [lang, setLang] = useState(saved.lang || 'vi');
  const [alertDays, setAlertDays] = useState(saved.alertDays || 9);
  const [refDateStr, setRefDateStr] = useState(todayStr);
  const [theme, setTheme] = useState(() => {
    try {
      return localStorage.getItem('dye_dashboard_theme') || 'light';
    } catch {
      return 'light';
    }
  });

  const [proxyUrl, setProxyUrl] = useState(saved.proxyUrl || '');
  const [proxyToken, setProxyToken] = useState(saved.proxyToken || '');

  const [dataSource, setDataSource] = useState('demo'); // 'demo' | 'live' | 'file'
  const initialDemo = useMemo(() => {
    const now = new Date();
    const orders = generateDemoRows(now);
    const fabric = generateDemoFabricStock(orders, now);
    return { orders, fabric };
  }, []);
  const [rawRows, setRawRows] = useState(() => initialDemo.orders);
  const [rawFabricRows, setRawFabricRows] = useState(() => initialDemo.fabric);
  const [lastUpdated, setLastUpdated] = useState(() => new Date().toLocaleTimeString());
  const [loading, setLoading] = useState(false);
  const [errorBanner, setErrorBanner] = useState('');

  const [activeSection, setActiveSection] = useState('overview');
  const [fabricMode, setFabricMode] = useState('po'); // 'po' | 'productcode' shared across Tabs 1-4
  const [modalOpen, setModalOpen] = useState(false);

  const t = useMemo(() => createTranslator(lang), [lang]);

  // Apply light/dark class on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') root.classList.add('dark');
    else root.classList.remove('dark');
    try {
      localStorage.setItem('dye_dashboard_theme', theme);
    } catch {
      // ignore
    }
  }, [theme]);

  const loadFromProxy = useCallback(
    async (url, token, startD, forceRefresh = false) => {
      setLoading(true);
      setErrorBanner('');
      try {
        const [res, fabricRes] = await Promise.all([
          fetchDyePlanFromProxy({
            baseUrl: url,
            token,
            sdate: startD,
            edate: OPEN_ENDED_EDATE,
            refresh: forceRefresh,
          }),
          fetchFabricStockFromProxy({
            baseUrl: url,
            token,
            refresh: forceRefresh,
          }).catch(() => null),
        ]);
        const rows = Array.isArray(res.rows) ? res.rows : [];
        setRawRows(rows);
        if (fabricRes && Array.isArray(fabricRes.rows)) {
          setRawFabricRows(fabricRes.rows);
        } else {
          setRawFabricRows([]);
        }
        setDataSource('live');
        setLastUpdated(new Date(res.fetched_at || Date.now()).toLocaleTimeString());
        return rows.length;
      } catch (err) {
        setErrorBanner(err.message);
        throw err;
      } finally {
        setLoading(false);
      }
    },
    []
  );

  // Silently auto-connect saved proxy on mount
  useEffect(() => {
    if (saved.proxyUrl) {
      loadFromProxy(saved.proxyUrl, saved.proxyToken, sdate, false).catch(() => {
        setErrorBanner('');
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function handleChangeLang(nextLang) {
    setLang(nextLang);
    saveSettings({ lang: nextLang });
  }

  function handleToggleTheme() {
    setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));
  }

  async function handleConnectLive(url, token) {
    setProxyUrl(url);
    setProxyToken(token);
    saveSettings({ proxyUrl: url, proxyToken: token });
    return loadFromProxy(url, token, sdate, true);
  }

  function handleUseDemo() {
    const now = new Date();
    const demoOrders = generateDemoRows(now);
    setDataSource('demo');
    setRawRows(demoOrders);
    setRawFabricRows(generateDemoFabricStock(demoOrders, now));
    setErrorBanner('');
    setLastUpdated(new Date().toLocaleTimeString());
  }

  async function handleImportFile(file) {
    const text = await file.text();
    let parsed = [];
    if (file.name.toLowerCase().endsWith('.json')) {
      const json = JSON.parse(text);
      parsed = Array.isArray(json) ? json : Array.isArray(json.rows) ? json.rows : [];
    } else {
      parsed = parseCsvText(text);
    }
    if (!parsed.length) {
      throw new Error('File contains no readable ERP rows');
    }
    setRawRows(parsed);
    setDataSource('file');
    setErrorBanner('');
    setLastUpdated(`${file.name} · ${new Date().toLocaleTimeString()}`);
    return parsed.length;
  }

  function handleLoadStartDate(nextStart) {
    if (!nextStart) return;
    setSdate(nextStart);
    if (dataSource === 'live' && proxyUrl) {
      loadFromProxy(proxyUrl, proxyToken, nextStart, true).catch(() => {});
    }
  }

  function handleResetCurrentMonth() {
    const first = getFirstOfCurrentMonth();
    handleLoadStartDate(first);
  }

  function handleChangeAlertDays(nextDays) {
    setAlertDays(nextDays);
    saveSettings({ alertDays: nextDays });
  }

  const refDateObj = useMemo(() => {
    const parts = (refDateStr || todayStr).split('-').map(Number);
    if (parts.length === 3 && parts[0] > 2000) {
      return new Date(parts[0], parts[1] - 1, parts[2]);
    }
    return new Date();
  }, [refDateStr, todayStr]);

  const normalizedRows = useMemo(() => {
    const all = normalizeErpRows(rawRows, alertDays, refDateObj);
    // In Live ERP mode, ERP already filters SDATE -> end of orders.
    // In Demo/File mode, apply the exact same ">= Start Date" filter locally!
    if (dataSource === 'live') return all;
    return all.filter((r) => !r.orderShippingDate.ymd || r.orderShippingDate.ymd >= sdate);
  }, [rawRows, dataSource, sdate, alertDays, refDateObj]);

  const normalizedFabricRows = useMemo(
    () => normalizeFabricStockRows(rawFabricRows),
    [rawFabricRows]
  );

  const fabricReconciliation = useMemo(
    () => computeFabricInventoryReconciliation(normalizedRows, normalizedFabricRows),
    [normalizedRows, normalizedFabricRows]
  );

  const activeStockByOrderId =
    fabricMode === 'productcode'
      ? fabricReconciliation.stockByOrderIdProd
      : fabricReconciliation.stockByOrderIdPo;

  const alertCount = useMemo(
    () =>
      normalizedRows.filter((r) => r.alertLevel === 'overdue' || r.alertLevel === 'urgent').length,
    [normalizedRows]
  );

  return (
    <>
      <CarbonShell
        t={t}
        lang={lang}
        onChangeLang={handleChangeLang}
        theme={theme}
        onToggleTheme={handleToggleTheme}
        dataSource={dataSource}
        rowCount={normalizedRows.length}
        lastUpdated={lastUpdated}
        loading={loading}
        onRefresh={(force) => loadFromProxy(proxyUrl, proxyToken, sdate, force).catch(() => {})}
        onOpenModal={() => setModalOpen(true)}
        activeSection={activeSection}
        onChangeSection={setActiveSection}
        alertCount={alertCount}
      >
        {errorBanner && (
          <div className="mb-4 flex items-center justify-between rounded-lg border border-red-600/20 bg-red-500/10 px-3.5 py-2.5 text-xs font-medium text-red-700 dark:text-red-400">
            <span>{errorBanner}</span>
            <button
              type="button"
              onClick={() => setErrorBanner('')}
              className="rounded px-1.5 py-0.5 hover:bg-red-500/10 cursor-pointer"
            >
              ×
            </button>
          </div>
        )}

        {activeSection === 'overview' && (
          <OrderOverviewCarbon
            rows={normalizedRows}
            fabricRows={normalizedFabricRows}
            fabricReconciliation={fabricReconciliation}
            fabricMode={fabricMode}
            onChangeFabricMode={setFabricMode}
            stockByOrderId={activeStockByOrderId}
            alertDays={alertDays}
            onNavigateSection={setActiveSection}
            sdate={sdate}
            onChangeSdate={setSdate}
            onLoadStartDate={handleLoadStartDate}
            onResetCurrentMonth={handleResetCurrentMonth}
            loading={loading}
            t={t}
          />
        )}

        {activeSection === 'buyer' && (
          <BuyerReportCarbon
            rows={normalizedRows}
            fabricReconciliation={fabricReconciliation}
            fabricMode={fabricMode}
            onChangeFabricMode={setFabricMode}
            stockByOrderId={activeStockByOrderId}
            sdate={sdate}
            onChangeSdate={setSdate}
            onLoadStartDate={handleLoadStartDate}
            onResetCurrentMonth={handleResetCurrentMonth}
            loading={loading}
            t={t}
          />
        )}

        {activeSection === 'alerts' && (
          <DelayAlertsCarbon
            rows={normalizedRows}
            stockByOrderId={activeStockByOrderId}
            fabricMode={fabricMode}
            onChangeFabricMode={setFabricMode}
            alertDays={alertDays}
            onChangeAlertDays={handleChangeAlertDays}
            refDateStr={refDateStr}
            onChangeRefDateStr={setRefDateStr}
            sdate={sdate}
            onChangeSdate={setSdate}
            onLoadStartDate={handleLoadStartDate}
            onResetCurrentMonth={handleResetCurrentMonth}
            loading={loading}
            t={t}
          />
        )}

        {activeSection === 'compare' && (
          <DyedPendingSewingCarbon
            rows={normalizedRows}
            stockByOrderId={activeStockByOrderId}
            alertDays={alertDays}
            sdate={sdate}
            onChangeSdate={setSdate}
            onLoadStartDate={handleLoadStartDate}
            onResetCurrentMonth={handleResetCurrentMonth}
            loading={loading}
            t={t}
          />
        )}

        {activeSection === 'timeline' && (
          <TimeReportCarbon
            rows={normalizedRows}
            stockByOrderId={activeStockByOrderId}
            fabricReconciliation={fabricReconciliation}
            fabricMode={fabricMode}
            onChangeFabricMode={setFabricMode}
            sdate={sdate}
            onChangeSdate={setSdate}
            onLoadStartDate={handleLoadStartDate}
            onResetCurrentMonth={handleResetCurrentMonth}
            loading={loading}
            t={t}
          />
        )}
      </CarbonShell>

      <ConnectionModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        t={t}
        proxyUrl={proxyUrl}
        proxyToken={proxyToken}
        onConnectLive={handleConnectLive}
        onUseDemo={handleUseDemo}
        onImportFile={handleImportFile}
      />
    </>
  );
}
