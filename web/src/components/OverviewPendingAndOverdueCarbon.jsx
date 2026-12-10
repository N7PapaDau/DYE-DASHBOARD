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
import { Hourglass, AlertTriangle, PackageX, ArrowRight } from 'lucide-react';
import { formatNumber, getOrderFabricMetrics } from '../utils/dataParser';

export default function OverviewPendingAndOverdueCarbon({
  rows,
  stockByOrderId,
  alertDays = 9,
  onNavigateSection,
  t,
}) {
  const [overdueView, setOverdueView] = useState('buyer'); // 'buyer' | 'category'

  // 1. Dyed — Pending Sewing WIP analytics (WgtProduct vs WgtFinishCard vs WgtInboundWHSW)
  const pendingStats = useMemo(() => {
    let totalProduct = 0;
    let totalInbound = 0;
    let totalWaitFc = 0;
    let totalWaitInb = 0;
    let totalPending = 0;
    let pendingOrders = 0;

    const buyerMap = new Map();

    for (const r of rows) {
      totalProduct += r.wgtProduct;
      totalInbound += r.wgtInboundWHSW;

      const waitFc = Math.max(0, r.wgtProduct - r.wgtFinishCard);
      const waitInb = Math.max(0, r.wgtFinishCard - r.wgtInboundWHSW);
      const pending = Math.max(0, r.wgtProduct - r.wgtInboundWHSW);

      if (pending > 0.5 || waitFc > 0.5 || waitInb > 0.5) {
        pendingOrders++;
        totalWaitFc += waitFc;
        totalWaitInb += waitInb;
        totalPending += pending;

        if (!buyerMap.has(r.customer)) {
          buyerMap.set(r.customer, {
            fullName: r.customer,
            waitFc: 0,
            waitInb: 0,
            pending: 0,
            orders: 0,
          });
        }
        const b = buyerMap.get(r.customer);
        b.waitFc += waitFc;
        b.waitInb += waitInb;
        b.pending += pending;
        b.orders++;
      }
    }

    const topBuyers = Array.from(buyerMap.values())
      .sort((a, b) => b.pending - a.pending)
      .slice(0, 6)
      .map((b) => ({
        name: b.fullName.length > 18 ? `${b.fullName.slice(0, 18)}…` : b.fullName,
        fullName: b.fullName,
        waitFc: Math.round(b.waitFc),
        waitInb: Math.round(b.waitInb),
        pending: Math.round(b.pending),
        orders: b.orders,
      }));

    return {
      totalProduct,
      totalInbound,
      totalWaitFc,
      totalWaitInb,
      totalPending,
      pendingOrders,
      pctDelivered: totalProduct > 0 ? (totalInbound / totalProduct) * 100 : 0,
      topBuyers,
    };
  }, [rows]);

  // 2. Overdue & Urgent (-alertDays before OrderShippingDate) + Waiting-Fabric Shortage analytics
  const overdueStats = useMemo(() => {
    let totalAlerts = 0;
    let overdueCount = 0;
    let urgentCount = 0;
    let overdueKg = 0;
    let urgentKg = 0;
    let pdCount = 0;
    let ydCount = 0;
    let loopCount = 0;
    let bestCount = 0;
    let waitFabricCount = 0;
    let waitFabricOverdueCount = 0;
    let waitFabricKg = 0;

    const catBuckets = {
      PD: { name: 'PD (Nhuộm sau)', waitFabricKg: 0, arrangedPendingKg: 0, overdueReadyKg: 0, urgentReadyKg: 0, totalKg: 0, count: 0 },
      YD: { name: 'YD (Nhuộm trước)', waitFabricKg: 0, arrangedPendingKg: 0, overdueReadyKg: 0, urgentReadyKg: 0, totalKg: 0, count: 0 },
      LOOP: { name: t('carbon.loopOrderLabel'), waitFabricKg: 0, arrangedPendingKg: 0, overdueReadyKg: 0, urgentReadyKg: 0, totalKg: 0, count: 0 },
      BEST: { name: t('carbon.bestMachineLabel'), waitFabricKg: 0, arrangedPendingKg: 0, overdueReadyKg: 0, urgentReadyKg: 0, totalKg: 0, count: 0 },
    };

    const buyerMap = new Map();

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
      if (r.alertLevel !== 'overdue' && r.alertLevel !== 'urgent') continue;
      totalAlerts++;
      const isOverdue = r.alertLevel === 'overdue';
      const kg = r.remainingKg;

      const rowStockKg = stockByOrderId?.get(r.id) || 0;
      const { arrangedPendingKg, neededFabricKg } = getOrderFabricMetrics(r);
      const rowWaitFabKg = Math.min(kg, Math.max(0, neededFabricKg - rowStockKg));
      const isWaitFab = rowWaitFabKg > 1;

      if (isOverdue) {
        overdueCount++;
        overdueKg += kg;
      } else {
        urgentCount++;
        urgentKg += kg;
      }

      if (isWaitFab) {
        waitFabricCount++;
        if (isOverdue) waitFabricOverdueCount++;
        waitFabricKg += rowWaitFabKg;
      }

      if (r.productType === 'PD') {
        pdCount++;
        addBucket(catBuckets.PD, isOverdue, kg, rowWaitFabKg, arrangedPendingKg);
      } else if (r.productType === 'YD') {
        ydCount++;
        addBucket(catBuckets.YD, isOverdue, kg, rowWaitFabKg, arrangedPendingKg);
      }
      if (r.checkLoop) {
        loopCount++;
        addBucket(catBuckets.LOOP, isOverdue, kg, rowWaitFabKg, arrangedPendingKg);
      }
      if (r.checkAutoSewing) {
        bestCount++;
        addBucket(catBuckets.BEST, isOverdue, kg, rowWaitFabKg, arrangedPendingKg);
      }

      if (!buyerMap.has(r.customer)) {
        buyerMap.set(r.customer, {
          fullName: r.customer,
          waitFabricKg: 0,
          arrangedPendingKg: 0,
          overdueReadyKg: 0,
          urgentReadyKg: 0,
          totalKg: 0,
          count: 0,
        });
      }
      addBucket(buyerMap.get(r.customer), isOverdue, kg, rowWaitFabKg, arrangedPendingKg);
    }

    const topBuyers = Array.from(buyerMap.values())
      .sort((a, b) => b.totalKg - a.totalKg)
      .slice(0, 6)
      .map((b) => ({
        name: b.fullName.length > 18 ? `${b.fullName.slice(0, 18)}…` : b.fullName,
        fullName: b.fullName,
        waitFabricKg: Math.round(b.waitFabricKg),
        arrangedPendingKg: Math.round(b.arrangedPendingKg),
        overdueReadyKg: Math.round(b.overdueReadyKg),
        urgentReadyKg: Math.round(b.urgentReadyKg),
        totalKg: Math.round(b.totalKg),
        orders: b.count,
      }));

    const categoryRows = [catBuckets.PD, catBuckets.YD, catBuckets.LOOP, catBuckets.BEST].map(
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
      totalAlerts,
      overdueCount,
      urgentCount,
      overdueKg,
      urgentKg,
      totalAtRiskKg: overdueKg + urgentKg,
      pdCount,
      ydCount,
      loopCount,
      bestCount,
      waitFabricCount,
      waitFabricOverdueCount,
      waitFabricKg,
      topBuyers,
      categoryRows,
    };
  }, [rows, stockByOrderId, t]);

  const overdueChartData =
    overdueView === 'category' ? overdueStats.categoryRows : overdueStats.topBuyers;

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      {/* LEFT CARD: Dyed — Pending Sewing (Horizontal Stacked WIP Chart) */}
      <div className="flex flex-col justify-between rounded-xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-[#18181b]">
        <div>
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <div className="flex items-center gap-1.5">
                <Hourglass className="h-4 w-4 text-orange-600 dark:text-orange-400" />
                <h3 className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                  {t('carbon.overviewPendingTitle')}
                </h3>
              </div>
              <p className="mt-0.5 text-[11px] text-zinc-500 dark:text-zinc-400">
                {t('carbon.overviewPendingSub')}
              </p>
            </div>

            <div className="text-right">
              <div className="font-mono text-lg font-bold tracking-tight tabular-nums text-orange-600 dark:text-orange-400">
                {formatNumber(pendingStats.totalPending, 1)} kg
              </div>
              <div className="font-mono text-[10px] text-zinc-500 dark:text-zinc-400">
                {formatNumber(pendingStats.pendingOrders)} {t('orders')} · {pendingStats.pctDelivered.toFixed(1)}% {t('carbon.deliveredShort')}
              </div>
            </div>
          </div>

          {/* 2-Stage Bottleneck Pills */}
          <div className="mt-2.5 flex flex-wrap items-center gap-1.5 text-[11px]">
            <span className="inline-flex items-center gap-1.5 rounded-md border border-orange-500/25 bg-orange-500/10 px-2 py-0.5 font-mono text-orange-700 dark:text-orange-400">
              <span className="h-2 w-2 rounded-sm bg-orange-600" />
              {t('carbon.waitFinishCardLabel')}: <strong>{formatNumber(pendingStats.totalWaitFc, 0)} kg</strong>
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-md border border-violet-500/25 bg-violet-500/10 px-2 py-0.5 font-mono text-violet-700 dark:text-violet-400">
              <span className="h-2 w-2 rounded-sm bg-violet-600" />
              {t('carbon.waitSewingInboundLabel')}: <strong>{formatNumber(pendingStats.totalWaitInb, 0)} kg</strong>
            </span>
          </div>

          {/* Horizontal Stacked Bar Chart: Top 6 Buyers */}
          <div className="mt-3 h-56 w-full">
            {pendingStats.topBuyers.length === 0 ? (
              <div className="flex h-full items-center justify-center text-xs text-zinc-400">
                {t('noData')}
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={pendingStats.topBuyers}
                  layout="vertical"
                  margin={{ top: 4, right: 16, left: 4, bottom: 4 }}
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
                    width={118}
                    tick={{ fontSize: 10, fill: '#52525b' }}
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
                              <span className="font-sans text-zinc-600 dark:text-zinc-300">
                                {t('carbon.waitFinishCardLabel')}
                              </span>
                              <strong className="text-orange-600 dark:text-orange-400">
                                {formatNumber(p.waitFc, 0)} kg
                              </strong>
                            </div>
                            <div className="flex items-center justify-between gap-4">
                              <span className="font-sans text-zinc-600 dark:text-zinc-300">
                                {t('carbon.waitSewingInboundLabel')}
                              </span>
                              <strong className="text-violet-700 dark:text-violet-400">
                                {formatNumber(p.waitInb, 0)} kg
                              </strong>
                            </div>
                            <div className="flex items-center justify-between gap-4 border-t border-zinc-100 pt-1 dark:border-zinc-800">
                              <span className="font-sans font-medium text-zinc-800 dark:text-zinc-200">
                                {t('carbon.cardPendingSewingLabel')}
                              </span>
                              <strong className="text-zinc-950 dark:text-zinc-50">
                                {formatNumber(p.pending, 0)} kg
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
                    height={28}
                    wrapperStyle={{ fontSize: 10, paddingBottom: 4 }}
                  />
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

        <div className="mt-3 flex items-center justify-between border-t border-zinc-100 pt-2.5 text-[11px] dark:border-zinc-800">
          <span className="rounded border border-zinc-200/80 bg-zinc-50 px-1.5 py-0.5 font-mono text-[10px] text-zinc-500 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-400">
            WgtProduct − InboundWHSW
          </span>
          {onNavigateSection && (
            <button
              type="button"
              onClick={() => onNavigateSection('compare')}
              className="inline-flex items-center gap-1 font-medium text-zinc-700 hover:text-zinc-950 dark:text-zinc-300 dark:hover:text-white cursor-pointer"
            >
              <span>{t('carbon.openFullPendingTab')}</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* RIGHT CARD: Overdue & Urgent Alerts (-9 Days Before Shipping) */}
      <div className="flex flex-col justify-between rounded-xl border border-red-500/25 bg-white p-4 dark:border-red-500/25 dark:bg-[#18181b]">
        <div>
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <div className="flex items-center gap-1.5">
                <AlertTriangle className="h-4 w-4 text-red-600 dark:text-red-400" />
                <h3 className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                  {t('carbon.overviewOverdueTitle', { days: alertDays })}
                </h3>
              </div>
              <p className="mt-0.5 text-[11px] text-zinc-500 dark:text-zinc-400">
                {t('carbon.overviewOverdueSub', { days: alertDays })}
              </p>
            </div>

            <div className="text-right">
              <div className="font-mono text-lg font-bold tracking-tight tabular-nums text-red-700 dark:text-red-400">
                {formatNumber(overdueStats.totalAtRiskKg, 1)} kg
              </div>
              <div className="font-mono text-[10px] text-zinc-500 dark:text-zinc-400">
                {formatNumber(overdueStats.totalAlerts)} {t('orders')} ({overdueStats.overdueCount} {t('overdueCountCol')} · {overdueStats.urgentCount} ≤{alertDays}n)
              </div>
            </div>
          </div>

          {/* Waiting-for-Fabric Alert Callout Banner (Violet highlight matching chart segment) */}
          {overdueStats.waitFabricCount > 0 && (
            <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-violet-500/30 bg-violet-500/10 px-2.5 py-1.5 text-[11px]">
              <span className="inline-flex items-center gap-1.5 font-semibold text-violet-700 dark:text-violet-300">
                <PackageX className="h-3.5 w-3.5 shrink-0" />
                {t('carbon.waitingFabricCardTitle')} ({t('carbon.waitingFabricTag')}):
              </span>
              <span className="font-mono font-bold text-violet-700 dark:text-violet-300">
                {overdueStats.waitFabricCount} {t('orders')} · {formatNumber(overdueStats.waitFabricKg, 0)} kg
              </span>
            </div>
          )}

          {/* 4 Category Pills + View Toggle */}
          <div className="mt-2 flex flex-wrap items-center justify-between gap-1.5 text-[10px]">
            <div className="flex flex-wrap items-center gap-1 font-mono">
              <span className="rounded bg-teal-500/15 px-1.5 py-0.5 font-semibold text-teal-800 dark:text-teal-300">
                PD: {overdueStats.pdCount}
              </span>
              <span className="rounded bg-violet-500/15 px-1.5 py-0.5 font-semibold text-violet-700 dark:text-violet-300">
                YD: {overdueStats.ydCount}
              </span>
              <span className="rounded bg-blue-500/15 px-1.5 py-0.5 font-semibold text-blue-700 dark:text-blue-300">
                Loop: {overdueStats.loopCount}
              </span>
              <span className="rounded bg-amber-500/15 px-1.5 py-0.5 font-semibold text-amber-800 dark:text-amber-300">
                Best: {overdueStats.bestCount}
              </span>
            </div>

            <div className="flex rounded-md border border-zinc-200 bg-zinc-50 p-0.5 text-[10px] font-medium dark:border-zinc-800 dark:bg-zinc-900">
              <button
                type="button"
                onClick={() => setOverdueView('buyer')}
                className={`rounded px-2 py-0.5 transition cursor-pointer ${
                  overdueView === 'buyer'
                    ? 'bg-white text-zinc-950 shadow-xs dark:bg-zinc-800 dark:text-white'
                    : 'text-zinc-500 hover:text-zinc-900 dark:text-zinc-400'
                }`}
              >
                {t('carbon.overdueChartByBuyer')}
              </button>
              <button
                type="button"
                onClick={() => setOverdueView('category')}
                className={`rounded px-2 py-0.5 transition cursor-pointer ${
                  overdueView === 'category'
                    ? 'bg-white text-zinc-950 shadow-xs dark:bg-zinc-800 dark:text-white'
                    : 'text-zinc-500 hover:text-zinc-900 dark:text-zinc-400'
                }`}
              >
                {t('carbon.overdueChartByCat')}
              </button>
            </div>
          </div>

          {/* Horizontal Stacked Bar Chart: Overdue (Crimson Red) vs <=9d Urgent (Amber) */}
          <div className="mt-3 h-56 w-full">
            {overdueStats.totalAlerts === 0 ? (
              <div className="flex h-full items-center justify-center text-xs text-emerald-600 dark:text-emerald-400">
                {t('noAlertOrders')}
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={overdueChartData}
                  layout="vertical"
                  margin={{ top: 4, right: 16, left: 4, bottom: 4 }}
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
                    width={118}
                    tick={{ fontSize: 10, fill: '#52525b' }}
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
                    height={28}
                    wrapperStyle={{ fontSize: 10, paddingBottom: 4 }}
                  />
                  <Bar
                    dataKey="waitFabricKg"
                    name={t('carbon.waitingFabricLabel')}
                    stackId="risk"
                    fill="#7c3aed"
                    barSize={16}
                    isAnimationActive={false}
                  />
                  <Bar
                    dataKey="overdueReadyKg"
                    name={t('overdueLabel')}
                    stackId="risk"
                    fill="#dc2626"
                    barSize={16}
                    isAnimationActive={false}
                  />
                  <Bar
                    dataKey="urgentReadyKg"
                    name={t('urgentLabel', { days: alertDays })}
                    stackId="risk"
                    fill="#f59e0b"
                    radius={[0, 4, 4, 0]}
                    barSize={16}
                    isAnimationActive={false}
                  />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        <div className="mt-3 flex items-center justify-between border-t border-zinc-100 pt-2.5 text-[11px] dark:border-zinc-800">
          <span className="rounded border border-red-500/25 bg-red-500/10 px-1.5 py-0.5 font-mono text-[10px] font-medium text-red-700 dark:text-red-300">
            OrderShippingDate − {alertDays}d
          </span>
          {onNavigateSection && (
            <button
              type="button"
              onClick={() => onNavigateSection('alerts')}
              className="inline-flex items-center gap-1 font-medium text-red-700 hover:text-red-900 dark:text-red-400 dark:hover:text-red-300 cursor-pointer"
            >
              <span>{t('openFullAlertTab')}</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
