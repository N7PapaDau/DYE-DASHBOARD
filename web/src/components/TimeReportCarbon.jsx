import React, { useState, useMemo } from 'react';
import {
  ResponsiveContainer,
  ComposedChart,
  BarChart,
  Bar,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from 'recharts';
import {
  Calendar,
  CalendarDays,
  RotateCw,
  Layers,
  Droplets,
  PackageCheck,
  Boxes,
  PieChart as PieChartIcon,
  Search,
  ArrowUpDown,
  Download,
  ChevronRight,
  ChevronDown,
  ChevronUp,
  Info,
  X,
} from 'lucide-react';
import { formatNumber, getOrderFabricMetrics } from '../utils/dataParser';
import { downloadCsv } from '../utils/exportExcel';

function toYmd(d) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export default function TimeReportCarbon({
  rows,
  stockByOrderId,
  fabricReconciliation,
  fabricMode = 'po',
  onChangeFabricMode,
  sdate,
  onChangeSdate,
  onLoadStartDate,
  onResetCurrentMonth,
  loading,
  t,
}) {
  const [granularity, setGranularity] = useState('month'); // 'day' | 'month' | 'quarter' | 'year'
  const [dateField, setDateField] = useState('orderShippingDate'); // 'orderShippingDate' | 'dateDyeingEnd' | 'dateDyeingStart' | 'dateRequest'
  const [chart2Mode, setChart2Mode] = useState('stock_balance'); // 'stock_balance' | 'wh_intake' | 'pdyd'
  // null = detail table closed by default; clicking any of the 5 cards opens ONLY its table below
  const [activeCard, setActiveCard] = useState(null); // null | 'orders' | 'dyed' | 'inbound' | 'fabric' | 'pdyd'
  const [sortBy, setSortBy] = useState('period_asc'); // 'period_asc' | 'period_desc' | 'volume_desc' | 'stock_desc' | 'shortage_desc' | 'pct_desc'
  const [search, setSearch] = useState('');
  const [expanded, setExpanded] = useState({});

  const isProdMode = fabricMode === 'productcode';

  function toggleCard(cardId) {
    setActiveCard((prev) => {
      if (prev === cardId) return null;
      if (cardId === 'fabric') setSortBy('shortage_desc');
      else setSortBy('period_asc');
      return cardId;
    });
  }

  function handlePreset6Months() {
    const now = new Date();
    const d = new Date(now.getFullYear(), now.getMonth() - 5, 1);
    const next = toYmd(d);
    onChangeSdate(next);
    onLoadStartDate(next);
  }

  function handlePresetYtd() {
    const now = new Date();
    const next = toYmd(new Date(now.getFullYear(), 0, 1));
    onChangeSdate(next);
    onLoadStartDate(next);
  }

  // Build period buckets with nested Buyer breakdowns + Fabric Stock & Shortage in one pass
  const { periods, missingDateCount, summary } = useMemo(() => {
    const bucketMap = new Map();
    let missing = 0;

    let totalWorksheet = 0;
    let totalProduct = 0;
    let totalFinishCard = 0;
    let totalInboundWHSW = 0;
    let totalStockKg = 0;
    let totalShortageKg = 0;
    let totalRemainingKg = 0;
    let totalPdKg = 0;
    let totalYdKg = 0;
    let totalOtherKg = 0;
    let validOrders = 0;

    for (const r of rows) {
      const parsed = r[dateField];
      if (!parsed || !parsed.ymd || parsed.invalid) {
        missing++;
        continue;
      }
      const key = parsed[granularity];
      if (!key) {
        missing++;
        continue;
      }

      const rowStockKg = stockByOrderId?.get(r.id) || 0;
      const { neededFabricKg } = getOrderFabricMetrics(r);
      const rowRemKg = neededFabricKg;
      const rowShortKg = Math.max(0, neededFabricKg - rowStockKg);

      validOrders++;
      totalWorksheet += r.wgtWorksheet;
      totalProduct += r.wgtProduct;
      totalFinishCard += r.wgtFinishCard;
      totalInboundWHSW += r.wgtInboundWHSW;
      totalStockKg += rowStockKg;
      totalRemainingKg += rowRemKg;
      totalShortageKg += rowShortKg;

      if (r.productType === 'PD') totalPdKg += r.wgtWorksheet;
      else if (r.productType === 'YD') totalYdKg += r.wgtWorksheet;
      else totalOtherKg += r.wgtWorksheet;

      if (!bucketMap.has(key)) {
        bucketMap.set(key, {
          period: key,
          orders: 0,
          wgtWorksheet: 0,
          wgtProduct: 0,
          wgtFinishCard: 0,
          wgtInboundWHSW: 0,
          stockKg: 0,
          remainingKg: 0,
          shortageKg: 0,
          pdKg: 0,
          ydKg: 0,
          otherKg: 0,
          buyerMap: new Map(),
        });
      }
      const b = bucketMap.get(key);
      b.orders++;
      b.wgtWorksheet += r.wgtWorksheet;
      b.wgtProduct += r.wgtProduct;
      b.wgtFinishCard += r.wgtFinishCard;
      b.wgtInboundWHSW += r.wgtInboundWHSW;
      b.stockKg += rowStockKg;
      b.remainingKg += rowRemKg;
      b.shortageKg += rowShortKg;
      if (r.productType === 'PD') b.pdKg += r.wgtWorksheet;
      else if (r.productType === 'YD') b.ydKg += r.wgtWorksheet;
      else b.otherKg += r.wgtWorksheet;

      if (!b.buyerMap.has(r.customer)) {
        b.buyerMap.set(r.customer, {
          customer: r.customer,
          orders: 0,
          wgtWorksheet: 0,
          wgtProduct: 0,
          wgtFinishCard: 0,
          wgtInboundWHSW: 0,
          stockKg: 0,
          remainingKg: 0,
          shortageKg: 0,
          pdKg: 0,
          ydKg: 0,
          otherKg: 0,
        });
      }
      const c = b.buyerMap.get(r.customer);
      c.orders++;
      c.wgtWorksheet += r.wgtWorksheet;
      c.wgtProduct += r.wgtProduct;
      c.wgtFinishCard += r.wgtFinishCard;
      c.wgtInboundWHSW += r.wgtInboundWHSW;
      c.stockKg += rowStockKg;
      c.remainingKg += rowRemKg;
      c.shortageKg += rowShortKg;
      if (r.productType === 'PD') c.pdKg += r.wgtWorksheet;
      else if (r.productType === 'YD') c.ydKg += r.wgtWorksheet;
      else c.otherKg += r.wgtWorksheet;
    }

    const list = Array.from(bucketMap.values())
      .sort((a, b) => a.period.localeCompare(b.period))
      .map((b) => {
        const buyers = Array.from(b.buyerMap.values())
          .map((c) => ({
            ...c,
            pctDone: c.wgtWorksheet > 0 ? (c.wgtInboundWHSW / c.wgtWorksheet) * 100 : 0,
            pctDyed: c.wgtWorksheet > 0 ? (c.wgtProduct / c.wgtWorksheet) * 100 : 0,
          }))
          .sort((a, z) => z.wgtWorksheet - a.wgtWorksheet);

        return {
          period: b.period,
          orders: b.orders,
          wgtWorksheet: b.wgtWorksheet,
          wgtProduct: b.wgtProduct,
          wgtFinishCard: b.wgtFinishCard,
          wgtInboundWHSW: b.wgtInboundWHSW,
          stockKg: b.stockKg,
          remainingKg: b.remainingKg,
          shortageKg: b.shortageKg,
          pdKg: b.pdKg,
          ydKg: b.ydKg,
          otherKg: b.otherKg,
          pctDone: b.wgtWorksheet > 0 ? Number(((b.wgtInboundWHSW / b.wgtWorksheet) * 100).toFixed(1)) : 0,
          pctDyed: b.wgtWorksheet > 0 ? Number(((b.wgtProduct / b.wgtWorksheet) * 100).toFixed(1)) : 0,
          pdPct: b.wgtWorksheet > 0 ? (b.pdKg / b.wgtWorksheet) * 100 : 0,
          ydPct: b.wgtWorksheet > 0 ? (b.ydKg / b.wgtWorksheet) * 100 : 0,
          buyers,
        };
      });

    const periodCount = list.length;
    const reconSummary = fabricReconciliation?.summary;
    const totalOrphanStockKg = isProdMode
      ? reconSummary?.trulyOrphanKg || 0
      : reconSummary?.orphanStockKg || 0;

    return {
      periods: list,
      missingDateCount: missing,
      summary: {
        periodCount,
        validOrders,
        totalWorksheet,
        totalProduct,
        totalFinishCard,
        totalInboundWHSW,
        totalStockKg,
        totalRemainingKg,
        totalShortageKg,
        totalOrphanStockKg,
        totalPdKg,
        totalYdKg,
        totalOtherKg,
        avgPerPeriod: periodCount > 0 ? totalWorksheet / periodCount : 0,
        pctDyed: totalWorksheet > 0 ? (totalProduct / totalWorksheet) * 100 : 0,
        pctDone: totalWorksheet > 0 ? (totalInboundWHSW / totalWorksheet) * 100 : 0,
        stockCoveragePct:
          totalRemainingKg > 0 ? Math.min(100, (totalStockKg / totalRemainingKg) * 100) : 100,
        pdPct: totalWorksheet > 0 ? (totalPdKg / totalWorksheet) * 100 : 0,
        ydPct: totalWorksheet > 0 ? (totalYdKg / totalWorksheet) * 100 : 0,
        minPeriod: list[0]?.period || sdate,
        maxPeriod: list[list.length - 1]?.period || '-',
      },
    };
  }, [rows, stockByOrderId, fabricReconciliation, isProdMode, granularity, dateField, sdate]);

  // Chart data (always chronological)
  const chartData = useMemo(
    () =>
      periods.map((p) => ({
        period: p.period,
        WgtWorksheet: Math.round(p.wgtWorksheet),
        WgtProduct: Math.round(p.wgtProduct),
        WgtInboundWHSW: Math.round(p.wgtInboundWHSW),
        stockKg: Math.round(p.stockKg),
        remainingKg: Math.round(p.remainingKg),
        shortageKg: Math.round(p.shortageKg),
        pctDone: p.pctDone,
        PD: Math.round(p.pdKg),
        YD: Math.round(p.ydKg),
        Other: Math.round(p.otherKg),
      })),
    [periods]
  );

  // Warehouse Intake by Period (DateAccept from PFP21430 — matches Tab 1 Inventory chart!)
  const whIntakeByPeriodData = useMemo(() => {
    return isProdMode
      ? fabricReconciliation?.charts?.byPeriodProd || []
      : fabricReconciliation?.charts?.byPeriodPo || [];
  }, [fabricReconciliation, isProdMode]);

  // Filtered & sorted rows for the click-to-open detail table
  const tablePeriods = useMemo(() => {
    if (!activeCard) return [];
    const q = search.trim().toLowerCase();
    const filtered = periods
      .map((p) => {
        if (!q) return p;
        if (p.period.toLowerCase().includes(q)) return p;
        const matchedBuyers = p.buyers.filter((b) => b.customer.toLowerCase().includes(q));
        if (!matchedBuyers.length) return null;
        return { ...p, buyers: matchedBuyers };
      })
      .filter(Boolean);

    return filtered.sort((a, b) => {
      if (sortBy === 'period_desc') return b.period.localeCompare(a.period);
      if (sortBy === 'volume_desc') return b.wgtWorksheet - a.wgtWorksheet;
      if (sortBy === 'stock_desc') return b.stockKg - a.stockKg;
      if (sortBy === 'shortage_desc') return b.shortageKg - a.shortageKg;
      if (sortBy === 'pct_desc') return b.pctDone - a.pctDone;
      return a.period.localeCompare(b.period);
    });
  }, [periods, activeCard, search, sortBy]);

  const tableTotals = useMemo(() => {
    let orders = 0;
    let wgtWorksheet = 0;
    let pdKg = 0;
    let ydKg = 0;
    let wgtProduct = 0;
    let wgtInboundWHSW = 0;
    let stockKg = 0;
    let shortageKg = 0;
    for (const p of tablePeriods) {
      orders += p.orders;
      wgtWorksheet += p.wgtWorksheet;
      pdKg += p.pdKg;
      ydKg += p.ydKg;
      wgtProduct += p.wgtProduct;
      wgtInboundWHSW += p.wgtInboundWHSW;
      stockKg += p.stockKg;
      shortageKg += p.shortageKg;
    }
    return {
      orders,
      wgtWorksheet,
      pdKg,
      ydKg,
      wgtProduct,
      wgtInboundWHSW,
      stockKg,
      shortageKg,
      pctDone: wgtWorksheet > 0 ? (wgtInboundWHSW / wgtWorksheet) * 100 : 0,
      pctDyed: wgtWorksheet > 0 ? (wgtProduct / wgtWorksheet) * 100 : 0,
    };
  }, [tablePeriods]);

  function togglePeriod(periodKey) {
    setExpanded((prev) => ({ ...prev, [periodKey]: !prev[periodKey] }));
  }

  function cycleSort() {
    const order = ['period_asc', 'period_desc', 'volume_desc', 'stock_desc', 'shortage_desc', 'pct_desc'];
    setSortBy(order[(order.indexOf(sortBy) + 1) % order.length]);
  }

  const sortLabels = {
    period_asc: t('carbon.sortPeriodAsc'),
    period_desc: t('carbon.sortPeriodDesc'),
    volume_desc: t('carbon.sortVolumeDesc'),
    stock_desc: `${t('carbon.fabricStockShort')} ↓`,
    shortage_desc: t('carbon.fabricSortShortage'),
    pct_desc: t('carbon.sortPctDesc'),
  };

  function handleExportCsv() {
    const headers = [
      t('periodCol'),
      t('orders'),
      'WgtWorksheet (kg)',
      `${t('pdLabel')} (kg)`,
      `${t('ydLabel')} (kg)`,
      'WgtProduct (kg)',
      `${t('carbon.cardInboundLabel')} (kg)`,
      `${t('carbon.fabricStockShort')} (kg)`,
      t('carbon.fabricShortageCol'),
      t('pctDone'),
    ];
    const data = tablePeriods.map((p) => [
      p.period,
      p.orders,
      p.wgtWorksheet.toFixed(2),
      p.pdKg.toFixed(2),
      p.ydKg.toFixed(2),
      p.wgtProduct.toFixed(2),
      p.wgtInboundWHSW.toFixed(2),
      p.stockKg.toFixed(2),
      p.shortageKg.toFixed(2),
      `${p.pctDone.toFixed(1)}%`,
    ]);
    downloadCsv(`time-report-${granularity}-${dateField}-${fabricMode}-${sdate}.csv`, headers, data);
  }

  const needRotatedXAxis = chartData.length > 10;

  const activeTableTitle =
    activeCard === 'dyed'
      ? t('carbon.periodDyedTableTitle')
      : activeCard === 'inbound'
      ? t('carbon.periodInboundTableTitle')
      : activeCard === 'fabric'
      ? t('carbon.periodFabricTableTitle')
      : activeCard === 'pdyd'
      ? t('carbon.periodPdYdTableTitle')
      : t('carbon.periodTableTitle');

  return (
    <div className="space-y-6">
      {/* Page Title & Start Date + Quick Presets */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-2xl font-semibold tracking-tight text-zinc-950 dark:text-zinc-50">
              {t('carbon.timelineHeading')}
            </h1>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-zinc-200 bg-zinc-50 px-2.5 py-0.5 font-mono text-xs text-zinc-600 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-400">
              <Calendar className="h-3 w-3" />
              {summary.minPeriod} → {summary.maxPeriod}
            </span>
          </div>
          <p className="text-xs text-zinc-500 dark:text-zinc-400">
            {t('carbon.timelineDesc')}
          </p>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            onLoadStartDate(sdate);
          }}
          className="flex flex-wrap items-center gap-2"
        >
          <label className="flex items-center gap-2 rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs dark:border-zinc-800 dark:bg-zinc-900 shadow-xs">
            <span className="font-medium text-zinc-500 dark:text-zinc-400">
              {t('carbon.startDateLabel')}
            </span>
            <input
              type="date"
              value={sdate}
              onChange={(e) => {
                onChangeSdate(e.target.value);
                onLoadStartDate(e.target.value);
              }}
              className="bg-transparent font-mono font-medium text-zinc-900 focus:outline-none dark:text-zinc-100 cursor-pointer"
            />
            <span className="hidden sm:inline text-zinc-400 dark:text-zinc-500">
              → {t('carbon.toEndOfOrders')}
            </span>
          </label>

          <button
            type="button"
            onClick={onResetCurrentMonth}
            disabled={loading}
            className="rounded-lg border border-zinc-200 bg-white px-2.5 py-2 text-xs font-medium text-zinc-700 hover:bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300 shadow-xs cursor-pointer"
          >
            {t('carbon.thisMonthBtn')}
          </button>

          <button
            type="button"
            onClick={handlePreset6Months}
            disabled={loading}
            className="rounded-lg border border-zinc-200 bg-white px-2.5 py-2 text-xs font-medium text-zinc-700 hover:bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300 shadow-xs cursor-pointer"
          >
            {t('carbon.preset6Months')}
          </button>

          <button
            type="button"
            onClick={handlePresetYtd}
            disabled={loading}
            className="rounded-lg border border-zinc-200 bg-white px-2.5 py-2 text-xs font-medium text-zinc-700 hover:bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300 shadow-xs cursor-pointer"
          >
            {t('carbon.presetYtd')}
          </button>

          <button
            type="submit"
            disabled={loading}
            className="inline-flex items-center gap-2 rounded-lg bg-zinc-900 px-3.5 py-2 text-xs font-medium text-white hover:bg-zinc-800 disabled:opacity-50 dark:bg-zinc-100 dark:text-zinc-950 shadow-xs cursor-pointer"
          >
            <RotateCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>{t('carbon.loadBtn')}</span>
          </button>
        </form>
      </div>

      {/* Carbon Control Strip: Granularity + Date Basis + Shared Fabric Mode */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-zinc-200 bg-zinc-50/70 px-4 py-2.5 dark:border-zinc-800 dark:bg-zinc-900/40">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2">
            <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
              {t('granularity')}:
            </span>
            <div className="flex rounded-lg border border-zinc-200 bg-white p-0.5 text-xs font-medium dark:border-zinc-800 dark:bg-zinc-950">
              {[
                { id: 'day', label: t('day') },
                { id: 'month', label: t('month') },
                { id: 'quarter', label: t('quarter') },
                { id: 'year', label: t('year') },
              ].map((g) => (
                <button
                  key={g.id}
                  type="button"
                  onClick={() => {
                    setGranularity(g.id);
                    setExpanded({});
                  }}
                  className={`rounded-md px-3 py-1 transition cursor-pointer ${
                    granularity === g.id
                      ? 'bg-zinc-900 text-white shadow-xs dark:bg-zinc-100 dark:text-zinc-950'
                      : 'text-zinc-600 hover:text-zinc-950 dark:text-zinc-400 dark:hover:text-zinc-100'
                  }`}
                >
                  {g.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center gap-2">
            <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
              {t('dateBasis')}:
            </span>
            <select
              value={dateField}
              onChange={(e) => {
                setDateField(e.target.value);
                setExpanded({});
              }}
              className="h-8 rounded-lg border border-zinc-200 bg-white px-2.5 text-xs font-medium text-zinc-800 focus:border-zinc-400 focus:outline-none dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-200 cursor-pointer"
            >
              <option value="orderShippingDate">{t('dateFields.orderShippingDate')}</option>
              <option value="dateDyeingEnd">{t('dateFields.dateDyeingEnd')}</option>
              <option value="dateDyeingStart">{t('dateFields.dateDyeingStart')}</option>
              <option value="dateRequest">{t('dateFields.dateRequest')}</option>
            </select>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {onChangeFabricMode && (
            <div className="flex rounded-lg border border-zinc-200 bg-white p-0.5 text-[11px] font-medium dark:border-zinc-800 dark:bg-zinc-950">
              <button
                type="button"
                onClick={() => onChangeFabricMode('po')}
                className={`rounded-md px-2.5 py-1 transition cursor-pointer ${
                  !isProdMode
                    ? 'bg-zinc-900 text-white shadow-xs dark:bg-zinc-100 dark:text-zinc-950'
                    : 'text-zinc-500 hover:text-zinc-900 dark:text-zinc-400'
                }`}
              >
                {t('carbon.fabricModeByPo')}
              </button>
              <button
                type="button"
                onClick={() => onChangeFabricMode('productcode')}
                className={`rounded-md px-2.5 py-1 transition cursor-pointer ${
                  isProdMode
                    ? 'bg-zinc-900 text-white shadow-xs dark:bg-zinc-100 dark:text-zinc-950'
                    : 'text-zinc-500 hover:text-zinc-900 dark:text-zinc-400'
                }`}
              >
                {t('carbon.fabricModeByProd')}
              </button>
            </div>
          )}

          {missingDateCount > 0 && (
            <span className="inline-flex items-center gap-1.5 rounded-md border border-zinc-200 bg-white px-2.5 py-1 text-[11px] text-zinc-500 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-400">
              <Info className="h-3.5 w-3.5 text-zinc-400" />
              {t('carbon.missingDateNote', { n: formatNumber(missingDateCount) })}
            </span>
          )}
        </div>
      </div>

      {/* 5 Uniform Clickable Carbon Summary Cards (Closed-Table-by-Default Pattern) */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
        {/* 1. Total Orders by Period */}
        <button
          type="button"
          onClick={() => toggleCard('orders')}
          className={`group flex flex-col justify-between rounded-xl border p-4 text-left transition cursor-pointer ${
            activeCard === 'orders'
              ? 'border-zinc-400 bg-zinc-50/90 shadow-xs dark:border-zinc-500 dark:bg-zinc-900/90'
              : 'border-zinc-200 bg-white hover:border-zinc-400 dark:border-zinc-800 dark:bg-[#18181b] dark:hover:border-zinc-600'
          }`}
        >
          <div>
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
                {t('carbon.cardPeriodOrderLabel')}
              </span>
              <Layers className="h-4 w-4 text-zinc-500 dark:text-zinc-400" />
            </div>
            <div className="mt-2.5 font-mono text-2xl font-semibold tracking-tight tabular-nums text-zinc-950 dark:text-zinc-50">
              {formatNumber(summary.totalWorksheet, 1)} kg
            </div>
            <p className="mt-2 text-xs text-zinc-500 dark:text-zinc-400">
              <strong className="font-mono text-zinc-800 dark:text-zinc-200">
                {formatNumber(summary.periodCount)}
              </strong>{' '}
              {t('carbon.periodsUnit')} · {t('carbon.avgPerPeriod')}:{' '}
              <span className="font-mono font-medium text-zinc-700 dark:text-zinc-300">
                {formatNumber(summary.avgPerPeriod, 0)} kg
              </span>
            </p>
          </div>
          <div className="mt-3.5 flex items-center justify-between border-t border-zinc-100 pt-2.5 text-[11px] dark:border-zinc-800">
            <span className="rounded border border-zinc-200/80 bg-zinc-50 px-1.5 py-0.5 font-mono text-[10px] text-zinc-500 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-400">
              {formatNumber(summary.validOrders)} {t('orders')}
            </span>
            <span className="inline-flex items-center gap-1 font-medium text-zinc-700 group-hover:text-zinc-950 dark:text-zinc-300 dark:group-hover:text-white">
              {activeCard === 'orders' ? t('viewingNow') : t('viewDetailTable')}
              {activeCard === 'orders' ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
            </span>
          </div>
        </button>

        {/* 2. Dyed Output by Period */}
        <button
          type="button"
          onClick={() => toggleCard('dyed')}
          className={`group flex flex-col justify-between rounded-xl border p-4 text-left transition cursor-pointer ${
            activeCard === 'dyed'
              ? 'border-zinc-400 bg-zinc-50/90 shadow-xs dark:border-zinc-500 dark:bg-zinc-900/90'
              : 'border-zinc-200 bg-white hover:border-zinc-400 dark:border-zinc-800 dark:bg-[#18181b] dark:hover:border-zinc-600'
          }`}
        >
          <div>
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
                {t('carbon.cardPeriodDyedLabel')}
              </span>
              <Droplets className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
            </div>
            <div className="mt-2.5 font-mono text-2xl font-semibold tracking-tight tabular-nums text-indigo-700 dark:text-indigo-400">
              {formatNumber(summary.totalProduct, 1)} kg
            </div>
            <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-zinc-200 dark:bg-zinc-800">
              <div
                className="h-full rounded-full bg-indigo-600 dark:bg-indigo-400"
                style={{ width: `${Math.min(100, summary.pctDyed)}%` }}
              />
            </div>
            <p className="mt-1.5 text-[11px] text-zinc-500 dark:text-zinc-400">
              <strong className="font-mono text-zinc-800 dark:text-zinc-200">
                {summary.pctDyed.toFixed(1)}%
              </strong>{' '}
              WgtProduct / Worksheet
            </p>
          </div>
          <div className="mt-3.5 flex items-center justify-between border-t border-zinc-100 pt-2.5 text-[11px] dark:border-zinc-800">
            <span className="rounded border border-zinc-200/80 bg-zinc-50 px-1.5 py-0.5 font-mono text-[10px] text-zinc-500 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-400">
              WgtProduct
            </span>
            <span className="inline-flex items-center gap-1 font-medium text-zinc-700 group-hover:text-zinc-950 dark:text-zinc-300 dark:group-hover:text-white">
              {activeCard === 'dyed' ? t('viewingNow') : t('viewDetailTable')}
              {activeCard === 'dyed' ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
            </span>
          </div>
        </button>

        {/* 3. Delivered to Sewing WH by Period */}
        <button
          type="button"
          onClick={() => toggleCard('inbound')}
          className={`group flex flex-col justify-between rounded-xl border p-4 text-left transition cursor-pointer ${
            activeCard === 'inbound'
              ? 'border-zinc-400 bg-zinc-50/90 shadow-xs dark:border-zinc-500 dark:bg-zinc-900/90'
              : 'border-zinc-200 bg-white hover:border-zinc-400 dark:border-zinc-800 dark:bg-[#18181b] dark:hover:border-zinc-600'
          }`}
        >
          <div>
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
                {t('carbon.cardInboundLabel')}
              </span>
              <PackageCheck className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
            </div>
            <div className="mt-2.5 font-mono text-2xl font-semibold tracking-tight tabular-nums text-emerald-700 dark:text-emerald-400">
              {formatNumber(summary.totalInboundWHSW, 1)} kg
            </div>
            <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-zinc-200 dark:bg-zinc-800">
              <div
                className="h-full rounded-full bg-emerald-600 dark:bg-emerald-400"
                style={{ width: `${Math.min(100, summary.pctDone)}%` }}
              />
            </div>
            <p className="mt-1.5 text-[11px] text-zinc-500 dark:text-zinc-400">
              <strong className="font-mono text-emerald-700 dark:text-emerald-400">
                {summary.pctDone.toFixed(1)}%
              </strong>{' '}
              {t('pctDone')}
            </p>
          </div>
          <div className="mt-3.5 flex items-center justify-between border-t border-zinc-100 pt-2.5 text-[11px] dark:border-zinc-800">
            <span className="rounded border border-zinc-200/80 bg-zinc-50 px-1.5 py-0.5 font-mono text-[10px] text-zinc-500 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-400">
              WgtInboundWHSW
            </span>
            <span className="inline-flex items-center gap-1 font-medium text-zinc-700 group-hover:text-zinc-950 dark:text-zinc-300 dark:group-hover:text-white">
              {activeCard === 'inbound' ? t('viewingNow') : t('viewDetailTable')}
              {activeCard === 'inbound' ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
            </span>
          </div>
        </button>

        {/* 4. Fabric Warehouse Stock & Shortage by Period */}
        <button
          type="button"
          onClick={() => toggleCard('fabric')}
          className={`group flex flex-col justify-between rounded-xl border p-4 text-left transition cursor-pointer ${
            activeCard === 'fabric'
              ? 'border-zinc-400 bg-zinc-50/90 shadow-xs dark:border-zinc-500 dark:bg-zinc-900/90'
              : 'border-zinc-200 bg-white hover:border-zinc-400 dark:border-zinc-800 dark:bg-[#18181b] dark:hover:border-zinc-600'
          }`}
        >
          <div>
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
                {t('carbon.cardPeriodFabricLabel')}
              </span>
              <Boxes className="h-4 w-4 text-blue-600 dark:text-blue-400" />
            </div>
            <div className="mt-2.5 font-mono text-2xl font-semibold tracking-tight tabular-nums text-blue-700 dark:text-blue-400">
              {formatNumber(summary.totalStockKg, 1)} kg
            </div>
            <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-zinc-200 dark:bg-zinc-800">
              <div
                className="h-full rounded-full bg-blue-600 dark:bg-blue-400"
                style={{ width: `${Math.min(100, summary.stockCoveragePct)}%` }}
              />
            </div>
            <p className="mt-1.5 text-[11px] text-zinc-500 dark:text-zinc-400">
              {t('carbon.waitingFabricShortKg')}:{' '}
              <strong className="font-mono text-red-700 dark:text-red-400">
                {formatNumber(summary.totalShortageKg, 0)} kg
              </strong>
            </p>
          </div>
          <div className="mt-3.5 flex items-center justify-between border-t border-zinc-100 pt-2.5 text-[11px] dark:border-zinc-800">
            <span className="rounded border border-zinc-200/80 bg-zinc-50 px-1.5 py-0.5 font-mono text-[10px] text-zinc-500 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-400">
              PFP21430
            </span>
            <span className="inline-flex items-center gap-1 font-medium text-zinc-700 group-hover:text-zinc-950 dark:text-zinc-300 dark:group-hover:text-white">
              {activeCard === 'fabric' ? t('viewingNow') : t('viewDetailTable')}
              {activeCard === 'fabric' ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
            </span>
          </div>
        </button>

        {/* 5. PD / YD Mix by Period */}
        <button
          type="button"
          onClick={() => toggleCard('pdyd')}
          className={`group flex flex-col justify-between rounded-xl border p-4 text-left transition cursor-pointer ${
            activeCard === 'pdyd'
              ? 'border-zinc-400 bg-zinc-50/90 shadow-xs dark:border-zinc-500 dark:bg-zinc-900/90'
              : 'border-zinc-200 bg-white hover:border-zinc-400 dark:border-zinc-800 dark:bg-[#18181b] dark:hover:border-zinc-600'
          }`}
        >
          <div>
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
                {t('carbon.cardPeriodPdYdLabel')}
              </span>
              <PieChartIcon className="h-4 w-4 text-teal-600 dark:text-teal-400" />
            </div>
            <div className="mt-2.5 flex items-baseline gap-2 font-mono">
              <span className="text-lg font-semibold text-teal-700 dark:text-teal-400">
                PD {summary.pdPct.toFixed(1)}%
              </span>
              <span className="text-xs text-zinc-300 dark:text-zinc-700">/</span>
              <span className="text-lg font-semibold text-violet-700 dark:text-violet-400">
                YD {summary.ydPct.toFixed(1)}%
              </span>
            </div>
            <div className="mt-2 flex h-1.5 w-full overflow-hidden rounded-full bg-zinc-200 dark:bg-zinc-800">
              <div className="h-full bg-teal-600" style={{ width: `${summary.pdPct}%` }} />
              <div className="h-full bg-violet-600" style={{ width: `${summary.ydPct}%` }} />
            </div>
            <p className="mt-1.5 text-[11px] text-zinc-500 dark:text-zinc-400 truncate">
              {t('pdLabel')} · {t('ydLabel')}
            </p>
          </div>
          <div className="mt-3.5 flex items-center justify-between border-t border-zinc-100 pt-2.5 text-[11px] dark:border-zinc-800">
            <span className="rounded border border-zinc-200/80 bg-zinc-50 px-1.5 py-0.5 font-mono text-[10px] text-zinc-500 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-400">
              PD / YD
            </span>
            <span className="inline-flex items-center gap-1 font-medium text-zinc-700 group-hover:text-zinc-950 dark:text-zinc-300 dark:group-hover:text-white">
              {activeCard === 'pdyd' ? t('viewingNow') : t('viewDetailTable')}
              {activeCard === 'pdyd' ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
            </span>
          </div>
        </button>
      </div>

      {/* 2 Clean High-Contrast Carbon Charts (with Fabric Stock integrated) */}
      {chartData.length === 0 ? (
        <div className="rounded-xl border border-zinc-200 bg-white px-6 py-12 text-center text-xs text-zinc-500 dark:border-zinc-800 dark:bg-[#18181b] dark:text-zinc-400">
          {t('carbon.noDateDataForBasis')}
        </div>
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          {/* Chart 1: Volume (Worksheet / Product / Delivered to Sewing / Fabric Stock) + Completion % Line */}
          <div className="rounded-xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-[#18181b]">
            <div className="mb-2 flex items-center justify-between gap-2">
              <h3 className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                {t('carbon.trendWithFabricTitle')}
              </h3>
              <span className="font-mono text-[11px] text-zinc-400">
                {chartData.length} {t('carbon.periodsUnit')}
              </span>
            </div>
            <div className="h-72 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={chartData} margin={{ top: 6, right: 8, left: 0, bottom: 8 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e4e4e7" vertical={false} />
                  <XAxis
                    dataKey="period"
                    tick={{ fontSize: 10, fill: '#71717a', fontFamily: 'Geist Mono, monospace' }}
                    angle={needRotatedXAxis ? -35 : 0}
                    textAnchor={needRotatedXAxis ? 'end' : 'middle'}
                    height={needRotatedXAxis ? 62 : 30}
                    interval={chartData.length > 24 ? 'preserveStartEnd' : 0}
                    axisLine={{ stroke: '#e4e4e7' }}
                    tickLine={false}
                  />
                  <YAxis
                    yAxisId="left"
                    tick={{ fontSize: 10, fill: '#71717a', fontFamily: 'Geist Mono, monospace' }}
                    tickFormatter={(v) => (v >= 1000 ? `${(v / 1000).toFixed(0)}t` : `${v}`)}
                    axisLine={false}
                    tickLine={false}
                    width={46}
                  />
                  <YAxis
                    yAxisId="right"
                    orientation="right"
                    domain={[0, 100]}
                    tick={{ fontSize: 10, fill: '#ea580c', fontFamily: 'Geist Mono, monospace' }}
                    tickFormatter={(v) => `${v}%`}
                    axisLine={false}
                    tickLine={false}
                    width={38}
                  />
                  <Tooltip
                    formatter={(val, name) =>
                      name === t('pctDone')
                        ? [`${val}%`, name]
                        : [`${formatNumber(val, 0)} kg`, name]
                    }
                    contentStyle={{ borderRadius: 10, borderColor: '#e4e4e7', fontSize: 11 }}
                  />
                  <Legend
                    verticalAlign="top"
                    align="right"
                    height={32}
                    wrapperStyle={{ fontSize: 10, paddingBottom: 6 }}
                  />
                  <Bar
                    yAxisId="left"
                    dataKey="WgtWorksheet"
                    name="Worksheet"
                    fill="#94a3b8"
                    radius={[3, 3, 0, 0]}
                    maxBarSize={22}
                    isAnimationActive={false}
                  />
                  <Bar
                    yAxisId="left"
                    dataKey="WgtProduct"
                    name="WgtProduct"
                    fill="#6366f1"
                    radius={[3, 3, 0, 0]}
                    maxBarSize={22}
                    isAnimationActive={false}
                  />
                  <Bar
                    yAxisId="left"
                    dataKey="WgtInboundWHSW"
                    name={t('carbon.cardInboundLabel')}
                    fill="#059669"
                    radius={[3, 3, 0, 0]}
                    maxBarSize={22}
                    isAnimationActive={false}
                  />
                  <Bar
                    yAxisId="left"
                    dataKey="stockKg"
                    name={t('carbon.fabricStockShort')}
                    fill="#2563eb"
                    radius={[3, 3, 0, 0]}
                    maxBarSize={22}
                    isAnimationActive={false}
                  />
                  <Line
                    yAxisId="right"
                    type="monotone"
                    dataKey="pctDone"
                    name={t('pctDone')}
                    stroke="#ea580c"
                    strokeWidth={2.2}
                    dot={{ r: 3.5, fill: '#ea580c' }}
                    activeDot={{ r: 5 }}
                    isAnimationActive={false}
                  />
                </ComposedChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Chart 2: Switchable Fabric Balance by Period | WH Intake by DateAccept | PD/YD Stacked */}
          <div className="rounded-xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-[#18181b]">
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                {chart2Mode === 'stock_balance'
                  ? t('carbon.periodFabricBalanceTitle')
                  : chart2Mode === 'wh_intake'
                  ? t('carbon.periodWhIntakeTitle')
                  : t('pdYdTrendTitle')}
              </h3>
              <div className="flex rounded-lg border border-zinc-200 bg-zinc-50 p-0.5 text-[10px] font-medium dark:border-zinc-800 dark:bg-zinc-900">
                <button
                  type="button"
                  onClick={() => setChart2Mode('stock_balance')}
                  className={`rounded-md px-2 py-0.5 transition cursor-pointer ${
                    chart2Mode === 'stock_balance'
                      ? 'bg-white text-zinc-950 shadow-xs dark:bg-zinc-800 dark:text-white'
                      : 'text-zinc-500 hover:text-zinc-900 dark:text-zinc-400'
                  }`}
                >
                  {t('carbon.timeChartTabBalance')}
                </button>
                <button
                  type="button"
                  onClick={() => setChart2Mode('wh_intake')}
                  className={`rounded-md px-2 py-0.5 transition cursor-pointer ${
                    chart2Mode === 'wh_intake'
                      ? 'bg-white text-zinc-950 shadow-xs dark:bg-zinc-800 dark:text-white'
                      : 'text-zinc-500 hover:text-zinc-900 dark:text-zinc-400'
                  }`}
                >
                  {t('carbon.timeChartTabWhIntake')}
                </button>
                <button
                  type="button"
                  onClick={() => setChart2Mode('pdyd')}
                  className={`rounded-md px-2 py-0.5 transition cursor-pointer ${
                    chart2Mode === 'pdyd'
                      ? 'bg-white text-zinc-950 shadow-xs dark:bg-zinc-800 dark:text-white'
                      : 'text-zinc-500 hover:text-zinc-900 dark:text-zinc-400'
                  }`}
                >
                  PD / YD
                </button>
              </div>
            </div>
            <div className="h-72 w-full">
              {chart2Mode === 'stock_balance' ? (
                <ResponsiveContainer width="100%" height="100%">
                  <ComposedChart data={chartData} margin={{ top: 6, right: 12, left: 0, bottom: 8 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e4e4e7" vertical={false} />
                    <XAxis
                      dataKey="period"
                      tick={{ fontSize: 10, fill: '#71717a', fontFamily: 'Geist Mono, monospace' }}
                      angle={needRotatedXAxis ? -35 : 0}
                      textAnchor={needRotatedXAxis ? 'end' : 'middle'}
                      height={needRotatedXAxis ? 62 : 30}
                      interval={chartData.length > 24 ? 'preserveStartEnd' : 0}
                      axisLine={{ stroke: '#e4e4e7' }}
                      tickLine={false}
                    />
                    <YAxis
                      tick={{ fontSize: 10, fill: '#71717a', fontFamily: 'Geist Mono, monospace' }}
                      tickFormatter={(v) => (v >= 1000 ? `${(v / 1000).toFixed(0)}t` : `${v}`)}
                      axisLine={false}
                      tickLine={false}
                      width={46}
                    />
                    <Tooltip
                      formatter={(val, name) => [`${formatNumber(val, 0)} kg`, name]}
                      contentStyle={{ borderRadius: 10, borderColor: '#e4e4e7', fontSize: 11 }}
                    />
                    <Legend
                      verticalAlign="top"
                      align="right"
                      height={32}
                      wrapperStyle={{ fontSize: 10, paddingBottom: 6 }}
                    />
                    <Bar
                      dataKey="remainingKg"
                      name={t('carbon.fabricNeedCol')}
                      fill="#94a3b8"
                      radius={[3, 3, 0, 0]}
                      maxBarSize={28}
                      isAnimationActive={false}
                    />
                    <Bar
                      dataKey="stockKg"
                      name={t('carbon.fabricInStockLabel')}
                      fill="#2563eb"
                      radius={[3, 3, 0, 0]}
                      maxBarSize={28}
                      isAnimationActive={false}
                    />
                    <Line
                      type="monotone"
                      dataKey="shortageKg"
                      name={t('carbon.fabricShortageLine')}
                      stroke="#ea580c"
                      strokeWidth={2.5}
                      dot={{ r: 3.5, fill: '#ea580c', stroke: '#fff', strokeWidth: 1.5 }}
                      activeDot={{ r: 5 }}
                      isAnimationActive={false}
                    />
                  </ComposedChart>
                </ResponsiveContainer>
              ) : chart2Mode === 'wh_intake' ? (
                whIntakeByPeriodData.length === 0 ? (
                  <div className="flex h-full items-center justify-center text-xs text-zinc-400">
                    {t('carbon.fabricNoDataHint')}
                  </div>
                ) : (
                  <ResponsiveContainer width="100%" height="100%">
                    <ComposedChart data={whIntakeByPeriodData} margin={{ top: 6, right: 12, left: 0, bottom: 8 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e4e4e7" vertical={false} />
                      <XAxis
                        dataKey="label"
                        tick={{ fontSize: 10, fill: '#71717a', fontFamily: 'Geist Mono, monospace' }}
                        angle={whIntakeByPeriodData.length > 8 ? -30 : 0}
                        textAnchor={whIntakeByPeriodData.length > 8 ? 'end' : 'middle'}
                        height={whIntakeByPeriodData.length > 8 ? 52 : 30}
                        axisLine={{ stroke: '#e4e4e7' }}
                        tickLine={false}
                      />
                      <YAxis
                        tick={{ fontSize: 10, fill: '#71717a', fontFamily: 'Geist Mono, monospace' }}
                        tickFormatter={(v) => (v >= 1000 ? `${(v / 1000).toFixed(0)}t` : `${v}`)}
                        axisLine={false}
                        tickLine={false}
                        width={46}
                      />
                      <Tooltip
                        formatter={(val, name) => [`${formatNumber(val, 0)} kg`, name]}
                        contentStyle={{ borderRadius: 10, borderColor: '#e4e4e7', fontSize: 11 }}
                      />
                      <Legend
                        verticalAlign="top"
                        align="right"
                        height={32}
                        wrapperStyle={{ fontSize: 10, paddingBottom: 6 }}
                      />
                      <Bar
                        dataKey="totalStockKg"
                        name={t('carbon.fabricSeriesTotal')}
                        fill="#2563eb"
                        radius={[3, 3, 0, 0]}
                        maxBarSize={28}
                        isAnimationActive={false}
                      />
                      <Bar
                        dataKey="noOrderKg"
                        name={t('carbon.fabricSeriesNoOrder')}
                        fill="#ea580c"
                        radius={[3, 3, 0, 0]}
                        maxBarSize={28}
                        isAnimationActive={false}
                      />
                      <Line
                        type="monotone"
                        dataKey="inOrderKg"
                        name={t('carbon.fabricSeriesInOrder')}
                        stroke="#059669"
                        strokeWidth={2.5}
                        dot={{ r: 3.5, fill: '#059669', stroke: '#fff', strokeWidth: 1.5 }}
                        activeDot={{ r: 5 }}
                        isAnimationActive={false}
                      />
                    </ComposedChart>
                  </ResponsiveContainer>
                )
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={chartData} margin={{ top: 6, right: 12, left: 0, bottom: 8 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e4e4e7" vertical={false} />
                    <XAxis
                      dataKey="period"
                      tick={{ fontSize: 10, fill: '#71717a', fontFamily: 'Geist Mono, monospace' }}
                      angle={needRotatedXAxis ? -35 : 0}
                      textAnchor={needRotatedXAxis ? 'end' : 'middle'}
                      height={needRotatedXAxis ? 62 : 30}
                      interval={chartData.length > 24 ? 'preserveStartEnd' : 0}
                      axisLine={{ stroke: '#e4e4e7' }}
                      tickLine={false}
                    />
                    <YAxis
                      tick={{ fontSize: 10, fill: '#71717a', fontFamily: 'Geist Mono, monospace' }}
                      tickFormatter={(v) => (v >= 1000 ? `${(v / 1000).toFixed(0)}t` : `${v}`)}
                      axisLine={false}
                      tickLine={false}
                      width={46}
                    />
                    <Tooltip
                      formatter={(val, name) => [`${formatNumber(val, 0)} kg`, name]}
                      contentStyle={{ borderRadius: 10, borderColor: '#e4e4e7', fontSize: 11 }}
                    />
                    <Legend
                      verticalAlign="top"
                      align="right"
                      height={32}
                      wrapperStyle={{ fontSize: 11, paddingBottom: 6 }}
                    />
                    <Bar
                      dataKey="PD"
                      name={t('pdLabel')}
                      stackId="a"
                      fill="#0d9488"
                      maxBarSize={38}
                      isAnimationActive={false}
                    />
                    <Bar
                      dataKey="YD"
                      name={t('ydLabel')}
                      stackId="a"
                      fill="#7c3aed"
                      maxBarSize={38}
                      isAnimationActive={false}
                    />
                    <Bar
                      dataKey="Other"
                      name={t('otherLabel')}
                      stackId="a"
                      fill="#f59e0b"
                      radius={[3, 3, 0, 0]}
                      maxBarSize={38}
                      isAnimationActive={false}
                    />
                  </BarChart>
                </ResponsiveContainer>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Detail Table — Closed by default, opens ONLY when one of the 5 cards is clicked */}
      {!activeCard ? (
        <div className="flex items-center justify-center rounded-xl border border-dashed border-zinc-200 bg-zinc-50/60 px-6 py-8 text-center dark:border-zinc-800 dark:bg-zinc-900/30">
          <p className="text-xs text-zinc-500 dark:text-zinc-400">
            {t('clickCardHint')}
          </p>
        </div>
      ) : (
        <div className="rounded-xl border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-[#141416] overflow-hidden">
          {/* Carbon Table Toolbar */}
          <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-zinc-200 px-4 py-3 dark:border-zinc-800">
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                {activeTableTitle}
              </span>
              <span className="hidden md:inline text-[11px] text-zinc-400 dark:text-zinc-500">
                · {t('carbon.clickExpandPeriodBuyers')}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <div className="relative">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-400" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder={t('carbon.searchPeriodOrBuyer')}
                  className="h-8 w-48 rounded-lg border border-zinc-200 bg-white pl-8 pr-2.5 text-xs text-zinc-900 placeholder-zinc-400 focus:border-zinc-400 focus:outline-none dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-100"
                />
              </div>

              <button
                type="button"
                onClick={cycleSort}
                className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-2.5 text-xs font-medium text-zinc-600 hover:bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300 cursor-pointer"
              >
                <ArrowUpDown className="h-3.5 w-3.5" />
                <span>{sortLabels[sortBy]}</span>
              </button>

              <button
                type="button"
                onClick={handleExportCsv}
                className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-2.5 text-xs font-medium text-zinc-600 hover:bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300 cursor-pointer"
              >
                <Download className="h-3.5 w-3.5" />
                <span>CSV</span>
              </button>

              <button
                type="button"
                onClick={() => setActiveCard(null)}
                title={t('closePanel')}
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-zinc-200 bg-white text-zinc-500 hover:bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-400 cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-[13px]">
              <thead>
                <tr className="border-b border-zinc-200 text-xs font-medium text-zinc-500 dark:border-zinc-800 dark:text-zinc-400">
                  <th className="py-2.5 pl-4 pr-2 font-medium">
                    <span className="inline-flex items-center gap-1.5">
                      <CalendarDays className="h-3.5 w-3.5 text-zinc-400" />
                      {t('periodCol')}
                    </span>
                  </th>
                  <th className="px-2 py-2.5 text-right font-medium whitespace-nowrap"># {t('orders')}</th>
                  <th className="px-2 py-2.5 text-right font-medium whitespace-nowrap">WgtWorksheet</th>
                  <th className="px-2 py-2.5 text-right font-medium whitespace-nowrap">PD / YD</th>
                  <th className="px-2 py-2.5 text-right font-medium whitespace-nowrap">WgtProduct</th>
                  <th className="px-2 py-2.5 text-right font-medium whitespace-nowrap">{t('carbon.cardInboundLabel')}</th>
                  <th className="px-2 py-2.5 text-right font-medium whitespace-nowrap">{t('carbon.fabricStockShort')} (kg)</th>
                  <th className="px-2 py-2.5 text-right font-medium whitespace-nowrap">{t('carbon.waitingFabricShortKg')} (kg)</th>
                  <th className="py-2.5 pl-2 pr-4 text-right font-medium whitespace-nowrap">{t('pctDone')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800/70">
                {tablePeriods.map((p) => {
                  const isOpen = Boolean(expanded[p.period]);
                  return (
                    <React.Fragment key={p.period}>
                      <tr
                        onClick={() => togglePeriod(p.period)}
                        className={`cursor-pointer transition-colors ${
                          isOpen
                            ? 'bg-zinc-50 dark:bg-zinc-900/70'
                            : 'hover:bg-zinc-50/80 dark:hover:bg-zinc-900/50'
                        }`}
                      >
                        <td className="py-3 pl-4 pr-2">
                          <div className="flex items-center gap-2">
                            <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded border border-zinc-200 bg-white text-zinc-500 dark:border-zinc-700 dark:bg-zinc-900">
                              {isOpen ? (
                                <ChevronDown className="h-3.5 w-3.5" />
                              ) : (
                                <ChevronRight className="h-3.5 w-3.5" />
                              )}
                            </span>
                            <span className="font-mono font-semibold text-zinc-900 dark:text-zinc-100">
                              {p.period}
                            </span>
                            <span className="rounded bg-zinc-100 px-1.5 py-0.5 text-[10px] font-medium text-zinc-500 dark:bg-zinc-800 dark:text-zinc-400">
                              {p.buyers.length} {t('carbon.buyersUnit')}
                            </span>
                          </div>
                        </td>
                        <td className="px-2 py-3 text-right font-mono tabular-nums text-xs text-zinc-600 dark:text-zinc-400">
                          {formatNumber(p.orders)}
                        </td>
                        <td className="px-2 py-3 text-right font-mono tabular-nums text-xs font-semibold text-zinc-900 dark:text-zinc-100 whitespace-nowrap">
                          {formatNumber(p.wgtWorksheet, 1)}
                        </td>
                        <td className="px-2 py-3 text-right font-mono tabular-nums text-[11px] whitespace-nowrap">
                          <span className="text-teal-700 dark:text-teal-400">{formatNumber(p.pdKg, 0)}</span>
                          <span className="mx-1 text-zinc-300 dark:text-zinc-700">/</span>
                          <span className="text-violet-700 dark:text-violet-400">{formatNumber(p.ydKg, 0)}</span>
                        </td>
                        <td className="px-2 py-3 text-right font-mono tabular-nums text-xs font-medium text-indigo-700 dark:text-indigo-400 whitespace-nowrap">
                          {formatNumber(p.wgtProduct, 1)}
                        </td>
                        <td className="px-2 py-3 text-right font-mono tabular-nums text-xs font-medium text-emerald-700 dark:text-emerald-400 whitespace-nowrap">
                          {formatNumber(p.wgtInboundWHSW, 1)}
                        </td>
                        <td className="px-2 py-3 text-right font-mono tabular-nums text-xs font-medium text-blue-700 dark:text-blue-400 whitespace-nowrap">
                          {formatNumber(p.stockKg, 1)}
                        </td>
                        <td className="px-2 py-3 text-right font-mono tabular-nums text-xs whitespace-nowrap">
                          {p.shortageKg > 1 ? (
                            <span className="font-semibold text-red-700 dark:text-red-400">
                              {formatNumber(p.shortageKg, 1)}
                            </span>
                          ) : (
                            <span className="text-zinc-400">0.0</span>
                          )}
                        </td>
                        <td className="py-3 pl-2 pr-4 text-right whitespace-nowrap">
                          <EnergyBar pct={p.pctDone} />
                        </td>
                      </tr>

                      {/* Expanded Buyers inside this period */}
                      {isOpen &&
                        p.buyers.map((b) => (
                          <tr
                            key={`${p.period}-${b.customer}`}
                            className="bg-zinc-50/50 text-xs dark:bg-zinc-900/30"
                          >
                            <td className="py-2 pl-12 pr-2 max-w-[240px]">
                              <span
                                className="block truncate font-medium text-zinc-700 dark:text-zinc-300"
                                title={b.customer}
                              >
                                {b.customer}
                              </span>
                            </td>
                            <td className="px-2 py-2 text-right font-mono tabular-nums text-[11px] text-zinc-500">
                              {formatNumber(b.orders)}
                            </td>
                            <td className="px-2 py-2 text-right font-mono tabular-nums text-[11px] text-zinc-700 dark:text-zinc-300 whitespace-nowrap">
                              {formatNumber(b.wgtWorksheet, 1)}
                            </td>
                            <td className="px-2 py-2 text-right font-mono tabular-nums text-[10px] whitespace-nowrap">
                              <span className="text-teal-700/90 dark:text-teal-400/90">{formatNumber(b.pdKg, 0)}</span>
                              <span className="mx-1 text-zinc-300 dark:text-zinc-700">/</span>
                              <span className="text-violet-700/90 dark:text-violet-400/90">{formatNumber(b.ydKg, 0)}</span>
                            </td>
                            <td className="px-2 py-2 text-right font-mono tabular-nums text-[11px] text-indigo-700/90 dark:text-indigo-400/90 whitespace-nowrap">
                              {formatNumber(b.wgtProduct, 1)}
                            </td>
                            <td className="px-2 py-2 text-right font-mono tabular-nums text-[11px] text-emerald-700/90 dark:text-emerald-400/90 whitespace-nowrap">
                              {formatNumber(b.wgtInboundWHSW, 1)}
                            </td>
                            <td className="px-2 py-2 text-right font-mono tabular-nums text-[11px] text-blue-700/90 dark:text-blue-400/90 whitespace-nowrap">
                              {formatNumber(b.stockKg, 1)}
                            </td>
                            <td className="px-2 py-2 text-right font-mono tabular-nums text-[11px] whitespace-nowrap">
                              {b.shortageKg > 1 ? (
                                <span className="font-semibold text-red-700 dark:text-red-400">
                                  {formatNumber(b.shortageKg, 1)}
                                </span>
                              ) : (
                                <span className="text-zinc-400">0.0</span>
                              )}
                            </td>
                            <td className="py-2 pl-2 pr-4 text-right whitespace-nowrap">
                              <EnergyBar pct={b.pctDone} />
                            </td>
                          </tr>
                        ))}
                    </React.Fragment>
                  );
                })}

                {tablePeriods.length === 0 && (
                  <tr>
                    <td colSpan={9} className="py-10 text-center text-xs text-zinc-400">
                      {t('noData')}
                    </td>
                  </tr>
                )}
              </tbody>
              {tablePeriods.length > 0 && (
                <tfoot>
                  <tr className="border-t-2 border-zinc-200 bg-zinc-50/90 text-xs font-semibold dark:border-zinc-700 dark:bg-zinc-900/70">
                    <td className="py-2.5 pl-4 pr-2 text-zinc-900 dark:text-zinc-100">
                      {t('carbon.totalRowLabel')} ({tablePeriods.length} {t('carbon.periodsUnit')})
                    </td>
                    <td className="px-2 py-2.5 text-right font-mono tabular-nums text-zinc-700 dark:text-zinc-300">
                      {formatNumber(tableTotals.orders)}
                    </td>
                    <td className="px-2 py-2.5 text-right font-mono tabular-nums text-zinc-950 dark:text-zinc-50 whitespace-nowrap">
                      {formatNumber(tableTotals.wgtWorksheet, 1)}
                    </td>
                    <td className="px-2 py-2.5 text-right font-mono tabular-nums text-[11px] whitespace-nowrap">
                      <span className="text-teal-700 dark:text-teal-400">{formatNumber(tableTotals.pdKg, 0)}</span>
                      <span className="mx-1 text-zinc-300 dark:text-zinc-700">/</span>
                      <span className="text-violet-700 dark:text-violet-400">{formatNumber(tableTotals.ydKg, 0)}</span>
                    </td>
                    <td className="px-2 py-2.5 text-right font-mono tabular-nums text-indigo-700 dark:text-indigo-400 whitespace-nowrap">
                      {formatNumber(tableTotals.wgtProduct, 1)}
                    </td>
                    <td className="px-2 py-2.5 text-right font-mono tabular-nums text-emerald-700 dark:text-emerald-400 whitespace-nowrap">
                      {formatNumber(tableTotals.wgtInboundWHSW, 1)}
                    </td>
                    <td className="px-2 py-2.5 text-right font-mono tabular-nums text-blue-700 dark:text-blue-400 whitespace-nowrap">
                      {formatNumber(tableTotals.stockKg, 1)}
                    </td>
                    <td className="px-2 py-2.5 text-right font-mono tabular-nums text-red-700 dark:text-red-400 whitespace-nowrap">
                      {formatNumber(tableTotals.shortageKg, 1)}
                    </td>
                    <td className="py-2.5 pl-2 pr-4 text-right whitespace-nowrap">
                      <EnergyBar pct={tableTotals.pctDone} />
                    </td>
                  </tr>
                </tfoot>
              )}
            </table>
          </div>
        </div>
      )}
    </div>
  );
}

function EnergyBar({ pct }) {
  const clamped = Math.max(0, Math.min(100, pct));
  return (
    <div className="inline-flex items-center justify-end gap-2">
      <div className="h-2 w-16 overflow-hidden rounded-full bg-zinc-200/90 dark:bg-zinc-800">
        <div
          className="h-full rounded-full bg-emerald-600 dark:bg-emerald-400"
          style={{ width: `${clamped}%` }}
        />
      </div>
      <span className="w-11 text-right font-mono text-xs font-semibold tabular-nums text-emerald-700 dark:text-emerald-400">
        {pct.toFixed(1)}%
      </span>
    </div>
  );
}
