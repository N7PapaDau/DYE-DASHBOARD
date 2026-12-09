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
  Droplets,
  ClipboardCheck,
  PackageCheck,
  Hourglass,
  Search,
  ArrowUpDown,
  Download,
  Calendar,
  Building2,
  RotateCw,
  ChevronRight,
  ChevronDown,
  ChevronUp,
  BarChart3,
  CheckCircle2,
  AlertTriangle,
  Clock,
  X,
} from 'lucide-react';
import { formatNumber } from '../utils/dataParser';
import { downloadCsv } from '../utils/exportExcel';

export default function DyedPendingSewingCarbon({
  rows,
  stockByOrderId,
  alertDays = 9,
  sdate,
  onChangeSdate,
  onLoadStartDate,
  onResetCurrentMonth,
  loading,
  t,
}) {
  // null = table closed by default; clicking any of the 4 cards or urgent pill opens ONLY its table below
  const [activeCard, setActiveCard] = useState(null); // null | 'product' | 'wait_fc' | 'wait_inb' | 'pending' | 'urgent'
  const [viewMode, setViewMode] = useState('buyer'); // 'buyer' | 'orders'
  const [chartMode, setChartMode] = useState('columns'); // 'columns' (default 3-col) | 'bottleneck' (horizontal stacked)
  const [urgentOnly, setUrgentOnly] = useState(false);
  const [sortBy, setSortBy] = useState('pending_desc'); // 'pending_desc' | 'wait_fc_desc' | 'wait_inb_desc' | 'product_desc'
  const [search, setSearch] = useState('');
  const [showChart, setShowChart] = useState(true);
  const [expanded, setExpanded] = useState({});

  function toggleCard(cardId) {
    setActiveCard((prev) => {
      if (prev === cardId) {
        setUrgentOnly(false);
        return null;
      }
      setUrgentOnly(cardId === 'urgent');
      if (cardId === 'product') setSortBy('product_desc');
      else if (cardId === 'wait_fc') setSortBy('wait_fc_desc');
      else if (cardId === 'wait_inb') setSortBy('wait_inb_desc');
      else setSortBy('pending_desc');
      return cardId;
    });
  }

  // Compute exact post-dyeing WIP metrics strictly from WgtProduct, WgtFinishCard, WgtInboundWHSW
  const { enrichedOrders, summary } = useMemo(() => {
    let totalProduct = 0;
    let totalFinishCard = 0;
    let totalInboundWHSW = 0;
    let pendingOrderCount = 0;
    let totalWaitFcKg = 0;
    let totalWaitInbKg = 0;
    let totalPendingKg = 0;
    let urgentPendingCount = 0;
    let urgentPendingKg = 0;

    const list = [];
    for (const r of rows) {
      totalProduct += r.wgtProduct;
      totalFinishCard += r.wgtFinishCard;
      totalInboundWHSW += r.wgtInboundWHSW;

      if (r.wgtProduct <= 0 && r.wgtFinishCard <= 0 && r.wgtInboundWHSW <= 0) continue;

      const waitFcKg = Math.max(0, r.wgtProduct - r.wgtFinishCard);
      const waitInbKg = Math.max(0, r.wgtFinishCard - r.wgtInboundWHSW);
      const pendingSewingKg = Math.max(0, r.wgtProduct - r.wgtInboundWHSW);
      const isPending = pendingSewingKg > 0.05 || waitFcKg > 0.05 || waitInbKg > 0.05;
      const isUrgentAlert = r.alertLevel === 'overdue' || r.alertLevel === 'urgent';
      const rowStockKg = stockByOrderId?.get(r.id) || 0;

      if (isPending) {
        pendingOrderCount++;
        totalWaitFcKg += waitFcKg;
        totalWaitInbKg += waitInbKg;
        totalPendingKg += pendingSewingKg;
        if (isUrgentAlert) {
          urgentPendingCount++;
          urgentPendingKg += pendingSewingKg;
        }
      }

      const pctDeliveredOfDyed =
        r.wgtProduct > 0 ? (r.wgtInboundWHSW / r.wgtProduct) * 100 : 0;

      list.push({
        ...r,
        rowStockKg,
        waitFcKg,
        waitInbKg,
        pendingSewingKg,
        isPending,
        isUrgentAlert,
        pctDeliveredOfDyed,
      });
    }

    const validDates = rows
      .map((r) => r.orderShippingDate?.ymd)
      .filter(Boolean)
      .sort();

    return {
      enrichedOrders: list,
      summary: {
        totalProduct,
        totalFinishCard,
        totalInboundWHSW,
        pctFcOfProduct: totalProduct > 0 ? (totalFinishCard / totalProduct) * 100 : 0,
        pctInbOfProduct: totalProduct > 0 ? (totalInboundWHSW / totalProduct) * 100 : 0,
        pctInbOfFc: totalFinishCard > 0 ? (totalInboundWHSW / totalFinishCard) * 100 : 0,
        pendingOrderCount,
        totalWaitFcKg,
        totalWaitInbKg,
        totalPendingKg,
        urgentPendingCount,
        urgentPendingKg,
        netDiff: Math.max(0, totalProduct - totalInboundWHSW),
        minDate: validDates[0] || sdate,
        maxDate: validDates[validDates.length - 1] || '-',
      },
    };
  }, [rows, stockByOrderId, sdate]);

  // Always compute chart buyers from pending orders so both chart modes stay consistent even when table is closed
  const pendingChartBuyers = useMemo(() => {
    const map = new Map();
    for (const r of enrichedOrders) {
      if (!r.isPending) continue;
      if (!map.has(r.customer)) {
        map.set(r.customer, {
          customer: r.customer,
          orders: 0,
          wgtProduct: 0,
          wgtFinishCard: 0,
          wgtInboundWHSW: 0,
          waitFcKg: 0,
          waitInbKg: 0,
          pendingSewingKg: 0,
        });
      }
      const b = map.get(r.customer);
      b.orders++;
      b.wgtProduct += r.wgtProduct;
      b.wgtFinishCard += r.wgtFinishCard;
      b.wgtInboundWHSW += r.wgtInboundWHSW;
      b.waitFcKg += r.waitFcKg;
      b.waitInbKg += r.waitInbKg;
      b.pendingSewingKg += r.pendingSewingKg;
    }
    return Array.from(map.values())
      .sort((a, b) => b.pendingSewingKg - a.pendingSewingKg)
      .slice(0, 10)
      .map((b) => ({
        name: b.customer.length > 17 ? `${b.customer.slice(0, 17)}…` : b.customer,
        fullName: b.customer,
        orders: b.orders,
        WgtProduct: Math.round(b.wgtProduct),
        WgtFinishCard: Math.round(b.wgtFinishCard),
        WgtInboundWHSW: Math.round(b.wgtInboundWHSW),
        waitFc: Math.round(b.waitFcKg),
        waitInb: Math.round(b.waitInbKg),
        pendingKg: Math.round(b.pendingSewingKg),
      }));
  }, [enrichedOrders]);

  // Apply filters strictly for the currently opened card
  const filteredOrders = useMemo(() => {
    if (!activeCard) return [];
    const q = search.trim().toLowerCase();
    return enrichedOrders.filter((r) => {
      if ((activeCard === 'pending' || activeCard === 'urgent') && !r.isPending) return false;
      if (activeCard === 'wait_fc' && r.waitFcKg <= 0.05) return false;
      if (activeCard === 'wait_inb' && r.waitInbKg <= 0.05) return false;
      if (activeCard === 'product' && r.wgtProduct <= 0) return false;
      if ((urgentOnly || activeCard === 'urgent') && !r.isUrgentAlert) return false;
      if (q) {
        const hay = `${r.customer} ${r.worksheetNo} ${r.poCode} ${r.productName}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [enrichedOrders, activeCard, urgentOnly, search]);

  // Group by Buyer
  const groupedBuyers = useMemo(() => {
    const map = new Map();
    for (const r of filteredOrders) {
      if (!map.has(r.customer)) {
        map.set(r.customer, {
          customer: r.customer,
          orders: [],
          urgentCount: 0,
          wgtProduct: 0,
          wgtFinishCard: 0,
          wgtInboundWHSW: 0,
          waitFcKg: 0,
          waitInbKg: 0,
          pendingSewingKg: 0,
        });
      }
      const b = map.get(r.customer);
      b.orders.push(r);
      if (r.isUrgentAlert) b.urgentCount++;
      b.wgtProduct += r.wgtProduct;
      b.wgtFinishCard += r.wgtFinishCard;
      b.wgtInboundWHSW += r.wgtInboundWHSW;
      b.waitFcKg += r.waitFcKg;
      b.waitInbKg += r.waitInbKg;
      b.pendingSewingKg += r.pendingSewingKg;
    }

    const list = Array.from(map.values()).map((b) => ({
      ...b,
      orders: [...b.orders].sort((a, z) => z.pendingSewingKg - a.pendingSewingKg),
      pctDeliveredOfDyed: b.wgtProduct > 0 ? (b.wgtInboundWHSW / b.wgtProduct) * 100 : 0,
    }));

    return list.sort((a, b) => {
      if (sortBy === 'wait_fc_desc') return b.waitFcKg - a.waitFcKg;
      if (sortBy === 'wait_inb_desc') return b.waitInbKg - a.waitInbKg;
      if (sortBy === 'product_desc') return b.wgtProduct - a.wgtProduct;
      return b.pendingSewingKg - a.pendingSewingKg;
    });
  }, [filteredOrders, sortBy]);

  const sortedFlatOrders = useMemo(() => {
    return [...filteredOrders].sort((a, b) => {
      if (sortBy === 'wait_fc_desc') return b.waitFcKg - a.waitFcKg;
      if (sortBy === 'wait_inb_desc') return b.waitInbKg - a.waitInbKg;
      if (sortBy === 'product_desc') return b.wgtProduct - a.wgtProduct;
      return b.pendingSewingKg - a.pendingSewingKg;
    });
  }, [filteredOrders, sortBy]);

  const tableTotals = useMemo(() => {
    let orders = 0;
    let wgtProduct = 0;
    let wgtFinishCard = 0;
    let wgtInboundWHSW = 0;
    let waitFcKg = 0;
    let waitInbKg = 0;
    let pendingSewingKg = 0;
    for (const r of filteredOrders) {
      orders++;
      wgtProduct += r.wgtProduct;
      wgtFinishCard += r.wgtFinishCard;
      wgtInboundWHSW += r.wgtInboundWHSW;
      waitFcKg += r.waitFcKg;
      waitInbKg += r.waitInbKg;
      pendingSewingKg += r.pendingSewingKg;
    }
    return {
      orders,
      wgtProduct,
      wgtFinishCard,
      wgtInboundWHSW,
      waitFcKg,
      waitInbKg,
      pendingSewingKg,
      pctDeliveredOfDyed: wgtProduct > 0 ? (wgtInboundWHSW / wgtProduct) * 100 : 0,
    };
  }, [filteredOrders]);

  const chartData = pendingChartBuyers;

  function toggleBuyer(name) {
    setExpanded((prev) => ({ ...prev, [name]: !prev[name] }));
  }

  function cycleSort() {
    const order = ['pending_desc', 'wait_fc_desc', 'wait_inb_desc', 'product_desc'];
    setSortBy(order[(order.indexOf(sortBy) + 1) % order.length]);
  }

  const sortLabels = {
    pending_desc: t('carbon.sortPendingDesc'),
    wait_fc_desc: t('carbon.sortWaitFcDesc'),
    wait_inb_desc: t('carbon.sortWaitInbDesc'),
    product_desc: t('carbon.sortProductDesc'),
  };

  function handleExportCsv() {
    if (viewMode === 'buyer') {
      const headers = [
        t('buyerName'),
        t('orders'),
        'WgtProduct (kg)',
        'WgtFinishCard (kg)',
        `${t('carbon.waitFinishCardLabel')} (kg)`,
        `${t('carbon.cardInboundLabel')} (kg)`,
        `${t('carbon.waitSewingInboundLabel')} (kg)`,
        `${t('carbon.cardPendingSewingLabel')} (kg)`,
        t('carbon.pctDeliveredOfDyed'),
      ];
      const data = groupedBuyers.map((b) => [
        b.customer,
        b.orders.length,
        b.wgtProduct.toFixed(2),
        b.wgtFinishCard.toFixed(2),
        b.waitFcKg.toFixed(2),
        b.wgtInboundWHSW.toFixed(2),
        b.waitInbKg.toFixed(2),
        b.pendingSewingKg.toFixed(2),
        `${b.pctDeliveredOfDyed.toFixed(1)}%`,
      ]);
      downloadCsv(`dyed-pending-sewing-by-buyer-${sdate}.csv`, headers, data);
    } else {
      const headers = [
        t('worksheetNo'),
        t('poCode'),
        t('buyerName'),
        t('productName'),
        t('shippingDate'),
        t('carbon.alertStatusCol'),
        `${t('carbon.fabricStockShort')} (kg)`,
        'WgtProduct (kg)',
        'WgtFinishCard (kg)',
        `${t('carbon.waitFinishCardLabel')} (kg)`,
        `${t('carbon.cardInboundLabel')} (kg)`,
        `${t('carbon.waitSewingInboundLabel')} (kg)`,
        `${t('carbon.cardPendingSewingLabel')} (kg)`,
        t('carbon.pctDeliveredOfDyed'),
      ];
      const data = sortedFlatOrders.map((r) => [
        r.worksheetNo,
        r.poCode,
        r.customer,
        r.productName,
        r.orderShippingDate.ymd || '',
        r.alertLevel === 'overdue'
          ? t('overdueLabel')
          : r.alertLevel === 'urgent'
          ? `≤${alertDays}d`
          : '',
        (r.rowStockKg || 0).toFixed(2),
        r.wgtProduct.toFixed(2),
        r.wgtFinishCard.toFixed(2),
        r.waitFcKg.toFixed(2),
        r.wgtInboundWHSW.toFixed(2),
        r.waitInbKg.toFixed(2),
        r.pendingSewingKg.toFixed(2),
        `${r.pctDeliveredOfDyed.toFixed(1)}%`,
      ]);
      downloadCsv(`dyed-pending-sewing-orders-${sdate}.csv`, headers, data);
    }
  }

  return (
    <div className="space-y-6">
      {/* Page Title & Shared Start Date Control */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-2xl font-semibold tracking-tight text-zinc-950 dark:text-zinc-50">
              {t('carbon.pendingSewingHeading')}
            </h1>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-zinc-200 bg-zinc-50 px-2.5 py-0.5 font-mono text-xs text-zinc-600 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-400">
              <Calendar className="h-3 w-3" />
              {summary.minDate} → {summary.maxDate}
            </span>
            {summary.urgentPendingCount > 0 && (
              <button
                type="button"
                onClick={() => toggleCard('urgent')}
                className="inline-flex items-center gap-1.5 rounded-full border border-red-600/20 bg-red-500/10 px-2.5 py-0.5 font-mono text-xs font-semibold text-red-700 hover:bg-red-500/20 dark:text-red-400 cursor-pointer transition"
              >
                <AlertTriangle className="h-3 w-3" />
                {t('carbon.pendingUrgentPill', { days: alertDays })}: {summary.urgentPendingCount} ({formatNumber(summary.urgentPendingKg, 0)} kg)
                {activeCard === 'urgent' ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
              </button>
            )}
          </div>
          <p className="text-xs text-zinc-500 dark:text-zinc-400">
            {t('carbon.pendingSewingDesc')}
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
            className="rounded-lg border border-zinc-200 bg-white px-3 py-2 text-xs font-medium text-zinc-700 hover:bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300 shadow-xs cursor-pointer"
          >
            {t('carbon.thisMonthBtn')}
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

      {/* 4 Uniform Clickable Carbon Summary Cards (Click any card -> opens ONLY its table below) */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {/* 1. WgtProduct */}
        <button
          type="button"
          onClick={() => toggleCard('product')}
          className={`group flex flex-col justify-between rounded-xl border p-4 text-left transition cursor-pointer ${
            activeCard === 'product'
              ? 'border-zinc-400 bg-zinc-50/90 shadow-xs dark:border-zinc-500 dark:bg-zinc-900/90'
              : 'border-zinc-200 bg-white hover:border-zinc-400 dark:border-zinc-800 dark:bg-[#18181b] dark:hover:border-zinc-600'
          }`}
        >
          <div>
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
                {t('carbon.cardProductLabel')}
              </span>
              <Droplets className="h-4 w-4 text-blue-600 dark:text-blue-400" />
            </div>
            <div className="mt-2.5 font-mono text-2xl font-semibold tracking-tight tabular-nums text-blue-700 dark:text-blue-400">
              {formatNumber(summary.totalProduct, 1)} kg
            </div>
            <p className="mt-2 text-xs text-zinc-500 dark:text-zinc-400">
              100.0% · {formatNumber(enrichedOrders.length)} {t('orders')}
            </p>
          </div>
          <div className="mt-3.5 flex items-center justify-between border-t border-zinc-100 pt-2.5 text-[11px] dark:border-zinc-800">
            <span className="rounded border border-zinc-200/80 bg-zinc-50 px-1.5 py-0.5 font-mono text-[10px] text-zinc-500 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-400">
              WgtProduct
            </span>
            <span className="inline-flex items-center gap-1 font-medium text-zinc-700 group-hover:text-zinc-950 dark:text-zinc-300 dark:group-hover:text-white">
              {activeCard === 'product' ? t('viewingNow') : t('viewDetailTable')}
              {activeCard === 'product' ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
            </span>
          </div>
        </button>

        {/* 2. WgtFinishCard */}
        <button
          type="button"
          onClick={() => toggleCard('wait_fc')}
          className={`group flex flex-col justify-between rounded-xl border p-4 text-left transition cursor-pointer ${
            activeCard === 'wait_fc'
              ? 'border-zinc-400 bg-zinc-50/90 shadow-xs dark:border-zinc-500 dark:bg-zinc-900/90'
              : 'border-zinc-200 bg-white hover:border-zinc-400 dark:border-zinc-800 dark:bg-[#18181b] dark:hover:border-zinc-600'
          }`}
        >
          <div>
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
                {t('carbon.cardFinishCardLabel')}
              </span>
              <ClipboardCheck className="h-4 w-4 text-orange-600 dark:text-orange-400" />
            </div>
            <div className="mt-2.5 flex items-baseline gap-2">
              <span className="font-mono text-2xl font-semibold tracking-tight tabular-nums text-orange-600 dark:text-orange-400">
                {formatNumber(summary.totalFinishCard, 1)} kg
              </span>
            </div>
            <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-zinc-200 dark:bg-zinc-800">
              <div
                className="h-full rounded-full bg-orange-500 dark:bg-orange-400"
                style={{ width: `${Math.min(100, summary.pctFcOfProduct)}%` }}
              />
            </div>
            <p className="mt-1.5 text-[11px] text-zinc-500 dark:text-zinc-400">
              <strong className="font-mono text-zinc-800 dark:text-zinc-200">{summary.pctFcOfProduct.toFixed(1)}%</strong> · {t('carbon.waitFinishCardLabel')}:{' '}
              <strong className="font-mono text-orange-700 dark:text-orange-400">
                {formatNumber(summary.totalWaitFcKg, 1)} kg
              </strong>
            </p>
          </div>
          <div className="mt-3.5 flex items-center justify-between border-t border-zinc-100 pt-2.5 text-[11px] dark:border-zinc-800">
            <span className="rounded border border-zinc-200/80 bg-zinc-50 px-1.5 py-0.5 font-mono text-[10px] text-zinc-500 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-400">
              WgtFinishCard
            </span>
            <span className="inline-flex items-center gap-1 font-medium text-zinc-700 group-hover:text-zinc-950 dark:text-zinc-300 dark:group-hover:text-white">
              {activeCard === 'wait_fc' ? t('viewingNow') : t('viewDetailTable')}
              {activeCard === 'wait_fc' ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
            </span>
          </div>
        </button>

        {/* 3. Hàng giao may (WgtInboundWHSW) */}
        <button
          type="button"
          onClick={() => toggleCard('wait_inb')}
          className={`group flex flex-col justify-between rounded-xl border p-4 text-left transition cursor-pointer ${
            activeCard === 'wait_inb'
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
                style={{ width: `${Math.min(100, summary.pctInbOfProduct)}%` }}
              />
            </div>
            <p className="mt-1.5 text-[11px] text-zinc-500 dark:text-zinc-400">
              <strong className="font-mono text-zinc-800 dark:text-zinc-200">{summary.pctInbOfProduct.toFixed(1)}%</strong> · {t('carbon.waitSewingInboundLabel')}:{' '}
              <strong className="font-mono text-violet-700 dark:text-violet-400">
                {formatNumber(summary.totalWaitInbKg, 1)} kg
              </strong>
            </p>
          </div>
          <div className="mt-3.5 flex items-center justify-between border-t border-zinc-100 pt-2.5 text-[11px] dark:border-zinc-800">
            <span className="rounded border border-zinc-200/80 bg-zinc-50 px-1.5 py-0.5 font-mono text-[10px] text-zinc-500 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-400">
              WgtInboundWHSW
            </span>
            <span className="inline-flex items-center gap-1 font-medium text-zinc-700 group-hover:text-zinc-950 dark:text-zinc-300 dark:group-hover:text-white">
              {activeCard === 'wait_inb' ? t('viewingNow') : t('viewDetailTable')}
              {activeCard === 'wait_inb' ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
            </span>
          </div>
        </button>

        {/* 4. Total Dyed Pending Sewing */}
        <button
          type="button"
          onClick={() => toggleCard('pending')}
          className={`group flex flex-col justify-between rounded-xl border p-4 text-left transition cursor-pointer ${
            activeCard === 'pending'
              ? 'border-zinc-400 bg-zinc-50/90 shadow-xs dark:border-zinc-500 dark:bg-zinc-900/90'
              : 'border-zinc-200 bg-white hover:border-zinc-400 dark:border-zinc-800 dark:bg-[#18181b] dark:hover:border-zinc-600'
          }`}
        >
          <div>
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
                {t('carbon.cardPendingSewingLabel')}
              </span>
              <Hourglass className="h-4 w-4 text-amber-600 dark:text-amber-400" />
            </div>
            <div className="mt-2.5 flex items-baseline gap-2">
              <span className="font-mono text-2xl font-semibold tracking-tight tabular-nums text-amber-700 dark:text-amber-400">
                {formatNumber(summary.totalPendingKg, 1)} kg
              </span>
            </div>
            <p className="mt-2 text-xs text-zinc-500 dark:text-zinc-400">
              <strong className="font-mono text-zinc-900 dark:text-zinc-100">{formatNumber(summary.pendingOrderCount)}</strong> {t('orders')}
              {summary.urgentPendingCount > 0 && (
                <>
                  {' · '}
                  <strong className="font-mono text-red-700 dark:text-red-400">
                    {summary.urgentPendingCount} ≤{alertDays}d
                  </strong>
                </>
              )}
            </p>
          </div>
          <div className="mt-3.5 flex items-center justify-between border-t border-zinc-100 pt-2.5 text-[11px] dark:border-zinc-800">
            <span className="rounded border border-zinc-200/80 bg-zinc-50 px-1.5 py-0.5 font-mono text-[10px] text-zinc-500 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-400">
              WgtProduct − Giao may
            </span>
            <span className="inline-flex items-center gap-1 font-medium text-zinc-700 group-hover:text-zinc-950 dark:text-zinc-300 dark:group-hover:text-white">
              {activeCard === 'pending' ? t('viewingNow') : t('viewDetailTable')}
              {activeCard === 'pending' ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
            </span>
          </div>
        </button>
      </div>

      {/* Collapsible Top-Buyers Chart (Default: 3-Column Comparison | Toggle: Bottleneck Horizontal Stacked) */}
      {showChart && chartData.length > 0 && (
        <div className="rounded-xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-[#18181b]">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                {chartMode === 'columns'
                  ? t('carbon.pendingChartTitle')
                  : t('carbon.pendingBottleneckChartTitle')}
              </h3>
              <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                {chartMode === 'columns'
                  ? 'WgtProduct · WgtFinishCard · WgtInboundWHSW'
                  : t('carbon.overviewPendingSub')}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <div className="flex rounded-lg border border-zinc-200 bg-zinc-50 p-0.5 text-[11px] font-medium dark:border-zinc-800 dark:bg-zinc-900">
                <button
                  type="button"
                  onClick={() => setChartMode('columns')}
                  className={`rounded-md px-2.5 py-1 transition cursor-pointer ${
                    chartMode === 'columns'
                      ? 'bg-white text-zinc-950 shadow-xs dark:bg-zinc-800 dark:text-white'
                      : 'text-zinc-500 hover:text-zinc-900 dark:text-zinc-400'
                  }`}
                >
                  {t('carbon.pendingChartMode3Col')}
                </button>
                <button
                  type="button"
                  onClick={() => setChartMode('bottleneck')}
                  className={`rounded-md px-2.5 py-1 transition cursor-pointer ${
                    chartMode === 'bottleneck'
                      ? 'bg-white text-zinc-950 shadow-xs dark:bg-zinc-800 dark:text-white'
                      : 'text-zinc-500 hover:text-zinc-900 dark:text-zinc-400'
                  }`}
                >
                  {t('carbon.pendingChartModeBottleneck')}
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
            {chartMode === 'columns' ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData} margin={{ top: 8, right: 16, left: 4, bottom: 12 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e4e4e7" vertical={false} />
                  <XAxis
                    dataKey="name"
                    tick={{ fontSize: 10, fill: '#71717a' }}
                    interval={0}
                    angle={-25}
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
                      return p ? `${p.fullName} · ${t('carbon.cardPendingSewingLabel')}: ${formatNumber(p.pendingKg, 0)} kg` : '';
                    }}
                    contentStyle={{ borderRadius: 10, borderColor: '#e4e4e7', fontSize: 11 }}
                  />
                  <Legend verticalAlign="top" align="right" height={32} wrapperStyle={{ fontSize: 11, paddingBottom: 8 }} />
                  <Bar dataKey="WgtProduct" name="WgtProduct" fill="#2563eb" radius={[3, 3, 0, 0]} isAnimationActive={false} />
                  <Bar dataKey="WgtFinishCard" name="WgtFinishCard" fill="#ea580c" radius={[3, 3, 0, 0]} isAnimationActive={false} />
                  <Bar dataKey="WgtInboundWHSW" name={t('carbon.cardInboundLabel')} fill="#059669" radius={[3, 3, 0, 0]} isAnimationActive={false} />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={chartData}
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
                    width={132}
                    tick={{ fontSize: 10, fill: '#52525b' }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    formatter={(v, name) => [`${formatNumber(v, 0)} kg`, name]}
                    labelFormatter={(_, payload) => {
                      const p = payload?.[0]?.payload;
                      return p ? `${p.fullName} (${p.orders} ${t('orders')}) · ${formatNumber(p.pendingKg, 0)} kg` : '';
                    }}
                    contentStyle={{ borderRadius: 10, borderColor: '#e4e4e7', fontSize: 11 }}
                  />
                  <Legend verticalAlign="top" align="right" height={30} wrapperStyle={{ fontSize: 11, paddingBottom: 4 }} />
                  <Bar
                    dataKey="waitFc"
                    name={t('carbon.waitFinishCardLabel')}
                    stackId="wip"
                    fill="#ea580c"
                    barSize={16}
                    isAnimationActive={false}
                  />
                  <Bar
                    dataKey="waitInb"
                    name={t('carbon.waitSewingInboundLabel')}
                    stackId="wip"
                    fill="#7c3aed"
                    radius={[0, 4, 4, 0]}
                    barSize={16}
                    isAnimationActive={false}
                  />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>
      )}

      {/* Detail Table Container — Closed by default, opens ONLY when one of the 4 cards or urgent badge is clicked */}
      {!activeCard ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-dashed border-zinc-200 bg-zinc-50/60 px-6 py-8 dark:border-zinc-800 dark:bg-zinc-900/30">
          <p className="text-xs text-zinc-500 dark:text-zinc-400">
            {t('clickCardHint')}
          </p>
          {!showChart && chartData.length > 0 && (
            <button
              type="button"
              onClick={() => setShowChart(true)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300 cursor-pointer"
            >
              <BarChart3 className="h-3.5 w-3.5" />
              <span>{t('carbon.toggleChartLabel')}</span>
            </button>
          )}
        </div>
      ) : (
      <div className="rounded-xl border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-[#141416] overflow-hidden">
        {/* Carbon Toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-zinc-200 px-4 py-3 dark:border-zinc-800">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 mr-1">
              {activeCard === 'product'
                ? t('carbon.cardProductLabel')
                : activeCard === 'wait_fc'
                ? t('carbon.waitFinishCardLabel')
                : activeCard === 'wait_inb'
                ? t('carbon.waitSewingInboundLabel')
                : activeCard === 'urgent'
                ? t('carbon.pendingUrgentPill', { days: alertDays })
                : t('carbon.cardPendingSewingLabel')}
            </span>

            {/* View Mode */}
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

            {/* Urgent-only toggle */}
            <button
              type="button"
              onClick={() => setUrgentOnly((v) => !v)}
              className={`inline-flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-medium transition cursor-pointer ${
                urgentOnly
                  ? 'border-red-600/30 bg-red-500/15 text-red-700 dark:text-red-300'
                  : 'border-zinc-200 bg-white text-zinc-600 hover:bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300'
              }`}
            >
              <AlertTriangle className="h-3.5 w-3.5" />
              <span>≤{alertDays}d / {t('overdueCountCol')}</span>
            </button>

            {/* Search */}
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={t('searchPlaceholder')}
                className="h-8 w-44 rounded-lg border border-zinc-200 bg-white pl-8 pr-2.5 text-xs text-zinc-900 placeholder-zinc-400 focus:border-zinc-400 focus:outline-none dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-100"
              />
            </div>
          </div>

          <div className="flex items-center gap-1.5">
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
              onClick={() => {
                setActiveCard(null);
                setUrgentOnly(false);
              }}
              title={t('closePanel')}
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-zinc-200 bg-white text-zinc-500 hover:bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-400 cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        {/* Table Content */}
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
                  <th className="px-2 py-2.5 text-right font-medium whitespace-nowrap"># {t('orders')}</th>
                  <th className="px-2 py-2.5 text-right font-medium whitespace-nowrap">WgtProduct</th>
                  <th className="px-2 py-2.5 text-right font-medium whitespace-nowrap">FinishCard</th>
                  <th className="px-2 py-2.5 text-right font-medium whitespace-nowrap">{t('carbon.waitFinishCardLabel')}</th>
                  <th className="px-2 py-2.5 text-right font-medium whitespace-nowrap">{t('carbon.cardInboundLabel')}</th>
                  <th className="px-2 py-2.5 text-right font-medium whitespace-nowrap">{t('carbon.waitSewingInboundLabel')}</th>
                  <th className="px-2 py-2.5 text-right font-medium whitespace-nowrap">{t('carbon.cardPendingSewingLabel')}</th>
                  <th className="py-2.5 pl-2 pr-4 text-right font-medium whitespace-nowrap">{t('carbon.pctDeliveredOfDyed')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800/70">
                {groupedBuyers.map((b) => {
                  const isOpen = Boolean(expanded[b.customer]);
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
                        <td className="py-3 pl-4 pr-2 max-w-[240px]">
                          <div className="flex items-center gap-2">
                            <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded border border-zinc-200 bg-white text-zinc-500 dark:border-zinc-700 dark:bg-zinc-900">
                              {isOpen ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
                            </span>
                            <div className="min-w-0">
                              <div className="truncate font-semibold text-zinc-900 dark:text-zinc-100" title={b.customer}>
                                {b.customer}
                              </div>
                              {b.urgentCount > 0 && (
                                <span className="inline-flex items-center gap-1 rounded border border-red-600/20 bg-red-500/10 px-1.5 py-0 font-mono text-[10px] font-semibold text-red-700 dark:text-red-400">
                                  <AlertTriangle className="h-2.5 w-2.5" />
                                  {b.urgentCount} ≤{alertDays}d
                                </span>
                              )}
                            </div>
                          </div>
                        </td>
                        <td className="px-2 py-3 text-right font-mono tabular-nums text-xs text-zinc-600 dark:text-zinc-400">
                          {formatNumber(b.orders.length)}
                        </td>
                        <td className="px-2 py-3 text-right font-mono tabular-nums text-xs font-medium text-blue-700 dark:text-blue-400 whitespace-nowrap">
                          {formatNumber(b.wgtProduct, 1)}
                        </td>
                        <td className="px-2 py-3 text-right font-mono tabular-nums text-xs font-medium text-orange-600 dark:text-orange-400 whitespace-nowrap">
                          {formatNumber(b.wgtFinishCard, 1)}
                        </td>
                        <td className="px-2 py-3 text-right font-mono tabular-nums text-xs whitespace-nowrap">
                          {b.waitFcKg > 0.05 ? (
                            <span className="rounded bg-amber-500/15 px-1.5 py-0.5 font-semibold text-amber-800 dark:text-amber-400">
                              {formatNumber(b.waitFcKg, 1)}
                            </span>
                          ) : (
                            <span className="text-zinc-400">0.0</span>
                          )}
                        </td>
                        <td className="px-2 py-3 text-right font-mono tabular-nums text-xs font-medium text-emerald-700 dark:text-emerald-400 whitespace-nowrap">
                          {formatNumber(b.wgtInboundWHSW, 1)}
                        </td>
                        <td className="px-2 py-3 text-right font-mono tabular-nums text-xs whitespace-nowrap">
                          {b.waitInbKg > 0.05 ? (
                            <span className="rounded bg-violet-500/15 px-1.5 py-0.5 font-semibold text-violet-700 dark:text-violet-400">
                              {formatNumber(b.waitInbKg, 1)}
                            </span>
                          ) : (
                            <span className="text-zinc-400">0.0</span>
                          )}
                        </td>
                        <td className="px-2 py-3 text-right font-mono tabular-nums text-xs font-bold text-red-700 dark:text-red-400 whitespace-nowrap">
                          {formatNumber(b.pendingSewingKg, 1)}
                        </td>
                        <td className="py-3 pl-2 pr-4 text-right whitespace-nowrap">
                          <EnergyBar pct={b.pctDeliveredOfDyed} />
                        </td>
                      </tr>

                      {/* Expanded Individual Pending Orders under this Buyer */}
                      {isOpen &&
                        b.orders.map((r) => (
                          <tr key={r.id} className="bg-zinc-50/70 dark:bg-zinc-900/40 text-xs">
                            <td className="py-2 pl-10 pr-2 max-w-[240px]">
                              <div className="flex items-center gap-1.5">
                                <span className="font-mono font-semibold text-zinc-900 dark:text-zinc-100">
                                  {r.worksheetNo}
                                </span>
                                {r.isUrgentAlert && (
                                  <UrgentMiniBadge daysToShip={r.daysToShip} alertLevel={r.alertLevel} t={t} />
                                )}
                              </div>
                              <div className="truncate text-[11px] text-zinc-500" title={r.productName}>
                                {r.productName}
                              </div>
                            </td>
                            <td className="px-2 py-2 text-right font-mono text-[11px] text-zinc-500 whitespace-nowrap">
                              <div>{r.orderShippingDate.ymd || '-'}</div>
                              {r.rowStockKg > 0.5 && (
                                <div className="text-[10px] text-blue-600 dark:text-blue-400">
                                  {t('carbon.fabricStockShort')}: {formatNumber(r.rowStockKg, 0)}
                                </div>
                              )}
                            </td>
                            <td className="px-2 py-2 text-right font-mono tabular-nums text-blue-700 dark:text-blue-400">
                              {formatNumber(r.wgtProduct, 1)}
                            </td>
                            <td className="px-2 py-2 text-right font-mono tabular-nums text-orange-600 dark:text-orange-400">
                              {formatNumber(r.wgtFinishCard, 1)}
                            </td>
                            <td className="px-2 py-2 text-right font-mono tabular-nums text-amber-800 dark:text-amber-400">
                              {formatNumber(r.waitFcKg, 1)}
                            </td>
                            <td className="px-2 py-2 text-right font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
                              {formatNumber(r.wgtInboundWHSW, 1)}
                            </td>
                            <td className="px-2 py-2 text-right font-mono tabular-nums text-violet-700 dark:text-violet-400">
                              {formatNumber(r.waitInbKg, 1)}
                            </td>
                            <td className="px-2 py-2 text-right font-mono tabular-nums font-semibold text-red-700 dark:text-red-400">
                              {formatNumber(r.pendingSewingKg, 1)}
                            </td>
                            <td className="py-2 pl-2 pr-4 text-right whitespace-nowrap">
                              <EnergyBar pct={r.pctDeliveredOfDyed} />
                            </td>
                          </tr>
                        ))}
                    </React.Fragment>
                  );
                })}
                {groupedBuyers.length === 0 && (
                  <tr>
                    <td colSpan={9} className="py-12 text-center text-xs text-emerald-700 dark:text-emerald-400 font-medium">
                      <span className="inline-flex items-center gap-2">
                        <CheckCircle2 className="h-4 w-4" />
                        {t('noData')}
                      </span>
                    </td>
                  </tr>
                )}
              </tbody>
              {groupedBuyers.length > 0 && (
                <tfoot>
                  <tr className="border-t border-zinc-200 bg-zinc-50 font-semibold text-zinc-900 dark:border-zinc-800 dark:bg-zinc-900/80 dark:text-zinc-100">
                    <td className="py-2.5 pl-4 pr-2 text-xs uppercase">
                      {t('carbon.totalRowLabel')} ({groupedBuyers.length} {t('carbon.buyersUnit')})
                    </td>
                    <td className="px-2 py-2.5 text-right font-mono tabular-nums text-xs">
                      {formatNumber(tableTotals.orders)}
                    </td>
                    <td className="px-2 py-2.5 text-right font-mono tabular-nums text-xs text-blue-700 dark:text-blue-400">
                      {formatNumber(tableTotals.wgtProduct, 1)}
                    </td>
                    <td className="px-2 py-2.5 text-right font-mono tabular-nums text-xs text-orange-600 dark:text-orange-400">
                      {formatNumber(tableTotals.wgtFinishCard, 1)}
                    </td>
                    <td className="px-2 py-2.5 text-right font-mono tabular-nums text-xs text-amber-800 dark:text-amber-400">
                      {formatNumber(tableTotals.waitFcKg, 1)}
                    </td>
                    <td className="px-2 py-2.5 text-right font-mono tabular-nums text-xs text-emerald-700 dark:text-emerald-400">
                      {formatNumber(tableTotals.wgtInboundWHSW, 1)}
                    </td>
                    <td className="px-2 py-2.5 text-right font-mono tabular-nums text-xs text-violet-700 dark:text-violet-400">
                      {formatNumber(tableTotals.waitInbKg, 1)}
                    </td>
                    <td className="px-2 py-2.5 text-right font-mono tabular-nums text-xs text-red-700 dark:text-red-400">
                      {formatNumber(tableTotals.pendingSewingKg, 1)}
                    </td>
                    <td className="py-2.5 pl-2 pr-4 text-right whitespace-nowrap">
                      <EnergyBar pct={tableTotals.pctDeliveredOfDyed} />
                    </td>
                  </tr>
                </tfoot>
              )}
            </table>
          </div>
        ) : (
          <div className="overflow-x-auto max-h-[540px]">
            <table className="w-full text-left text-[13px]">
              <thead className="sticky top-0 bg-white dark:bg-[#141416] z-10">
                <tr className="border-b border-zinc-200 text-xs font-medium text-zinc-500 dark:border-zinc-800 dark:text-zinc-400">
                  <th className="py-2.5 pl-4 pr-2 font-medium whitespace-nowrap">{t('worksheetNo')}</th>
                  <th className="px-2 py-2.5 font-medium">{t('buyerName')}</th>
                  <th className="px-2 py-2.5 font-medium whitespace-nowrap">{t('shippingDate')}</th>
                  <th className="px-2 py-2.5 text-right font-medium whitespace-nowrap">WgtProduct</th>
                  <th className="px-2 py-2.5 text-right font-medium whitespace-nowrap">FinishCard</th>
                  <th className="px-2 py-2.5 text-right font-medium whitespace-nowrap">{t('carbon.waitFinishCardLabel')}</th>
                  <th className="px-2 py-2.5 text-right font-medium whitespace-nowrap">{t('carbon.cardInboundLabel')}</th>
                  <th className="px-2 py-2.5 text-right font-medium whitespace-nowrap">{t('carbon.waitSewingInboundLabel')}</th>
                  <th className="px-2 py-2.5 text-right font-medium whitespace-nowrap">{t('carbon.cardPendingSewingLabel')}</th>
                  <th className="py-2.5 pl-2 pr-4 text-right font-medium whitespace-nowrap">{t('carbon.pctDeliveredOfDyed')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800/70 text-xs">
                {sortedFlatOrders.slice(0, 300).map((r) => (
                  <tr key={r.id} className="hover:bg-zinc-50/80 dark:hover:bg-zinc-900/50">
                    <td className="py-2.5 pl-4 pr-2 font-mono whitespace-nowrap">
                      <div className="flex items-center gap-1.5">
                        <span className="font-semibold text-zinc-900 dark:text-zinc-100">{r.worksheetNo}</span>
                        {r.isUrgentAlert && (
                          <UrgentMiniBadge daysToShip={r.daysToShip} alertLevel={r.alertLevel} t={t} />
                        )}
                      </div>
                      <div className="text-[10px] text-zinc-400">{r.productType} · {r.poCode}</div>
                    </td>
                    <td className="px-2 py-2.5 max-w-[200px]">
                      <div className="truncate font-medium text-zinc-900 dark:text-zinc-100" title={r.customer}>
                        {r.customer}
                      </div>
                      <div className="truncate text-[11px] text-zinc-400" title={r.productName}>
                        {r.productName}
                      </div>
                    </td>
                    <td className="px-2 py-2.5 font-mono text-zinc-600 dark:text-zinc-400 whitespace-nowrap">
                      <div>{r.orderShippingDate.ymd || '-'}</div>
                      {r.rowStockKg > 0.5 && (
                        <div className="text-[10px] text-blue-600 dark:text-blue-400">
                          {t('carbon.fabricStockShort')}: {formatNumber(r.rowStockKg, 0)} kg
                        </div>
                      )}
                    </td>
                    <td className="px-2 py-2.5 text-right font-mono tabular-nums text-blue-700 dark:text-blue-400">
                      {formatNumber(r.wgtProduct, 1)}
                    </td>
                    <td className="px-2 py-2.5 text-right font-mono tabular-nums text-orange-600 dark:text-orange-400">
                      {formatNumber(r.wgtFinishCard, 1)}
                    </td>
                    <td className="px-2 py-2.5 text-right font-mono tabular-nums text-amber-800 dark:text-amber-400">
                      {formatNumber(r.waitFcKg, 1)}
                    </td>
                    <td className="px-2 py-2.5 text-right font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
                      {formatNumber(r.wgtInboundWHSW, 1)}
                    </td>
                    <td className="px-2 py-2.5 text-right font-mono tabular-nums text-violet-700 dark:text-violet-400">
                      {formatNumber(r.waitInbKg, 1)}
                    </td>
                    <td className="px-2 py-2.5 text-right font-mono tabular-nums font-bold text-red-700 dark:text-red-400">
                      {formatNumber(r.pendingSewingKg, 1)}
                    </td>
                    <td className="py-2.5 pl-2 pr-4 text-right whitespace-nowrap">
                      <EnergyBar pct={r.pctDeliveredOfDyed} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
      )}
    </div>
  );
}

function UrgentMiniBadge({ daysToShip, alertLevel, t }) {
  const isOverdue = alertLevel === 'overdue';
  const label =
    daysToShip < 0
      ? t('daysOverdue', { n: Math.abs(daysToShip) })
      : daysToShip === 0
      ? t('dueToday')
      : t('daysRemaining', { n: daysToShip });
  return (
    <span
      className={`inline-flex items-center gap-0.5 rounded-full border px-1.5 py-0 font-mono text-[9px] font-bold whitespace-nowrap ${
        isOverdue
          ? 'border-red-600/25 bg-red-500/15 text-red-700 dark:text-red-400'
          : 'border-amber-600/25 bg-amber-500/15 text-amber-800 dark:text-amber-400'
      }`}
    >
      {isOverdue ? <AlertTriangle className="h-2.5 w-2.5" /> : <Clock className="h-2.5 w-2.5" />}
      {label}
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
