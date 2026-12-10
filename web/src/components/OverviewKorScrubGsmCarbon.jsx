import React, { useMemo } from 'react';
import {
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  Tooltip,
  ComposedChart,
  Bar,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Legend,
} from 'recharts';
import { ChevronDown, ChevronUp } from 'lucide-react';
import { GSM_BUCKETS, formatNumber, getOrderFabricMetrics } from '../utils/dataParser';

export default function OverviewKorScrubGsmCarbon({
  rows,
  stockByOrderId,
  activeCard,
  selectedGsmBucket,
  onSelectCard,
  onSelectGsmBucket,
  korScrubDetailSlot = null,
  t,
}) {
  const data = useMemo(() => {
    let totalWgt = 0;
    const kor = { count: 0, orderKg: 0, deliveredKg: 0, arrangedPendingKg: 0, neededFabricKg: 0, stockKg: 0 };
    const scrub = { count: 0, orderKg: 0, deliveredKg: 0, arrangedPendingKg: 0, neededFabricKg: 0, stockKg: 0 };
    const gsmMap = new Map(
      GSM_BUCKETS.map((b) => [
        b.key,
        { ...b, count: 0, orderKg: 0, deliveredKg: 0, arrangedPendingKg: 0, neededFabricKg: 0, stockKg: 0 },
      ])
    );

    for (const r of rows) {
      const rowStock = stockByOrderId?.get(r.id) || 0;
      const { arrangedPendingKg, neededFabricKg } = getOrderFabricMetrics(r);
      totalWgt += r.wgtWorksheet;

      if (r.korScrubGroup === 'KOR') {
        kor.count++;
        kor.orderKg += r.wgtWorksheet;
        kor.deliveredKg += r.wgtInboundWHSW;
        kor.arrangedPendingKg += arrangedPendingKg;
        kor.neededFabricKg += neededFabricKg;
        kor.stockKg += rowStock;
      } else if (r.korScrubGroup === 'SCRUB') {
        scrub.count++;
        scrub.orderKg += r.wgtWorksheet;
        scrub.deliveredKg += r.wgtInboundWHSW;
        scrub.arrangedPendingKg += arrangedPendingKg;
        scrub.neededFabricKg += neededFabricKg;
        scrub.stockKg += rowStock;
      }

      const bucket = gsmMap.get(r.gsmBucket);
      if (bucket) {
        bucket.count++;
        bucket.orderKg += r.wgtWorksheet;
        bucket.deliveredKg += r.wgtInboundWHSW;
        bucket.arrangedPendingKg += arrangedPendingKg;
        bucket.neededFabricKg += neededFabricKg;
        bucket.stockKg += rowStock;
      }
    }

    const finalize = (obj) => {
      const remainingKg = Math.max(0, obj.orderKg - obj.deliveredKg);
      const stockAppliedKg = Math.min(obj.neededFabricKg, obj.stockKg);
      const shortageKg = Math.max(0, obj.neededFabricKg - obj.stockKg);
      const pctDone = obj.orderKg > 0 ? (obj.deliveredKg / obj.orderKg) * 100 : 0;
      const pctArranged = obj.orderKg > 0 ? (obj.arrangedPendingKg / obj.orderKg) * 100 : 0;
      const pctStock = obj.orderKg > 0 ? (obj.stockKg / obj.orderKg) * 100 : 0;
      const sharePct = totalWgt > 0 ? (obj.orderKg / totalWgt) * 100 : 0;
      return { ...obj, remainingKg, stockAppliedKg, shortageKg, pctDone, pctArranged, pctStock, sharePct };
    };

    const gsmRows = GSM_BUCKETS.map((b) => finalize(gsmMap.get(b.key)));

    return {
      totalWgt,
      kor: finalize(kor),
      scrub: finalize(scrub),
      gsmRows,
    };
  }, [rows, stockByOrderId]);

  function cardCls(isActive) {
    return `group flex flex-col justify-between rounded-xl border p-4 text-left transition cursor-pointer ${
      isActive
        ? 'border-zinc-400 bg-zinc-50/90 shadow-xs dark:border-zinc-500 dark:bg-zinc-900/90'
        : 'border-zinc-200 bg-white hover:border-zinc-400 dark:border-zinc-800 dark:bg-[#18181b] dark:hover:border-zinc-600'
    }`;
  }

  const gsmChartData = data.gsmRows.map((g) => ({
    label: g.label,
    key: g.key,
    orderKg: Math.round(g.orderKg),
    deliveredKg: Math.round(g.deliveredKg),
    arrangedPendingKg: Math.round(g.arrangedPendingKg),
    stockKg: Math.round(g.stockKg),
    shortageKg: Math.round(g.shortageKg),
    pctDone: g.pctDone,
    pctArranged: g.pctArranged,
    pctStock: g.pctStock,
    sharePct: g.sharePct,
  }));

  return (
    <div className="space-y-4">
      {/* Row A: Hàng Xuất Hàn & Bông tắm 3-State Donuts (Giao may · Tồn kho vải · Thiếu vải) */}
      <div className="grid gap-4 md:grid-cols-2">
        <SegmentDonutCard
          title={t('carbon.korCardTitle')}
          subtitle={t('carbon.korCardSub')}
          stats={data.kor}
          primaryColor="#059669"
          tag={`${t('carbon.korCardTitle')} + Kho vải`}
          active={activeCard === 'kor'}
          actionLabel={activeCard === 'kor' ? t('viewingNow') : t('carbon.clickKorTable')}
          onClick={() => onSelectCard('kor')}
          className={cardCls(activeCard === 'kor')}
          t={t}
        />

        <SegmentDonutCard
          title={t('carbon.scrubCardTitle')}
          subtitle={t('carbon.scrubCardSub')}
          stats={data.scrub}
          primaryColor="#0d9488"
          tag="Body Scrub + Kho vải"
          active={activeCard === 'scrub'}
          actionLabel={activeCard === 'scrub' ? t('viewingNow') : t('carbon.clickScrubTable')}
          onClick={() => onSelectCard('scrub')}
          className={cardCls(activeCard === 'scrub')}
          t={t}
        />
      </div>

      {/* Inline Detail Table opens IMMEDIATELY below Kor & Body Scrub Donuts */}
      {korScrubDetailSlot}

      {/* Row B: Full-Width Carbon GSM ComposedChart (Order · Delivered · Fabric Stock + Shortage Line) */}
      <div className="rounded-xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-[#18181b]">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <h3 className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
              {t('carbon.gsmChartTitle')}
            </h3>
            <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
              {t('carbon.gsmChartSub')}
            </p>
          </div>
          <button
            type="button"
            onClick={() => onSelectCard('gsm')}
            className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-medium transition cursor-pointer ${
              activeCard === 'gsm'
                ? 'border-zinc-400 bg-zinc-100 text-zinc-950 dark:border-zinc-500 dark:bg-zinc-800 dark:text-white'
                : 'border-zinc-200 bg-zinc-50 text-zinc-700 hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300'
            }`}
          >
            <span>{activeCard === 'gsm' ? t('viewingNow') : t('carbon.clickGsmTable')}</span>
            {activeCard === 'gsm' ? (
              <ChevronUp className="h-3.5 w-3.5" />
            ) : (
              <ChevronDown className="h-3.5 w-3.5" />
            )}
          </button>
        </div>

        {/* High-Contrast ComposedChart: Bars (Order / Delivered / Fabric Stock) + Inside Line (Shortage) */}
        <div className="mt-3 h-64 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart
              data={gsmChartData}
              margin={{ top: 8, right: 16, left: 4, bottom: 4 }}
              barGap={3}
            >
              <CartesianGrid strokeDasharray="3 3" stroke="#e4e4e7" vertical={false} />
              <XAxis
                dataKey="label"
                tick={{ fontSize: 11, fill: '#71717a', fontFamily: 'Geist Mono, monospace' }}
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
                  const p = payload[0].payload;
                  return (
                    <div className="rounded-lg border border-zinc-200 bg-white px-3 py-2.5 text-xs shadow-md dark:border-zinc-700 dark:bg-zinc-900">
                      <div className="mb-1.5 font-semibold text-zinc-900 dark:text-zinc-100">
                        GSM {p.label}
                        <span className="ml-1.5 font-mono text-[10px] font-normal text-zinc-400">
                          ({p.sharePct.toFixed(1)}% {t('carbon.shareOfFactoryOrder')})
                        </span>
                      </div>
                      <div className="space-y-1 font-mono text-[11px]">
                        <div className="flex items-center justify-between gap-4">
                          <span className="inline-flex items-center gap-1.5 font-sans text-zinc-600 dark:text-zinc-300">
                            <span className="h-2 w-2 rounded-sm bg-slate-400" />
                            {t('carbon.orderWeightLabel')}
                          </span>
                          <strong className="text-zinc-900 dark:text-zinc-100">
                            {formatNumber(p.orderKg, 0)} kg
                          </strong>
                        </div>
                        <div className="flex items-center justify-between gap-4">
                          <span className="inline-flex items-center gap-1.5 font-sans text-zinc-600 dark:text-zinc-300">
                            <span className="h-2 w-2 rounded-sm bg-emerald-600" />
                            {t('carbon.deliveredSewingLabel')}
                          </span>
                          <strong className="text-emerald-700 dark:text-emerald-400">
                            {formatNumber(p.deliveredKg, 0)} kg ({p.pctDone.toFixed(1)}%)
                          </strong>
                        </div>
                        <div className="flex items-center justify-between gap-4">
                          <span className="inline-flex items-center gap-1.5 font-sans text-zinc-600 dark:text-zinc-300">
                            <span className="h-2 w-2 rounded-sm bg-indigo-500" />
                            {t('carbon.fabricBalanceArranged')}
                          </span>
                          <strong className="text-indigo-700 dark:text-indigo-400">
                            {formatNumber(p.arrangedPendingKg, 0)} kg ({p.pctArranged.toFixed(1)}%)
                          </strong>
                        </div>
                        <div className="flex items-center justify-between gap-4">
                          <span className="inline-flex items-center gap-1.5 font-sans text-zinc-600 dark:text-zinc-300">
                            <span className="h-2 w-2 rounded-sm bg-blue-600" />
                            {t('carbon.fabricInStockLabel')}
                          </span>
                          <strong className="text-blue-700 dark:text-blue-400">
                            {formatNumber(p.stockKg, 0)} kg ({p.pctStock.toFixed(1)}%)
                          </strong>
                        </div>
                        <div className="flex items-center justify-between gap-4">
                          <span className="inline-flex items-center gap-1.5 font-sans text-zinc-600 dark:text-zinc-300">
                            <span className="h-2 w-2 rounded-full bg-orange-600" />
                            {t('carbon.fabricShortageLine')}
                          </span>
                          <strong className="text-orange-600 dark:text-orange-400">
                            {formatNumber(p.shortageKg, 0)} kg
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
                dataKey="orderKg"
                name={t('carbon.orderWeightLabel')}
                fill="#94a3b8"
                radius={[4, 4, 0, 0]}
                maxBarSize={28}
                isAnimationActive={false}
              />
              <Bar
                dataKey="deliveredKg"
                name={t('carbon.deliveredSewingLabel')}
                fill="#059669"
                radius={[4, 4, 0, 0]}
                maxBarSize={28}
                isAnimationActive={false}
              />
              <Bar
                dataKey="stockKg"
                name={t('carbon.fabricInStockLabel')}
                fill="#2563eb"
                radius={[4, 4, 0, 0]}
                maxBarSize={28}
                isAnimationActive={false}
              />
              <Line
                type="monotone"
                dataKey="shortageKg"
                name={t('carbon.fabricShortageLine')}
                stroke="#ea580c"
                strokeWidth={2.5}
                dot={{ r: 4.5, fill: '#ea580c', stroke: '#ffffff', strokeWidth: 1.5 }}
                activeDot={{ r: 6, fill: '#ea580c', stroke: '#ffffff', strokeWidth: 2 }}
                isAnimationActive={false}
              />
            </ComposedChart>
          </ResponsiveContainer>
        </div>

        {/* 6 Interactive GSM Mini-Cards (with Order, Delivered, Fabric Stock & 2-segment progress bar) */}
        <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
          {data.gsmRows.map((g) => {
            const isSelected = activeCard === 'gsm' && selectedGsmBucket === g.key;
            const stockBarPct = g.orderKg > 0 ? (g.stockAppliedKg / g.orderKg) * 100 : 0;
            return (
              <button
                key={g.key}
                type="button"
                onClick={() => onSelectGsmBucket(g.key)}
                className={`rounded-lg border p-2.5 text-left transition cursor-pointer ${
                  isSelected
                    ? 'border-emerald-600 bg-emerald-50/50 dark:border-emerald-400 dark:bg-emerald-950/30'
                    : 'border-zinc-200/80 bg-zinc-50/60 hover:border-zinc-400 dark:border-zinc-800 dark:bg-zinc-900/50 dark:hover:border-zinc-600'
                }`}
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="font-mono text-xs font-bold text-zinc-900 dark:text-zinc-100">
                    {g.label}
                  </span>
                  <span className="font-mono text-[10px] text-zinc-400">
                    {g.sharePct.toFixed(1)}%
                  </span>
                </div>
                <div className="mt-1 font-mono text-[11px] font-semibold tabular-nums text-zinc-800 dark:text-zinc-200">
                  {formatNumber(g.orderKg, 0)} kg
                </div>
                <div className="flex items-center justify-between gap-1 font-mono text-[10px] tabular-nums">
                  <span className="text-emerald-700 dark:text-emerald-400">
                    {formatNumber(g.deliveredKg, 0)}
                  </span>
                  <span className="font-semibold text-blue-700 dark:text-blue-400">
                    {t('carbon.fabricStockShort')}: {formatNumber(g.stockKg, 0)}
                  </span>
                </div>
                <div className="mt-1.5 flex items-center gap-1.5">
                  <div className="flex h-1.5 flex-1 overflow-hidden rounded-full bg-zinc-200 dark:bg-zinc-800">
                    <div
                      className="h-full bg-emerald-600 dark:bg-emerald-400"
                      style={{ width: `${Math.min(100, Math.max(0, g.pctDone))}%` }}
                    />
                    {g.pctArranged > 0 && (
                      <div
                        className="h-full bg-indigo-500 dark:bg-indigo-400"
                        style={{
                          width: `${Math.min(Math.max(0, 100 - g.pctDone), g.pctArranged)}%`,
                        }}
                      />
                    )}
                    {stockBarPct > 0 && (
                      <div
                        className="h-full bg-blue-600 dark:bg-blue-400"
                        style={{
                          width: `${Math.min(Math.max(0, 100 - g.pctDone - g.pctArranged), stockBarPct)}%`,
                        }}
                      />
                    )}
                  </div>
                  <span className="font-mono text-[10px] font-bold text-zinc-700 dark:text-zinc-300">
                    {g.pctDone.toFixed(0)}%
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}

function SegmentDonutCard({
  title,
  subtitle,
  stats,
  primaryColor,
  tag,
  active,
  actionLabel,
  onClick,
  className,
  t,
}) {
  // 4-State Donut: Delivered to Sewing (Emerald/Teal) + Prepared WgtArrange (Indigo) + Fabric WH Stock (Blue) + Remaining Shortage (Zinc)
  const slices = [
    { name: t('carbon.deliveredSewingLabel'), value: Math.round(stats.deliveredKg), color: primaryColor },
    { name: t('carbon.fabricBalanceArranged'), value: Math.round(stats.arrangedPendingKg || 0), color: '#6366f1' },
    { name: t('carbon.fabricInStockLabel'), value: Math.round(stats.stockAppliedKg), color: '#2563eb' },
    { name: t('carbon.fabricShortageCol'), value: Math.round(stats.shortageKg), color: '#e4e4e7' },
  ].filter((s) => s.value > 0);
  const safeSlices = slices.length > 0 ? slices : [{ name: 'Empty', value: 1, color: '#e4e4e7' }];

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={onClick}
      onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && onClick()}
      className={className}
    >
      <div>
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">{title}</h3>
            <p className="truncate text-[11px] text-zinc-500 dark:text-zinc-400" title={subtitle}>
              {subtitle}
            </p>
          </div>
          <span className="shrink-0 rounded-md border border-zinc-200 bg-zinc-50 px-2 py-0.5 font-mono text-[11px] font-semibold text-zinc-700 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300">
            {stats.sharePct.toFixed(1)}% {t('carbon.shareOfFactoryOrder')}
          </span>
        </div>

        <div className="mt-3.5 flex items-center gap-5">
          {/* 3-State Donut Ring */}
          <div className="relative h-[116px] w-[116px] shrink-0">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={safeSlices}
                  dataKey="value"
                  nameKey="name"
                  cx="50%"
                  cy="50%"
                  innerRadius={37}
                  outerRadius={54}
                  paddingAngle={safeSlices.length > 1 ? 2 : 0}
                  stroke="none"
                  isAnimationActive={false}
                >
                  {safeSlices.map((s, idx) => (
                    <Cell key={idx} fill={s.color} />
                  ))}
                </Pie>
                <Tooltip
                  formatter={(v) => [`${formatNumber(v, 0)} kg`, '']}
                  contentStyle={{ borderRadius: 10, borderColor: '#e4e4e7', fontSize: 11, padding: '6px 10px' }}
                />
              </PieChart>
            </ResponsiveContainer>
            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
              <span className="font-mono text-sm font-bold leading-tight text-zinc-950 dark:text-zinc-50 tabular-nums">
                {stats.pctDone.toFixed(1)}%
              </span>
              <span className="mt-0.5 text-[9px] font-medium text-zinc-500 dark:text-zinc-400">
                {t('completed')}
              </span>
            </div>
          </div>

          {/* Metrics beside Donut: Order, Delivered, Fabric Stock, Shortage */}
          <div className="flex-1 space-y-1.5 text-xs min-w-0">
            <div className="flex items-center justify-between gap-2">
              <span className="text-zinc-500 dark:text-zinc-400">{t('carbon.orderWeightLabel')}</span>
              <span className="font-mono font-semibold tabular-nums text-zinc-950 dark:text-zinc-50">
                {formatNumber(stats.orderKg, 1)} kg
              </span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-zinc-600 dark:text-zinc-300">
                <span className="h-2 w-2 rounded-full" style={{ backgroundColor: primaryColor }} />
                {t('carbon.deliveredSewingLabel')}
              </span>
              <span className="font-mono font-semibold tabular-nums text-emerald-700 dark:text-emerald-400">
                {formatNumber(stats.deliveredKg, 1)} kg ({stats.pctDone.toFixed(1)}%)
              </span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-zinc-600 dark:text-zinc-300">
                <span className="h-2 w-2 rounded-full bg-indigo-500" />
                {t('carbon.fabricArrangedCol')}
              </span>
              <span className="font-mono font-semibold tabular-nums text-indigo-700 dark:text-indigo-400">
                {formatNumber(stats.arrangedPendingKg || 0, 1)} kg ({(stats.pctArranged || 0).toFixed(1)}%)
              </span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-zinc-600 dark:text-zinc-300">
                <span className="h-2 w-2 rounded-full bg-blue-600" />
                {t('carbon.fabricInStockLabel')}
              </span>
              <span className="font-mono font-semibold tabular-nums text-blue-700 dark:text-blue-400">
                {formatNumber(stats.stockKg, 1)} kg ({stats.pctStock.toFixed(1)}%)
              </span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-zinc-500 dark:text-zinc-400">
                <span className="h-2 w-2 rounded-full bg-zinc-300 dark:bg-zinc-700" />
                {t('carbon.fabricShortageCol')}
              </span>
              <span className="font-mono font-medium tabular-nums text-orange-600 dark:text-orange-400">
                {formatNumber(stats.shortageKg, 1)} kg
              </span>
            </div>
            <div className="pt-0.5 text-[11px] font-mono text-zinc-400">
              {formatNumber(stats.count)} {t('orders')}
            </div>
          </div>
        </div>
      </div>

      <div className="mt-4 flex items-center justify-between gap-2 border-t border-zinc-100 pt-2.5 text-[11px] dark:border-zinc-800">
        <span className="rounded border border-zinc-200/80 bg-zinc-50 px-1.5 py-0.5 font-mono text-[10px] text-zinc-500 dark:border-zinc-700/80 dark:bg-zinc-900 dark:text-zinc-400">
          {tag}
        </span>
        <span className="inline-flex items-center gap-1 font-medium text-zinc-700 group-hover:text-zinc-950 dark:text-zinc-300 dark:group-hover:text-white">
          {actionLabel}
          {active ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
        </span>
      </div>
    </div>
  );
}
