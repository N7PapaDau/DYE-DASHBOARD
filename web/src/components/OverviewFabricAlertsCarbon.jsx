import React, { useState, useMemo, useEffect } from 'react';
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
  Boxes,
  AlertTriangle,
  PackageX,
  PackageCheck,
  Layers,
  Scale,
  BarChart3,
  Search,
  Download,
  ChevronDown,
  ChevronUp,
  ChevronRight,
  ArrowUpDown,
  X,
  Building2,
} from 'lucide-react';
import { formatNumber } from '../utils/dataParser';
import { downloadCsv } from '../utils/exportExcel';

export function OverviewFabricAlertCards({
  reconciliation,
  fabricMode = 'po',
  onChangeFabricMode,
  activeCard,
  onSelectCard,
  detailSlot = null,
  t,
}) {
  const { hasData, summary, charts } = reconciliation;
  const isProdMode = fabricMode === 'productcode';
  const [chartTab, setChartTab] = useState('customer'); // 'customer' | 'period'
  const [showChart, setShowChart] = useState(true);

  const activeChartData = useMemo(() => {
    if (!charts) return [];
    if (chartTab === 'period') {
      return isProdMode ? charts.byPeriodProd || [] : charts.byPeriodPo || [];
    }
    return isProdMode ? charts.byCustomerProd || [] : charts.byCustomerPo || [];
  }, [charts, chartTab, isProdMode]);

  // Exact reconciled metrics for the selected mode (PO vs ProductCode)
  const matchedKg = isProdMode ? summary.productCodeUsableTotalKg : summary.matchedStockKg;
  const matchedRolls = isProdMode ? summary.productCodeUsableTotalRolls : summary.matchedStockRolls;
  const matchedPct = isProdMode ? summary.productCodeUsableSharePct : summary.matchedSharePct;

  const orphanKg = isProdMode ? summary.trulyOrphanKg : summary.orphanStockKg;
  const orphanRolls = isProdMode ? summary.trulyOrphanRolls : summary.orphanStockRolls;
  const orphanPct = isProdMode ? summary.trulyOrphanSharePct : summary.orphanSharePct;

  const shortageKg = isProdMode ? summary.realShortageTotalKg : summary.shortageTotalKg;
  const shortageCount = isProdMode ? summary.realShortageProductCodeCount : summary.shortagePoCount;
  const shortagePartial = isProdMode ? summary.realShortagePartialCount : summary.partialShortageCount;
  const shortageZero = isProdMode ? summary.realShortageZeroCount : summary.zeroStockCount;

  const balanceStockTerm = isProdMode
    ? summary.appliedProductCodeStockKg
    : summary.appliedMatchedStockKg;
  const balanceDeltaKg = isProdMode ? summary.balanceDeltaProductCodeKg : summary.balanceDeltaPoKg;
  const balanceDeltaPct = isProdMode ? summary.balanceDeltaProductCodePct : summary.balanceDeltaPoPct;

  return (
    <div className="space-y-3">
      {/* Unified Row 2 Header with PO / ProductCode Mode Toggle */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <Boxes className="h-4 w-4 text-zinc-500 dark:text-zinc-400" />
          <h2 className="text-sm font-semibold tracking-tight text-zinc-900 dark:text-zinc-100">
            {t('carbon.fabricSectionTitle')}
          </h2>
          <span className="hidden lg:inline text-[11px] text-zinc-400 dark:text-zinc-500">
            · {t('carbon.fabricSectionSub')}
          </span>
        </div>

        {/* Switch between PO (POCODE) and ProductCode matching */}
        <div className="flex rounded-lg border border-zinc-200 bg-zinc-50 p-0.5 text-[11px] font-medium dark:border-zinc-800 dark:bg-zinc-900">
          <button
            type="button"
            onClick={() => onChangeFabricMode && onChangeFabricMode('po')}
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
            onClick={() => onChangeFabricMode && onChangeFabricMode('productcode')}
            className={`rounded-md px-2.5 py-1 transition cursor-pointer ${
              isProdMode
                ? 'bg-white text-zinc-950 shadow-xs dark:bg-zinc-800 dark:text-white'
                : 'text-zinc-500 hover:text-zinc-900 dark:text-zinc-400'
            }`}
          >
            {t('carbon.fabricModeByProd')}
          </button>
        </div>
      </div>

      {!hasData ? (
        <div className="rounded-xl border border-dashed border-zinc-200 bg-zinc-50/60 px-4 py-4 text-xs text-zinc-500 dark:border-zinc-800 dark:bg-zinc-900/30 dark:text-zinc-400">
          {t('carbon.fabricNoDataHint')}
        </div>
      ) : (
        <>
          {/* Row 2: Exact 4 Unified Cards (Total Fabric WH | Matched Stock | Non-Order Stock | Shortage Alert) */}
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {/* 1. Tổng kho vải (Clicking opens ProductCode -> Customer Reference table) */}
            <button
              type="button"
              onClick={() => onSelectCard('fabric_productcode')}
              className={`group flex flex-col justify-between rounded-xl border p-4 text-left transition cursor-pointer ${
                activeCard === 'fabric_productcode'
                  ? 'border-zinc-400 bg-zinc-50/90 shadow-xs dark:border-zinc-500 dark:bg-zinc-900/90'
                  : 'border-zinc-200 bg-white hover:border-zinc-400 dark:border-zinc-800 dark:bg-[#18181b] dark:hover:border-zinc-600'
              }`}
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
                    {t('carbon.fabricTotalCard')}
                  </span>
                  <Boxes className="h-4 w-4 shrink-0 text-zinc-500 dark:text-zinc-400" />
                </div>
                <div className="mt-2.5 flex items-baseline gap-2">
                  <span className="font-mono text-2xl font-semibold tracking-tight tabular-nums text-zinc-950 dark:text-zinc-50">
                    {formatNumber(summary.totalStockKg, 1)} kg
                  </span>
                </div>
                <div className="mt-2 flex h-1.5 w-full overflow-hidden rounded-full bg-zinc-200 dark:bg-zinc-800">
                  <div
                    className={`h-full ${isProdMode ? 'bg-blue-600 dark:bg-blue-400' : 'bg-teal-600 dark:bg-teal-400'}`}
                    style={{ width: `${Math.min(100, matchedPct)}%` }}
                  />
                  <div
                    className="h-full bg-amber-500 dark:bg-amber-400"
                    style={{ width: `${Math.min(100, orphanPct)}%` }}
                  />
                </div>
                <p className="mt-2 text-[11px] text-zinc-500 dark:text-zinc-400">
                  <strong className="font-mono text-zinc-800 dark:text-zinc-200">
                    {formatNumber(summary.totalStockRolls)}
                  </strong>{' '}
                  {t('rolls')} · {matchedPct.toFixed(1)}% / {orphanPct.toFixed(1)}%
                </p>
              </div>
              <div className="mt-3.5 flex items-center justify-between border-t border-zinc-100 pt-2.5 text-[11px] dark:border-zinc-800">
                <span className="rounded border border-zinc-200/80 bg-zinc-50 px-1.5 py-0.5 font-mono text-[10px] text-zinc-500 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-400">
                  WgtInBound
                </span>
                <span className="inline-flex items-center gap-1 font-medium text-zinc-700 group-hover:text-zinc-950 dark:text-zinc-300 dark:group-hover:text-white">
                  {activeCard === 'fabric_productcode' ? t('viewingNow') : t('carbon.fabricClickTotalWh')}
                  {activeCard === 'fabric_productcode' ? (
                    <ChevronUp className="h-3.5 w-3.5" />
                  ) : (
                    <ChevronDown className="h-3.5 w-3.5" />
                  )}
                </span>
              </div>
            </button>

            {/* 2. Vải tồn theo đơn */}
            <button
              type="button"
              onClick={() => onSelectCard(isProdMode ? 'fabric_productcode' : 'fabric_matched')}
              className={`group flex flex-col justify-between rounded-xl border p-4 text-left transition cursor-pointer ${
                activeCard === 'fabric_matched'
                  ? 'border-zinc-400 bg-zinc-50/90 shadow-xs dark:border-zinc-500 dark:bg-zinc-900/90'
                  : 'border-zinc-200 bg-white hover:border-zinc-400 dark:border-zinc-800 dark:bg-[#18181b] dark:hover:border-zinc-600'
              }`}
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
                    {t('carbon.fabricMatchedCard')}
                  </span>
                  {isProdMode ? (
                    <Layers className="h-4 w-4 shrink-0 text-blue-600 dark:text-blue-400" />
                  ) : (
                    <PackageCheck className="h-4 w-4 shrink-0 text-teal-600 dark:text-teal-400" />
                  )}
                </div>
                <div className="mt-2.5 flex items-baseline gap-2">
                  <span
                    className={`font-mono text-2xl font-semibold tracking-tight tabular-nums ${
                      isProdMode
                        ? 'text-blue-700 dark:text-blue-400'
                        : 'text-teal-700 dark:text-teal-400'
                    }`}
                  >
                    {formatNumber(matchedKg, 1)} kg
                  </span>
                  <span className="font-mono text-xs font-semibold text-zinc-500 dark:text-zinc-400">
                    {matchedPct.toFixed(1)}%
                  </span>
                </div>
                <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-zinc-200 dark:bg-zinc-800">
                  <div
                    className={`h-full rounded-full ${
                      isProdMode ? 'bg-blue-600 dark:bg-blue-400' : 'bg-teal-600 dark:bg-teal-400'
                    }`}
                    style={{ width: `${Math.min(100, matchedPct)}%` }}
                  />
                </div>
                <p className="mt-2 text-[11px] text-zinc-500 dark:text-zinc-400">
                  {isProdMode ? (
                    <>
                      <strong className="font-mono text-zinc-800 dark:text-zinc-200">
                        {formatNumber(matchedRolls)}
                      </strong>{' '}
                      {t('rolls')} ·{' '}
                      <span className="font-mono font-medium text-blue-700 dark:text-blue-400">
                        +{formatNumber(summary.crossPoReusableKg, 0)} kg
                      </span>{' '}
                      PO ·{' '}
                      <span className="font-mono font-medium text-violet-700 dark:text-violet-400">
                        +{formatNumber(summary.fabricAllocProdKg, 0)} kg
                      </span>{' '}
                      FABRIC ({formatNumber(summary.fabricAllocProdRolls)} {t('rolls')})
                    </>
                  ) : (
                    <>
                      <strong className="font-mono text-zinc-800 dark:text-zinc-200">
                        {formatNumber(matchedRolls)}
                      </strong>{' '}
                      {t('rolls')} ·{' '}
                      <span className="font-mono text-teal-700 dark:text-teal-400">
                        {formatNumber(summary.samePoMatchedKg, 0)}
                      </span>{' '}
                      PO +{' '}
                      <span className="font-mono font-medium text-violet-700 dark:text-violet-400">
                        {formatNumber(summary.fabricAllocPoKg, 0)} kg
                      </span>{' '}
                      FABRIC ({formatNumber(summary.fabricAllocPoRolls)} {t('rolls')})
                    </>
                  )}
                </p>
              </div>
              <div className="mt-3.5 flex items-center justify-between border-t border-zinc-100 pt-2.5 text-[11px] dark:border-zinc-800">
                <span className="rounded border border-zinc-200/80 bg-zinc-50 px-1.5 py-0.5 font-mono text-[10px] text-zinc-500 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-400">
                  {isProdMode ? t('carbon.fabricProductCodeTag') : t('carbon.fabricMatchedTag')}
                </span>
                <span className="inline-flex items-center gap-1 font-medium text-zinc-700 group-hover:text-zinc-950 dark:text-zinc-300 dark:group-hover:text-white">
                  {activeCard === 'fabric_matched' ? t('viewingNow') : t('carbon.fabricClickMatched')}
                  {activeCard === 'fabric_matched' ? (
                    <ChevronUp className="h-3.5 w-3.5" />
                  ) : (
                    <ChevronDown className="h-3.5 w-3.5" />
                  )}
                </span>
              </div>
            </button>

            {/* 3. Vải tồn không nằm trong đơn hàng */}
            <button
              type="button"
              onClick={() => onSelectCard('fabric_orphan')}
              className={`group flex flex-col justify-between rounded-xl border p-4 text-left transition cursor-pointer ${
                activeCard === 'fabric_orphan'
                  ? 'border-amber-500/70 bg-amber-50/50 shadow-xs dark:border-amber-500/60 dark:bg-amber-950/20'
                  : 'border-amber-500/35 bg-white hover:border-amber-500/70 dark:border-amber-500/30 dark:bg-[#18181b] dark:hover:border-amber-500/60'
              }`}
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-amber-800 dark:text-amber-300">
                    {t('carbon.fabricOrphanCard')}
                  </span>
                  <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
                </div>
                <div className="mt-2.5 flex items-baseline gap-2">
                  <span className="font-mono text-2xl font-semibold tracking-tight tabular-nums text-amber-700 dark:text-amber-400">
                    {formatNumber(orphanKg, 1)} kg
                  </span>
                  <span className="font-mono text-xs font-semibold text-amber-700/80 dark:text-amber-400/80">
                    {orphanPct.toFixed(1)}%
                  </span>
                </div>
                <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-zinc-200 dark:bg-zinc-800">
                  <div
                    className="h-full rounded-full bg-amber-500 dark:bg-amber-400"
                    style={{ width: `${Math.min(100, orphanPct)}%` }}
                  />
                </div>
                <p className="mt-2 text-[11px] text-zinc-500 dark:text-zinc-400">
                  <strong className="font-mono text-zinc-800 dark:text-zinc-200">
                    {formatNumber(orphanRolls)}
                  </strong>{' '}
                  {t('rolls')}
                  {!isProdMode && (
                    <>
                      {' · '}
                      {t('carbon.fabricTrulyOrphanLabel')}:{' '}
                      <strong className="font-mono text-amber-800 dark:text-amber-300">
                        {formatNumber(summary.trulyOrphanKg, 0)} kg
                      </strong>
                    </>
                  )}
                </p>
              </div>
              <div className="mt-3.5 flex items-center justify-between border-t border-zinc-100 pt-2.5 text-[11px] dark:border-zinc-800">
                <span className="rounded border border-amber-500/30 bg-amber-500/10 px-1.5 py-0.5 font-mono text-[10px] font-medium text-amber-800 dark:text-amber-300">
                  {t('carbon.fabricOrphanBadge')}
                </span>
                <span className="inline-flex items-center gap-1 font-medium text-zinc-700 group-hover:text-zinc-950 dark:text-zinc-300 dark:group-hover:text-white">
                  {activeCard === 'fabric_orphan' ? t('viewingNow') : t('carbon.fabricClickOrphan')}
                  {activeCard === 'fabric_orphan' ? (
                    <ChevronUp className="h-3.5 w-3.5" />
                  ) : (
                    <ChevronDown className="h-3.5 w-3.5" />
                  )}
                </span>
              </div>
            </button>

            {/* 4. Cảnh báo đơn hàng chưa đủ vải */}
            <button
              type="button"
              onClick={() => onSelectCard('fabric_shortage')}
              className={`group flex flex-col justify-between rounded-xl border p-4 text-left transition cursor-pointer ${
                activeCard === 'fabric_shortage'
                  ? 'border-red-500/70 bg-red-50/50 shadow-xs dark:border-red-500/60 dark:bg-red-950/20'
                  : 'border-red-500/35 bg-white hover:border-red-500/70 dark:border-red-500/30 dark:bg-[#18181b] dark:hover:border-red-500/60'
              }`}
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-red-700 dark:text-red-400">
                    {t('carbon.fabricShortageCard')}
                  </span>
                  <PackageX className="h-4 w-4 shrink-0 text-red-600 dark:text-red-400" />
                </div>
                <div className="mt-2.5 flex items-baseline gap-2">
                  <span className="font-mono text-2xl font-semibold tracking-tight tabular-nums text-red-700 dark:text-red-400">
                    {formatNumber(shortageKg, 1)} kg
                  </span>
                  <span className="font-mono text-xs font-semibold text-zinc-500 dark:text-zinc-400">
                    {formatNumber(shortageCount)} {isProdMode ? 'SKU' : 'PO'}
                  </span>
                </div>
                <div className="mt-2 flex flex-wrap items-center gap-1 text-[10px]">
                  <span className="rounded bg-amber-500/15 px-1.5 py-0.5 font-mono font-medium text-amber-800 dark:text-amber-300">
                    {t('carbon.fabricPartialShortage')}: {formatNumber(shortagePartial)}
                  </span>
                  <span className="rounded bg-red-500/15 px-1.5 py-0.5 font-mono font-medium text-red-700 dark:text-red-400">
                    0 kg: {formatNumber(shortageZero)}
                  </span>
                </div>
                <p className="mt-1.5 text-[11px] text-zinc-500 dark:text-zinc-400">
                  {t('carbon.fabricArrangedNote')}:{' '}
                  <strong className="font-mono text-indigo-700 dark:text-indigo-400">
                    {formatNumber(summary.totalArrangedPendingKg || 0, 0)} kg
                  </strong>
                </p>
              </div>
              <div className="mt-3.5 flex items-center justify-between border-t border-zinc-100 pt-2.5 text-[11px] dark:border-zinc-800">
                <span className="rounded border border-red-500/30 bg-red-500/10 px-1.5 py-0.5 font-mono text-[10px] font-medium text-red-700 dark:text-red-300">
                  {t('carbon.fabricShortageBadge')}
                </span>
                <span className="inline-flex items-center gap-1 font-medium text-zinc-700 group-hover:text-zinc-950 dark:text-zinc-300 dark:group-hover:text-white">
                  {activeCard === 'fabric_shortage' ? t('viewingNow') : t('carbon.fabricClickShortage')}
                  {activeCard === 'fabric_shortage' ? (
                    <ChevronUp className="h-3.5 w-3.5" />
                  ) : (
                    <ChevronDown className="h-3.5 w-3.5" />
                  )}
                </span>
              </div>
            </button>
          </div>

          {/* Live Mass-Balance Verification Strip (Orders - Sewing - Prepared(WgtArrange) - Order Stock - Shortage ≈ 0) */}
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-zinc-200/80 bg-zinc-50/70 px-3.5 py-2 text-[11px] dark:border-zinc-800 dark:bg-zinc-900/40">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 font-mono text-zinc-600 dark:text-zinc-400">
              <span className="inline-flex items-center gap-1 font-sans font-semibold text-zinc-700 dark:text-zinc-200">
                <Scale className="h-3.5 w-3.5 text-zinc-400" />
                {t('carbon.fabricBalanceFormula')}:
              </span>
              <span>
                <strong className="text-zinc-900 dark:text-zinc-100">{formatNumber(summary.totalOrderKg, 1)}</strong>{' '}
                <span className="font-sans text-[10px] text-zinc-400">({t('carbon.fabricBalanceOrder')})</span>
              </span>
              <span>−</span>
              <span>
                <strong className="text-emerald-700 dark:text-emerald-400">{formatNumber(summary.totalDeliveredSewingKg, 1)}</strong>{' '}
                <span className="font-sans text-[10px] text-zinc-400">({t('carbon.fabricBalanceSew')})</span>
              </span>
              <span>−</span>
              <span>
                <strong className="text-indigo-700 dark:text-indigo-400">{formatNumber(summary.totalArrangedPendingKg || 0, 1)}</strong>{' '}
                <span className="font-sans text-[10px] text-zinc-400">({t('carbon.fabricBalanceArranged')})</span>
              </span>
              <span>−</span>
              <span>
                <strong className={isProdMode ? 'text-blue-700 dark:text-blue-400' : 'text-teal-700 dark:text-teal-400'}>
                  {formatNumber(balanceStockTerm, 1)}
                </strong>{' '}
                <span className="font-sans text-[10px] text-zinc-400">({t('carbon.fabricBalanceStock')})</span>
              </span>
              <span>−</span>
              <span>
                <strong className="text-red-700 dark:text-red-400">{formatNumber(shortageKg, 1)}</strong>{' '}
                <span className="font-sans text-[10px] text-zinc-400">({t('carbon.fabricBalanceShort')})</span>
              </span>
              <span>=</span>
              <span className="inline-flex items-center rounded-md border border-emerald-600/25 bg-emerald-500/10 px-1.5 py-0.5 font-semibold text-emerald-700 dark:text-emerald-400">
                {balanceDeltaKg > 0 ? '+' : ''}
                {formatNumber(balanceDeltaKg, 1)} kg ({balanceDeltaPct > 0 ? '+' : ''}
                {balanceDeltaPct.toFixed(1)}%)
              </span>
            </div>
            {!showChart && activeChartData.length > 0 && (
              <button
                type="button"
                onClick={() => setShowChart(true)}
                className="inline-flex items-center gap-1 rounded-md border border-zinc-200 bg-white px-2 py-0.5 text-[11px] font-medium text-zinc-600 hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300 cursor-pointer"
              >
                <BarChart3 className="h-3 w-3" />
                <span>{t('carbon.fabricShowChartBtn')}</span>
              </button>
            )}
          </div>

          {/* Inline Detail Table opens IMMEDIATELY below the 4 Fabric Cards */}
          {detailSlot}

          {/* High-Contrast Column + Line Inventory Summary Chart */}
          {showChart && activeChartData.length > 0 && (
            <div className="rounded-xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-[#18181b]">
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <BarChart3 className="h-4 w-4 text-blue-600 dark:text-blue-400" />
                  <h3 className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                    {t('carbon.fabricChartTitle')}
                  </h3>
                </div>

                <div className="flex items-center gap-2">
                  <div className="flex rounded-lg border border-zinc-200 bg-zinc-50 p-0.5 text-[11px] font-medium dark:border-zinc-800 dark:bg-zinc-900">
                    <button
                      type="button"
                      onClick={() => setChartTab('customer')}
                      className={`rounded-md px-2.5 py-0.5 transition cursor-pointer ${
                        chartTab === 'customer'
                          ? 'bg-white text-zinc-950 shadow-xs dark:bg-zinc-800 dark:text-white'
                          : 'text-zinc-500 hover:text-zinc-900 dark:text-zinc-400'
                      }`}
                    >
                      {t('carbon.fabricChartByCustomer')}
                    </button>
                    <button
                      type="button"
                      onClick={() => setChartTab('period')}
                      className={`rounded-md px-2.5 py-0.5 transition cursor-pointer ${
                        chartTab === 'period'
                          ? 'bg-white text-zinc-950 shadow-xs dark:bg-zinc-800 dark:text-white'
                          : 'text-zinc-500 hover:text-zinc-900 dark:text-zinc-400'
                      }`}
                    >
                      {t('carbon.fabricChartByPeriod')}
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => setShowChart(false)}
                    className="rounded-md px-2 py-0.5 text-[11px] font-medium text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
                  >
                    {t('closePanel')}
                  </button>
                </div>
              </div>

              <div className="h-72 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <ComposedChart
                    data={activeChartData}
                    margin={{ top: 8, right: 16, left: 4, bottom: 10 }}
                    barGap={4}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#e4e4e7" vertical={false} />
                    <XAxis
                      dataKey="name"
                      tick={{ fontSize: 10, fill: '#71717a', fontFamily: chartTab === 'period' ? 'Geist Mono, monospace' : undefined }}
                      interval={0}
                      angle={chartTab === 'customer' || activeChartData.length > 10 ? -24 : 0}
                      textAnchor={chartTab === 'customer' || activeChartData.length > 10 ? 'end' : 'middle'}
                      height={chartTab === 'customer' || activeChartData.length > 10 ? 70 : 32}
                      axisLine={{ stroke: '#e4e4e7' }}
                      tickLine={false}
                    />
                    <YAxis
                      tick={{ fontSize: 11, fill: '#71717a', fontFamily: 'Geist Mono, monospace' }}
                      tickFormatter={(v) => (v >= 1000 ? `${(v / 1000).toFixed(0)}t` : `${v}`)}
                      axisLine={false}
                      tickLine={false}
                      width={46}
                    />
                    <Tooltip
                      content={({ active, payload }) => {
                        if (!active || !payload || !payload.length) return null;
                        const row = payload[0].payload;
                        const noOrderPct = row.totalKg > 0 ? (100 - row.inOrderPct).toFixed(1) : '0.0';
                        return (
                          <div className="rounded-lg border border-zinc-200 bg-white px-3 py-2.5 text-xs shadow-md dark:border-zinc-700 dark:bg-zinc-900">
                            <div className="mb-1.5 font-semibold text-zinc-900 dark:text-zinc-100">
                              {row.fullName}
                              <span className="ml-1.5 font-mono text-[10px] font-normal text-zinc-400">
                                ({formatNumber(row.rolls)} {t('rolls')})
                              </span>
                            </div>
                            <div className="space-y-1 font-mono text-[11px]">
                              <div className="flex items-center justify-between gap-4">
                                <span className="inline-flex items-center gap-1.5 font-sans text-zinc-600 dark:text-zinc-300">
                                  <span className="h-2 w-2 rounded-sm bg-blue-600" />
                                  {t('carbon.fabricSeriesTotal')}
                                </span>
                                <strong className="text-blue-700 dark:text-blue-400">
                                  {formatNumber(row.totalKg, 0)} kg
                                </strong>
                              </div>
                              <div className="flex items-center justify-between gap-4">
                                <span className="inline-flex items-center gap-1.5 font-sans text-zinc-600 dark:text-zinc-300">
                                  <span className="h-2 w-2 rounded-sm bg-orange-600" />
                                  {t('carbon.fabricSeriesNoOrder')}
                                </span>
                                <strong className="text-orange-600 dark:text-orange-400">
                                  {formatNumber(row.noOrderKg, 0)} kg ({noOrderPct}%)
                                </strong>
                              </div>
                              <div className="flex items-center justify-between gap-4">
                                <span className="inline-flex items-center gap-1.5 font-sans text-zinc-600 dark:text-zinc-300">
                                  <span className="h-2 w-2 rounded-full bg-emerald-600" />
                                  {t('carbon.fabricSeriesInOrder')}
                                </span>
                                <strong className="text-emerald-700 dark:text-emerald-400">
                                  {formatNumber(row.inOrderKg, 0)} kg ({row.inOrderPct.toFixed(1)}%)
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
                      height={34}
                      wrapperStyle={{ fontSize: 11, paddingBottom: 8 }}
                    />
                    <Bar
                      dataKey="totalKg"
                      name={t('carbon.fabricSeriesTotal')}
                      fill="#2563eb"
                      radius={[4, 4, 0, 0]}
                      maxBarSize={26}
                      isAnimationActive={false}
                    />
                    <Bar
                      dataKey="noOrderKg"
                      name={t('carbon.fabricSeriesNoOrder')}
                      fill="#ea580c"
                      radius={[4, 4, 0, 0]}
                      maxBarSize={26}
                      isAnimationActive={false}
                    />
                    <Line
                      type="monotone"
                      dataKey="inOrderKg"
                      name={t('carbon.fabricSeriesInOrder')}
                      stroke="#059669"
                      strokeWidth={2.5}
                      dot={{ r: 4.5, fill: '#059669', stroke: '#ffffff', strokeWidth: 1.5 }}
                      activeDot={{ r: 6, fill: '#059669', stroke: '#ffffff', strokeWidth: 2 }}
                      isAnimationActive={false}
                    />
                  </ComposedChart>
                </ResponsiveContainer>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}

export function OverviewFabricDetailTable({
  activeCard,
  fabricMode = 'po',
  reconciliation,
  sdate,
  onClose,
  t,
}) {
  const isProdMode = fabricMode === 'productcode';
  const [search, setSearch] = useState('');
  const [viewMode, setViewMode] = useState('customer'); // 'customer' | 'po'
  const [orphanFilter, setOrphanFilter] = useState(isProdMode ? 'dead_orphan' : 'all');
  const [shortageFilter, setShortageFilter] = useState('all'); // 'all' | 'partial' | 'none'
  const [matchedFilter, setMatchedFilter] = useState('all'); // 'all' | 'direct_po' | 'fabric_pool'
  const [prodFilter, setProdFilter] = useState('all'); // 'all' | 'has_cross' | 'has_fabric' | 'still_short'
  const [prodSort, setProdSort] = useState('stock_desc'); // 'stock_desc' | 'shortage_desc'
  const [shortageSort, setShortageSort] = useState('shortage_desc'); // 'shortage_desc' | 'ship_asc'
  const [expanded, setExpanded] = useState({});

  // Keep table filter synced with PO vs ProductCode mode
  useEffect(() => {
    if (activeCard === 'fabric_orphan') {
      setOrphanFilter(isProdMode ? 'dead_orphan' : 'all');
    } else if (activeCard === 'fabric_shortage' && isProdMode) {
      setProdFilter('still_short');
      setProdSort('shortage_desc');
    } else if (activeCard === 'fabric_productcode') {
      setProdFilter('all');
      setProdSort('stock_desc');
    }
  }, [activeCard, isProdMode]);

  const q = search.trim().toLowerCase();

  function toggleRow(key) {
    setExpanded((prev) => ({ ...prev, [key]: !prev[key] }));
  }

  // Show ProductCode table when Card 1 is clicked OR when Shortage card is clicked in ProductCode mode
  const showProductCodeTable =
    activeCard === 'fabric_productcode' || (activeCard === 'fabric_shortage' && isProdMode);

  // Filtered PRODUCTCODE items & customer-referenced rollup
  const filteredProductCodeItems = useMemo(() => {
    if (!showProductCodeTable) return [];
    const list = (reconciliation.productCodeItems || []).filter((item) => {
      if (prodFilter === 'has_cross' && !item.hasCrossPoReusable) return false;
      if (prodFilter === 'has_fabric' && !item.hasFabricPool) return false;
      if (prodFilter === 'still_short' && !item.isStillShort) return false;
      if (q) {
        const custNames = item.customers.map((c) => c.customer).join(' ');
        const hay = `${item.productCode} ${item.productName} ${custNames} ${item.pileYarn}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
    return [...list].sort((a, b) => {
      if (prodSort === 'shortage_desc') {
        return b.shortageAfterProductCodeKg - a.shortageAfterProductCodeKg || b.wgtWorksheet - a.wgtWorksheet;
      }
      return b.totalStockKg - a.totalStockKg || b.wgtWorksheet - a.wgtWorksheet;
    });
  }, [showProductCodeTable, reconciliation.productCodeItems, prodFilter, q, prodSort]);

  const filteredProductCodeCustomers = useMemo(() => {
    if (!showProductCodeTable) return [];
    const list = (reconciliation.productCodeByCustomer || [])
      .map((cb) => {
        const items = cb.items.filter((item) => {
          if (prodFilter === 'has_cross' && !item.hasCrossPoReusable) return false;
          if (prodFilter === 'has_fabric' && !item.hasFabricPool) return false;
          if (prodFilter === 'still_short' && !item.isStillShort) return false;
          if (q) {
            const hay = `${cb.customer} ${item.productCode} ${item.productName} ${item.pileYarn}`.toLowerCase();
            if (!hay.includes(q)) return false;
          }
          return true;
        });
        if (!items.length) return null;
        let wgtWorksheet = 0;
        let arrangedPendingKg = 0;
        let neededFabricKg = 0;
        let samePoStockKg = 0;
        let crossPoStockKg = 0;
        let fabricPoolKg = 0;
        let fabricPoolRolls = 0;
        let totalStockKg = 0;
        let shortageAfterProductCodeKg = 0;
        for (const it of items) {
          wgtWorksheet += it.wgtWorksheet;
          arrangedPendingKg += it.arrangedPendingKg || 0;
          neededFabricKg += it.neededFabricKg;
          samePoStockKg += it.samePoStockKg;
          crossPoStockKg += it.crossPoStockKg;
          fabricPoolKg += it.fabricPoolKg || 0;
          fabricPoolRolls += it.fabricPoolRolls || 0;
          totalStockKg += it.totalStockKg;
          shortageAfterProductCodeKg += it.shortageAfterProductCodeKg;
        }
        return {
          ...cb,
          items,
          productCodeCount: items.length,
          wgtWorksheet,
          arrangedPendingKg,
          neededFabricKg,
          samePoStockKg,
          crossPoStockKg,
          fabricPoolKg,
          fabricPoolRolls,
          totalStockKg,
          shortageAfterProductCodeKg,
          coveragePct: neededFabricKg > 0 ? Math.min(100, (totalStockKg / neededFabricKg) * 100) : 100,
        };
      })
      .filter(Boolean);

    return list.sort((a, b) => {
      if (prodSort === 'shortage_desc') {
        return b.shortageAfterProductCodeKg - a.shortageAfterProductCodeKg || b.wgtWorksheet - a.wgtWorksheet;
      }
      return b.totalStockKg - a.totalStockKg || b.wgtWorksheet - a.wgtWorksheet;
    });
  }, [showProductCodeTable, reconciliation.productCodeByCustomer, prodFilter, q, prodSort]);

  // Filtered ORPHAN items & customers (uses exact mode source so totals match Card 3 100%)
  const filteredOrphanItems = useMemo(() => {
    if (activeCard !== 'fabric_orphan') return [];
    const baseList = isProdMode
      ? reconciliation.prodOrphanItems || reconciliation.orphanItems
      : reconciliation.orphanItems;
    return baseList.filter((item) => {
      if (orphanFilter === 'dead_orphan' && item.reusableByProductCode) return false;
      if (orphanFilter === 'fabric_surplus' && item.reason !== 'fabric_surplus') return false;
      if (orphanFilter === 'no_pocode' && item.reason !== 'no_pocode') return false;
      if (orphanFilter === 'outside_orders' && item.reason !== 'outside_orders') return false;
      if (q) {
        const hay = `${item.customer} ${item.poCode} ${item.productCode} ${item.productGroupName} ${item.buyerColorName} ${item.pileYarn}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [activeCard, isProdMode, reconciliation.orphanItems, reconciliation.prodOrphanItems, orphanFilter, q]);

  const filteredOrphanBuyers = useMemo(() => {
    if (activeCard !== 'fabric_orphan') return [];
    const map = new Map();
    for (const item of filteredOrphanItems) {
      if (!map.has(item.customer)) {
        map.set(item.customer, {
          customer: item.customer,
          wgtInBound: 0,
          rollInBound: 0,
          oldestAccept: item.oldestAccept,
          items: [],
        });
      }
      const b = map.get(item.customer);
      b.wgtInBound += item.wgtInBound;
      b.rollInBound += item.rollInBound;
      if (item.oldestAccept && (!b.oldestAccept || item.oldestAccept < b.oldestAccept)) {
        b.oldestAccept = item.oldestAccept;
      }
      b.items.push(item);
    }
    return Array.from(map.values()).sort((a, b) => b.wgtInBound - a.wgtInBound);
  }, [activeCard, filteredOrphanItems]);

  // Filtered SHORTAGE orders & buyers (PO mode)
  const filteredShortageOrders = useMemo(() => {
    if (activeCard !== 'fabric_shortage' || isProdMode) return [];
    const list = reconciliation.shortageOrders.filter((item) => {
      if (shortageFilter !== 'all' && item.shortageType !== shortageFilter) return false;
      if (q) {
        const hay = `${item.customer} ${item.poCode} ${item.productCode} ${item.productName} ${item.pileYarn}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
    return [...list].sort((a, b) => {
      if (shortageSort === 'ship_asc') {
        return (a.earliestShip || '9999-99-99').localeCompare(b.earliestShip || '9999-99-99');
      }
      return b.shortageKg - a.shortageKg;
    });
  }, [activeCard, isProdMode, reconciliation.shortageOrders, shortageFilter, q, shortageSort]);

  const filteredShortageBuyers = useMemo(() => {
    if (activeCard !== 'fabric_shortage' || isProdMode) return [];
    const map = new Map();
    for (const item of filteredShortageOrders) {
      if (!map.has(item.customer)) {
        map.set(item.customer, {
          customer: item.customer,
          wgtWorksheet: 0,
          wgtInboundWHSW: 0,
          arrangedPendingKg: 0,
          inDyeWipKg: 0,
          neededFabricKg: 0,
          stockKg: 0,
          shortageKg: 0,
          earliestShip: item.earliestShip,
          items: [],
        });
      }
      const b = map.get(item.customer);
      b.wgtWorksheet += item.wgtWorksheet;
      b.wgtInboundWHSW += item.wgtInboundWHSW;
      b.arrangedPendingKg += item.arrangedPendingKg || 0;
      b.inDyeWipKg += item.inDyeWipKg;
      b.neededFabricKg += item.neededFabricKg;
      b.stockKg += item.stockKg;
      b.shortageKg += item.shortageKg;
      if (item.earliestShip && (!b.earliestShip || item.earliestShip < b.earliestShip)) {
        b.earliestShip = item.earliestShip;
      }
      b.items.push(item);
    }
    return Array.from(map.values())
      .map((b) => ({
        ...b,
        coveragePct: b.neededFabricKg > 0 ? Math.min(100, (b.stockKg / b.neededFabricKg) * 100) : 100,
      }))
      .sort((a, b) => {
        if (shortageSort === 'ship_asc') {
          return (a.earliestShip || '9999-99-99').localeCompare(b.earliestShip || '9999-99-99');
        }
        return b.shortageKg - a.shortageKg;
      });
  }, [activeCard, isProdMode, filteredShortageOrders, shortageSort]);

  // Filtered MATCHED stock items (PO mode: Direct POCODE + FABRIC Whole-Roll Split)
  const filteredMatchedItems = useMemo(() => {
    if (activeCard !== 'fabric_matched') return [];
    return reconciliation.matchedOrderItems.filter((item) => {
      if (matchedFilter === 'direct_po' && item.directPoStockKg <= 0.05) return false;
      if (matchedFilter === 'fabric_pool' && !item.hasFabricPool) return false;
      if (!q) return true;
      const hay = `${item.customer} ${item.poCode} ${item.productCode} ${item.productName} ${item.pileYarn}`.toLowerCase();
      return hay.includes(q);
    });
  }, [activeCard, reconciliation.matchedOrderItems, matchedFilter, q]);

  function handleExportCsv() {
    if (showProductCodeTable) {
      const headers = [
        'ProductCode',
        t('buyerName'),
        t('productName'),
        '# PO',
        'WgtWorksheet (kg)',
        `${t('carbon.cardInboundLabel')} (kg)`,
        `${t('carbon.fabricArrangedCol')} (kg)`,
        `${t('carbon.fabricNeedCol')} (kg)`,
        `${t('carbon.fabricSamePoStockCol')} (kg)`,
        `${t('carbon.fabricCrossPoStockCol')} (kg)`,
        `${t('carbon.fabricTotalProdStockCol')} (kg)`,
        t('carbon.fabricRealShortCol'),
        t('carbon.fabricCoverageCol'),
      ];
      const data = filteredProductCodeItems.map((i) => [
        i.productCode,
        i.customers.map((c) => c.customer).join(' / '),
        i.productName,
        i.poCount,
        i.wgtWorksheet.toFixed(2),
        i.wgtInboundWHSW.toFixed(2),
        (i.arrangedPendingKg || 0).toFixed(2),
        i.neededFabricKg.toFixed(2),
        i.samePoStockKg.toFixed(2),
        i.crossPoStockKg.toFixed(2),
        i.totalStockKg.toFixed(2),
        i.shortageAfterProductCodeKg.toFixed(2),
        `${i.coveragePct.toFixed(1)}%`,
      ]);
      downloadCsv(`fabric-by-productcode-customer-${sdate}.csv`, headers, data);
    } else if (activeCard === 'fabric_orphan') {
      const headers = [
        t('buyerName'),
        t('poCode'),
        'ProductCode',
        t('productName'),
        'Color',
        t('yarnType'),
        t('carbon.fabricAcceptDateCol'),
        t('rolls'),
        'WgtInBound (kg)',
        t('carbon.fabricLocationCol'),
        t('carbon.fabricReasonCol'),
      ];
      const data = filteredOrphanItems.map((i) => [
        i.customer,
        i.poCode || '-',
        i.productCode,
        i.productGroupName,
        i.buyerColorName,
        i.pileYarn,
        i.oldestAccept || '-',
        i.rollInBound,
        i.wgtInBound.toFixed(2),
        i.locationText,
        i.reusableByProductCode
          ? t('carbon.fabricReusableBadge')
          : i.reason === 'no_pocode'
          ? t('carbon.fabricNoPoTag')
          : t('carbon.fabricOutsideOrderTag'),
      ]);
      downloadCsv(`fabric-orphan-stock-${sdate}.csv`, headers, data);
    } else if (activeCard === 'fabric_shortage') {
      const headers = [
        t('buyerName'),
        t('poCode'),
        'ProductCode',
        t('productName'),
        t('shippingDate'),
        'WgtWorksheet (kg)',
        `${t('carbon.cardInboundLabel')} (kg)`,
        `${t('carbon.fabricArrangedCol')} (kg)`,
        `${t('carbon.fabricNeedCol')} (kg)`,
        'WgtInBound (kg)',
        t('carbon.fabricShortageCol'),
        t('carbon.fabricCoverageCol'),
      ];
      const data = filteredShortageOrders.map((i) => [
        i.customer,
        i.poCode,
        i.productCode,
        i.productName,
        i.earliestShip || '-',
        i.wgtWorksheet.toFixed(2),
        i.wgtInboundWHSW.toFixed(2),
        (i.arrangedPendingKg || 0).toFixed(2),
        i.neededFabricKg.toFixed(2),
        i.stockKg.toFixed(2),
        i.shortageKg.toFixed(2),
        `${i.coveragePct.toFixed(1)}%`,
      ]);
      downloadCsv(`orders-fabric-shortage-${sdate}.csv`, headers, data);
    } else if (activeCard === 'fabric_matched') {
      const headers = [
        t('buyerName'),
        t('poCode'),
        'ProductCode',
        t('productName'),
        t('shippingDate'),
        'WgtWorksheet (kg)',
        `${t('carbon.fabricArrangedCol')} (kg)`,
        `${t('carbon.fabricNeedCol')} (kg)`,
        t('rolls'),
        'WgtInBound (kg)',
        t('carbon.fabricShortageCol'),
        t('status'),
      ];
      const data = filteredMatchedItems.map((i) => [
        i.customer,
        i.poCode,
        i.productCode,
        i.productName,
        i.earliestShip || '-',
        i.wgtWorksheet.toFixed(2),
        (i.arrangedPendingKg || 0).toFixed(2),
        i.neededFabricKg.toFixed(2),
        i.stockRolls,
        i.stockKg.toFixed(2),
        i.shortageKg.toFixed(2),
        i.isShortage ? t('carbon.fabricNotEnoughTag') : t('carbon.fabricEnoughTag'),
      ]);
      downloadCsv(`fabric-matched-orders-${sdate}.csv`, headers, data);
    }
  }

  // ---- TABLE 0: PRODUCTCODE -> CUSTOMER REFERENCE ----
  if (showProductCodeTable) {
    const totals = filteredProductCodeItems.reduce(
      (acc, x) => {
        acc.wgtWorksheet += x.wgtWorksheet;
        acc.arrangedPendingKg += x.arrangedPendingKg || 0;
        acc.neededFabricKg += x.neededFabricKg;
        acc.samePoStockKg += x.samePoStockKg;
        acc.crossPoStockKg += x.crossPoStockKg;
        acc.fabricPoolKg += x.fabricPoolKg || 0;
        acc.fabricPoolRolls += x.fabricPoolRolls || 0;
        acc.totalStockKg += x.totalStockKg;
        acc.shortageAfterProductCodeKg += x.shortageAfterProductCodeKg;
        return acc;
      },
      {
        wgtWorksheet: 0,
        arrangedPendingKg: 0,
        neededFabricKg: 0,
        samePoStockKg: 0,
        crossPoStockKg: 0,
        fabricPoolKg: 0,
        fabricPoolRolls: 0,
        totalStockKg: 0,
        shortageAfterProductCodeKg: 0,
      }
    );
    const totalCov =
      totals.neededFabricKg > 0
        ? Math.min(100, (totals.totalStockKg / totals.neededFabricKg) * 100)
        : 100;

    return (
      <div className="rounded-xl border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-[#141416] overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-zinc-200 px-4 py-3 dark:border-zinc-800">
          <div className="flex flex-wrap items-center gap-2">
            <Layers className="h-4 w-4 text-blue-600 dark:text-blue-400" />
            <span className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
              {t('carbon.fabricTableProductCodeTitle')}
            </span>

            {/* View Toggle: Customer Reference vs By ProductCode */}
            <div className="flex rounded-lg border border-zinc-200 bg-zinc-50 p-0.5 text-xs font-medium dark:border-zinc-800 dark:bg-zinc-900">
              <button
                type="button"
                onClick={() => setViewMode('customer')}
                className={`rounded-md px-2.5 py-1 transition cursor-pointer ${
                  viewMode === 'customer'
                    ? 'bg-white text-zinc-950 shadow-xs dark:bg-zinc-800 dark:text-white'
                    : 'text-zinc-500 hover:text-zinc-900 dark:text-zinc-400'
                }`}
              >
                {t('carbon.fabricViewByCustRef')} ({filteredProductCodeCustomers.length})
              </button>
              <button
                type="button"
                onClick={() => setViewMode('po')}
                className={`rounded-md px-2.5 py-1 transition cursor-pointer ${
                  viewMode === 'po'
                    ? 'bg-white text-zinc-950 shadow-xs dark:bg-zinc-800 dark:text-white'
                    : 'text-zinc-500 hover:text-zinc-900 dark:text-zinc-400'
                }`}
              >
                {t('carbon.fabricViewByProdCode')} ({filteredProductCodeItems.length})
              </button>
            </div>

            {/* Filter Pills */}
            <div className="flex flex-wrap rounded-lg border border-zinc-200 bg-zinc-50 p-0.5 text-[11px] font-medium dark:border-zinc-800 dark:bg-zinc-900">
              {[
                { id: 'all', label: t('carbon.fabricFilterAllProd') },
                { id: 'has_fabric', label: t('carbon.fabricFilterPool') },
                { id: 'has_cross', label: t('carbon.fabricFilterHasCrossPo') },
                { id: 'still_short', label: t('carbon.fabricFilterStillShort') },
              ].map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setProdFilter(opt.id)}
                  className={`rounded-md px-2 py-1 transition cursor-pointer ${
                    prodFilter === opt.id
                      ? 'bg-white text-zinc-950 shadow-xs dark:bg-zinc-800 dark:text-white'
                      : 'text-zinc-500 hover:text-zinc-900 dark:text-zinc-400'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={t('searchPlaceholder')}
                className="h-8 w-40 rounded-lg border border-zinc-200 bg-white pl-8 pr-2.5 text-xs text-zinc-900 placeholder-zinc-400 focus:border-zinc-400 focus:outline-none dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-100"
              />
            </div>
            <button
              type="button"
              onClick={() => setProdSort((s) => (s === 'stock_desc' ? 'shortage_desc' : 'stock_desc'))}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-2.5 text-xs font-medium text-zinc-600 hover:bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300 cursor-pointer"
            >
              <ArrowUpDown className="h-3.5 w-3.5" />
              <span>{prodSort === 'stock_desc' ? t('carbon.fabricSortStockDesc') : t('carbon.fabricSortShortage')}</span>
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
              onClick={onClose}
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-zinc-200 bg-white text-zinc-500 hover:bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-400 cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          {viewMode === 'customer' ? (
            <table className="w-full text-left text-[13px]">
              <thead>
                <tr className="border-b border-zinc-200 text-xs font-medium text-zinc-500 dark:border-zinc-800 dark:text-zinc-400">
                  <th className="py-2.5 pl-4 pr-2 font-medium">
                    <span className="inline-flex items-center gap-1.5">
                      <Building2 className="h-3.5 w-3.5 text-zinc-400" />
                      {t('buyerName')}
                    </span>
                  </th>
                  <th className="px-2 py-2.5 text-right font-medium whitespace-nowrap"># Mã hàng</th>
                  <th className="px-2 py-2.5 text-right font-medium whitespace-nowrap">Worksheet</th>
                  <th className="px-2 py-2.5 text-right font-medium whitespace-nowrap">{t('carbon.fabricArrangedCol')}</th>
                  <th className="px-2 py-2.5 text-right font-medium whitespace-nowrap">{t('carbon.fabricNeedCol')}</th>
                  <th className="px-2 py-2.5 text-right font-medium whitespace-nowrap">{t('carbon.fabricSamePoStockCol')}</th>
                  <th className="px-2 py-2.5 text-right font-medium whitespace-nowrap">{t('carbon.fabricCrossPoStockCol')}</th>
                  <th className="px-2 py-2.5 text-right font-medium whitespace-nowrap">{t('carbon.fabricTotalProdStockCol')}</th>
                  <th className="px-2 py-2.5 text-right font-medium whitespace-nowrap">{t('carbon.fabricRealShortCol')}</th>
                  <th className="py-2.5 pl-2 pr-4 text-right font-medium whitespace-nowrap">{t('carbon.fabricCoverageCol')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800/70">
                {filteredProductCodeCustomers.map((b) => {
                  const isOpen = Boolean(expanded[`pc-${b.customer}`]);
                  return (
                    <React.Fragment key={b.customer}>
                      <tr
                        onClick={() => toggleRow(`pc-${b.customer}`)}
                        className={`cursor-pointer transition-colors ${
                          isOpen
                            ? 'bg-zinc-50 dark:bg-zinc-900/70'
                            : 'hover:bg-zinc-50/80 dark:hover:bg-zinc-900/50'
                        }`}
                      >
                        <td className="py-3 pl-4 pr-2 max-w-[230px]">
                          <div className="flex items-center gap-2">
                            <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded border border-zinc-200 bg-white text-zinc-500 dark:border-zinc-700 dark:bg-zinc-900">
                              {isOpen ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
                            </span>
                            <span className="truncate font-semibold text-zinc-900 dark:text-zinc-100" title={b.customer}>
                              {b.customer}
                            </span>
                          </div>
                        </td>
                        <td className="px-2 py-3 text-right font-mono tabular-nums text-xs text-zinc-600 dark:text-zinc-400">
                          {formatNumber(b.productCodeCount)}
                        </td>
                        <td className="px-2 py-3 text-right font-mono tabular-nums text-xs text-zinc-600 dark:text-zinc-400 whitespace-nowrap">
                          {formatNumber(b.wgtWorksheet, 1)}
                        </td>
                        <td className="px-2 py-3 text-right font-mono tabular-nums text-xs font-medium text-indigo-700 dark:text-indigo-400 whitespace-nowrap">
                          {formatNumber(b.arrangedPendingKg || 0, 1)}
                        </td>
                        <td className="px-2 py-3 text-right font-mono tabular-nums text-xs font-medium text-zinc-900 dark:text-zinc-100 whitespace-nowrap">
                          {formatNumber(b.neededFabricKg, 1)}
                        </td>
                        <td className="px-2 py-3 text-right font-mono tabular-nums text-xs font-medium text-teal-700 dark:text-teal-400 whitespace-nowrap">
                          {formatNumber(b.samePoStockKg, 1)}
                        </td>
                        <td className="px-2 py-3 text-right font-mono tabular-nums text-xs whitespace-nowrap">
                          <div className="inline-flex flex-wrap items-center justify-end gap-1">
                            {b.crossPoStockKg > 0.05 && (
                              <span className="rounded bg-blue-500/15 px-1.5 py-0.5 font-semibold text-blue-700 dark:text-blue-400">
                                +{formatNumber(b.crossPoStockKg, 1)}
                              </span>
                            )}
                            {b.fabricPoolKg > 0.05 && (
                              <span
                                className="rounded bg-violet-500/15 px-1.5 py-0.5 font-semibold text-violet-700 dark:text-violet-400"
                                title={t('carbon.fabricPoolBadge')}
                              >
                                +{formatNumber(b.fabricPoolKg, 1)} ({b.fabricPoolRolls}c FABRIC)
                              </span>
                            )}
                            {b.crossPoStockKg <= 0.05 && (b.fabricPoolKg || 0) <= 0.05 && (
                              <span className="text-zinc-400">0.0</span>
                            )}
                          </div>
                        </td>
                        <td className="px-2 py-3 text-right font-mono tabular-nums text-xs font-bold text-blue-700 dark:text-blue-400 whitespace-nowrap">
                          {formatNumber(b.totalStockKg, 1)} kg
                        </td>
                        <td className="px-2 py-3 text-right font-mono tabular-nums text-xs whitespace-nowrap">
                          {b.shortageAfterProductCodeKg > 0.5 ? (
                            <span className="font-semibold text-red-700 dark:text-red-400">
                              {formatNumber(b.shortageAfterProductCodeKg, 1)}
                            </span>
                          ) : (
                            <span className="text-emerald-700 dark:text-emerald-400 font-medium">0.0</span>
                          )}
                        </td>
                        <td className="py-3 pl-2 pr-4 text-right whitespace-nowrap">
                          <CoverageBar pct={b.coveragePct} />
                        </td>
                      </tr>

                      {isOpen &&
                        b.items.map((item) => (
                          <tr key={`${b.customer}-${item.productCode}`} className="bg-zinc-50/50 text-xs dark:bg-zinc-900/30">
                            <td className="py-2 pl-12 pr-2 max-w-[270px]">
                              <div className="flex flex-col">
                                <div className="flex items-center gap-1.5">
                                  <span className="rounded border border-zinc-200 bg-white px-1.5 py-0.2 font-mono text-[11px] font-semibold text-zinc-900 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100">
                                    {item.productCode}
                                  </span>
                                  <span className="text-[10px] font-mono text-zinc-400">
                                    {item.poCount} PO
                                  </span>
                                </div>
                                <span className="mt-0.5 truncate text-[11px] text-zinc-500" title={item.productName}>
                                  {item.productName}
                                </span>
                              </div>
                            </td>
                            <td className="px-2 py-2 text-right font-mono text-[11px] text-zinc-400 whitespace-nowrap">
                              {item.earliestShip || '-'}
                            </td>
                            <td className="px-2 py-2 text-right font-mono tabular-nums text-[11px] text-zinc-600 dark:text-zinc-400 whitespace-nowrap">
                              {formatNumber(item.wgtWorksheet, 1)}
                            </td>
                            <td className="px-2 py-2 text-right font-mono tabular-nums text-[11px] text-indigo-700 dark:text-indigo-400 whitespace-nowrap">
                              {formatNumber(item.arrangedPendingKg || 0, 1)}
                            </td>
                            <td className="px-2 py-2 text-right font-mono tabular-nums text-[11px] text-zinc-800 dark:text-zinc-200 whitespace-nowrap">
                              {formatNumber(item.neededFabricKg, 1)}
                            </td>
                            <td className="px-2 py-2 text-right font-mono tabular-nums text-[11px] text-teal-700 dark:text-teal-400 whitespace-nowrap">
                              {formatNumber(item.samePoStockKg, 1)}
                            </td>
                            <td className="px-2 py-2 text-right font-mono tabular-nums text-[11px] whitespace-nowrap">
                              <div className="inline-flex flex-wrap items-center justify-end gap-1">
                                {item.crossPoStockKg > 0.05 && (
                                  <span
                                    className="rounded bg-blue-500/15 px-1.5 py-0.5 font-semibold text-blue-700 dark:text-blue-400"
                                    title={item.crossPoList.join(', ')}
                                  >
                                    +{formatNumber(item.crossPoStockKg, 1)}
                                  </span>
                                )}
                                {item.fabricPoolKg > 0.05 && (
                                  <span
                                    className="rounded bg-violet-500/15 px-1.5 py-0.5 font-semibold text-violet-700 dark:text-violet-400"
                                    title={t('carbon.fabricPoolBadge')}
                                  >
                                    +{formatNumber(item.fabricPoolKg, 1)} ({item.fabricPoolRolls}c FABRIC)
                                  </span>
                                )}
                                {item.crossPoStockKg <= 0.05 && (item.fabricPoolKg || 0) <= 0.05 && (
                                  <span className="text-zinc-400">0.0</span>
                                )}
                              </div>
                            </td>
                            <td className="px-2 py-2 text-right font-mono tabular-nums text-[11px] font-semibold text-blue-700 dark:text-blue-400 whitespace-nowrap">
                              {formatNumber(item.totalStockKg, 1)} kg
                            </td>
                            <td className="px-2 py-2 text-right font-mono tabular-nums text-[11px] whitespace-nowrap">
                              {item.shortageAfterProductCodeKg > 0.5 ? (
                                <span className="font-semibold text-red-700 dark:text-red-400">
                                  {formatNumber(item.shortageAfterProductCodeKg, 1)}
                                </span>
                              ) : (
                                <span className="text-emerald-700 dark:text-emerald-400">0.0</span>
                              )}
                            </td>
                            <td className="py-2 pl-2 pr-4 text-right whitespace-nowrap">
                              <CoverageBar pct={item.coveragePct} />
                            </td>
                          </tr>
                        ))}
                    </React.Fragment>
                  );
                })}
                {filteredProductCodeCustomers.length === 0 && (
                  <tr>
                    <td colSpan={10} className="py-8 text-center text-xs text-zinc-400">
                      {t('noData')}
                    </td>
                  </tr>
                )}
              </tbody>
              <tfoot>
                <tr className="border-t-2 border-zinc-200 bg-zinc-50/90 text-xs font-semibold dark:border-zinc-700 dark:bg-zinc-900/70">
                  <td className="py-2.5 pl-4 pr-2 text-zinc-900 dark:text-zinc-100">
                    {t('carbon.totalRowLabel')} ({filteredProductCodeCustomers.length} {t('carbon.buyersUnit')})
                  </td>
                  <td className="px-2 py-2.5 text-right font-mono tabular-nums text-zinc-700 dark:text-zinc-300">
                    {formatNumber(filteredProductCodeItems.length)}
                  </td>
                  <td className="px-2 py-2.5 text-right font-mono tabular-nums text-zinc-800 dark:text-zinc-200 whitespace-nowrap">
                    {formatNumber(totals.wgtWorksheet, 1)}
                  </td>
                  <td className="px-2 py-2.5 text-right font-mono tabular-nums text-indigo-700 dark:text-indigo-400 whitespace-nowrap">
                    {formatNumber(totals.arrangedPendingKg, 1)}
                  </td>
                  <td className="px-2 py-2.5 text-right font-mono tabular-nums text-zinc-900 dark:text-zinc-100 whitespace-nowrap">
                    {formatNumber(totals.neededFabricKg, 1)}
                  </td>
                  <td className="px-2 py-2.5 text-right font-mono tabular-nums text-teal-700 dark:text-teal-400 whitespace-nowrap">
                    {formatNumber(totals.samePoStockKg, 1)}
                  </td>
                  <td className="px-2 py-2.5 text-right font-mono tabular-nums text-blue-700 dark:text-blue-400 whitespace-nowrap">
                    +{formatNumber(totals.crossPoStockKg + totals.fabricPoolKg, 1)}
                    {totals.fabricPoolKg > 0.05 && (
                      <span className="ml-1 text-[10px] text-violet-700 dark:text-violet-400">
                        ({totals.fabricPoolRolls}c FABRIC)
                      </span>
                    )}
                  </td>
                  <td className="px-2 py-2.5 text-right font-mono tabular-nums font-bold text-blue-700 dark:text-blue-400 whitespace-nowrap">
                    {formatNumber(totals.totalStockKg, 1)} kg
                  </td>
                  <td className="px-2 py-2.5 text-right font-mono tabular-nums font-bold text-red-700 dark:text-red-400 whitespace-nowrap">
                    {formatNumber(totals.shortageAfterProductCodeKg, 1)}
                  </td>
                  <td className="py-2.5 pl-2 pr-4 text-right whitespace-nowrap">
                    <CoverageBar pct={totalCov} />
                  </td>
                </tr>
              </tfoot>
            </table>
          ) : (
            <table className="w-full text-left text-[13px]">
              <thead>
                <tr className="border-b border-zinc-200 text-xs font-medium text-zinc-500 dark:border-zinc-800 dark:text-zinc-400">
                  <th className="py-2.5 pl-4 pr-2 font-medium whitespace-nowrap">ProductCode</th>
                  <th className="px-2 py-2.5 font-medium">{t('buyerName')}</th>
                  <th className="px-2 py-2.5 font-medium">{t('productName')}</th>
                  <th className="px-2 py-2.5 text-right font-medium whitespace-nowrap">{t('carbon.fabricArrangedCol')}</th>
                  <th className="px-2 py-2.5 text-right font-medium whitespace-nowrap">{t('carbon.fabricNeedCol')}</th>
                  <th className="px-2 py-2.5 text-right font-medium whitespace-nowrap">{t('carbon.fabricSamePoStockCol')}</th>
                  <th className="px-2 py-2.5 text-right font-medium whitespace-nowrap">{t('carbon.fabricCrossPoStockCol')}</th>
                  <th className="px-2 py-2.5 text-right font-medium whitespace-nowrap">{t('carbon.fabricTotalProdStockCol')}</th>
                  <th className="px-2 py-2.5 text-right font-medium whitespace-nowrap">{t('carbon.fabricRealShortCol')}</th>
                  <th className="py-2.5 pl-2 pr-4 text-right font-medium whitespace-nowrap">{t('carbon.fabricCoverageCol')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800/70">
                {filteredProductCodeItems.slice(0, 200).map((item) => (
                  <tr key={item.id} className="hover:bg-zinc-50/80 dark:hover:bg-zinc-900/50">
                    <td className="py-2.5 pl-4 pr-2 font-mono text-xs font-semibold text-zinc-900 dark:text-zinc-100 whitespace-nowrap">
                      {item.productCode}
                    </td>
                    <td className="px-2 py-2.5 max-w-[175px] truncate text-xs font-medium text-zinc-800 dark:text-zinc-200" title={item.customers.map((c) => c.customer).join(', ')}>
                      {item.primaryCustomer}
                      {item.customerCount > 1 && (
                        <span className="ml-1 rounded bg-zinc-100 px-1 py-0.5 text-[10px] text-zinc-500 dark:bg-zinc-800">
                          +{item.customerCount - 1}
                        </span>
                      )}
                    </td>
                    <td className="px-2 py-2.5 max-w-[200px] truncate text-xs text-zinc-600 dark:text-zinc-400" title={item.productName}>
                      {item.productName}
                    </td>
                    <td className="px-2 py-2.5 text-right font-mono tabular-nums text-xs text-indigo-700 dark:text-indigo-400 whitespace-nowrap">
                      {formatNumber(item.arrangedPendingKg || 0, 1)}
                    </td>
                    <td className="px-2 py-2.5 text-right font-mono tabular-nums text-xs text-zinc-800 dark:text-zinc-200 whitespace-nowrap">
                      {formatNumber(item.neededFabricKg, 1)}
                    </td>
                    <td className="px-2 py-2.5 text-right font-mono tabular-nums text-xs text-teal-700 dark:text-teal-400 whitespace-nowrap">
                      {formatNumber(item.samePoStockKg, 1)}
                    </td>
                    <td className="px-2 py-2.5 text-right font-mono tabular-nums text-xs whitespace-nowrap">
                      <div className="inline-flex flex-wrap items-center justify-end gap-1">
                        {item.crossPoStockKg > 0.05 && (
                          <span
                            className="rounded bg-blue-500/15 px-1.5 py-0.5 font-semibold text-blue-700 dark:text-blue-400"
                            title={item.crossPoList.join(', ')}
                          >
                            +{formatNumber(item.crossPoStockKg, 1)}
                          </span>
                        )}
                        {item.fabricPoolKg > 0.05 && (
                          <span
                            className="rounded bg-violet-500/15 px-1.5 py-0.5 font-semibold text-violet-700 dark:text-violet-400"
                            title={t('carbon.fabricPoolBadge')}
                          >
                            +{formatNumber(item.fabricPoolKg, 1)} ({item.fabricPoolRolls}c FABRIC)
                          </span>
                        )}
                        {item.crossPoStockKg <= 0.05 && (item.fabricPoolKg || 0) <= 0.05 && (
                          <span className="text-zinc-400">0.0</span>
                        )}
                      </div>
                    </td>
                    <td className="px-2 py-2.5 text-right font-mono tabular-nums text-xs font-bold text-blue-700 dark:text-blue-400 whitespace-nowrap">
                      {formatNumber(item.totalStockKg, 1)} kg
                    </td>
                    <td className="px-2 py-2.5 text-right font-mono tabular-nums text-xs whitespace-nowrap">
                      {item.shortageAfterProductCodeKg > 0.5 ? (
                        <span className="font-semibold text-red-700 dark:text-red-400">
                          {formatNumber(item.shortageAfterProductCodeKg, 1)}
                        </span>
                      ) : (
                        <span className="text-emerald-700 dark:text-emerald-400">0.0</span>
                      )}
                    </td>
                    <td className="py-2.5 pl-2 pr-4 text-right whitespace-nowrap">
                      <CoverageBar pct={item.coveragePct} />
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="border-t-2 border-zinc-200 bg-zinc-50/90 text-xs font-semibold dark:border-zinc-700 dark:bg-zinc-900/70">
                  <td colSpan={3} className="py-2.5 pl-4 pr-2 text-zinc-900 dark:text-zinc-100">
                    {t('carbon.totalRowLabel')} ({filteredProductCodeItems.length} ProductCode)
                  </td>
                  <td className="px-2 py-2.5 text-right font-mono tabular-nums text-indigo-700 dark:text-indigo-400 whitespace-nowrap">
                    {formatNumber(totals.arrangedPendingKg, 1)}
                  </td>
                  <td className="px-2 py-2.5 text-right font-mono tabular-nums text-zinc-900 dark:text-zinc-100 whitespace-nowrap">
                    {formatNumber(totals.neededFabricKg, 1)}
                  </td>
                  <td className="px-2 py-2.5 text-right font-mono tabular-nums text-teal-700 dark:text-teal-400 whitespace-nowrap">
                    {formatNumber(totals.samePoStockKg, 1)}
                  </td>
                  <td className="px-2 py-2.5 text-right font-mono tabular-nums text-blue-700 dark:text-blue-400 whitespace-nowrap">
                    +{formatNumber(totals.crossPoStockKg + totals.fabricPoolKg, 1)}
                    {totals.fabricPoolKg > 0.05 && (
                      <span className="ml-1 text-[10px] text-violet-700 dark:text-violet-400">
                        ({totals.fabricPoolRolls}c FABRIC)
                      </span>
                    )}
                  </td>
                  <td className="px-2 py-2.5 text-right font-mono tabular-nums font-bold text-blue-700 dark:text-blue-400 whitespace-nowrap">
                    {formatNumber(totals.totalStockKg, 1)} kg
                  </td>
                  <td className="px-2 py-2.5 text-right font-mono tabular-nums font-bold text-red-700 dark:text-red-400 whitespace-nowrap">
                    {formatNumber(totals.shortageAfterProductCodeKg, 1)}
                  </td>
                  <td className="py-2.5 pl-2 pr-4 text-right whitespace-nowrap">
                    <CoverageBar pct={totalCov} />
                  </td>
                </tr>
              </tfoot>
            </table>
          )}
        </div>
      </div>
    );
  }

  // ---- TABLE 1: ORPHAN FABRIC STOCK ----
  if (activeCard === 'fabric_orphan') {
    const totalRolls = filteredOrphanItems.reduce((acc, x) => acc + x.rollInBound, 0);
    const totalKg = filteredOrphanItems.reduce((acc, x) => acc + x.wgtInBound, 0);

    return (
      <div className="rounded-xl border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-[#141416] overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-zinc-200 px-4 py-3 dark:border-zinc-800">
          <div className="flex flex-wrap items-center gap-2">
            <AlertTriangle className="h-4 w-4 text-amber-600 dark:text-amber-400" />
            <span className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
              {t('carbon.fabricTableOrphanTitle')}
            </span>

            {/* View Mode */}
            <div className="flex rounded-lg border border-zinc-200 bg-zinc-50 p-0.5 text-xs font-medium dark:border-zinc-800 dark:bg-zinc-900">
              <button
                type="button"
                onClick={() => setViewMode('customer')}
                className={`rounded-md px-2.5 py-1 transition cursor-pointer ${
                  viewMode === 'customer'
                    ? 'bg-white text-zinc-950 shadow-xs dark:bg-zinc-800 dark:text-white'
                    : 'text-zinc-500 hover:text-zinc-900 dark:text-zinc-400'
                }`}
              >
                {t('carbon.fabricViewByCustomer')} ({filteredOrphanBuyers.length})
              </button>
              <button
                type="button"
                onClick={() => setViewMode('po')}
                className={`rounded-md px-2.5 py-1 transition cursor-pointer ${
                  viewMode === 'po'
                    ? 'bg-white text-zinc-950 shadow-xs dark:bg-zinc-800 dark:text-white'
                    : 'text-zinc-500 hover:text-zinc-900 dark:text-zinc-400'
                }`}
              >
                {t('carbon.fabricViewByPo')} ({filteredOrphanItems.length})
              </button>
            </div>

            {/* Reason Filter */}
            <div className="flex flex-wrap rounded-lg border border-zinc-200 bg-zinc-50 p-0.5 text-[11px] font-medium dark:border-zinc-800 dark:bg-zinc-900">
              {[
                { id: 'all', label: t('carbon.fabricAllOrphan') },
                { id: 'dead_orphan', label: t('carbon.fabricFilterDeadOrphan') },
                { id: 'fabric_surplus', label: t('carbon.fabricSurplusBadge') },
                { id: 'outside_orders', label: t('carbon.fabricOutsideOrderTag') },
                { id: 'no_pocode', label: t('carbon.fabricNoPoTag') },
              ].map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setOrphanFilter(opt.id)}
                  className={`rounded-md px-2 py-1 transition cursor-pointer ${
                    orphanFilter === opt.id
                      ? 'bg-white text-zinc-950 shadow-xs dark:bg-zinc-800 dark:text-white'
                      : 'text-zinc-500 hover:text-zinc-900 dark:text-zinc-400'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center gap-1.5">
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
              onClick={onClose}
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-zinc-200 bg-white text-zinc-500 hover:bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-400 cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          {viewMode === 'customer' ? (
            <table className="w-full text-left text-[13px]">
              <thead>
                <tr className="border-b border-zinc-200 text-xs font-medium text-zinc-500 dark:border-zinc-800 dark:text-zinc-400">
                  <th className="py-2.5 pl-4 pr-2 font-medium">
                    <span className="inline-flex items-center gap-1.5">
                      <Building2 className="h-3.5 w-3.5 text-zinc-400" />
                      {t('buyerName')}
                    </span>
                  </th>
                  <th className="px-2.5 py-2.5 text-right font-medium whitespace-nowrap"># PO / Lô</th>
                  <th className="px-2.5 py-2.5 font-medium whitespace-nowrap">{t('carbon.fabricAcceptDateCol')}</th>
                  <th className="px-2.5 py-2.5 text-right font-medium whitespace-nowrap">{t('rolls')}</th>
                  <th className="py-2.5 pl-2.5 pr-4 text-right font-medium whitespace-nowrap">{t('carbon.fabricStockCol')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800/70">
                {filteredOrphanBuyers.map((b) => {
                  const isOpen = Boolean(expanded[b.customer]);
                  return (
                    <React.Fragment key={b.customer}>
                      <tr
                        onClick={() => toggleRow(b.customer)}
                        className={`cursor-pointer transition-colors ${
                          isOpen
                            ? 'bg-zinc-50 dark:bg-zinc-900/70'
                            : 'hover:bg-zinc-50/80 dark:hover:bg-zinc-900/50'
                        }`}
                      >
                        <td className="py-3 pl-4 pr-2 max-w-[280px]">
                          <div className="flex items-center gap-2">
                            <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded border border-zinc-200 bg-white text-zinc-500 dark:border-zinc-700 dark:bg-zinc-900">
                              {isOpen ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
                            </span>
                            <span className="truncate font-semibold text-zinc-900 dark:text-zinc-100" title={b.customer}>
                              {b.customer}
                            </span>
                          </div>
                        </td>
                        <td className="px-2.5 py-3 text-right font-mono tabular-nums text-xs text-zinc-600 dark:text-zinc-400">
                          {formatNumber(b.items.length)}
                        </td>
                        <td className="px-2.5 py-3 font-mono text-xs text-zinc-500 whitespace-nowrap">
                          {b.oldestAccept || '-'}
                        </td>
                        <td className="px-2.5 py-3 text-right font-mono tabular-nums text-xs text-zinc-700 dark:text-zinc-300">
                          {formatNumber(b.rollInBound)}
                        </td>
                        <td className="py-3 pl-2.5 pr-4 text-right font-mono tabular-nums text-xs font-bold text-amber-700 dark:text-amber-400 whitespace-nowrap">
                          {formatNumber(b.wgtInBound, 1)} kg
                        </td>
                      </tr>
                      {isOpen &&
                        b.items.map((item) => (
                          <tr key={item.id} className="bg-zinc-50/50 text-xs dark:bg-zinc-900/30">
                            <td className="py-2 pl-12 pr-2 max-w-[360px]">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="font-mono font-semibold text-zinc-800 dark:text-zinc-200">
                                  {item.poCode || '(Balance)'}
                                </span>
                                {item.productCode && (
                                  <span className="rounded border border-zinc-200 bg-white px-1 py-0.2 font-mono text-[10px] text-zinc-600 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-400">
                                    {item.productCode}
                                  </span>
                                )}
                                <span className="truncate text-zinc-500 dark:text-zinc-400">
                                  {item.productGroupName} {item.buyerColorName && `· ${item.buyerColorName}`}
                                </span>
                              </div>
                            </td>
                            <td className="px-2.5 py-2 text-right whitespace-nowrap">
                              <span
                                className={`inline-flex rounded px-1.5 py-0.5 text-[10px] font-medium ${
                                  item.reusableByProductCode
                                    ? 'bg-blue-500/15 text-blue-700 dark:text-blue-400'
                                    : item.reason === 'fabric_surplus'
                                    ? 'bg-violet-500/15 text-violet-700 dark:text-violet-400'
                                    : item.reason === 'no_pocode'
                                    ? 'bg-red-500/15 text-red-700 dark:text-red-400'
                                    : 'bg-amber-500/15 text-amber-800 dark:text-amber-300'
                                }`}
                              >
                                {item.reusableByProductCode
                                  ? t('carbon.fabricReusableBadge')
                                  : item.reason === 'fabric_surplus'
                                  ? t('carbon.fabricSurplusBadge')
                                  : item.reason === 'no_pocode'
                                  ? t('carbon.fabricNoPoTag')
                                  : t('carbon.fabricOutsideOrderTag')}
                              </span>
                            </td>
                            <td className="px-2.5 py-2 font-mono text-[11px] text-zinc-500 whitespace-nowrap">
                              {item.oldestAccept || '-'}
                            </td>
                            <td className="px-2.5 py-2 text-right font-mono tabular-nums text-[11px] text-zinc-600 dark:text-zinc-400">
                              {formatNumber(item.rollInBound)}
                            </td>
                            <td className="py-2 pl-2.5 pr-4 text-right font-mono tabular-nums text-[11px] font-semibold text-amber-700 dark:text-amber-400 whitespace-nowrap">
                              {formatNumber(item.wgtInBound, 1)} kg
                            </td>
                          </tr>
                        ))}
                    </React.Fragment>
                  );
                })}
                {filteredOrphanBuyers.length === 0 && (
                  <tr>
                    <td colSpan={5} className="py-8 text-center text-xs text-zinc-400">
                      {t('noData')}
                    </td>
                  </tr>
                )}
              </tbody>
              <tfoot>
                <tr className="border-t-2 border-zinc-200 bg-zinc-50/90 text-xs font-semibold dark:border-zinc-700 dark:bg-zinc-900/70">
                  <td className="py-2.5 pl-4 pr-2 text-zinc-900 dark:text-zinc-100">
                    {t('carbon.totalRowLabel')} ({filteredOrphanBuyers.length} {t('carbon.buyersUnit')})
                  </td>
                  <td className="px-2.5 py-2.5 text-right font-mono tabular-nums text-zinc-700 dark:text-zinc-300">
                    {formatNumber(filteredOrphanItems.length)}
                  </td>
                  <td className="px-2.5 py-2.5 text-zinc-400">—</td>
                  <td className="px-2.5 py-2.5 text-right font-mono tabular-nums text-zinc-800 dark:text-zinc-200">
                    {formatNumber(totalRolls)}
                  </td>
                  <td className="py-2.5 pl-2.5 pr-4 text-right font-mono tabular-nums font-bold text-amber-700 dark:text-amber-400 whitespace-nowrap">
                    {formatNumber(totalKg, 1)} kg
                  </td>
                </tr>
              </tfoot>
            </table>
          ) : (
            <table className="w-full text-left text-[13px]">
              <thead>
                <tr className="border-b border-zinc-200 text-xs font-medium text-zinc-500 dark:border-zinc-800 dark:text-zinc-400">
                  <th className="py-2.5 pl-4 pr-2 font-medium whitespace-nowrap">{t('poCode')}</th>
                  <th className="px-2 py-2.5 font-medium whitespace-nowrap">ProductCode</th>
                  <th className="px-2 py-2.5 font-medium">{t('buyerName')}</th>
                  <th className="px-2 py-2.5 font-medium">{t('productName')}</th>
                  <th className="px-2 py-2.5 font-medium whitespace-nowrap">{t('carbon.fabricAcceptDateCol')}</th>
                  <th className="px-2 py-2.5 text-right font-medium whitespace-nowrap">{t('rolls')}</th>
                  <th className="px-2 py-2.5 text-right font-medium whitespace-nowrap">{t('carbon.fabricStockCol')}</th>
                  <th className="py-2.5 pl-2 pr-4 text-right font-medium whitespace-nowrap">{t('carbon.fabricReasonCol')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800/70">
                {filteredOrphanItems.slice(0, 150).map((item) => (
                  <tr key={item.id} className="hover:bg-zinc-50/80 dark:hover:bg-zinc-900/50">
                    <td className="py-2.5 pl-4 pr-2 font-mono text-xs font-semibold text-zinc-900 dark:text-zinc-100 whitespace-nowrap">
                      {item.poCode || '(Balance)'}
                    </td>
                    <td className="px-2 py-2.5 font-mono text-xs text-zinc-600 dark:text-zinc-400 whitespace-nowrap">
                      {item.productCode || '-'}
                    </td>
                    <td className="px-2 py-2.5 max-w-[170px] truncate text-xs text-zinc-700 dark:text-zinc-300" title={item.customer}>
                      {item.customer}
                    </td>
                    <td className="px-2 py-2.5 max-w-[200px] truncate text-xs text-zinc-600 dark:text-zinc-400" title={`${item.productGroupName} ${item.buyerColorName}`}>
                      {item.productGroupName} {item.buyerColorName && `· ${item.buyerColorName}`}
                    </td>
                    <td className="px-2 py-2.5 font-mono text-xs text-zinc-500 whitespace-nowrap">
                      {item.oldestAccept || '-'}
                    </td>
                    <td className="px-2 py-2.5 text-right font-mono tabular-nums text-xs text-zinc-600 dark:text-zinc-400">
                      {formatNumber(item.rollInBound)}
                    </td>
                    <td className="px-2 py-2.5 text-right font-mono tabular-nums text-xs font-bold text-amber-700 dark:text-amber-400 whitespace-nowrap">
                      {formatNumber(item.wgtInBound, 1)} kg
                    </td>
                    <td className="py-2.5 pl-2 pr-4 text-right whitespace-nowrap">
                      <span
                        className={`inline-flex rounded px-1.5 py-0.5 text-[10px] font-medium ${
                          item.reusableByProductCode
                            ? 'bg-blue-500/15 text-blue-700 dark:text-blue-400'
                            : item.reason === 'fabric_surplus'
                            ? 'bg-violet-500/15 text-violet-700 dark:text-violet-400'
                            : item.reason === 'no_pocode'
                            ? 'bg-red-500/15 text-red-700 dark:text-red-400'
                            : 'bg-amber-500/15 text-amber-800 dark:text-amber-300'
                        }`}
                      >
                        {item.reusableByProductCode
                          ? t('carbon.fabricReusableBadge')
                          : item.reason === 'fabric_surplus'
                          ? t('carbon.fabricSurplusBadge')
                          : item.reason === 'no_pocode'
                          ? t('carbon.fabricNoPoTag')
                          : t('carbon.fabricOutsideOrderTag')}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="border-t-2 border-zinc-200 bg-zinc-50/90 text-xs font-semibold dark:border-zinc-700 dark:bg-zinc-900/70">
                  <td colSpan={5} className="py-2.5 pl-4 pr-2 text-zinc-900 dark:text-zinc-100">
                    {t('carbon.totalRowLabel')} ({filteredOrphanItems.length} PO)
                  </td>
                  <td className="px-2 py-2.5 text-right font-mono tabular-nums text-zinc-800 dark:text-zinc-200">
                    {formatNumber(totalRolls)}
                  </td>
                  <td className="px-2 py-2.5 text-right font-mono tabular-nums font-bold text-amber-700 dark:text-amber-400 whitespace-nowrap">
                    {formatNumber(totalKg, 1)} kg
                  </td>
                  <td />
                </tr>
              </tfoot>
            </table>
          )}
        </div>
      </div>
    );
  }

  // ---- TABLE 2: ORDERS WITH INSUFFICIENT FABRIC (PO MODE) ----
  if (activeCard === 'fabric_shortage') {
    const totals = filteredShortageOrders.reduce(
      (acc, x) => {
        acc.wgtWorksheet += x.wgtWorksheet;
        acc.wgtInboundWHSW += x.wgtInboundWHSW;
        acc.arrangedPendingKg += x.arrangedPendingKg || 0;
        acc.inDyeWipKg += x.inDyeWipKg;
        acc.neededFabricKg += x.neededFabricKg;
        acc.stockKg += x.stockKg;
        acc.shortageKg += x.shortageKg;
        return acc;
      },
      { wgtWorksheet: 0, wgtInboundWHSW: 0, arrangedPendingKg: 0, inDyeWipKg: 0, neededFabricKg: 0, stockKg: 0, shortageKg: 0 }
    );
    const totalCov = totals.neededFabricKg > 0 ? Math.min(100, (totals.stockKg / totals.neededFabricKg) * 100) : 100;

    return (
      <div className="rounded-xl border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-[#141416] overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-zinc-200 px-4 py-3 dark:border-zinc-800">
          <div className="flex flex-wrap items-center gap-2">
            <PackageX className="h-4 w-4 text-red-600 dark:text-red-400" />
            <span className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
              {t('carbon.fabricTableShortageTitle')}
            </span>

            {/* View Mode */}
            <div className="flex rounded-lg border border-zinc-200 bg-zinc-50 p-0.5 text-xs font-medium dark:border-zinc-800 dark:bg-zinc-900">
              <button
                type="button"
                onClick={() => setViewMode('customer')}
                className={`rounded-md px-2.5 py-1 transition cursor-pointer ${
                  viewMode === 'customer'
                    ? 'bg-white text-zinc-950 shadow-xs dark:bg-zinc-800 dark:text-white'
                    : 'text-zinc-500 hover:text-zinc-900 dark:text-zinc-400'
                }`}
              >
                {t('carbon.fabricViewByCustomer')} ({filteredShortageBuyers.length})
              </button>
              <button
                type="button"
                onClick={() => setViewMode('po')}
                className={`rounded-md px-2.5 py-1 transition cursor-pointer ${
                  viewMode === 'po'
                    ? 'bg-white text-zinc-950 shadow-xs dark:bg-zinc-800 dark:text-white'
                    : 'text-zinc-500 hover:text-zinc-900 dark:text-zinc-400'
                }`}
              >
                {t('carbon.fabricViewByPo')} ({filteredShortageOrders.length})
              </button>
            </div>

            {/* Partial vs Zero Filter */}
            <div className="flex rounded-lg border border-zinc-200 bg-zinc-50 p-0.5 text-[11px] font-medium dark:border-zinc-800 dark:bg-zinc-900">
              {[
                { id: 'all', label: t('carbon.fabricAllShortage') },
                { id: 'partial', label: t('carbon.fabricPartialShortage') },
                { id: 'none', label: t('carbon.fabricZeroStock') },
              ].map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setShortageFilter(opt.id)}
                  className={`rounded-md px-2 py-1 transition cursor-pointer ${
                    shortageFilter === opt.id
                      ? 'bg-white text-zinc-950 shadow-xs dark:bg-zinc-800 dark:text-white'
                      : 'text-zinc-500 hover:text-zinc-900 dark:text-zinc-400'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={t('searchPlaceholder')}
                className="h-8 w-40 rounded-lg border border-zinc-200 bg-white pl-8 pr-2.5 text-xs text-zinc-900 placeholder-zinc-400 focus:border-zinc-400 focus:outline-none dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-100"
              />
            </div>
            <button
              type="button"
              onClick={() => setShortageSort((s) => (s === 'shortage_desc' ? 'ship_asc' : 'shortage_desc'))}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-2.5 text-xs font-medium text-zinc-600 hover:bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300 cursor-pointer"
            >
              <ArrowUpDown className="h-3.5 w-3.5" />
              <span>{shortageSort === 'shortage_desc' ? t('carbon.fabricSortShortage') : t('carbon.fabricSortShip')}</span>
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
              onClick={onClose}
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-zinc-200 bg-white text-zinc-500 hover:bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-400 cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          {viewMode === 'customer' ? (
            <table className="w-full text-left text-[13px]">
              <thead>
                <tr className="border-b border-zinc-200 text-xs font-medium text-zinc-500 dark:border-zinc-800 dark:text-zinc-400">
                  <th className="py-2.5 pl-4 pr-2 font-medium">
                    <span className="inline-flex items-center gap-1.5">
                      <Building2 className="h-3.5 w-3.5 text-zinc-400" />
                      {t('buyerName')}
                    </span>
                  </th>
                  <th className="px-2 py-2.5 text-right font-medium whitespace-nowrap"># PO</th>
                  <th className="px-2 py-2.5 font-medium whitespace-nowrap">{t('earliestShipCol')}</th>
                  <th className="px-2 py-2.5 text-right font-medium whitespace-nowrap">Worksheet</th>
                  <th className="px-2 py-2.5 text-right font-medium whitespace-nowrap">{t('carbon.cardInboundLabel')}</th>
                  <th className="px-2 py-2.5 text-right font-medium whitespace-nowrap">{t('carbon.fabricArrangedCol')}</th>
                  <th className="px-2 py-2.5 text-right font-medium whitespace-nowrap">{t('carbon.fabricNeedCol')}</th>
                  <th className="px-2 py-2.5 text-right font-medium whitespace-nowrap">{t('carbon.fabricStockCol')}</th>
                  <th className="px-2 py-2.5 text-right font-medium whitespace-nowrap">{t('carbon.fabricShortageCol')}</th>
                  <th className="py-2.5 pl-2 pr-4 text-right font-medium whitespace-nowrap">{t('carbon.fabricCoverageCol')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800/70">
                {filteredShortageBuyers.map((b) => {
                  const isOpen = Boolean(expanded[b.customer]);
                  return (
                    <React.Fragment key={b.customer}>
                      <tr
                        onClick={() => toggleRow(b.customer)}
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
                            <span className="truncate font-semibold text-zinc-900 dark:text-zinc-100" title={b.customer}>
                              {b.customer}
                            </span>
                          </div>
                        </td>
                        <td className="px-2 py-3 text-right font-mono tabular-nums text-xs text-zinc-600 dark:text-zinc-400">
                          {formatNumber(b.items.length)}
                        </td>
                        <td className="px-2 py-3 font-mono text-xs text-zinc-600 dark:text-zinc-400 whitespace-nowrap">
                          {b.earliestShip || '-'}
                        </td>
                        <td className="px-2 py-3 text-right font-mono tabular-nums text-xs text-zinc-700 dark:text-zinc-300 whitespace-nowrap">
                          {formatNumber(b.wgtWorksheet, 1)}
                        </td>
                        <td className="px-2 py-3 text-right font-mono tabular-nums text-xs text-emerald-700 dark:text-emerald-400 whitespace-nowrap">
                          {formatNumber(b.wgtInboundWHSW, 1)}
                        </td>
                        <td className="px-2 py-3 text-right font-mono tabular-nums text-xs font-medium text-indigo-700 dark:text-indigo-400 whitespace-nowrap">
                          {formatNumber(b.arrangedPendingKg || 0, 1)}
                        </td>
                        <td className="px-2 py-3 text-right font-mono tabular-nums text-xs font-medium text-zinc-900 dark:text-zinc-100 whitespace-nowrap">
                          {formatNumber(b.neededFabricKg, 1)}
                        </td>
                        <td className="px-2 py-3 text-right font-mono tabular-nums text-xs font-medium text-teal-700 dark:text-teal-400 whitespace-nowrap">
                          {formatNumber(b.stockKg, 1)}
                        </td>
                        <td className="px-2 py-3 text-right font-mono tabular-nums text-xs font-bold text-red-700 dark:text-red-400 whitespace-nowrap">
                          {formatNumber(b.shortageKg, 1)} kg
                        </td>
                        <td className="py-3 pl-2 pr-4 text-right whitespace-nowrap">
                          <CoverageBar pct={b.coveragePct} />
                        </td>
                      </tr>
                      {isOpen &&
                        b.items.map((item) => (
                          <tr key={item.id} className="bg-zinc-50/50 text-xs dark:bg-zinc-900/30">
                            <td className="py-2 pl-12 pr-2 max-w-[260px]">
                              <div className="flex flex-col">
                                <div className="flex items-center gap-1.5">
                                  <span className="font-mono font-semibold text-zinc-800 dark:text-zinc-200">
                                    {item.poCode}
                                  </span>
                                  {item.productCode && (
                                    <span className="rounded border border-zinc-200 bg-white px-1 py-0.2 font-mono text-[10px] text-zinc-500 dark:border-zinc-700 dark:bg-zinc-900">
                                      {item.productCode}
                                    </span>
                                  )}
                                </div>
                                <span className="truncate text-[11px] text-zinc-500" title={item.productName}>
                                  {item.productName}
                                </span>
                              </div>
                            </td>
                            <td className="px-2 py-2 text-right font-mono text-[11px] text-zinc-500">
                              {item.orderCount}
                            </td>
                            <td className="px-2 py-2 font-mono text-[11px] text-zinc-500 whitespace-nowrap">
                              {item.earliestShip || '-'}
                            </td>
                            <td className="px-2 py-2 text-right font-mono tabular-nums text-[11px] text-zinc-600 dark:text-zinc-400 whitespace-nowrap">
                              {formatNumber(item.wgtWorksheet, 1)}
                            </td>
                            <td className="px-2 py-2 text-right font-mono tabular-nums text-[11px] text-emerald-700 dark:text-emerald-400 whitespace-nowrap">
                              {formatNumber(item.wgtInboundWHSW, 1)}
                            </td>
                            <td className="px-2 py-2 text-right font-mono tabular-nums text-[11px] text-indigo-700 dark:text-indigo-400 whitespace-nowrap">
                              {formatNumber(item.arrangedPendingKg || 0, 1)}
                            </td>
                            <td className="px-2 py-2 text-right font-mono tabular-nums text-[11px] text-zinc-800 dark:text-zinc-200 whitespace-nowrap">
                              {formatNumber(item.neededFabricKg, 1)}
                            </td>
                            <td className="px-2 py-2 text-right font-mono tabular-nums text-[11px] text-teal-700 dark:text-teal-400 whitespace-nowrap">
                              {formatNumber(item.stockKg, 1)}
                            </td>
                            <td className="px-2 py-2 text-right font-mono tabular-nums text-[11px] font-semibold text-red-700 dark:text-red-400 whitespace-nowrap">
                              {formatNumber(item.shortageKg, 1)} kg
                            </td>
                            <td className="py-2 pl-2 pr-4 text-right whitespace-nowrap">
                              <CoverageBar pct={item.coveragePct} />
                            </td>
                          </tr>
                        ))}
                    </React.Fragment>
                  );
                })}
                {filteredShortageBuyers.length === 0 && (
                  <tr>
                    <td colSpan={10} className="py-8 text-center text-xs text-zinc-400">
                      {t('noData')}
                    </td>
                  </tr>
                )}
              </tbody>
              <tfoot>
                <tr className="border-t-2 border-zinc-200 bg-zinc-50/90 text-xs font-semibold dark:border-zinc-700 dark:bg-zinc-900/70">
                  <td className="py-2.5 pl-4 pr-2 text-zinc-900 dark:text-zinc-100">
                    {t('carbon.totalRowLabel')} ({filteredShortageBuyers.length} {t('carbon.buyersUnit')})
                  </td>
                  <td className="px-2 py-2.5 text-right font-mono tabular-nums text-zinc-700 dark:text-zinc-300">
                    {formatNumber(filteredShortageOrders.length)}
                  </td>
                  <td className="px-2 py-2.5 text-zinc-400">—</td>
                  <td className="px-2 py-2.5 text-right font-mono tabular-nums text-zinc-800 dark:text-zinc-200 whitespace-nowrap">
                    {formatNumber(totals.wgtWorksheet, 1)}
                  </td>
                  <td className="px-2 py-2.5 text-right font-mono tabular-nums text-emerald-700 dark:text-emerald-400 whitespace-nowrap">
                    {formatNumber(totals.wgtInboundWHSW, 1)}
                  </td>
                  <td className="px-2 py-2.5 text-right font-mono tabular-nums text-indigo-700 dark:text-indigo-400 whitespace-nowrap">
                    {formatNumber(totals.arrangedPendingKg, 1)}
                  </td>
                  <td className="px-2 py-2.5 text-right font-mono tabular-nums text-zinc-900 dark:text-zinc-100 whitespace-nowrap">
                    {formatNumber(totals.neededFabricKg, 1)}
                  </td>
                  <td className="px-2 py-2.5 text-right font-mono tabular-nums text-teal-700 dark:text-teal-400 whitespace-nowrap">
                    {formatNumber(totals.stockKg, 1)}
                  </td>
                  <td className="px-2 py-2.5 text-right font-mono tabular-nums font-bold text-red-700 dark:text-red-400 whitespace-nowrap">
                    {formatNumber(totals.shortageKg, 1)} kg
                  </td>
                  <td className="py-2.5 pl-2 pr-4 text-right whitespace-nowrap">
                    <CoverageBar pct={totalCov} />
                  </td>
                </tr>
              </tfoot>
            </table>
          ) : (
            <table className="w-full text-left text-[13px]">
              <thead>
                <tr className="border-b border-zinc-200 text-xs font-medium text-zinc-500 dark:border-zinc-800 dark:text-zinc-400">
                  <th className="py-2.5 pl-4 pr-2 font-medium whitespace-nowrap">{t('poCode')}</th>
                  <th className="px-2 py-2.5 font-medium whitespace-nowrap">ProductCode</th>
                  <th className="px-2 py-2.5 font-medium">{t('buyerName')}</th>
                  <th className="px-2 py-2.5 font-medium">{t('productName')}</th>
                  <th className="px-2 py-2.5 font-medium whitespace-nowrap">{t('shippingDate')}</th>
                  <th className="px-2 py-2.5 text-right font-medium whitespace-nowrap">{t('carbon.fabricArrangedCol')}</th>
                  <th className="px-2 py-2.5 text-right font-medium whitespace-nowrap">{t('carbon.fabricNeedCol')}</th>
                  <th className="px-2 py-2.5 text-right font-medium whitespace-nowrap">{t('carbon.fabricStockCol')}</th>
                  <th className="px-2 py-2.5 text-right font-medium whitespace-nowrap">{t('carbon.fabricShortageCol')}</th>
                  <th className="py-2.5 pl-2 pr-4 text-right font-medium whitespace-nowrap">{t('carbon.fabricCoverageCol')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800/70">
                {filteredShortageOrders.slice(0, 150).map((item) => (
                  <tr key={item.id} className="hover:bg-zinc-50/80 dark:hover:bg-zinc-900/50">
                    <td className="py-2.5 pl-4 pr-2 font-mono text-xs font-semibold text-zinc-900 dark:text-zinc-100 whitespace-nowrap">
                      {item.poCode}
                    </td>
                    <td className="px-2 py-2.5 font-mono text-xs text-zinc-600 dark:text-zinc-400 whitespace-nowrap">
                      {item.productCode || '-'}
                    </td>
                    <td className="px-2 py-2.5 max-w-[165px] truncate text-xs text-zinc-700 dark:text-zinc-300" title={item.customer}>
                      {item.customer}
                    </td>
                    <td className="px-2 py-2.5 max-w-[190px] truncate text-xs text-zinc-600 dark:text-zinc-400" title={item.productName}>
                      {item.productName}
                    </td>
                    <td className="px-2 py-2.5 font-mono text-xs text-zinc-600 dark:text-zinc-400 whitespace-nowrap">
                      {item.earliestShip || '-'}
                    </td>
                    <td className="px-2 py-2.5 text-right font-mono tabular-nums text-xs text-indigo-700 dark:text-indigo-400 whitespace-nowrap">
                      {formatNumber(item.arrangedPendingKg || 0, 1)}
                    </td>
                    <td className="px-2 py-2.5 text-right font-mono tabular-nums text-xs font-medium text-zinc-900 dark:text-zinc-100 whitespace-nowrap">
                      {formatNumber(item.neededFabricKg, 1)}
                    </td>
                    <td className="px-2 py-2.5 text-right font-mono tabular-nums text-xs font-medium text-teal-700 dark:text-teal-400 whitespace-nowrap">
                      {formatNumber(item.stockKg, 1)}
                    </td>
                    <td className="px-2 py-2.5 text-right font-mono tabular-nums text-xs font-bold text-red-700 dark:text-red-400 whitespace-nowrap">
                      {formatNumber(item.shortageKg, 1)} kg
                    </td>
                    <td className="py-2.5 pl-2 pr-4 text-right whitespace-nowrap">
                      <CoverageBar pct={item.coveragePct} />
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="border-t-2 border-zinc-200 bg-zinc-50/90 text-xs font-semibold dark:border-zinc-700 dark:bg-zinc-900/70">
                  <td colSpan={5} className="py-2.5 pl-4 pr-2 text-zinc-900 dark:text-zinc-100">
                    {t('carbon.totalRowLabel')} ({filteredShortageOrders.length} PO)
                  </td>
                  <td className="px-2 py-2.5 text-right font-mono tabular-nums text-indigo-700 dark:text-indigo-400 whitespace-nowrap">
                    {formatNumber(totals.arrangedPendingKg, 1)}
                  </td>
                  <td className="px-2 py-2.5 text-right font-mono tabular-nums text-zinc-900 dark:text-zinc-100 whitespace-nowrap">
                    {formatNumber(totals.neededFabricKg, 1)}
                  </td>
                  <td className="px-2 py-2.5 text-right font-mono tabular-nums text-teal-700 dark:text-teal-400 whitespace-nowrap">
                    {formatNumber(totals.stockKg, 1)}
                  </td>
                  <td className="px-2 py-2.5 text-right font-mono tabular-nums font-bold text-red-700 dark:text-red-400 whitespace-nowrap">
                    {formatNumber(totals.shortageKg, 1)} kg
                  </td>
                  <td className="py-2.5 pl-2 pr-4 text-right whitespace-nowrap">
                    <CoverageBar pct={totalCov} />
                  </td>
                </tr>
              </tfoot>
            </table>
          )}
        </div>
      </div>
    );
  }

  // ---- TABLE 3: MATCHED FABRIC STOCK BY PO ----
  const matchedTotalRolls = filteredMatchedItems.reduce((a, x) => a + x.stockRolls, 0);
  const matchedTotalStock = filteredMatchedItems.reduce((a, x) => a + x.stockKg, 0);
  const matchedTotalOrder = filteredMatchedItems.reduce((a, x) => a + x.wgtWorksheet, 0);
  const matchedTotalArranged = filteredMatchedItems.reduce((a, x) => a + (x.arrangedPendingKg || 0), 0);

  return (
    <div className="rounded-xl border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-[#141416] overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-zinc-200 px-4 py-3 dark:border-zinc-800">
        <div className="flex flex-wrap items-center gap-2">
          <PackageCheck className="h-4 w-4 text-teal-600 dark:text-teal-400" />
          <span className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
            {t('carbon.fabricTableMatchedTitle')}
          </span>
          <span className="rounded-full border border-zinc-200 bg-zinc-50 px-2 py-0.5 font-mono text-[11px] font-medium text-zinc-600 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300">
            {filteredMatchedItems.length} PO
          </span>
          <div className="flex rounded-lg border border-zinc-200 bg-zinc-50 p-0.5 text-[11px] font-medium dark:border-zinc-800 dark:bg-zinc-900">
            {[
              { id: 'all', label: t('carbon.fabricMatchedAll') },
              { id: 'direct_po', label: t('carbon.fabricMatchedDirectPo') },
              { id: 'fabric_pool', label: t('carbon.fabricPoolBadge') },
            ].map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setMatchedFilter(opt.id)}
                className={`rounded-md px-2 py-1 transition cursor-pointer ${
                  matchedFilter === opt.id
                    ? 'bg-white text-zinc-950 shadow-xs dark:bg-zinc-800 dark:text-white'
                    : 'text-zinc-500 hover:text-zinc-900 dark:text-zinc-400'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
        <div className="flex items-center gap-1.5">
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
            onClick={onClose}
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
              <th className="py-2.5 pl-4 pr-2 font-medium whitespace-nowrap">{t('poCode')}</th>
              <th className="px-2 py-2.5 font-medium whitespace-nowrap">ProductCode</th>
              <th className="px-2 py-2.5 font-medium">{t('buyerName')}</th>
              <th className="px-2 py-2.5 font-medium">{t('productName')}</th>
              <th className="px-2 py-2.5 font-medium whitespace-nowrap">{t('shippingDate')}</th>
              <th className="px-2 py-2.5 text-right font-medium whitespace-nowrap">Worksheet</th>
              <th className="px-2 py-2.5 text-right font-medium whitespace-nowrap">{t('carbon.fabricArrangedCol')}</th>
              <th className="px-2 py-2.5 text-right font-medium whitespace-nowrap">{t('rolls')}</th>
              <th className="px-2 py-2.5 text-right font-medium whitespace-nowrap">{t('carbon.fabricStockCol')}</th>
              <th className="py-2.5 pl-2 pr-4 text-right font-medium whitespace-nowrap">{t('status')}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800/70">
            {filteredMatchedItems.slice(0, 150).map((item) => (
              <tr key={item.id} className="hover:bg-zinc-50/80 dark:hover:bg-zinc-900/50">
                <td className="py-2.5 pl-4 pr-2 font-mono text-xs font-semibold text-zinc-900 dark:text-zinc-100 whitespace-nowrap">
                  {item.poCode}
                </td>
                <td className="px-2 py-2.5 font-mono text-xs text-zinc-600 dark:text-zinc-400 whitespace-nowrap">
                  {item.productCode || '-'}
                </td>
                <td className="px-2 py-2.5 max-w-[170px] truncate text-xs text-zinc-700 dark:text-zinc-300" title={item.customer}>
                  {item.customer}
                </td>
                <td className="px-2 py-2.5 max-w-[200px] truncate text-xs text-zinc-600 dark:text-zinc-400" title={item.productName}>
                  {item.productName}
                </td>
                <td className="px-2 py-2.5 font-mono text-xs text-zinc-500 whitespace-nowrap">
                  {item.earliestShip || '-'}
                </td>
                <td className="px-2 py-2.5 text-right font-mono tabular-nums text-xs text-zinc-700 dark:text-zinc-300 whitespace-nowrap">
                  {formatNumber(item.wgtWorksheet, 1)}
                </td>
                <td className="px-2 py-2.5 text-right font-mono tabular-nums text-xs text-indigo-700 dark:text-indigo-400 whitespace-nowrap">
                  {formatNumber(item.arrangedPendingKg || 0, 1)}
                </td>
                <td className="px-2 py-2.5 text-right font-mono tabular-nums text-xs text-zinc-600 dark:text-zinc-400">
                  {formatNumber(item.stockRolls)}
                </td>
                <td className="px-2 py-2.5 text-right font-mono tabular-nums text-xs font-semibold text-teal-700 dark:text-teal-400 whitespace-nowrap">
                  <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                    <span>{formatNumber(item.stockKg, 1)} kg</span>
                    {item.hasFabricPool && (
                      <span
                        className="rounded bg-violet-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-violet-700 dark:text-violet-400"
                        title={t('carbon.fabricPoolBadge')}
                      >
                        +{item.fabricPoolRolls}c FABRIC
                      </span>
                    )}
                  </div>
                </td>
                <td className="py-2.5 pl-2 pr-4 text-right whitespace-nowrap">
                  {item.isShortage ? (
                    <span className="inline-flex rounded bg-red-500/15 px-2 py-0.5 font-mono text-[11px] font-medium text-red-700 dark:text-red-400">
                      {t('carbon.fabricNotEnoughTag')} (−{formatNumber(item.shortageKg, 0)} kg)
                    </span>
                  ) : (
                    <span className="inline-flex rounded bg-emerald-500/15 px-2 py-0.5 text-[11px] font-medium text-emerald-700 dark:text-emerald-400">
                      {t('carbon.fabricEnoughTag')}
                    </span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr className="border-t-2 border-zinc-200 bg-zinc-50/90 text-xs font-semibold dark:border-zinc-700 dark:bg-zinc-900/70">
              <td colSpan={5} className="py-2.5 pl-4 pr-2 text-zinc-900 dark:text-zinc-100">
                {t('carbon.totalRowLabel')} ({filteredMatchedItems.length} PO)
              </td>
              <td className="px-2 py-2.5 text-right font-mono tabular-nums text-zinc-900 dark:text-zinc-100 whitespace-nowrap">
                {formatNumber(matchedTotalOrder, 1)}
              </td>
              <td className="px-2 py-2.5 text-right font-mono tabular-nums text-indigo-700 dark:text-indigo-400 whitespace-nowrap">
                {formatNumber(matchedTotalArranged, 1)}
              </td>
              <td className="px-2 py-2.5 text-right font-mono tabular-nums text-zinc-800 dark:text-zinc-200">
                {formatNumber(matchedTotalRolls)}
              </td>
              <td className="px-2 py-2.5 text-right font-mono tabular-nums font-bold text-teal-700 dark:text-teal-400 whitespace-nowrap">
                {formatNumber(matchedTotalStock, 1)} kg
              </td>
              <td />
            </tr>
          </tfoot>
        </table>
      </div>
    </div>
  );
}

function CoverageBar({ pct }) {
  const clamped = Math.max(0, Math.min(100, pct));
  const barColor =
    clamped >= 70
      ? 'bg-emerald-600 dark:bg-emerald-400'
      : clamped > 0
      ? 'bg-amber-500 dark:bg-amber-400'
      : 'bg-red-500 dark:bg-red-400';
  const textColor =
    clamped >= 70
      ? 'text-emerald-700 dark:text-emerald-400'
      : clamped > 0
      ? 'text-amber-700 dark:text-amber-400'
      : 'text-red-700 dark:text-red-400';

  return (
    <div className="inline-flex items-center justify-end gap-2">
      <div className="h-2 w-16 overflow-hidden rounded-full bg-zinc-200/90 dark:bg-zinc-800">
        <div className={`h-full rounded-full ${barColor}`} style={{ width: `${clamped}%` }} />
      </div>
      <span className={`w-11 text-right font-mono text-xs font-semibold tabular-nums ${textColor}`}>
        {pct.toFixed(1)}%
      </span>
    </div>
  );
}
