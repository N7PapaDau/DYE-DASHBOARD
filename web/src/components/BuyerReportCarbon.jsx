import React, { useState, useMemo } from 'react';
import {
  ResponsiveContainer,
  ComposedChart,
  Bar,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from 'recharts';
import {
  Search,
  SlidersHorizontal,
  ArrowUpDown,
  Download,
  Calendar,
  Building2,
  Scale,
  PackageCheck,
  Percent,
  Layers,
  ChevronRight,
  ChevronDown,
  CheckCircle2,
  Clock,
  CircleDashed,
  RotateCw,
  ChevronsUpDown,
  GitBranch,
  Boxes,
  BarChart3,
} from 'lucide-react';
import { formatNumber, getOrderFabricMetrics } from '../utils/dataParser';
import { downloadCsv } from '../utils/exportExcel';

function getDyeStatus(completedCount, orderCount, wgtWorksheet, wgtInboundWHSW, dyeingProgressWgt) {
  if (completedCount === orderCount || (wgtWorksheet > 0 && wgtInboundWHSW >= wgtWorksheet * 0.995)) {
    return 'COMPLETED';
  }
  if (dyeingProgressWgt > 0) return 'IN_PROGRESS';
  return 'NOT_STARTED';
}

export default function BuyerReportCarbon({
  rows,
  fabricReconciliation,
  fabricMode = 'po',
  onChangeFabricMode,
  stockByOrderId,
  sdate,
  onChangeSdate,
  onLoadStartDate,
  onResetCurrentMonth,
  loading,
  t,
}) {
  const [search, setSearch] = useState('');
  const [buyerFilter, setBuyerFilter] = useState('ALL'); // 'ALL' | 'HAS_YD' | 'HAS_PD' | 'MULTI_BATCH' | 'HAS_SHORTAGE' | 'HAS_ORPHAN'
  const [sortBy, setSortBy] = useState('wgt_desc'); // 'wgt_desc' | 'stock_desc' | 'shortage_desc' | 'yd_desc' | 'pd_desc' | 'batches_desc' | 'pct_asc'
  const [expanded, setExpanded] = useState({});
  const [showChart, setShowChart] = useState(true);
  const [chartTab, setChartTab] = useState('order_stock'); // 'order_stock' | 'inventory'

  const isProdMode = fabricMode === 'productcode';

  // Map non-order (orphan) stock by normalized Customer name according to active fabricMode
  const orphanByCustomer = useMemo(() => {
    const map = new Map();
    if (!fabricReconciliation?.hasData) return map;
    const list = isProdMode
      ? fabricReconciliation.prodOrphanItems || []
      : fabricReconciliation.orphanItems || [];
    for (const item of list) {
      const cust = String(item.customer || '').trim();
      if (!cust) continue;
      map.set(cust, (map.get(cust) || 0) + (item.wgtInBound || 0));
    }
    return map;
  }, [fabricReconciliation, isProdMode]);

  // Aggregate Buyers + Shipment Batches (Đợt 1, Đợt 2, ...) + PD/YD % + PileYarn + Fabric Stock & Shortage
  const { buyers, summary } = useMemo(() => {
    const buyerMap = new Map();
    let totalWgt = 0;
    let totalPdWgt = 0;
    let totalPdInb = 0;
    let totalPdStock = 0;
    let totalYdWgt = 0;
    let totalYdInb = 0;
    let totalYdStock = 0;
    let totalOtherWgt = 0;
    let totalMatchedStock = 0;
    let totalShortageKg = 0;

    for (const r of rows) {
      const rowStockKg = stockByOrderId?.get(r.id) || 0;
      const { neededFabricKg } = getOrderFabricMetrics(r);
      const rowShortKg = Math.max(0, neededFabricKg - rowStockKg);

      totalWgt += r.wgtWorksheet;
      totalMatchedStock += rowStockKg;
      totalShortageKg += rowShortKg;

      if (r.productType === 'PD') {
        totalPdWgt += r.wgtWorksheet;
        totalPdInb += r.wgtInboundWHSW;
        totalPdStock += rowStockKg;
      } else if (r.productType === 'YD') {
        totalYdWgt += r.wgtWorksheet;
        totalYdInb += r.wgtInboundWHSW;
        totalYdStock += rowStockKg;
      } else {
        totalOtherWgt += r.wgtWorksheet;
      }

      if (!buyerMap.has(r.customer)) {
        buyerMap.set(r.customer, {
          customer: r.customer,
          orderCount: 0,
          completedCount: 0,
          wgtWorksheet: 0,
          wgtInboundWHSW: 0,
          stockKg: 0,
          shortageKg: 0,
          dyeingProgressWgt: 0,
          pdKg: 0,
          ydKg: 0,
          otherKg: 0,
          batchMap: new Map(),
        });
      }
      const b = buyerMap.get(r.customer);
      b.orderCount++;
      if (r.isDone) b.completedCount++;
      b.wgtWorksheet += r.wgtWorksheet;
      b.wgtInboundWHSW += r.wgtInboundWHSW;
      b.stockKg += rowStockKg;
      b.shortageKg += rowShortKg;
      b.dyeingProgressWgt += r.wgtArrange + r.wgtProduct + r.wgtFinishCard + r.wgtInboundWHSW;
      if (r.productType === 'PD') b.pdKg += r.wgtWorksheet;
      else if (r.productType === 'YD') b.ydKg += r.wgtWorksheet;
      else b.otherKg += r.wgtWorksheet;

      // Group shipments by valid OrderShippingDate (separate corrupted dates into __INVALID__)
      const batchKey = r.orderShippingDate?.ymd || '__INVALID__';
      if (!b.batchMap.has(batchKey)) {
        b.batchMap.set(batchKey, {
          shipDate: batchKey === '__INVALID__' ? null : batchKey,
          rawDate: r.orderShippingDate?.raw || '',
          isInvalid: batchKey === '__INVALID__',
          orderCount: 0,
          completedCount: 0,
          wgtWorksheet: 0,
          wgtInboundWHSW: 0,
          stockKg: 0,
          shortageKg: 0,
          dyeingProgressWgt: 0,
          pdKg: 0,
          ydKg: 0,
          otherKg: 0,
          loopCount: 0,
          bestCount: 0,
          yarnMap: new Map(),
        });
      }
      const batch = b.batchMap.get(batchKey);
      batch.orderCount++;
      if (r.isDone) batch.completedCount++;
      batch.wgtWorksheet += r.wgtWorksheet;
      batch.wgtInboundWHSW += r.wgtInboundWHSW;
      batch.stockKg += rowStockKg;
      batch.shortageKg += rowShortKg;
      batch.dyeingProgressWgt += r.wgtArrange + r.wgtProduct + r.wgtFinishCard + r.wgtInboundWHSW;
      if (r.productType === 'PD') batch.pdKg += r.wgtWorksheet;
      else if (r.productType === 'YD') batch.ydKg += r.wgtWorksheet;
      else batch.otherKg += r.wgtWorksheet;
      if (r.checkLoop) batch.loopCount++;
      if (r.checkAutoSewing) batch.bestCount++;

      const yarn = r.pileYarn || 'N/A';
      batch.yarnMap.set(yarn, (batch.yarnMap.get(yarn) || 0) + r.wgtWorksheet);
    }

    let totalValidBatches = 0;
    let multiBatchBuyerCount = 0;
    let shortageBuyerCount = 0;

    const list = Array.from(buyerMap.values()).map((b) => {
      const validBatches = Array.from(b.batchMap.values())
        .filter((x) => !x.isInvalid)
        .sort((a, z) => a.shipDate.localeCompare(z.shipDate))
        .map((batch, idx) => {
          const pdPct = batch.wgtWorksheet > 0 ? (batch.pdKg / batch.wgtWorksheet) * 100 : 0;
          const ydPct = batch.wgtWorksheet > 0 ? (batch.ydKg / batch.wgtWorksheet) * 100 : 0;
          const otherPct = batch.wgtWorksheet > 0 ? (batch.otherKg / batch.wgtWorksheet) * 100 : 0;
          const pctDone = batch.wgtWorksheet > 0 ? (batch.wgtInboundWHSW / batch.wgtWorksheet) * 100 : 0;
          const yarns = Array.from(batch.yarnMap.entries())
            .sort((a, z) => z[1] - a[1])
            .map(([name, kg]) => ({ name, kg }));
          return {
            ...batch,
            batchNo: idx + 1,
            pdPct,
            ydPct,
            otherPct,
            pctDone,
            remainingKg: Math.max(0, batch.wgtWorksheet - batch.wgtInboundWHSW),
            status: getDyeStatus(
              batch.completedCount,
              batch.orderCount,
              batch.wgtWorksheet,
              batch.wgtInboundWHSW,
              batch.dyeingProgressWgt
            ),
            yarns,
          };
        });

      const invalidBatches = Array.from(b.batchMap.values())
        .filter((x) => x.isInvalid)
        .map((batch) => ({
          ...batch,
          batchNo: null,
          pdPct: batch.wgtWorksheet > 0 ? (batch.pdKg / batch.wgtWorksheet) * 100 : 0,
          ydPct: batch.wgtWorksheet > 0 ? (batch.ydKg / batch.wgtWorksheet) * 100 : 0,
          otherPct: batch.wgtWorksheet > 0 ? (batch.otherKg / batch.wgtWorksheet) * 100 : 0,
          pctDone: batch.wgtWorksheet > 0 ? (batch.wgtInboundWHSW / batch.wgtWorksheet) * 100 : 0,
          remainingKg: Math.max(0, batch.wgtWorksheet - batch.wgtInboundWHSW),
          status: getDyeStatus(
            batch.completedCount,
            batch.orderCount,
            batch.wgtWorksheet,
            batch.wgtInboundWHSW,
            batch.dyeingProgressWgt
          ),
          yarns: Array.from(batch.yarnMap.entries())
            .sort((a, z) => z[1] - a[1])
            .map(([name, kg]) => ({ name, kg })),
        }));

      totalValidBatches += validBatches.length;
      if (validBatches.length >= 2) multiBatchBuyerCount++;
      if (b.shortageKg > 1) shortageBuyerCount++;

      const pdPct = b.wgtWorksheet > 0 ? (b.pdKg / b.wgtWorksheet) * 100 : 0;
      const ydPct = b.wgtWorksheet > 0 ? (b.ydKg / b.wgtWorksheet) * 100 : 0;
      const otherPct = b.wgtWorksheet > 0 ? (b.otherKg / b.wgtWorksheet) * 100 : 0;
      const pctDone = b.wgtWorksheet > 0 ? (b.wgtInboundWHSW / b.wgtWorksheet) * 100 : 0;
      const orphanKg = orphanByCustomer.get(b.customer) || 0;

      return {
        ...b,
        orphanKg,
        totalWhKg: b.stockKg + orphanKg,
        pdPct,
        ydPct,
        otherPct,
        pctDone,
        remainingKg: Math.max(0, b.wgtWorksheet - b.wgtInboundWHSW),
        status: getDyeStatus(
          b.completedCount,
          b.orderCount,
          b.wgtWorksheet,
          b.wgtInboundWHSW,
          b.dyeingProgressWgt
        ),
        validBatchCount: validBatches.length,
        batches: [...validBatches, ...invalidBatches],
        firstShipDate: validBatches[0]?.shipDate || null,
        lastShipDate: validBatches[validBatches.length - 1]?.shipDate || null,
      };
    });

    const validDates = rows
      .map((r) => r.orderShippingDate?.ymd)
      .filter(Boolean)
      .sort();

    const reconSummary = fabricReconciliation?.summary;
    const totalWhStockKg = reconSummary?.totalStockKg || 0;
    const totalOrphanStockKg = isProdMode
      ? reconSummary?.trulyOrphanKg || 0
      : reconSummary?.orphanStockKg || 0;

    return {
      buyers: list,
      summary: {
        totalWgt,
        totalPdWgt,
        totalPdInb,
        totalPdStock,
        pdSharePct: totalWgt > 0 ? (totalPdWgt / totalWgt) * 100 : 0,
        pdDonePct: totalPdWgt > 0 ? (totalPdInb / totalPdWgt) * 100 : 0,
        totalYdWgt,
        totalYdInb,
        totalYdStock,
        ydSharePct: totalWgt > 0 ? (totalYdWgt / totalWgt) * 100 : 0,
        ydDonePct: totalYdWgt > 0 ? (totalYdInb / totalYdWgt) * 100 : 0,
        totalOtherWgt,
        otherSharePct: totalWgt > 0 ? (totalOtherWgt / totalWgt) * 100 : 0,
        totalWhStockKg,
        totalMatchedStock,
        totalOrphanStockKg,
        totalShortageKg,
        shortageBuyerCount,
        buyerCount: list.length,
        totalValidBatches,
        multiBatchBuyerCount,
        minDate: validDates[0] || sdate,
        maxDate: validDates[validDates.length - 1] || '-',
      },
    };
  }, [rows, stockByOrderId, orphanByCustomer, fabricReconciliation, isProdMode, sdate]);

  const visibleBuyers = useMemo(() => {
    const q = search.trim().toLowerCase();
    const filtered = buyers.filter((b) => {
      if (buyerFilter === 'HAS_YD' && b.ydKg <= 0) return false;
      if (buyerFilter === 'HAS_PD' && b.pdKg <= 0) return false;
      if (buyerFilter === 'MULTI_BATCH' && b.validBatchCount < 2) return false;
      if (buyerFilter === 'HAS_SHORTAGE' && b.shortageKg <= 1) return false;
      if (buyerFilter === 'HAS_ORPHAN' && b.orphanKg <= 1) return false;
      if (q && !b.customer.toLowerCase().includes(q)) return false;
      return true;
    });

    return [...filtered].sort((a, b) => {
      if (sortBy === 'stock_desc') return b.stockKg - a.stockKg || b.wgtWorksheet - a.wgtWorksheet;
      if (sortBy === 'shortage_desc') return b.shortageKg - a.shortageKg || b.wgtWorksheet - a.wgtWorksheet;
      if (sortBy === 'yd_desc') return b.ydPct - a.ydPct || b.ydKg - a.ydKg;
      if (sortBy === 'pd_desc') return b.pdPct - a.pdPct || b.pdKg - a.pdKg;
      if (sortBy === 'batches_desc') return b.validBatchCount - a.validBatchCount || b.wgtWorksheet - a.wgtWorksheet;
      if (sortBy === 'pct_asc') return a.pctDone - b.pctDone;
      return b.wgtWorksheet - a.wgtWorksheet;
    });
  }, [buyers, search, buyerFilter, sortBy]);

  const tableTotals = useMemo(() => {
    let orders = 0;
    let wgtWorksheet = 0;
    let wgtInboundWHSW = 0;
    let stockKg = 0;
    let shortageKg = 0;
    let orphanKg = 0;
    for (const b of visibleBuyers) {
      orders += b.orderCount;
      wgtWorksheet += b.wgtWorksheet;
      wgtInboundWHSW += b.wgtInboundWHSW;
      stockKg += b.stockKg;
      shortageKg += b.shortageKg;
      orphanKg += b.orphanKg;
    }
    return {
      orders,
      wgtWorksheet,
      wgtInboundWHSW,
      stockKg,
      shortageKg,
      orphanKg,
      pctDone: wgtWorksheet > 0 ? (wgtInboundWHSW / wgtWorksheet) * 100 : 0,
    };
  }, [visibleBuyers]);

  // Top 10 Buyers Chart Dataset 1: Order vs Delivered to Sewing vs Fabric Stock + Shortage Line
  const orderStockChartData = useMemo(() => {
    return [...buyers]
      .sort((a, b) => b.wgtWorksheet - a.wgtWorksheet)
      .slice(0, 10)
      .map((b) => ({
        name: b.customer.length > 15 ? `${b.customer.slice(0, 15)}…` : b.customer,
        fullName: b.customer,
        orderKg: Math.round(b.wgtWorksheet),
        deliveredKg: Math.round(b.wgtInboundWHSW),
        stockKg: Math.round(b.stockKg),
        shortageKg: Math.round(b.shortageKg),
        pctDone: b.pctDone,
      }));
  }, [buyers]);

  // Top 10 Buyers Chart Dataset 2: Inventory reconciliation (mirrors Tab 1 exactly: Total WH / No-Order / In-Order line)
  const inventoryChartData = useMemo(() => {
    const src = isProdMode
      ? fabricReconciliation?.charts?.byCustomerProd || []
      : fabricReconciliation?.charts?.byCustomerPo || [];
    return src.slice(0, 10);
  }, [fabricReconciliation, isProdMode]);

  const anyExpanded = visibleBuyers.some((b) => expanded[b.customer]);

  function toggleBuyer(name) {
    setExpanded((prev) => ({ ...prev, [name]: !prev[name] }));
  }

  function toggleAllExpanded() {
    if (anyExpanded) {
      setExpanded({});
    } else {
      const next = {};
      visibleBuyers.forEach((b) => {
        next[b.customer] = true;
      });
      setExpanded(next);
    }
  }

  function cycleSort() {
    const order = ['wgt_desc', 'stock_desc', 'shortage_desc', 'yd_desc', 'pd_desc', 'batches_desc', 'pct_asc'];
    setSortBy(order[(order.indexOf(sortBy) + 1) % order.length]);
  }

  const sortLabels = {
    wgt_desc: 'Worksheet ↓',
    stock_desc: `${t('carbon.fabricStockShort')} ↓`,
    shortage_desc: t('carbon.fabricSortShortage'),
    yd_desc: t('carbon.sortYdPctDesc'),
    pd_desc: t('carbon.sortPdPctDesc'),
    batches_desc: t('carbon.sortBatchesDesc'),
    pct_asc: '% ↑',
  };

  function handleExportCsv() {
    const headers = [
      t('buyerName'),
      t('carbon.batchesCol'),
      t('shippingDate'),
      t('orders'),
      'WgtWorksheet (kg)',
      'PD (kg)',
      'PD %',
      'YD (kg)',
      'YD %',
      `${t('carbon.cardInboundLabel')} (kg)`,
      `${t('carbon.fabricStockShort')} (kg)`,
      t('carbon.fabricShortageCol'),
      `${t('carbon.buyerOrphanTag')} (kg)`,
      t('pctDone'),
      t('yarnType'),
    ];
    const data = [];
    for (const b of visibleBuyers) {
      for (const batch of b.batches) {
        data.push([
          b.customer,
          batch.isInvalid
            ? t('carbon.invalidDateBatch')
            : t('carbon.batchLabel', { n: batch.batchNo }),
          batch.shipDate || batch.rawDate || '-',
          batch.orderCount,
          batch.wgtWorksheet.toFixed(2),
          batch.pdKg.toFixed(2),
          `${batch.pdPct.toFixed(1)}%`,
          batch.ydKg.toFixed(2),
          `${batch.ydPct.toFixed(1)}%`,
          batch.wgtInboundWHSW.toFixed(2),
          batch.stockKg.toFixed(2),
          batch.shortageKg.toFixed(2),
          b.orphanKg.toFixed(2),
          `${batch.pctDone.toFixed(1)}%`,
          batch.yarns.map((y) => `${y.name} (${formatNumber(y.kg, 0)}kg)`).join('; '),
        ]);
      }
    }
    downloadCsv(`buyer-orders-stock-batches-${fabricMode}-${sdate}.csv`, headers, data);
  }

  return (
    <div className="space-y-6">
      {/* Page Title & Shared Controls */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-2xl font-semibold tracking-tight text-zinc-950 dark:text-zinc-50">
              {t('carbon.buyerHeading')}
            </h1>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-zinc-200 bg-zinc-50 px-2.5 py-0.5 font-mono text-xs text-zinc-600 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-400">
              <Calendar className="h-3 w-3" />
              {summary.minDate} → {summary.maxDate}
            </span>
          </div>
          <p className="text-xs text-zinc-500 dark:text-zinc-400">{t('carbon.buyerDesc')}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Shared Fabric Mode Switcher (synced with Tab 1 & Tab 3) */}
          {onChangeFabricMode && (
            <div className="flex rounded-lg border border-zinc-200 bg-zinc-50 p-0.5 text-[11px] font-medium dark:border-zinc-800 dark:bg-zinc-900">
              <button
                type="button"
                onClick={() => onChangeFabricMode('po')}
                className={`rounded-md px-2.5 py-1 transition cursor-pointer ${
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
                className={`rounded-md px-2.5 py-1 transition cursor-pointer ${
                  isProdMode
                    ? 'bg-white text-zinc-950 shadow-xs dark:bg-zinc-800 dark:text-white'
                    : 'text-zinc-500 hover:text-zinc-900 dark:text-zinc-400'
                }`}
              >
                {t('carbon.fabricModeByProd')}
              </button>
            </div>
          )}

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
              className="rounded-lg border border-zinc-200 bg-white px-3 py-2 text-xs font-medium text-zinc-700 hover:bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800 shadow-xs cursor-pointer"
            >
              {t('carbon.thisMonthBtn')}
            </button>

            <button
              type="submit"
              disabled={loading}
              className="inline-flex items-center gap-2 rounded-lg bg-zinc-900 px-3.5 py-2 text-xs font-medium text-white hover:bg-zinc-800 disabled:opacity-50 dark:bg-zinc-100 dark:text-zinc-950 dark:hover:bg-zinc-200 shadow-xs cursor-pointer"
            >
              <RotateCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>{t('carbon.loadBtn')}</span>
            </button>
          </form>
        </div>
      </div>

      {/* 4 Uniform Carbon Summary Cards: PD, YD, Buyer Fabric Stock Balance, PD/YD Mix & Batches */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {/* Card 1: PD */}
        <button
          type="button"
          onClick={() => setBuyerFilter((f) => (f === 'HAS_PD' ? 'ALL' : 'HAS_PD'))}
          className={`flex flex-col justify-between rounded-xl border p-4 text-left transition cursor-pointer ${
            buyerFilter === 'HAS_PD'
              ? 'border-zinc-400 bg-zinc-50/90 shadow-xs dark:border-zinc-500 dark:bg-zinc-900/90'
              : 'border-zinc-200 bg-white hover:border-zinc-400 dark:border-zinc-800 dark:bg-[#18181b] dark:hover:border-zinc-600'
          }`}
        >
          <div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
                {t('carbon.pdTotalCard')}
              </span>
              <span className="rounded-md border border-teal-600/20 bg-teal-500/10 px-2 py-0.5 font-mono text-[10px] font-semibold text-teal-700 dark:text-teal-400">
                PD · {summary.pdSharePct.toFixed(1)}%
              </span>
            </div>
            <div className="mt-2.5 font-mono text-2xl font-semibold tracking-tight tabular-nums text-zinc-950 dark:text-zinc-50">
              {formatNumber(summary.totalPdWgt, 1)} kg
            </div>
            <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-zinc-200 dark:bg-zinc-800">
              <div
                className="h-full rounded-full bg-teal-600 dark:bg-teal-400 transition-all duration-500"
                style={{ width: `${Math.min(100, summary.pdDonePct)}%` }}
              />
            </div>
          </div>
          <div className="mt-2.5 space-y-0.5 text-[11px] text-zinc-500 dark:text-zinc-400">
            <div className="flex items-center justify-between">
              <span>{t('carbon.cardInboundLabel')}:</span>
              <strong className="font-mono text-emerald-700 dark:text-emerald-400">
                {formatNumber(summary.totalPdInb, 0)} kg ({summary.pdDonePct.toFixed(1)}%)
              </strong>
            </div>
            <div className="flex items-center justify-between">
              <span>{t('carbon.fabricStockShort')}:</span>
              <strong className="font-mono text-blue-700 dark:text-blue-400">
                {formatNumber(summary.totalPdStock, 0)} kg
              </strong>
            </div>
          </div>
        </button>

        {/* Card 2: YD */}
        <button
          type="button"
          onClick={() => setBuyerFilter((f) => (f === 'HAS_YD' ? 'ALL' : 'HAS_YD'))}
          className={`flex flex-col justify-between rounded-xl border p-4 text-left transition cursor-pointer ${
            buyerFilter === 'HAS_YD'
              ? 'border-zinc-400 bg-zinc-50/90 shadow-xs dark:border-zinc-500 dark:bg-zinc-900/90'
              : 'border-zinc-200 bg-white hover:border-zinc-400 dark:border-zinc-800 dark:bg-[#18181b] dark:hover:border-zinc-600'
          }`}
        >
          <div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
                {t('carbon.ydTotalCard')}
              </span>
              <span className="rounded-md border border-violet-600/20 bg-violet-500/10 px-2 py-0.5 font-mono text-[10px] font-semibold text-violet-700 dark:text-violet-400">
                YD · {summary.ydSharePct.toFixed(1)}%
              </span>
            </div>
            <div className="mt-2.5 font-mono text-2xl font-semibold tracking-tight tabular-nums text-zinc-950 dark:text-zinc-50">
              {formatNumber(summary.totalYdWgt, 1)} kg
            </div>
            <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-zinc-200 dark:bg-zinc-800">
              <div
                className="h-full rounded-full bg-violet-600 dark:bg-violet-400 transition-all duration-500"
                style={{ width: `${Math.min(100, summary.ydDonePct)}%` }}
              />
            </div>
          </div>
          <div className="mt-2.5 space-y-0.5 text-[11px] text-zinc-500 dark:text-zinc-400">
            <div className="flex items-center justify-between">
              <span>{t('carbon.cardInboundLabel')}:</span>
              <strong className="font-mono text-emerald-700 dark:text-emerald-400">
                {formatNumber(summary.totalYdInb, 0)} kg ({summary.ydDonePct.toFixed(1)}%)
              </strong>
            </div>
            <div className="flex items-center justify-between">
              <span>{t('carbon.fabricStockShort')}:</span>
              <strong className="font-mono text-blue-700 dark:text-blue-400">
                {formatNumber(summary.totalYdStock, 0)} kg
              </strong>
            </div>
          </div>
        </button>

        {/* Card 3: Fabric Stock & Shortage by Buyer */}
        <button
          type="button"
          onClick={() => setBuyerFilter((f) => (f === 'HAS_SHORTAGE' ? 'ALL' : 'HAS_SHORTAGE'))}
          className={`flex flex-col justify-between rounded-xl border p-4 text-left transition cursor-pointer ${
            buyerFilter === 'HAS_SHORTAGE'
              ? 'border-zinc-400 bg-zinc-50/90 shadow-xs dark:border-zinc-500 dark:bg-zinc-900/90'
              : 'border-zinc-200 bg-white hover:border-zinc-400 dark:border-zinc-800 dark:bg-[#18181b] dark:hover:border-zinc-600'
          }`}
        >
          <div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
                {t('carbon.buyerStockCardTitle')}
              </span>
              <Boxes className="h-4 w-4 text-blue-600 dark:text-blue-400" />
            </div>
            <div className="mt-2.5 font-mono text-2xl font-semibold tracking-tight tabular-nums text-blue-700 dark:text-blue-400">
              {formatNumber(summary.totalMatchedStock, 1)} kg
            </div>
          </div>
          <div className="mt-2.5 space-y-0.5 text-[11px] text-zinc-500 dark:text-zinc-400">
            <div className="flex items-center justify-between">
              <span>{t('carbon.fabricSeriesNoOrder')}:</span>
              <strong className="font-mono text-orange-600 dark:text-orange-400">
                {formatNumber(summary.totalOrphanStockKg, 0)} kg
              </strong>
            </div>
            <div className="flex items-center justify-between">
              <span>{t('carbon.waitingFabricShortKg')} ({summary.shortageBuyerCount} {t('carbon.buyersUnit')}):</span>
              <strong className="font-mono text-red-700 dark:text-red-400">
                {formatNumber(summary.totalShortageKg, 0)} kg
              </strong>
            </div>
          </div>
        </button>

        {/* Card 4: PD/YD Ratio Bar & Multi-Batch Buyers */}
        <button
          type="button"
          onClick={() => setBuyerFilter((f) => (f === 'MULTI_BATCH' ? 'ALL' : 'MULTI_BATCH'))}
          className={`flex flex-col justify-between rounded-xl border p-4 text-left transition cursor-pointer ${
            buyerFilter === 'MULTI_BATCH'
              ? 'border-zinc-400 bg-zinc-50/90 shadow-xs dark:border-zinc-500 dark:bg-zinc-900/90'
              : 'border-zinc-200 bg-white hover:border-zinc-400 dark:border-zinc-800 dark:bg-[#18181b] dark:hover:border-zinc-600'
          }`}
        >
          <div>
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
                {t('carbon.mixCard')}
              </span>
              <GitBranch className="h-4 w-4 text-zinc-400" />
            </div>
            <div className="mt-2.5 flex items-baseline gap-2">
              <span className="font-mono text-2xl font-semibold tracking-tight tabular-nums text-zinc-950 dark:text-zinc-50">
                {summary.multiBatchBuyerCount} / {summary.buyerCount}
              </span>
              <span className="text-xs text-zinc-500 dark:text-zinc-400">
                {t('carbon.multiBatchBuyers')}
              </span>
            </div>

            {/* Stacked PD / YD / Other Bar */}
            <div className="mt-2.5 flex h-1.5 w-full overflow-hidden rounded-full bg-zinc-200 dark:bg-zinc-800">
              <div
                className="h-full bg-teal-600 dark:bg-teal-400"
                style={{ width: `${summary.pdSharePct}%` }}
                title={`PD ${summary.pdSharePct.toFixed(1)}%`}
              />
              <div
                className="h-full bg-violet-600 dark:bg-violet-400"
                style={{ width: `${summary.ydSharePct}%` }}
                title={`YD ${summary.ydSharePct.toFixed(1)}%`}
              />
              {summary.otherSharePct > 0 && (
                <div
                  className="h-full bg-amber-500"
                  style={{ width: `${summary.otherSharePct}%` }}
                  title={`Other ${summary.otherSharePct.toFixed(1)}%`}
                />
              )}
            </div>
          </div>

          <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-[11px] text-zinc-500 dark:text-zinc-400">
            <span className="font-mono">
              <span className="text-teal-700 dark:text-teal-400 font-semibold">PD {summary.pdSharePct.toFixed(1)}%</span>
              {' · '}
              <span className="text-violet-700 dark:text-violet-400 font-semibold">YD {summary.ydSharePct.toFixed(1)}%</span>
            </span>
            <span className="font-mono">{summary.totalValidBatches} {t('carbon.totalBatches')}</span>
          </div>
        </button>
      </div>

      {/* Collapsible Top 10 Buyer ComposedChart: Order + Delivered + Fabric Stock + Shortage Line | Inventory Balance */}
      {showChart && orderStockChartData.length > 0 && (
        <div className="rounded-xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-[#18181b]">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                {chartTab === 'order_stock'
                  ? t('carbon.buyerOrderStockChartTitle')
                  : t('carbon.fabricChartTitle')}
              </h3>
              <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                {chartTab === 'order_stock'
                  ? t('carbon.buyerOrderStockChartSub')
                  : `${isProdMode ? t('carbon.fabricModeByProd') : t('carbon.fabricModeByPo')} · Top 10`}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <div className="flex rounded-lg border border-zinc-200 bg-zinc-50 p-0.5 text-[11px] font-medium dark:border-zinc-800 dark:bg-zinc-900">
                <button
                  type="button"
                  onClick={() => setChartTab('order_stock')}
                  className={`rounded-md px-2.5 py-1 transition cursor-pointer ${
                    chartTab === 'order_stock'
                      ? 'bg-white text-zinc-950 shadow-xs dark:bg-zinc-800 dark:text-white'
                      : 'text-zinc-500 hover:text-zinc-900 dark:text-zinc-400'
                  }`}
                >
                  {t('carbon.buyerChartTabOrderStock')}
                </button>
                <button
                  type="button"
                  onClick={() => setChartTab('inventory')}
                  className={`rounded-md px-2.5 py-1 transition cursor-pointer ${
                    chartTab === 'inventory'
                      ? 'bg-white text-zinc-950 shadow-xs dark:bg-zinc-800 dark:text-white'
                      : 'text-zinc-500 hover:text-zinc-900 dark:text-zinc-400'
                  }`}
                >
                  {t('carbon.buyerChartTabInventory')}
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

          <div className="h-72 w-full">
            {chartTab === 'order_stock' ? (
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={orderStockChartData} margin={{ top: 8, right: 16, left: 4, bottom: 12 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e4e4e7" vertical={false} />
                  <XAxis
                    dataKey="name"
                    tick={{ fontSize: 10, fill: '#71717a' }}
                    interval={0}
                    angle={-24}
                    textAnchor="end"
                    height={68}
                    axisLine={{ stroke: '#e4e4e7' }}
                    tickLine={false}
                  />
                  <YAxis
                    tick={{ fontSize: 11, fill: '#71717a', fontFamily: 'Geist Mono, monospace' }}
                    tickFormatter={(v) => (v >= 1000 ? `${(v / 1000).toFixed(0)}t` : `${v}`)}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    formatter={(v, name) => [`${formatNumber(v, 0)} kg`, name]}
                    labelFormatter={(_, payload) => {
                      const p = payload?.[0]?.payload;
                      return p ? `${p.fullName} · ${p.pctDone.toFixed(1)}%` : '';
                    }}
                    contentStyle={{ borderRadius: 10, borderColor: '#e4e4e7', fontSize: 11 }}
                  />
                  <Legend verticalAlign="top" align="right" height={34} wrapperStyle={{ fontSize: 11, paddingBottom: 8 }} />
                  <Bar dataKey="orderKg" name={t('carbon.orderWeightLabel')} fill="#94a3b8" radius={[3, 3, 0, 0]} isAnimationActive={false} />
                  <Bar dataKey="deliveredKg" name={t('carbon.deliveredSewingLabel')} fill="#059669" radius={[3, 3, 0, 0]} isAnimationActive={false} />
                  <Bar dataKey="stockKg" name={t('carbon.fabricInStockLabel')} fill="#2563eb" radius={[3, 3, 0, 0]} isAnimationActive={false} />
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
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={inventoryChartData} margin={{ top: 8, right: 16, left: 4, bottom: 12 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e4e4e7" vertical={false} />
                  <XAxis
                    dataKey="label"
                    tick={{ fontSize: 10, fill: '#71717a' }}
                    interval={0}
                    angle={-24}
                    textAnchor="end"
                    height={68}
                    axisLine={{ stroke: '#e4e4e7' }}
                    tickLine={false}
                  />
                  <YAxis
                    tick={{ fontSize: 11, fill: '#71717a', fontFamily: 'Geist Mono, monospace' }}
                    tickFormatter={(v) => (v >= 1000 ? `${(v / 1000).toFixed(0)}t` : `${v}`)}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    formatter={(v, name) => [`${formatNumber(v, 0)} kg`, name]}
                    labelFormatter={(_, payload) => payload?.[0]?.payload?.fullName || ''}
                    contentStyle={{ borderRadius: 10, borderColor: '#e4e4e7', fontSize: 11 }}
                  />
                  <Legend verticalAlign="top" align="right" height={34} wrapperStyle={{ fontSize: 11, paddingBottom: 8 }} />
                  <Bar dataKey="totalStockKg" name={t('carbon.fabricSeriesTotal')} fill="#2563eb" radius={[3, 3, 0, 0]} isAnimationActive={false} />
                  <Bar dataKey="noOrderKg" name={t('carbon.fabricSeriesNoOrder')} fill="#ea580c" radius={[3, 3, 0, 0]} isAnimationActive={false} />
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
            )}
          </div>
        </div>
      )}

      {/* Buyer Tree Table (Carbon BOM / Orders style — click any Buyer to expand Đợt 1, Đợt 2...) */}
      <div className="rounded-xl border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-[#141416] overflow-hidden">
        {/* Toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-200 px-4 py-3 dark:border-zinc-800">
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={t('carbon.searchOrders')}
                className="h-8 w-52 rounded-lg border border-zinc-200 bg-white pl-8 pr-2.5 text-xs text-zinc-900 placeholder-zinc-400 focus:border-zinc-400 focus:outline-none dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-100"
              />
            </div>

            <div className="relative inline-flex items-center">
              <SlidersHorizontal className="pointer-events-none absolute left-2.5 h-3.5 w-3.5 text-zinc-500" />
              <select
                value={buyerFilter}
                onChange={(e) => setBuyerFilter(e.target.value)}
                className="h-8 rounded-lg border border-zinc-200 bg-zinc-50 pl-8 pr-3 text-xs font-medium text-zinc-700 hover:bg-zinc-100 focus:outline-none dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300 cursor-pointer"
              >
                <option value="ALL">{t('carbon.filterAllBuyers')} ({buyers.length})</option>
                <option value="HAS_SHORTAGE">{t('carbon.filterHasShortage')}</option>
                <option value="HAS_ORPHAN">{t('carbon.filterHasOrphan')}</option>
                <option value="HAS_YD">{t('carbon.filterHasYd')}</option>
                <option value="HAS_PD">{t('carbon.filterHasPd')}</option>
                <option value="MULTI_BATCH">{t('carbon.filterMultiBatch')}</option>
              </select>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {!showChart && (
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
              onClick={toggleAllExpanded}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-2.5 text-xs font-medium text-zinc-600 hover:bg-zinc-50 hover:text-zinc-900 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800 cursor-pointer"
            >
              <ChevronsUpDown className="h-3.5 w-3.5" />
              <span>{anyExpanded ? t('carbon.collapseAll') : t('carbon.expandAll')}</span>
            </button>

            <button
              type="button"
              onClick={cycleSort}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-2.5 text-xs font-medium text-zinc-600 hover:bg-zinc-50 hover:text-zinc-900 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800 cursor-pointer"
            >
              <ArrowUpDown className="h-3.5 w-3.5" />
              <span>{sortLabels[sortBy]}</span>
            </button>

            <button
              type="button"
              onClick={handleExportCsv}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-2.5 text-xs font-medium text-zinc-600 hover:bg-zinc-50 hover:text-zinc-900 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800 cursor-pointer"
            >
              <Download className="h-3.5 w-3.5" />
              <span>CSV</span>
            </button>
          </div>
        </div>

        {/* Table */}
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
                <th className="px-2 py-2.5 font-medium whitespace-nowrap">
                  <span className="inline-flex items-center gap-1.5">
                    <Layers className="h-3.5 w-3.5 text-zinc-400" />
                    {t('carbon.splitPdYdCol')}
                  </span>
                </th>
                <th className="px-2 py-2.5 font-medium whitespace-nowrap">
                  <span className="inline-flex items-center gap-1.5">
                    <Calendar className="h-3.5 w-3.5 text-zinc-400" />
                    {t('carbon.batchesCol')}
                  </span>
                </th>
                <th className="px-2 py-2.5 text-right font-medium whitespace-nowrap">
                  <span className="inline-flex items-center justify-end gap-1">
                    <Scale className="h-3.5 w-3.5 text-zinc-400" />
                    Worksheet (kg)
                  </span>
                </th>
                <th className="px-2 py-2.5 text-right font-medium whitespace-nowrap">
                  <span className="inline-flex items-center justify-end gap-1">
                    <PackageCheck className="h-3.5 w-3.5 text-zinc-400" />
                    {t('carbon.cardInboundLabel')}
                  </span>
                </th>
                <th className="px-2 py-2.5 text-right font-medium whitespace-nowrap">
                  {t('carbon.fabricStockShort')} (kg)
                </th>
                <th className="px-2 py-2.5 text-right font-medium whitespace-nowrap">
                  {t('carbon.waitingFabricShortKg')} (kg)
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
              {visibleBuyers.map((b) => {
                const isOpen = Boolean(expanded[b.customer]);
                return (
                  <React.Fragment key={b.customer}>
                    {/* Parent Buyer Row */}
                    <tr
                      onClick={() => toggleBuyer(b.customer)}
                      title={t('carbon.clickExpandBatches')}
                      className={`cursor-pointer transition-colors ${
                        isOpen
                          ? 'bg-zinc-50 dark:bg-zinc-900/70'
                          : 'hover:bg-zinc-50/80 dark:hover:bg-zinc-900/50'
                      }`}
                    >
                      <td className="py-3 pl-4 pr-2 max-w-[240px]">
                        <div className="flex items-center gap-2">
                          <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded border border-zinc-200 bg-white text-zinc-500 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-400">
                            {isOpen ? (
                              <ChevronDown className="h-3.5 w-3.5" />
                            ) : (
                              <ChevronRight className="h-3.5 w-3.5" />
                            )}
                          </span>
                          <div className="min-w-0">
                            <div className="truncate font-semibold text-zinc-900 dark:text-zinc-100" title={b.customer}>
                              {b.customer}
                            </div>
                            <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-zinc-400 dark:text-zinc-500">
                              <span>{formatNumber(b.orderCount)} {t('orders')}</span>
                              {b.orphanKg > 1 && (
                                <span className="rounded border border-orange-500/25 bg-orange-500/10 px-1.5 py-0 font-mono text-[10px] font-medium text-orange-700 dark:text-orange-400">
                                  {t('carbon.buyerOrphanTag')}: {formatNumber(b.orphanKg, 0)} kg
                                </span>
                              )}
                            </div>
                          </div>
                        </div>
                      </td>

                      {/* PD % / YD % Visual Split Bar */}
                      <td className="px-2 py-3">
                        <PdYdSplitBar pdPct={b.pdPct} ydPct={b.ydPct} otherPct={b.otherPct} />
                      </td>

                      {/* Shipment Batches Summary */}
                      <td className="px-2 py-3 whitespace-nowrap">
                        <div className="space-y-0.5">
                          <span
                            className={`inline-flex items-center rounded-md border px-2 py-0.5 font-mono text-[11px] font-semibold ${
                              b.validBatchCount >= 2
                                ? 'border-blue-600/20 bg-blue-500/10 text-blue-700 dark:border-blue-400/25 dark:bg-blue-500/15 dark:text-blue-400'
                                : 'border-zinc-200 bg-zinc-50 text-zinc-600 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-400'
                            }`}
                          >
                            {t('carbon.batchCountTag', { n: b.validBatchCount })}
                          </span>
                          {b.firstShipDate && (
                            <div className="font-mono text-[10px] text-zinc-500 dark:text-zinc-400">
                              {b.firstShipDate === b.lastShipDate
                                ? b.firstShipDate
                                : `${b.firstShipDate} → ${b.lastShipDate}`}
                            </div>
                          )}
                        </div>
                      </td>

                      <td className="px-2 py-3 text-right font-mono tabular-nums text-xs font-semibold text-zinc-900 dark:text-zinc-100 whitespace-nowrap">
                        {formatNumber(b.wgtWorksheet, 1)}
                      </td>
                      <td className="px-2 py-3 text-right font-mono tabular-nums text-xs font-medium text-emerald-700 dark:text-emerald-400 whitespace-nowrap">
                        {formatNumber(b.wgtInboundWHSW, 1)}
                      </td>
                      <td className="px-2 py-3 text-right font-mono tabular-nums text-xs font-medium text-blue-700 dark:text-blue-400 whitespace-nowrap">
                        {formatNumber(b.stockKg, 1)}
                      </td>
                      <td className="px-2 py-3 text-right font-mono tabular-nums text-xs whitespace-nowrap">
                        {b.shortageKg > 1 ? (
                          <span className="font-semibold text-red-700 dark:text-red-400">
                            {formatNumber(b.shortageKg, 1)}
                          </span>
                        ) : (
                          <span className="text-zinc-400">0.0</span>
                        )}
                      </td>
                      <td className="py-3 pl-2 pr-4 text-right whitespace-nowrap">
                        <EnergyBar pct={b.pctDone} />
                      </td>
                    </tr>

                    {/* Expanded Shipment Batch Tree Rows (Đợt 1, Đợt 2, Đợt 3...) */}
                    {isOpen &&
                      b.batches.map((batch, idx) => (
                        <tr
                          key={`${b.customer}-batch-${batch.shipDate || 'invalid'}-${idx}`}
                          className="bg-zinc-50/70 dark:bg-zinc-900/40"
                        >
                          <td className="py-2.5 pl-8 pr-2">
                            <div className="flex items-start gap-2.5">
                              <span
                                className={`mt-0.5 inline-flex shrink-0 items-center rounded border px-2 py-0.5 font-mono text-[11px] font-semibold ${
                                  batch.isInvalid
                                    ? 'border-red-600/20 bg-red-500/10 text-red-700 dark:text-red-400'
                                    : 'border-zinc-300 bg-white text-zinc-800 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200'
                                }`}
                              >
                                {batch.isInvalid
                                  ? t('carbon.invalidDateBatch')
                                  : t('carbon.batchLabel', { n: batch.batchNo })}
                              </span>

                              <div className="min-w-0 space-y-0.5">
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className="font-mono text-xs font-semibold text-zinc-900 dark:text-zinc-100 underline decoration-dotted decoration-zinc-300 underline-offset-4 dark:decoration-zinc-700">
                                    {batch.shipDate || batch.rawDate || '-'}
                                  </span>
                                  <span className="text-[11px] text-zinc-400">
                                    ({formatNumber(batch.orderCount)} {t('orders')})
                                  </span>
                                  <BatchStatusPill status={batch.status} t={t} />
                                  {batch.loopCount > 0 && (
                                    <span className="rounded border border-blue-600/20 bg-blue-500/10 px-1.5 py-0 font-mono text-[10px] font-semibold text-blue-700 dark:text-blue-400">
                                      Loop · {batch.loopCount}
                                    </span>
                                  )}
                                  {batch.bestCount > 0 && (
                                    <span className="rounded border border-amber-600/25 bg-amber-500/15 px-1.5 py-0 font-mono text-[10px] font-semibold text-amber-800 dark:text-amber-400">
                                      {t('carbon.bestMachineLabel')} · {batch.bestCount}
                                    </span>
                                  )}
                                </div>

                                {/* Yarn summary for this shipment batch */}
                                {batch.yarns.length > 0 && (
                                  <div className="flex flex-wrap items-center gap-1 pt-0.5">
                                    <span className="text-[10px] font-medium text-zinc-400">
                                      {t('carbon.yarnSummaryLabel')}:
                                    </span>
                                    {batch.yarns.slice(0, 4).map((y) => (
                                      <span
                                        key={y.name}
                                        className="rounded border border-zinc-200/80 bg-white px-1.5 py-0 text-[10px] font-mono text-zinc-600 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-400"
                                      >
                                        {y.name}
                                      </span>
                                    ))}
                                    {batch.yarns.length > 4 && (
                                      <span className="text-[10px] text-zinc-400">
                                        +{batch.yarns.length - 4}
                                      </span>
                                    )}
                                  </div>
                                )}
                              </div>
                            </div>
                          </td>

                          {/* Batch PD/YD split */}
                          <td className="px-2 py-2.5">
                            <PdYdSplitBar
                              pdPct={batch.pdPct}
                              ydPct={batch.ydPct}
                              otherPct={batch.otherPct}
                              pdKg={batch.pdKg}
                              ydKg={batch.ydKg}
                              compact
                            />
                          </td>

                          <td className="px-2 py-2.5 font-mono text-[11px] text-zinc-500 dark:text-zinc-400 whitespace-nowrap">
                            {t('carbon.remainingBalance')}: {formatNumber(batch.remainingKg, 1)} kg
                          </td>

                          <td className="px-2 py-2.5 text-right font-mono tabular-nums text-xs font-medium text-zinc-800 dark:text-zinc-200 whitespace-nowrap">
                            {formatNumber(batch.wgtWorksheet, 1)}
                          </td>

                          <td className="px-2 py-2.5 text-right font-mono tabular-nums text-xs font-medium text-emerald-700 dark:text-emerald-400 whitespace-nowrap">
                            {formatNumber(batch.wgtInboundWHSW, 1)}
                          </td>

                          <td className="px-2 py-2.5 text-right font-mono tabular-nums text-xs font-medium text-blue-700 dark:text-blue-400 whitespace-nowrap">
                            {formatNumber(batch.stockKg, 1)}
                          </td>

                          <td className="px-2 py-2.5 text-right font-mono tabular-nums text-xs whitespace-nowrap">
                            {batch.shortageKg > 1 ? (
                              <span className="font-semibold text-red-700 dark:text-red-400">
                                {formatNumber(batch.shortageKg, 1)}
                              </span>
                            ) : (
                              <span className="text-zinc-400">0.0</span>
                            )}
                          </td>

                          <td className="py-2.5 pl-2 pr-4 text-right whitespace-nowrap">
                            <EnergyBar pct={batch.pctDone} />
                          </td>
                        </tr>
                      ))}
                  </React.Fragment>
                );
              })}

              {visibleBuyers.length === 0 && (
                <tr>
                  <td colSpan={8} className="py-12 text-center text-xs text-zinc-400">
                    {t('noData')}
                  </td>
                </tr>
              )}
            </tbody>

            {visibleBuyers.length > 0 && (
              <tfoot>
                <tr className="border-t border-zinc-200 bg-zinc-50 font-semibold text-zinc-900 dark:border-zinc-800 dark:bg-zinc-900/80 dark:text-zinc-100">
                  <td colSpan={3} className="py-2.5 pl-4 pr-2 text-xs uppercase">
                    {t('carbon.totalRowLabel')} ({visibleBuyers.length} {t('carbon.buyersUnit')} · {formatNumber(tableTotals.orders)} {t('orders')})
                  </td>
                  <td className="px-2 py-2.5 text-right font-mono tabular-nums text-xs">
                    {formatNumber(tableTotals.wgtWorksheet, 1)}
                  </td>
                  <td className="px-2 py-2.5 text-right font-mono tabular-nums text-xs text-emerald-700 dark:text-emerald-400">
                    {formatNumber(tableTotals.wgtInboundWHSW, 1)}
                  </td>
                  <td className="px-2 py-2.5 text-right font-mono tabular-nums text-xs text-blue-700 dark:text-blue-400">
                    {formatNumber(tableTotals.stockKg, 1)}
                  </td>
                  <td className="px-2 py-2.5 text-right font-mono tabular-nums text-xs text-red-700 dark:text-red-400">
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
    </div>
  );
}

function PdYdSplitBar({ pdPct, ydPct, otherPct = 0, pdKg, ydKg, compact = false }) {
  return (
    <div className="space-y-1 min-w-[125px] max-w-[170px]">
      <div className="flex h-2 w-full overflow-hidden rounded-full bg-zinc-200 dark:bg-zinc-800">
        {pdPct > 0 && (
          <div
            className="h-full bg-teal-600 dark:bg-teal-400"
            style={{ width: `${Math.min(100, pdPct)}%` }}
          />
        )}
        {ydPct > 0 && (
          <div
            className="h-full bg-violet-600 dark:bg-violet-400"
            style={{ width: `${Math.min(100, ydPct)}%` }}
          />
        )}
        {otherPct > 0 && (
          <div
            className="h-full bg-amber-500"
            style={{ width: `${Math.min(100, otherPct)}%` }}
          />
        )}
      </div>
      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 font-mono text-[10px]">
        <span className={pdPct > 0 ? 'font-semibold text-teal-700 dark:text-teal-400' : 'text-zinc-400'}>
          PD {pdPct.toFixed(1)}%
          {compact && pdKg > 0 ? ` (${formatNumber(pdKg, 0)})` : ''}
        </span>
        <span className={ydPct > 0 ? 'font-semibold text-violet-700 dark:text-violet-400' : 'text-zinc-400'}>
          YD {ydPct.toFixed(1)}%
          {compact && ydKg > 0 ? ` (${formatNumber(ydKg, 0)})` : ''}
        </span>
        {otherPct > 0 && (
          <span className="font-semibold text-amber-600 dark:text-amber-400">
            Other {otherPct.toFixed(1)}%
          </span>
        )}
      </div>
    </div>
  );
}

function EnergyBar({ pct }) {
  const clamped = Math.min(100, Math.max(0, pct));
  return (
    <div className="flex items-center justify-end gap-2">
      <div className="h-2 w-14 overflow-hidden rounded-full bg-zinc-200 dark:bg-zinc-800">
        <div
          className="h-full rounded-full bg-emerald-600 dark:bg-emerald-400 transition-all duration-500"
          style={{ width: `${clamped}%` }}
        />
      </div>
      <span className="w-11 text-right font-mono tabular-nums text-xs font-semibold text-zinc-800 dark:text-zinc-200">
        {pct.toFixed(1)}%
      </span>
    </div>
  );
}

function BatchStatusPill({ status, t }) {
  if (status === 'COMPLETED') {
    return (
      <span className="inline-flex items-center gap-1 whitespace-nowrap rounded-full border border-emerald-600/20 bg-emerald-500/10 px-2 py-0 text-[10px] font-semibold text-emerald-700 dark:text-emerald-400">
        <CheckCircle2 className="h-2.5 w-2.5 shrink-0" />
        {t('carbon.statusCompleted')}
      </span>
    );
  }
  if (status === 'IN_PROGRESS') {
    return (
      <span className="inline-flex items-center gap-1 whitespace-nowrap rounded-full border border-yellow-600/25 bg-yellow-500/15 px-2 py-0 text-[10px] font-semibold text-yellow-800 dark:text-yellow-400">
        <Clock className="h-2.5 w-2.5 shrink-0" />
        {t('carbon.statusInProgress')}
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 whitespace-nowrap rounded-full border border-zinc-400/30 bg-zinc-500/10 px-2 py-0 text-[10px] font-semibold text-zinc-600 dark:text-zinc-400">
      <CircleDashed className="h-2.5 w-2.5 shrink-0" />
      {t('carbon.statusNotStarted')}
    </span>
  );
}
