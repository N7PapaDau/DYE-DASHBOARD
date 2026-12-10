import React, { useState, useMemo } from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from 'recharts';
import {
  AlertTriangle,
  Clock,
  Search,
  Download,
  Calendar,
  Building2,
  Scale,
  PackageX,
  Hourglass,
  Percent,
  Layers,
  Repeat,
  Cpu,
  RotateCw,
  ChevronRight,
  ChevronDown,
  ChevronUp,
  CheckCircle2,
  ListFilter,
  BarChart3,
  X,
} from 'lucide-react';
import { formatNumber, getOrderFabricMetrics } from '../utils/dataParser';
import { downloadCsv } from '../utils/exportExcel';

export default function DelayAlertsCarbon({
  rows,
  stockByOrderId,
  fabricMode = 'po',
  onChangeFabricMode,
  alertDays,
  onChangeAlertDays,
  refDateStr,
  onChangeRefDateStr,
  sdate,
  onChangeSdate,
  onLoadStartDate,
  onResetCurrentMonth,
  loading,
  t,
}) {
  // null = table closed by default; clicking any of the 5 cards or total pill opens its table below
  const [categoryFilter, setCategoryFilter] = useState(null); // null | 'ALL' | 'PD' | 'YD' | 'LOOP' | 'BEST' | 'WAIT_FABRIC'
  const [severityFilter, setSeverityFilter] = useState('ALL'); // 'ALL' | 'OVERDUE' | 'WITHIN'
  const [viewMode, setViewMode] = useState('buyer'); // 'buyer' | 'orders'
  const [chartView, setChartView] = useState('buyer'); // 'buyer' | 'category'
  const [showChart, setShowChart] = useState(true);
  const [search, setSearch] = useState('');
  const [expandedBuyers, setExpandedBuyers] = useState({});

  const isProdMode = fabricMode === 'productcode';

  // All alert orders (incomplete orders where OrderShippingDate - today <= alertDays) + chart data
  const { allAlertOrders, stats, chartByBuyer, chartByCategory } = useMemo(() => {
    let totalLoopOrders = 0;
    let totalLoopKg = 0;
    let totalBestOrders = 0;
    let totalBestKg = 0;

    const alerts = [];
    const s = {
      total: 0,
      overdue: 0,
      within: 0,
      totalRemainingKg: 0,
      totalArrangedPendingKg: 0,
      pd: { count: 0, remainingKg: 0, overdue: 0 },
      yd: { count: 0, remainingKg: 0, overdue: 0 },
      loop: { count: 0, remainingKg: 0, overdue: 0 },
      best: { count: 0, remainingKg: 0, overdue: 0 },
      waitFabric: { count: 0, shortageKg: 0, overdue: 0 },
    };

    const catBuckets = {
      PD: { name: t('carbon.pdShortLabel'), waitFabricKg: 0, arrangedPendingKg: 0, overdueReadyKg: 0, urgentReadyKg: 0, totalKg: 0, count: 0 },
      YD: { name: t('carbon.ydShortLabel'), waitFabricKg: 0, arrangedPendingKg: 0, overdueReadyKg: 0, urgentReadyKg: 0, totalKg: 0, count: 0 },
      LOOP: { name: t('carbon.loopOrderLabel'), waitFabricKg: 0, arrangedPendingKg: 0, overdueReadyKg: 0, urgentReadyKg: 0, totalKg: 0, count: 0 },
      BEST: { name: t('carbon.bestMachineLabel'), waitFabricKg: 0, arrangedPendingKg: 0, overdueReadyKg: 0, urgentReadyKg: 0, totalKg: 0, count: 0 },
    };
    const buyerChartMap = new Map();

    const addBucket = (bucket, isOverdue, totalKg, waitKg, arrangedKg) => {
      const readyKg = Math.max(0, totalKg - waitKg);
      bucket.count++;
      bucket.totalKg += totalKg;
      bucket.waitFabricKg += waitKg;
      bucket.arrangedPendingKg += arrangedKg;
      if (isOverdue) bucket.overdueReadyKg += readyKg;
      else bucket.urgentReadyKg += readyKg;
    };

    for (const r of rows) {
      if (r.checkLoop) {
        totalLoopOrders++;
        totalLoopKg += r.wgtWorksheet;
      }
      if (r.checkAutoSewing) {
        totalBestOrders++;
        totalBestKg += r.wgtWorksheet;
      }

      if (r.alertLevel !== 'overdue' && r.alertLevel !== 'urgent') continue;

      const rowStockKg = stockByOrderId?.get(r.id) || 0;
      const { arrangedPendingKg, neededFabricKg } = getOrderFabricMetrics(r);
      const waitingFabricKg = Math.min(
        r.remainingKg,
        Math.max(0, neededFabricKg - rowStockKg)
      );
      const isWaitingFabric = waitingFabricKg > 1;

      alerts.push({ ...r, rowStockKg, arrangedPendingKg, neededFabricKg, waitingFabricKg, isWaitingFabric });

      const isOverdue = r.alertLevel === 'overdue';
      s.total++;
      s.totalRemainingKg += r.remainingKg;
      s.totalArrangedPendingKg += arrangedPendingKg;
      if (isOverdue) s.overdue++;
      else s.within++;

      if (isWaitingFabric) {
        s.waitFabric.count++;
        s.waitFabric.shortageKg += waitingFabricKg;
        if (isOverdue) s.waitFabric.overdue++;
      }

      if (r.productType === 'PD') {
        s.pd.count++;
        s.pd.remainingKg += r.remainingKg;
        if (isOverdue) s.pd.overdue++;
        addBucket(catBuckets.PD, isOverdue, r.remainingKg, waitingFabricKg, arrangedPendingKg);
      } else if (r.productType === 'YD') {
        s.yd.count++;
        s.yd.remainingKg += r.remainingKg;
        if (isOverdue) s.yd.overdue++;
        addBucket(catBuckets.YD, isOverdue, r.remainingKg, waitingFabricKg, arrangedPendingKg);
      }

      if (r.checkLoop) {
        s.loop.count++;
        s.loop.remainingKg += r.remainingKg;
        if (isOverdue) s.loop.overdue++;
        addBucket(catBuckets.LOOP, isOverdue, r.remainingKg, waitingFabricKg, arrangedPendingKg);
      }

      if (r.checkAutoSewing) {
        s.best.count++;
        s.best.remainingKg += r.remainingKg;
        if (isOverdue) s.best.overdue++;
        addBucket(catBuckets.BEST, isOverdue, r.remainingKg, waitingFabricKg, arrangedPendingKg);
      }

      if (!buyerChartMap.has(r.customer)) {
        buyerChartMap.set(r.customer, {
          fullName: r.customer,
          waitFabricKg: 0,
          arrangedPendingKg: 0,
          overdueReadyKg: 0,
          urgentReadyKg: 0,
          totalKg: 0,
          count: 0,
        });
      }
      addBucket(buyerChartMap.get(r.customer), isOverdue, r.remainingKg, waitingFabricKg, arrangedPendingKg);
    }

    alerts.sort((a, b) => (a.daysToShip ?? 9999) - (b.daysToShip ?? 9999));

    const chartByBuyer = Array.from(buyerChartMap.values())
      .sort((a, b) => b.totalKg - a.totalKg)
      .slice(0, 8)
      .map((b) => ({
        name: b.fullName.length > 20 ? `${b.fullName.slice(0, 20)}…` : b.fullName,
        fullName: b.fullName,
        waitFabricKg: Math.round(b.waitFabricKg),
        arrangedPendingKg: Math.round(b.arrangedPendingKg),
        overdueReadyKg: Math.round(b.overdueReadyKg),
        urgentReadyKg: Math.round(b.urgentReadyKg),
        totalKg: Math.round(b.totalKg),
        orders: b.count,
      }));

    const chartByCategory = [catBuckets.PD, catBuckets.YD, catBuckets.LOOP, catBuckets.BEST].map(
      (c) => ({
        name: c.name,
        fullName: c.name,
        waitFabricKg: Math.round(c.waitFabricKg),
        arrangedPendingKg: Math.round(c.arrangedPendingKg),
        overdueReadyKg: Math.round(c.overdueReadyKg),
        urgentReadyKg: Math.round(c.urgentReadyKg),
        totalKg: Math.round(c.totalKg),
        orders: c.count,
      })
    );

    return {
      allAlertOrders: alerts,
      stats: {
        ...s,
        totalLoopOrders,
        totalLoopKg,
        totalBestOrders,
        totalBestKg,
      },
      chartByBuyer,
      chartByCategory,
    };
  }, [rows, stockByOrderId, t]);

  // Filtered alert orders (empty when no card is opened)
  const filteredOrders = useMemo(() => {
    if (!categoryFilter) return [];
    const q = search.trim().toLowerCase();
    return allAlertOrders.filter((r) => {
      if (categoryFilter === 'PD' && r.productType !== 'PD') return false;
      if (categoryFilter === 'YD' && r.productType !== 'YD') return false;
      if (categoryFilter === 'LOOP' && !r.checkLoop) return false;
      if (categoryFilter === 'BEST' && !r.checkAutoSewing) return false;
      if (categoryFilter === 'WAIT_FABRIC' && !r.isWaitingFabric) return false;
      if (severityFilter === 'OVERDUE' && r.alertLevel !== 'overdue') return false;
      if (severityFilter === 'WITHIN' && r.alertLevel !== 'urgent') return false;
      if (q) {
        const hay = `${r.customer} ${r.worksheetNo} ${r.poCode} ${r.productName} ${r.pileYarn}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [allAlertOrders, categoryFilter, severityFilter, search]);

  // Buyer-grouped view of filtered alert orders
  const groupedBuyers = useMemo(() => {
    const map = new Map();
    for (const r of filteredOrders) {
      if (!map.has(r.customer)) {
        map.set(r.customer, {
          customer: r.customer,
          orders: [],
          overdueCount: 0,
          withinCount: 0,
          pdCount: 0,
          ydCount: 0,
          loopCount: 0,
          bestCount: 0,
          waitFabricCount: 0,
          waitingFabricKg: 0,
          arrangedPendingKg: 0,
          rowStockKg: 0,
          wgtWorksheet: 0,
          wgtProduct: 0,
          wgtInboundWHSW: 0,
          remainingKg: 0,
          earliestShip: r.orderShippingDate.ymd,
          earliestDeadline: r.dyeDeadlineYmd,
          minDaysToShip: r.daysToShip,
        });
      }
      const b = map.get(r.customer);
      b.orders.push(r);
      if (r.alertLevel === 'overdue') b.overdueCount++;
      else b.withinCount++;
      if (r.productType === 'PD') b.pdCount++;
      if (r.productType === 'YD') b.ydCount++;
      if (r.checkLoop) b.loopCount++;
      if (r.checkAutoSewing) b.bestCount++;
      if (r.isWaitingFabric) {
        b.waitFabricCount++;
        b.waitingFabricKg += r.waitingFabricKg;
      }
      b.arrangedPendingKg += r.arrangedPendingKg || 0;
      b.rowStockKg += r.rowStockKg;
      b.wgtWorksheet += r.wgtWorksheet;
      b.wgtProduct += r.wgtProduct;
      b.wgtInboundWHSW += r.wgtInboundWHSW;
      b.remainingKg += r.remainingKg;
      if (r.daysToShip !== null && (b.minDaysToShip === null || r.daysToShip < b.minDaysToShip)) {
        b.minDaysToShip = r.daysToShip;
        b.earliestShip = r.orderShippingDate.ymd;
        b.earliestDeadline = r.dyeDeadlineYmd;
      }
    }

    return Array.from(map.values())
      .map((b) => ({
        ...b,
        pctDone: b.wgtWorksheet > 0 ? (b.wgtInboundWHSW / b.wgtWorksheet) * 100 : 0,
      }))
      .sort((a, b) => {
        if (b.overdueCount !== a.overdueCount) return b.overdueCount - a.overdueCount;
        return (a.minDaysToShip ?? 999) - (b.minDaysToShip ?? 999);
      });
  }, [filteredOrders]);

  const tableTotals = useMemo(() => {
    let wgtWorksheet = 0;
    let wgtInboundWHSW = 0;
    let arrangedPendingKg = 0;
    let rowStockKg = 0;
    let remainingKg = 0;
    let waitingFabricKg = 0;
    for (const r of filteredOrders) {
      wgtWorksheet += r.wgtWorksheet;
      wgtInboundWHSW += r.wgtInboundWHSW;
      arrangedPendingKg += r.arrangedPendingKg || 0;
      rowStockKg += r.rowStockKg;
      remainingKg += r.remainingKg;
      waitingFabricKg += r.waitingFabricKg;
    }
    return {
      orders: filteredOrders.length,
      wgtWorksheet,
      wgtInboundWHSW,
      arrangedPendingKg,
      rowStockKg,
      remainingKg,
      waitingFabricKg,
      pctDone: wgtWorksheet > 0 ? (wgtInboundWHSW / wgtWorksheet) * 100 : 0,
    };
  }, [filteredOrders]);

  const activeChartData = chartView === 'category' ? chartByCategory : chartByBuyer;

  function toggleCategory(cat) {
    setCategoryFilter((prev) => (prev === cat ? null : cat));
  }

  function toggleBuyer(name) {
    setExpandedBuyers((prev) => ({ ...prev, [name]: !prev[name] }));
  }

  function handleExportCsv() {
    if (!filteredOrders.length) return;
    const headers = [
      t('carbon.alertStatusCol'),
      t('daysLeft'),
      t('carbon.dyeDeadlineCol', { days: alertDays }),
      t('shippingDate'),
      t('worksheetNo'),
      t('poCode'),
      t('buyerName'),
      t('productName'),
      t('productType'),
      t('carbon.loopOrderLabel'),
      t('carbon.bestMachineLabel'),
      'WgtWorksheet (kg)',
      'WgtArrange (kg)',
      `${t('carbon.fabricArrangedCol')} (kg)`,
      'WgtProduct (kg)',
      `${t('carbon.cardInboundLabel')} (kg)`,
      `${t('carbon.fabricStockShort')} (kg)`,
      t('remainingCol'),
      `${t('carbon.waitingFabricCardTitle')} (kg)`,
      t('pctDone'),
    ];
    const data = filteredOrders.map((r) => [
      r.alertLevel === 'overdue' ? t('overdueLabel') : t('carbon.withinDaysLabel', { days: alertDays }),
      r.daysToShip,
      r.dyeDeadlineYmd || '',
      r.orderShippingDate.ymd || '',
      r.worksheetNo,
      r.poCode,
      r.customer,
      r.productName,
      r.productType,
      r.checkLoop ? 'YES (Loop)' : '',
      r.checkAutoSewing ? 'YES (Best Machine)' : '',
      r.wgtWorksheet.toFixed(2),
      (r.wgtArrange || 0).toFixed(2),
      (r.arrangedPendingKg || 0).toFixed(2),
      r.wgtProduct.toFixed(2),
      r.wgtInboundWHSW.toFixed(2),
      (r.rowStockKg || 0).toFixed(2),
      r.remainingKg.toFixed(2),
      (r.waitingFabricKg || 0).toFixed(2),
      `${r.pctDone.toFixed(1)}%`,
    ]);
    downloadCsv(`overdue-alerts-${alertDays}d-${fabricMode}-${sdate}.csv`, headers, data);
  }

  return (
    <div className="space-y-6">
      {/* Header & Controls */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-2xl font-semibold tracking-tight text-zinc-950 dark:text-zinc-50">
              {t('carbon.alertsHeading', { days: alertDays })}
            </h1>
            <button
              type="button"
              onClick={() => toggleCategory('ALL')}
              className="inline-flex items-center gap-1.5 rounded-full border border-red-600/20 bg-red-500/10 px-2.5 py-0.5 font-mono text-xs font-semibold text-red-700 hover:bg-red-500/20 dark:text-red-400 cursor-pointer transition"
            >
              <AlertTriangle className="h-3 w-3" />
              {stats.total} {t('orders')} · {formatNumber(stats.totalRemainingKg, 0)} kg
              {categoryFilter === 'ALL' ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
            </button>
          </div>
          <p className="text-xs text-zinc-500 dark:text-zinc-400">
            {t('carbon.alertsDesc', { days: alertDays })}
          </p>
        </div>

        {/* Shared Fabric Mode + Date & Threshold Controls */}
        <div className="flex flex-wrap items-center gap-2 text-xs">
          {onChangeFabricMode && (
            <div className="flex rounded-lg border border-zinc-200 bg-zinc-50 p-0.5 text-[11px] font-medium dark:border-zinc-800 dark:bg-zinc-900">
              <button
                type="button"
                onClick={() => onChangeFabricMode('po')}
                className={`rounded-md px-2 py-1 transition cursor-pointer ${
                  !isProdMode
                    ? 'bg-white text-zinc-950 shadow-xs dark:bg-zinc-800 dark:text-white'
                    : 'text-zinc-500 hover:text-zinc-900 dark:text-zinc-400'
                }`}
              >
                {t('carbon.fabricModeByPo')}
              </button>
              <button
                type="button"
                onClick={() => onChangeFabricMode('productcode')}
                className={`rounded-md px-2 py-1 transition cursor-pointer ${
                  isProdMode
                    ? 'bg-white text-zinc-950 shadow-xs dark:bg-zinc-800 dark:text-white'
                    : 'text-zinc-500 hover:text-zinc-900 dark:text-zinc-400'
                }`}
              >
                {t('carbon.fabricModeByProd')}
              </button>
            </div>
          )}

          <label className="flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 dark:border-zinc-800 dark:bg-zinc-900 shadow-xs">
            <span className="text-zinc-500 dark:text-zinc-400">{t('carbon.startDateLabel')}</span>
            <input
              type="date"
              value={sdate}
              onChange={(e) => {
                onChangeSdate(e.target.value);
                onLoadStartDate(e.target.value);
              }}
              className="bg-transparent font-mono font-medium text-zinc-900 focus:outline-none dark:text-zinc-100 cursor-pointer"
            />
          </label>

          <label className="flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 dark:border-zinc-800 dark:bg-zinc-900 shadow-xs">
            <span className="text-zinc-500 dark:text-zinc-400">{t('thresholdLabel')}</span>
            <input
              type="number"
              min={1}
              max={45}
              value={alertDays}
              onChange={(e) => onChangeAlertDays(Math.max(1, Number(e.target.value) || 9))}
              className="w-11 rounded border border-zinc-200 bg-zinc-50 px-1 py-0.5 text-center font-mono font-bold text-red-700 focus:outline-none dark:border-zinc-700 dark:bg-zinc-800 dark:text-red-400"
            />
          </label>

          <label className="flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 dark:border-zinc-800 dark:bg-zinc-900 shadow-xs">
            <span className="text-zinc-500 dark:text-zinc-400">{t('referenceDateLabel')}</span>
            <input
              type="date"
              value={refDateStr}
              onChange={(e) => onChangeRefDateStr(e.target.value)}
              className="bg-transparent font-mono font-medium text-zinc-900 focus:outline-none dark:text-zinc-100 cursor-pointer"
            />
          </label>

          <button
            type="button"
            onClick={onResetCurrentMonth}
            disabled={loading}
            title={t('carbon.thisMonthBtn')}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-zinc-900 px-3 font-medium text-white hover:bg-zinc-800 disabled:opacity-50 dark:bg-zinc-100 dark:text-zinc-950 cursor-pointer"
          >
            <RotateCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>{t('carbon.thisMonthBtn')}</span>
          </button>
        </div>
      </div>

      {/* 5 Interactive Category Alert Cards: PD, YD, Loop, Best Machine, Waiting for Fabric */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
        <CategoryAlertCard
          active={categoryFilter === 'PD'}
          onClick={() => toggleCategory('PD')}
          icon={Layers}
          title={t('carbon.pdShortLabel')}
          tag="ProductType = PD"
          count={stats.pd.count}
          overdue={stats.pd.overdue}
          remainingKg={stats.pd.remainingKg}
          accent="teal"
          t={t}
        />

        <CategoryAlertCard
          active={categoryFilter === 'YD'}
          onClick={() => toggleCategory('YD')}
          icon={Layers}
          title={t('carbon.ydShortLabel')}
          tag="ProductType = YD"
          count={stats.yd.count}
          overdue={stats.yd.overdue}
          remainingKg={stats.yd.remainingKg}
          accent="indigo"
          t={t}
        />

        <CategoryAlertCard
          active={categoryFilter === 'LOOP'}
          onClick={() => toggleCategory('LOOP')}
          icon={Repeat}
          title={t('carbon.loopOrderLabel')}
          tag="CheckLoop = 1"
          count={stats.loop.count}
          overdue={stats.loop.overdue}
          remainingKg={stats.loop.remainingKg}
          extraNote={`${t('carbon.totalLoopInRange')}: ${formatNumber(stats.totalLoopOrders)} (${formatNumber(stats.totalLoopKg, 0)} kg)`}
          accent="blue"
          t={t}
        />

        <CategoryAlertCard
          active={categoryFilter === 'BEST'}
          onClick={() => toggleCategory('BEST')}
          icon={Cpu}
          title={t('carbon.bestMachineLabel')}
          tag="CheckAutoSewing = 1"
          count={stats.best.count}
          overdue={stats.best.overdue}
          remainingKg={stats.best.remainingKg}
          extraNote={`${t('carbon.totalBestInRange')}: ${formatNumber(stats.totalBestOrders)} (${formatNumber(stats.totalBestKg, 0)} kg)`}
          accent="amber"
          t={t}
        />

        <CategoryAlertCard
          active={categoryFilter === 'WAIT_FABRIC'}
          onClick={() => toggleCategory('WAIT_FABRIC')}
          icon={PackageX}
          title={t('carbon.waitingFabricCardTitle')}
          tag={t('carbon.waitingFabricTag')}
          count={stats.waitFabric.count}
          overdue={stats.waitFabric.overdue}
          remainingKg={stats.waitFabric.shortageKg}
          remainingLabel={t('carbon.waitingFabricShortKg')}
          extraNote={`${t('carbon.fabricArrangedNote')}: ${formatNumber(stats.totalArrangedPendingKg, 0)} kg`}
          accent="violet"
          t={t}
        />
      </div>

      {/* Collapsible 3-Color Horizontal Stacked Chart (Waiting Fabric Violet · Overdue Red · <=9d Amber) */}
      {showChart && stats.total > 0 && (
        <div className="rounded-xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-[#18181b]">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                {t('carbon.alertsChartTitle', { days: alertDays })}
              </h3>
              <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                {t('carbon.alertsChartSub')} ·{' '}
                <span className="font-mono font-medium text-indigo-700 dark:text-indigo-400">
                  {t('carbon.fabricArrangedCol')}: {formatNumber(stats.totalArrangedPendingKg, 0)} kg
                </span>{' '}
                ·{' '}
                <span className="font-mono font-medium text-violet-700 dark:text-violet-400">
                  {t('carbon.waitingFabricLabel')}: {stats.waitFabric.count} {t('orders')} ({formatNumber(stats.waitFabric.shortageKg, 0)} kg)
                </span>
              </p>
            </div>
            <div className="flex items-center gap-2">
              <div className="flex rounded-lg border border-zinc-200 bg-zinc-50 p-0.5 text-[11px] font-medium dark:border-zinc-800 dark:bg-zinc-900">
                <button
                  type="button"
                  onClick={() => setChartView('buyer')}
                  className={`rounded-md px-2.5 py-1 transition cursor-pointer ${
                    chartView === 'buyer'
                      ? 'bg-white text-zinc-950 shadow-xs dark:bg-zinc-800 dark:text-white'
                      : 'text-zinc-500 hover:text-zinc-900 dark:text-zinc-400'
                  }`}
                >
                  {t('carbon.overdueChartByBuyer')}
                </button>
                <button
                  type="button"
                  onClick={() => setChartView('category')}
                  className={`rounded-md px-2.5 py-1 transition cursor-pointer ${
                    chartView === 'category'
                      ? 'bg-white text-zinc-950 shadow-xs dark:bg-zinc-800 dark:text-white'
                      : 'text-zinc-500 hover:text-zinc-900 dark:text-zinc-400'
                  }`}
                >
                  {t('carbon.overdueChartByCat')}
                </button>
              </div>
              <button
                type="button"
                onClick={() => setShowChart(false)}
                className="rounded-md px-2 py-1 text-[11px] font-medium text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
              >
                {t('closePanel')}
              </button>
            </div>
          </div>

          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={activeChartData}
                layout="vertical"
                margin={{ top: 4, right: 20, left: 4, bottom: 4 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#e4e4e7" horizontal={false} />
                <XAxis
                  type="number"
                  tick={{ fontSize: 10, fill: '#71717a', fontFamily: 'Geist Mono, monospace' }}
                  tickFormatter={(v) => (v >= 1000 ? `${(v / 1000).toFixed(0)}t` : `${v}`)}
                  axisLine={{ stroke: '#e4e4e7' }}
                  tickLine={false}
                />
                <YAxis
                  type="category"
                  dataKey="name"
                  width={136}
                  tick={{ fontSize: 11, fill: '#52525b' }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  content={({ active, payload }) => {
                    if (!active || !payload || !payload.length) return null;
                    const p = payload[0].payload;
                    return (
                      <div className="rounded-lg border border-zinc-200 bg-white px-3 py-2 text-xs shadow-md dark:border-zinc-700 dark:bg-zinc-900">
                        <div className="mb-1 font-semibold text-zinc-900 dark:text-zinc-100">
                          {p.fullName}
                          <span className="ml-1.5 font-mono text-[10px] font-normal text-zinc-400">
                            ({p.orders} {t('orders')})
                          </span>
                        </div>
                        <div className="space-y-1 font-mono text-[11px]">
                          <div className="flex items-center justify-between gap-4">
                            <span className="inline-flex items-center gap-1.5 font-sans text-zinc-600 dark:text-zinc-300">
                              <span className="h-2 w-2 rounded-sm bg-violet-600" />
                              {t('carbon.waitingFabricLabel')}
                            </span>
                            <strong className="text-violet-700 dark:text-violet-400">
                              {formatNumber(p.waitFabricKg, 0)} kg
                            </strong>
                          </div>
                          <div className="flex items-center justify-between gap-4">
                            <span className="inline-flex items-center gap-1.5 font-sans text-zinc-600 dark:text-zinc-300">
                              <span className="h-2 w-2 rounded-sm bg-indigo-500" />
                              {t('carbon.fabricBalanceArranged')}
                            </span>
                            <strong className="text-indigo-700 dark:text-indigo-400">
                              {formatNumber(p.arrangedPendingKg || 0, 0)} kg
                            </strong>
                          </div>
                          <div className="flex items-center justify-between gap-4">
                            <span className="inline-flex items-center gap-1.5 font-sans text-zinc-600 dark:text-zinc-300">
                              <span className="h-2 w-2 rounded-sm bg-red-600" />
                              {t('overdueLabel')}
                            </span>
                            <strong className="text-red-700 dark:text-red-400">
                              {formatNumber(p.overdueReadyKg, 0)} kg
                            </strong>
                          </div>
                          <div className="flex items-center justify-between gap-4">
                            <span className="inline-flex items-center gap-1.5 font-sans text-zinc-600 dark:text-zinc-300">
                              <span className="h-2 w-2 rounded-sm bg-amber-500" />
                              {t('urgentLabel', { days: alertDays })}
                            </span>
                            <strong className="text-amber-600 dark:text-amber-400">
                              {formatNumber(p.urgentReadyKg, 0)} kg
                            </strong>
                          </div>
                          <div className="flex items-center justify-between gap-4 border-t border-zinc-100 pt-1 dark:border-zinc-800">
                            <span className="font-sans font-medium text-zinc-800 dark:text-zinc-200">
                              {t('atRiskKg')}
                            </span>
                            <strong className="text-zinc-950 dark:text-zinc-50">
                              {formatNumber(p.totalKg, 0)} kg
                            </strong>
                          </div>
                        </div>
                      </div>
                    );
                  }}
                />
                <Legend
                  verticalAlign="top"
                  align="right"
                  height={30}
                  wrapperStyle={{ fontSize: 11, paddingBottom: 4 }}
                />
                <Bar
                  dataKey="waitFabricKg"
                  name={t('carbon.waitingFabricLabel')}
                  stackId="risk"
                  fill="#7c3aed"
                  barSize={18}
                  isAnimationActive={false}
                />
                <Bar
                  dataKey="overdueReadyKg"
                  name={t('overdueLabel')}
                  stackId="risk"
                  fill="#dc2626"
                  barSize={18}
                  isAnimationActive={false}
                />
                <Bar
                  dataKey="urgentReadyKg"
                  name={t('urgentLabel', { days: alertDays })}
                  stackId="risk"
                  fill="#f59e0b"
                  radius={[0, 4, 4, 0]}
                  barSize={18}
                  isAnimationActive={false}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}

      {/* Detail Table Container — Closed by default, opens ONLY when a category card or total badge is clicked */}
      {!categoryFilter ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-dashed border-zinc-200 bg-zinc-50/60 px-6 py-8 dark:border-zinc-800 dark:bg-zinc-900/30">
          <p className="text-xs text-zinc-500 dark:text-zinc-400">
            {t('clickCardHint')}
          </p>
          <div className="flex items-center gap-2">
            {!showChart && stats.total > 0 && (
              <button
                type="button"
                onClick={() => setShowChart(true)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300 cursor-pointer"
              >
                <BarChart3 className="h-3.5 w-3.5" />
                <span>{t('carbon.toggleChartLabel')}</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setCategoryFilter('ALL')}
              className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300 cursor-pointer"
            >
              <span>{t('allAlerts')} ({stats.total})</span>
              <ChevronDown className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      ) : (
      <div className="rounded-xl border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-[#141416] overflow-hidden">
        {/* Carbon Toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-200 px-4 py-3 dark:border-zinc-800">
          <div className="flex flex-wrap items-center gap-2">
            {/* View mode pill toggle */}
            <div className="flex rounded-lg border border-zinc-200 bg-zinc-50 p-0.5 text-xs font-medium dark:border-zinc-800 dark:bg-zinc-900">
              <button
                type="button"
                onClick={() => setViewMode('buyer')}
                className={`rounded-md px-2.5 py-1 transition cursor-pointer ${
                  viewMode === 'buyer'
                    ? 'bg-white text-zinc-950 shadow-xs dark:bg-zinc-800 dark:text-white'
                    : 'text-zinc-500 hover:text-zinc-900 dark:text-zinc-400'
                }`}
              >
                {t('carbon.viewByBuyerMode')} ({groupedBuyers.length})
              </button>
              <button
                type="button"
                onClick={() => setViewMode('orders')}
                className={`rounded-md px-2.5 py-1 transition cursor-pointer ${
                  viewMode === 'orders'
                    ? 'bg-white text-zinc-950 shadow-xs dark:bg-zinc-800 dark:text-white'
                    : 'text-zinc-500 hover:text-zinc-900 dark:text-zinc-400'
                }`}
              >
                {t('carbon.viewOrderDetailMode')} ({filteredOrders.length})
              </button>
            </div>

            {/* Search */}
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={t('searchPlaceholder')}
                className="h-8 w-52 rounded-lg border border-zinc-200 bg-white pl-8 pr-2.5 text-xs text-zinc-900 placeholder-zinc-400 focus:border-zinc-400 focus:outline-none dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-100"
              />
            </div>

            {/* Severity filter */}
            <div className="flex rounded-lg border border-zinc-200 bg-zinc-50 p-0.5 text-[11px] font-medium dark:border-zinc-800 dark:bg-zinc-900">
              {[
                { id: 'ALL', label: `${t('all')} (${stats.total})` },
                { id: 'OVERDUE', label: `${t('overdueLabel')} (${stats.overdue})` },
                { id: 'WITHIN', label: `≤${alertDays}d (${stats.within})` },
              ].map((sev) => (
                <button
                  key={sev.id}
                  type="button"
                  onClick={() => setSeverityFilter(sev.id)}
                  className={`rounded-md px-2 py-1 transition cursor-pointer ${
                    severityFilter === sev.id
                      ? 'bg-red-600 text-white shadow-xs'
                      : 'text-zinc-600 hover:text-zinc-900 dark:text-zinc-400'
                  }`}
                >
                  {sev.label}
                </button>
              ))}
            </div>

            {categoryFilter !== 'ALL' && (
              <button
                type="button"
                onClick={() => setCategoryFilter('ALL')}
                className="inline-flex items-center gap-1 rounded-full border border-zinc-300 bg-zinc-100 px-2.5 py-0.5 text-[11px] font-semibold text-zinc-800 hover:bg-zinc-200 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200 cursor-pointer"
              >
                <ListFilter className="h-3 w-3" />
                {categoryFilter === 'WAIT_FABRIC' ? t('carbon.waitingFabricLabel') : categoryFilter} ×
              </button>
            )}
          </div>

          <div className="flex items-center gap-1.5">
            {!showChart && stats.total > 0 && (
              <button
                type="button"
                onClick={() => setShowChart(true)}
                className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-2.5 text-xs font-medium text-zinc-600 hover:bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300 cursor-pointer"
              >
                <BarChart3 className="h-3.5 w-3.5" />
                <span>{t('carbon.toggleChartLabel')}</span>
              </button>
            )}
            <button
              type="button"
              onClick={handleExportCsv}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-2.5 text-xs font-medium text-zinc-600 hover:bg-zinc-50 hover:text-zinc-900 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300 cursor-pointer"
            >
              <Download className="h-3.5 w-3.5" />
              <span>CSV</span>
            </button>
            <button
              type="button"
              onClick={() => setCategoryFilter(null)}
              title={t('closePanel')}
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-zinc-200 bg-white text-zinc-500 hover:bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-400 cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        {/* Mode 1: Buyer Grouped Alert Table (Expandable to inspect that Buyer's alert orders) */}
        {viewMode === 'buyer' ? (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-[13px]">
              <thead>
                <tr className="border-b border-zinc-200 text-xs font-medium text-zinc-500 dark:border-zinc-800 dark:text-zinc-400">
                  <th className="py-2.5 pl-4 pr-2 font-medium">
                    <span className="inline-flex items-center gap-1.5">
                      <Building2 className="h-3.5 w-3.5 text-zinc-400" />
                      {t('buyerName')}
                    </span>
                  </th>
                  <th className="px-2 py-2.5 font-medium whitespace-nowrap">{t('carbon.alertStatusCol')}</th>
                  <th className="px-2 py-2.5 font-medium whitespace-nowrap">{t('carbon.tagsCol')}</th>
                  <th className="px-2 py-2.5 font-medium whitespace-nowrap">
                    <span className="inline-flex items-center gap-1">
                      <Calendar className="h-3.5 w-3.5 text-zinc-400" />
                      {t('earliestShipCol')}
                    </span>
                  </th>
                  <th className="px-2 py-2.5 text-right font-medium whitespace-nowrap">
                    <span className="inline-flex items-center justify-end gap-1">
                      <Scale className="h-3.5 w-3.5 text-zinc-400" />
                      Worksheet (kg)
                    </span>
                  </th>
                  <th className="px-2 py-2.5 text-right font-medium whitespace-nowrap">
                    {t('carbon.fabricArrangedCol')}
                  </th>
                  <th className="px-2 py-2.5 text-right font-medium whitespace-nowrap">
                    {t('carbon.fabricStockShort')} (kg)
                  </th>
                  <th className="px-2 py-2.5 text-right font-medium whitespace-nowrap">
                    <span className="inline-flex items-center justify-end gap-1">
                      <Hourglass className="h-3.5 w-3.5 text-zinc-400" />
                      {t('remainingCol')}
                    </span>
                  </th>
                  <th className="px-2 py-2.5 text-right font-medium whitespace-nowrap">
                    {t('carbon.waitingFabricLabel')} (kg)
                  </th>
                  <th className="py-2.5 pl-2 pr-4 text-right font-medium whitespace-nowrap">
                    <span className="inline-flex items-center justify-end gap-1">
                      <Percent className="h-3.5 w-3.5 text-zinc-400" />
                      {t('pctDone')}
                    </span>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800/70">
                {groupedBuyers.map((b) => {
                  const isOpen = Boolean(expandedBuyers[b.customer]);
                  return (
                    <React.Fragment key={b.customer}>
                      <tr
                        onClick={() => toggleBuyer(b.customer)}
                        className={`cursor-pointer transition-colors ${
                          isOpen
                            ? 'bg-zinc-50 dark:bg-zinc-900/70'
                            : 'hover:bg-zinc-50/80 dark:hover:bg-zinc-900/50'
                        }`}
                      >
                        <td className="py-3 pl-4 pr-2 max-w-[220px]">
                          <div className="flex items-center gap-2">
                            <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded border border-zinc-200 bg-white text-zinc-500 dark:border-zinc-700 dark:bg-zinc-900">
                              {isOpen ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
                            </span>
                            <div className="min-w-0">
                              <div className="truncate font-semibold text-zinc-900 dark:text-zinc-100" title={b.customer}>
                                {b.customer}
                              </div>
                              <div className="text-[11px] text-zinc-400">
                                {b.orders.length} {t('orders')}
                              </div>
                            </div>
                          </div>
                        </td>

                        <td className="px-2 py-3 whitespace-nowrap">
                          <div className="flex flex-wrap items-center gap-1">
                            {b.overdueCount > 0 && (
                              <span className="rounded-full border border-red-600/20 bg-red-500/10 px-2 py-0.5 font-mono text-[10px] font-bold text-red-700 dark:text-red-400">
                                {t('overdueLabel')}: {b.overdueCount}
                              </span>
                            )}
                            {b.withinCount > 0 && (
                              <span className="rounded-full border border-amber-600/25 bg-amber-500/15 px-2 py-0.5 font-mono text-[10px] font-bold text-amber-800 dark:text-amber-400">
                                ≤{alertDays}d: {b.withinCount}
                              </span>
                            )}
                          </div>
                        </td>

                        <td className="px-2 py-3">
                          <div className="flex flex-wrap items-center gap-1">
                            {b.pdCount > 0 && <TypeTag type="PD" count={b.pdCount} />}
                            {b.ydCount > 0 && <TypeTag type="YD" count={b.ydCount} />}
                            {b.loopCount > 0 && <SpecialTag kind="loop" count={b.loopCount} t={t} />}
                            {b.bestCount > 0 && <SpecialTag kind="best" count={b.bestCount} t={t} />}
                            {b.waitFabricCount > 0 && (
                              <SpecialTag
                                kind="wait_fabric"
                                count={b.waitFabricCount}
                                shortageKg={b.waitingFabricKg}
                                t={t}
                              />
                            )}
                          </div>
                        </td>

                        <td className="px-2 py-3 whitespace-nowrap">
                          <div className="font-mono text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                            {b.earliestShip || '-'}
                          </div>
                          {b.earliestDeadline && (
                            <div className="font-mono text-[10px] text-zinc-400">
                              −{alertDays}d: {b.earliestDeadline}
                            </div>
                          )}
                        </td>

                        <td className="px-2 py-3 text-right font-mono tabular-nums text-xs font-medium text-zinc-800 dark:text-zinc-200 whitespace-nowrap">
                          {formatNumber(b.wgtWorksheet, 1)}
                        </td>

                        <td className="px-2 py-3 text-right font-mono tabular-nums text-xs font-medium text-indigo-700 dark:text-indigo-400 whitespace-nowrap">
                          {formatNumber(b.arrangedPendingKg || 0, 1)}
                        </td>

                        <td className="px-2 py-3 text-right font-mono tabular-nums text-xs font-medium text-blue-700 dark:text-blue-400 whitespace-nowrap">
                          {formatNumber(b.rowStockKg, 1)}
                        </td>

                        <td className="px-2 py-3 text-right font-mono tabular-nums text-xs font-bold text-red-700 dark:text-red-400 whitespace-nowrap">
                          {formatNumber(b.remainingKg, 1)}
                        </td>

                        <td className="px-2 py-3 text-right font-mono tabular-nums text-xs whitespace-nowrap">
                          {b.waitingFabricKg > 1 ? (
                            <span className="font-bold text-violet-700 dark:text-violet-400">
                              {formatNumber(b.waitingFabricKg, 1)}
                            </span>
                          ) : (
                            <span className="text-zinc-400">0.0</span>
                          )}
                        </td>

                        <td className="py-3 pl-2 pr-4 text-right whitespace-nowrap">
                          <EnergyBar pct={b.pctDone} />
                        </td>
                      </tr>

                      {/* Expanded Individual Alert Orders for this Buyer */}
                      {isOpen &&
                        b.orders.map((r) => (
                          <tr key={r.id} className="bg-zinc-50/70 dark:bg-zinc-900/40 text-xs">
                            <td className="py-2.5 pl-10 pr-2">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="font-mono font-semibold text-zinc-900 dark:text-zinc-100">
                                  {r.worksheetNo}
                                </span>
                                {r.poCode && (
                                  <span className="font-mono text-[10px] text-zinc-500 dark:text-zinc-400">
                                    {r.poCode}
                                  </span>
                                )}
                                {r.productCode && (
                                  <span className="rounded border border-zinc-200 bg-white px-1 py-0.2 font-mono text-[10px] text-zinc-500 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-400">
                                    {r.productCode}
                                  </span>
                                )}
                              </div>
                              <div className="mt-0.5 max-w-[230px] truncate text-[11px] text-zinc-500" title={r.productName}>
                                {r.productName}
                              </div>
                            </td>
                            <td className="px-2 py-2.5 whitespace-nowrap">
                              <CountdownBadge daysToShip={r.daysToShip} alertLevel={r.alertLevel} t={t} />
                            </td>
                            <td className="px-2 py-2.5">
                              <div className="flex flex-wrap items-center gap-1">
                                <TypeTag type={r.productType} />
                                {r.checkLoop && <SpecialTag kind="loop" t={t} />}
                                {r.checkAutoSewing && <SpecialTag kind="best" t={t} />}
                                {r.isWaitingFabric && (
                                  <SpecialTag kind="wait_fabric" shortageKg={r.waitingFabricKg} t={t} />
                                )}
                              </div>
                            </td>
                            <td className="px-2 py-2.5 whitespace-nowrap">
                              <div className="font-mono text-xs text-zinc-800 dark:text-zinc-200">
                                {r.orderShippingDate.ymd}
                              </div>
                              <div className="font-mono text-[10px] text-zinc-400">
                                −{alertDays}d: {r.dyeDeadlineYmd}
                              </div>
                            </td>
                            <td className="px-2 py-2.5 text-right font-mono tabular-nums">
                              {formatNumber(r.wgtWorksheet, 1)}
                            </td>
                            <td className="px-2 py-2.5 text-right font-mono tabular-nums text-indigo-700 dark:text-indigo-400">
                              {formatNumber(r.arrangedPendingKg || 0, 1)}
                            </td>
                            <td className="px-2 py-2.5 text-right font-mono tabular-nums text-blue-700 dark:text-blue-400">
                              {formatNumber(r.rowStockKg, 1)}
                            </td>
                            <td className="px-2 py-2.5 text-right font-mono tabular-nums font-bold text-red-700 dark:text-red-400">
                              {formatNumber(r.remainingKg, 1)}
                            </td>
                            <td className="px-2 py-2.5 text-right font-mono tabular-nums">
                              {r.waitingFabricKg > 1 ? (
                                <span className="font-bold text-violet-700 dark:text-violet-400">
                                  {formatNumber(r.waitingFabricKg, 1)}
                                </span>
                              ) : (
                                <span className="text-zinc-400">0.0</span>
                              )}
                            </td>
                            <td className="py-2.5 pl-2 pr-4 text-right whitespace-nowrap">
                              <EnergyBar pct={r.pctDone} />
                            </td>
                          </tr>
                        ))}
                    </React.Fragment>
                  );
                })}
                {groupedBuyers.length === 0 && (
                  <tr>
                    <td colSpan={10} className="py-12 text-center text-xs text-emerald-700 dark:text-emerald-400 font-medium">
                      <span className="inline-flex items-center gap-2">
                        <CheckCircle2 className="h-4 w-4" />
                        {t('noAlertOrders')}
                      </span>
                    </td>
                  </tr>
                )}
              </tbody>
              {groupedBuyers.length > 0 && (
                <tfoot>
                  <tr className="border-t border-zinc-200 bg-zinc-50 font-semibold text-zinc-900 dark:border-zinc-800 dark:bg-zinc-900/80 dark:text-zinc-100">
                    <td colSpan={4} className="py-2.5 pl-4 pr-2 text-xs uppercase">
                      {t('carbon.totalRowLabel')} ({groupedBuyers.length} {t('carbon.buyersUnit')} · {formatNumber(tableTotals.orders)} {t('orders')})
                    </td>
                    <td className="px-2 py-2.5 text-right font-mono tabular-nums text-xs">
                      {formatNumber(tableTotals.wgtWorksheet, 1)}
                    </td>
                    <td className="px-2 py-2.5 text-right font-mono tabular-nums text-xs text-indigo-700 dark:text-indigo-400">
                      {formatNumber(tableTotals.arrangedPendingKg, 1)}
                    </td>
                    <td className="px-2 py-2.5 text-right font-mono tabular-nums text-xs text-blue-700 dark:text-blue-400">
                      {formatNumber(tableTotals.rowStockKg, 1)}
                    </td>
                    <td className="px-2 py-2.5 text-right font-mono tabular-nums text-xs text-red-700 dark:text-red-400">
                      {formatNumber(tableTotals.remainingKg, 1)}
                    </td>
                    <td className="px-2 py-2.5 text-right font-mono tabular-nums text-xs text-violet-700 dark:text-violet-400">
                      {formatNumber(tableTotals.waitingFabricKg, 1)}
                    </td>
                    <td className="py-2.5 pl-2 pr-4 text-right whitespace-nowrap">
                      <EnergyBar pct={tableTotals.pctDone} />
                    </td>
                  </tr>
                </tfoot>
              )}
            </table>
          </div>
        ) : (
          /* Mode 2: Flat Detailed Orders Table */
          <div className="overflow-x-auto max-h-[560px]">
            <table className="w-full text-left text-[13px]">
              <thead className="sticky top-0 bg-white dark:bg-[#141416] z-10">
                <tr className="border-b border-zinc-200 text-xs font-medium text-zinc-500 dark:border-zinc-800 dark:text-zinc-400">
                  <th className="py-2.5 pl-4 pr-2 font-medium whitespace-nowrap">{t('carbon.alertStatusCol')}</th>
                  <th className="px-2 py-2.5 font-medium whitespace-nowrap">{t('shippingDate')}</th>
                  <th className="px-2 py-2.5 font-medium whitespace-nowrap">{t('worksheetNo')}</th>
                  <th className="px-2 py-2.5 font-medium">{t('buyerName')}</th>
                  <th className="px-2 py-2.5 font-medium whitespace-nowrap">{t('carbon.tagsCol')}</th>
                  <th className="px-2 py-2.5 text-right font-medium whitespace-nowrap">Worksheet (kg)</th>
                  <th className="px-2 py-2.5 text-right font-medium whitespace-nowrap">{t('carbon.cardInboundLabel')}</th>
                  <th className="px-2 py-2.5 text-right font-medium whitespace-nowrap">{t('carbon.fabricArrangedCol')}</th>
                  <th className="px-2 py-2.5 text-right font-medium whitespace-nowrap">{t('carbon.fabricStockShort')} (kg)</th>
                  <th className="px-2 py-2.5 text-right font-medium whitespace-nowrap">{t('remainingCol')}</th>
                  <th className="px-2 py-2.5 text-right font-medium whitespace-nowrap">{t('carbon.waitingFabricLabel')} (kg)</th>
                  <th className="py-2.5 pl-2 pr-4 text-right font-medium whitespace-nowrap">{t('pctDone')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800/70">
                {filteredOrders.map((r) => (
                  <tr key={r.id} className="hover:bg-zinc-50/80 dark:hover:bg-zinc-900/50 text-xs">
                    <td className="py-2.5 pl-4 pr-2 whitespace-nowrap">
                      <CountdownBadge daysToShip={r.daysToShip} alertLevel={r.alertLevel} t={t} />
                    </td>
                    <td className="px-2 py-2.5 whitespace-nowrap">
                      <div className="font-mono font-semibold text-zinc-900 dark:text-zinc-100">
                        {r.orderShippingDate.ymd}
                      </div>
                      <div className="font-mono text-[10px] text-zinc-400">
                        −{alertDays}d: {r.dyeDeadlineYmd}
                      </div>
                    </td>
                    <td className="px-2 py-2.5 font-mono whitespace-nowrap">
                      <div className="font-semibold text-zinc-900 dark:text-zinc-100">{r.worksheetNo}</div>
                      <div className="text-[10px] text-zinc-400">{r.poCode}</div>
                    </td>
                    <td className="px-2 py-2.5 max-w-[190px]">
                      <div className="truncate font-medium text-zinc-900 dark:text-zinc-100" title={r.customer}>
                        {r.customer}
                      </div>
                      <div className="truncate text-[11px] text-zinc-400" title={r.productName}>
                        {r.productName}
                      </div>
                    </td>
                    <td className="px-2 py-2.5">
                      <div className="flex flex-wrap items-center gap-1">
                        <TypeTag type={r.productType} />
                        {r.checkLoop && <SpecialTag kind="loop" t={t} />}
                        {r.checkAutoSewing && <SpecialTag kind="best" t={t} />}
                        {r.isWaitingFabric && (
                          <SpecialTag kind="wait_fabric" shortageKg={r.waitingFabricKg} t={t} />
                        )}
                      </div>
                    </td>
                    <td className="px-2 py-2.5 text-right font-mono tabular-nums">
                      {formatNumber(r.wgtWorksheet, 1)}
                    </td>
                    <td className="px-2 py-2.5 text-right font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
                      {formatNumber(r.wgtInboundWHSW, 1)}
                    </td>
                    <td className="px-2 py-2.5 text-right font-mono tabular-nums text-indigo-700 dark:text-indigo-400">
                      {formatNumber(r.arrangedPendingKg || 0, 1)}
                    </td>
                    <td className="px-2 py-2.5 text-right font-mono tabular-nums text-blue-700 dark:text-blue-400">
                      {formatNumber(r.rowStockKg, 1)}
                    </td>
                    <td className="px-2 py-2.5 text-right font-mono tabular-nums font-bold text-red-700 dark:text-red-400">
                      {formatNumber(r.remainingKg, 1)}
                    </td>
                    <td className="px-2 py-2.5 text-right font-mono tabular-nums">
                      {r.waitingFabricKg > 1 ? (
                        <span className="font-bold text-violet-700 dark:text-violet-400">
                          {formatNumber(r.waitingFabricKg, 1)}
                        </span>
                      ) : (
                        <span className="text-zinc-400">0.0</span>
                      )}
                    </td>
                    <td className="py-2.5 pl-2 pr-4 text-right whitespace-nowrap">
                      <EnergyBar pct={r.pctDone} />
                    </td>
                  </tr>
                ))}
                {filteredOrders.length === 0 && (
                  <tr>
                    <td colSpan={12} className="py-12 text-center text-xs text-emerald-700 dark:text-emerald-400 font-medium">
                      <span className="inline-flex items-center gap-2">
                        <CheckCircle2 className="h-4 w-4" />
                        {t('noAlertOrders')}
                      </span>
                    </td>
                  </tr>
                )}
              </tbody>
              {filteredOrders.length > 0 && (
                <tfoot>
                  <tr className="border-t border-zinc-200 bg-zinc-50 font-semibold text-zinc-900 dark:border-zinc-800 dark:bg-zinc-900/80 dark:text-zinc-100">
                    <td colSpan={5} className="py-2.5 pl-4 pr-2 text-xs uppercase">
                      {t('carbon.totalRowLabel')} ({formatNumber(tableTotals.orders)} {t('orders')})
                    </td>
                    <td className="px-2 py-2.5 text-right font-mono tabular-nums text-xs">
                      {formatNumber(tableTotals.wgtWorksheet, 1)}
                    </td>
                    <td className="px-2 py-2.5 text-right font-mono tabular-nums text-xs text-emerald-700 dark:text-emerald-400">
                      {formatNumber(tableTotals.wgtInboundWHSW, 1)}
                    </td>
                    <td className="px-2 py-2.5 text-right font-mono tabular-nums text-xs text-indigo-700 dark:text-indigo-400">
                      {formatNumber(tableTotals.arrangedPendingKg, 1)}
                    </td>
                    <td className="px-2 py-2.5 text-right font-mono tabular-nums text-xs text-blue-700 dark:text-blue-400">
                      {formatNumber(tableTotals.rowStockKg, 1)}
                    </td>
                    <td className="px-2 py-2.5 text-right font-mono tabular-nums text-xs text-red-700 dark:text-red-400">
                      {formatNumber(tableTotals.remainingKg, 1)}
                    </td>
                    <td className="px-2 py-2.5 text-right font-mono tabular-nums text-xs text-violet-700 dark:text-violet-400">
                      {formatNumber(tableTotals.waitingFabricKg, 1)}
                    </td>
                    <td className="py-2.5 pl-2 pr-4 text-right whitespace-nowrap">
                      <EnergyBar pct={tableTotals.pctDone} />
                    </td>
                  </tr>
                </tfoot>
              )}
            </table>
          </div>
        )}
      </div>
      )}
    </div>
  );
}

function CategoryAlertCard({
  active,
  onClick,
  icon: Icon,
  title,
  tag,
  count,
  overdue,
  remainingKg,
  remainingLabel,
  extraNote,
  accent,
  t,
}) {
  const accentText = {
    teal: 'text-teal-700 dark:text-teal-400',
    indigo: 'text-indigo-700 dark:text-indigo-400',
    violet: 'text-violet-700 dark:text-violet-400',
    blue: 'text-blue-700 dark:text-blue-400',
    amber: 'text-amber-700 dark:text-amber-400',
  }[accent];

  return (
    <button
      type="button"
      onClick={onClick}
      className={`group flex flex-col justify-between rounded-xl border p-4 text-left transition cursor-pointer ${
        active
          ? 'border-zinc-400 bg-zinc-50/90 shadow-xs dark:border-zinc-500 dark:bg-zinc-900/90'
          : accent === 'violet'
          ? 'border-violet-500/35 bg-white hover:border-violet-500/70 dark:border-violet-500/30 dark:bg-[#18181b] dark:hover:border-violet-500/60'
          : 'border-zinc-200 bg-white hover:border-zinc-400 dark:border-zinc-800 dark:bg-[#18181b] dark:hover:border-zinc-600'
      }`}
    >
      <div>
        <div className="flex items-center justify-between gap-2">
          <span className={`text-xs font-semibold ${accentText}`}>{title}</span>
          <Icon className={`h-4 w-4 ${accent === 'violet' ? 'text-violet-600 dark:text-violet-400' : 'text-zinc-400'}`} strokeWidth={1.75} />
        </div>

        <div className="mt-2.5 flex items-baseline gap-2">
          <span className="font-mono text-2xl font-semibold tracking-tight tabular-nums text-zinc-950 dark:text-zinc-50">
            {formatNumber(count)}
          </span>
          <span className="text-xs text-zinc-500">{t('orders')}</span>
          {overdue > 0 && (
            <span className="ml-auto rounded-full border border-red-600/20 bg-red-500/10 px-2 py-0.5 font-mono text-[10px] font-bold text-red-700 dark:text-red-400">
              {overdue} {t('overdueLabel')}
            </span>
          )}
        </div>

        <p className={`mt-1.5 font-mono text-xs font-medium ${accent === 'violet' ? 'text-violet-700 dark:text-violet-400' : 'text-red-700 dark:text-red-400'}`}>
          {remainingLabel || t('carbon.remainingBalance')}: {formatNumber(remainingKg, 1)} kg
        </p>

        {extraNote && (
          <p className="mt-1 text-[11px] text-zinc-500 dark:text-zinc-400">{extraNote}</p>
        )}
      </div>

      <div className="mt-3.5 flex items-center justify-between border-t border-zinc-100 pt-2.5 text-[10px] dark:border-zinc-800">
        <span className="rounded border border-zinc-200/80 bg-zinc-50 px-1.5 py-0.5 font-mono text-zinc-500 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-400">
          {tag}
        </span>
        <span className="font-semibold text-zinc-600 group-hover:text-zinc-950 dark:text-zinc-400 dark:group-hover:text-white">
          {active ? t('carbon.filteringCategory') : t('carbon.clickFilterCategory')}
        </span>
      </div>
    </button>
  );
}

function CountdownBadge({ daysToShip, alertLevel, t }) {
  const isOverdue = alertLevel === 'overdue';
  const text =
    daysToShip < 0
      ? t('daysOverdue', { n: Math.abs(daysToShip) })
      : daysToShip === 0
      ? t('dueToday')
      : t('daysRemaining', { n: daysToShip });

  return (
    <span
      className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full border px-2.5 py-0.5 font-mono text-[11px] font-semibold ${
        isOverdue
          ? 'border-red-600/25 bg-red-500/15 text-red-700 dark:text-red-400'
          : 'border-amber-600/25 bg-amber-500/15 text-amber-800 dark:text-amber-400'
      }`}
    >
      {isOverdue ? <AlertTriangle className="h-3 w-3" /> : <Clock className="h-3 w-3" />}
      {text}
    </span>
  );
}

function TypeTag({ type, count }) {
  const cls =
    type === 'PD'
      ? 'border-teal-600/20 bg-teal-500/10 text-teal-700 dark:text-teal-400'
      : type === 'YD'
      ? 'border-indigo-600/20 bg-indigo-500/10 text-indigo-700 dark:text-indigo-400'
      : 'border-zinc-300 bg-zinc-100 text-zinc-700 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-300';
  return (
    <span className={`inline-flex items-center rounded border px-1.5 py-0.5 font-mono text-[10px] font-semibold whitespace-nowrap ${cls}`}>
      {type}
      {count ? ` · ${count}` : ''}
    </span>
  );
}

function SpecialTag({ kind, count, shortageKg, t }) {
  if (kind === 'loop') {
    return (
      <span className="inline-flex items-center gap-1 rounded border border-blue-600/20 bg-blue-500/10 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-blue-700 dark:text-blue-400 whitespace-nowrap">
        <Repeat className="h-2.5 w-2.5" />
        Loop{count ? ` · ${count}` : ''}
      </span>
    );
  }
  if (kind === 'wait_fabric') {
    return (
      <span className="inline-flex items-center gap-1 rounded border border-violet-600/25 bg-violet-500/15 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-violet-700 dark:text-violet-300 whitespace-nowrap">
        <PackageX className="h-2.5 w-2.5" />
        {t('carbon.waitingFabricLabel')}
        {count ? ` · ${count}` : ''}
        {shortageKg > 0.5 ? ` (−${formatNumber(shortageKg, 0)}kg)` : ''}
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 rounded border border-amber-600/25 bg-amber-500/15 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-amber-800 dark:text-amber-400 whitespace-nowrap">
      <Cpu className="h-2.5 w-2.5" />
      {t('carbon.bestMachineLabel')}
      {count ? ` · ${count}` : ''}
    </span>
  );
}

function EnergyBar({ pct }) {
  const clamped = Math.min(100, Math.max(0, pct));
  return (
    <div className="flex items-center justify-end gap-2">
      <div className="h-2 w-14 overflow-hidden rounded-full bg-zinc-200 dark:bg-zinc-800">
        <div
          className="h-full rounded-full bg-emerald-600 dark:bg-emerald-400"
          style={{ width: `${clamped}%` }}
        />
      </div>
      <span className="w-11 text-right font-mono tabular-nums text-xs font-semibold text-zinc-800 dark:text-zinc-200">
        {pct.toFixed(1)}%
      </span>
    </div>
  );
}
