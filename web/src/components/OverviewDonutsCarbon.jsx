import React, { useMemo } from 'react';
import { ResponsiveContainer, PieChart, Pie, Cell, Tooltip } from 'recharts';
import { ChevronDown, ChevronUp } from 'lucide-react';
import { formatNumber } from '../utils/dataParser';

const COLOR_SWATCH = {
  PD: '#0d9488',
  YD: '#7c3aed',
  OTHER_TYPE: '#f59e0b',
  WHITE: '#0284c7',
  'MC.WHITE': '#06b6d4',
  IVORY: '#d97706',
  ARRANGED: '#6366f1',
  FABRIC_STOCK: '#2563eb',
  OTHER_COLOR: '#d4d4d8',
  REMAINING: '#e4e4e7',
};

export default function OverviewDonutsCarbon({
  rows,
  stockByOrderId,
  activeCard,
  onSelectCard,
  t,
}) {
  const analytics = useMemo(() => {
    let totalWgt = 0;
    let totalStock = 0;
    let pdWgt = 0;
    let pdStock = 0;
    let ydWgt = 0;
    let ydStock = 0;
    let otherTypeWgt = 0;
    let otherTypeStock = 0;

    const shades = {
      WHITE: { count: 0, orderKg: 0, dyedKg: 0, arrangedNotDyedKg: 0, inboundKg: 0, stockKg: 0 },
      'MC.WHITE': { count: 0, orderKg: 0, dyedKg: 0, arrangedNotDyedKg: 0, inboundKg: 0, stockKg: 0 },
      IVORY: { count: 0, orderKg: 0, dyedKg: 0, arrangedNotDyedKg: 0, inboundKg: 0, stockKg: 0 },
      OTHER: { count: 0, orderKg: 0, dyedKg: 0, arrangedNotDyedKg: 0, inboundKg: 0, stockKg: 0 },
    };

    for (const r of rows) {
      const rowStock = stockByOrderId?.get(r.id) || 0;
      const rowArrangedNotDyed = Math.max(
        0,
        Math.min(r.wgtWorksheet, Math.max(r.wgtArrange, r.wgtProduct)) -
          Math.min(r.wgtWorksheet, r.wgtProduct)
      );
      totalWgt += r.wgtWorksheet;
      totalStock += rowStock;

      if (r.productType === 'PD') {
        pdWgt += r.wgtWorksheet;
        pdStock += rowStock;
      } else if (r.productType === 'YD') {
        ydWgt += r.wgtWorksheet;
        ydStock += rowStock;
      } else {
        otherTypeWgt += r.wgtWorksheet;
        otherTypeStock += rowStock;
      }

      const grp = shades[r.whiteColorGroup] ? r.whiteColorGroup : 'OTHER';
      shades[grp].count++;
      shades[grp].orderKg += r.wgtWorksheet;
      shades[grp].dyedKg += r.wgtProduct;
      shades[grp].arrangedNotDyedKg += rowArrangedNotDyed;
      shades[grp].inboundKg += r.wgtInboundWHSW;
      shades[grp].stockKg += rowStock;
    }

    const pdPct = totalWgt > 0 ? (pdWgt / totalWgt) * 100 : 0;
    const ydPct = totalWgt > 0 ? (ydWgt / totalWgt) * 100 : 0;
    const otherTypePct = totalWgt > 0 ? (otherTypeWgt / totalWgt) * 100 : 0;

    const whiteOrderTotal = shades.WHITE.orderKg + shades['MC.WHITE'].orderKg + shades.IVORY.orderKg;
    const whiteDyedTotal = shades.WHITE.dyedKg + shades['MC.WHITE'].dyedKg + shades.IVORY.dyedKg;
    const whiteArrangedNotDyedTotal =
      shades.WHITE.arrangedNotDyedKg + shades['MC.WHITE'].arrangedNotDyedKg + shades.IVORY.arrangedNotDyedKg;
    const whiteStockTotal = shades.WHITE.stockKg + shades['MC.WHITE'].stockKg + shades.IVORY.stockKg;
    const whiteCountTotal = shades.WHITE.count + shades['MC.WHITE'].count + shades.IVORY.count;
    const whiteSharePct = totalWgt > 0 ? (whiteOrderTotal / totalWgt) * 100 : 0;
    const whiteDyedPct = whiteOrderTotal > 0 ? (whiteDyedTotal / whiteOrderTotal) * 100 : 0;
    const whiteRemainingAfterArrange = Math.max(0, whiteOrderTotal - whiteDyedTotal - whiteArrangedNotDyedTotal);
    const whiteStockApplied = Math.min(whiteRemainingAfterArrange, whiteStockTotal);
    const whiteShortageKg = Math.max(0, whiteRemainingAfterArrange - whiteStockApplied);

    const pdYdSlices = [
      { name: 'PD', value: Math.round(pdWgt), pct: pdPct, color: COLOR_SWATCH.PD },
      { name: 'YD', value: Math.round(ydWgt), pct: ydPct, color: COLOR_SWATCH.YD },
      ...(otherTypeWgt > 0
        ? [{ name: 'Other', value: Math.round(otherTypeWgt), pct: otherTypePct, color: COLOR_SWATCH.OTHER_TYPE }]
        : []),
    ].filter((s) => s.value > 0);

    const whiteTotalSlices = [
      { name: 'WHITE', value: Math.round(shades.WHITE.orderKg), color: COLOR_SWATCH.WHITE },
      { name: 'MC.WHITE', value: Math.round(shades['MC.WHITE'].orderKg), color: COLOR_SWATCH['MC.WHITE'] },
      { name: 'IVORY', value: Math.round(shades.IVORY.orderKg), color: COLOR_SWATCH.IVORY },
      { name: t('carbon.otherColorsLabel'), value: Math.round(shades.OTHER.orderKg), color: COLOR_SWATCH.OTHER_COLOR },
    ].filter((s) => s.value > 0);

    // 4-State Donut for White Group: Dyed (shade colors) + Prepared WgtArrange (indigo) + Fabric WH Stock (royal blue) + Remaining Shortage (zinc)
    const whiteDyedSlices = [
      { name: `WHITE (${t('carbon.dyedDoneLabel')})`, value: Math.round(shades.WHITE.dyedKg), color: COLOR_SWATCH.WHITE },
      { name: `MC.WHITE (${t('carbon.dyedDoneLabel')})`, value: Math.round(shades['MC.WHITE'].dyedKg), color: COLOR_SWATCH['MC.WHITE'] },
      { name: `IVORY (${t('carbon.dyedDoneLabel')})`, value: Math.round(shades.IVORY.dyedKg), color: COLOR_SWATCH.IVORY },
      ...(whiteArrangedNotDyedTotal > 0
        ? [{ name: t('carbon.fabricBalanceArranged'), value: Math.round(whiteArrangedNotDyedTotal), color: COLOR_SWATCH.ARRANGED }]
        : []),
      ...(whiteStockApplied > 0
        ? [{ name: t('carbon.fabricInStockLabel'), value: Math.round(whiteStockApplied), color: COLOR_SWATCH.FABRIC_STOCK }]
        : []),
      { name: t('carbon.notDyedYetLabel'), value: Math.round(whiteShortageKg), color: COLOR_SWATCH.REMAINING },
    ].filter((s) => s.value > 0);

    const shadeRows = ['WHITE', 'MC.WHITE', 'IVORY'].map((key) => {
      const s = shades[key];
      const dyedPct = s.orderKg > 0 ? (s.dyedKg / s.orderKg) * 100 : 0;
      const stockApplied = Math.min(Math.max(0, s.orderKg - s.dyedKg), s.stockKg);
      const stockBarPct = s.orderKg > 0 ? (stockApplied / s.orderKg) * 100 : 0;
      return {
        key,
        color: COLOR_SWATCH[key],
        count: s.count,
        orderKg: s.orderKg,
        dyedKg: s.dyedKg,
        stockKg: s.stockKg,
        sharePct: totalWgt > 0 ? (s.orderKg / totalWgt) * 100 : 0,
        dyedPct,
        stockBarPct,
      };
    });

    return {
      totalStock,
      pdWgt,
      pdStock,
      ydWgt,
      ydStock,
      otherTypeWgt,
      otherTypeStock,
      pdPct,
      ydPct,
      otherTypePct,
      shades,
      shadeRows,
      whiteOrderTotal,
      whiteStockTotal,
      whiteCountTotal,
      whiteSharePct,
      whiteDyedPct,
      pdYdSlices,
      whiteTotalSlices,
      whiteDyedSlices,
    };
  }, [rows, stockByOrderId, t]);

  function cardClass(isActive) {
    return `group flex flex-col justify-between rounded-xl border p-4 text-left transition cursor-pointer ${
      isActive
        ? 'border-zinc-400 bg-zinc-50/90 shadow-xs dark:border-zinc-500 dark:bg-zinc-900/90'
        : 'border-zinc-200 bg-white hover:border-zinc-400 dark:border-zinc-800 dark:bg-[#18181b] dark:hover:border-zinc-600'
    }`;
  }

  return (
    <div className="grid gap-4 lg:grid-cols-3">
      {/* Donut 1: Total Order PD % vs YD % + Fabric Warehouse Stock */}
      <div
        role="button"
        tabIndex={0}
        onClick={() => onSelectCard('pdyd')}
        onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && onSelectCard('pdyd')}
        className={cardClass(activeCard === 'pdyd')}
      >
        <div>
          <div className="flex items-start justify-between gap-2">
            <div>
              <h3 className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                {t('carbon.donutPdYdTitle')}
              </h3>
              <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                {t('carbon.donutPdYdSub')}
              </p>
            </div>
            <span className="shrink-0 rounded-md border border-blue-500/25 bg-blue-500/10 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-blue-700 dark:text-blue-400">
              {t('carbon.fabricStockShort')}: {formatNumber(analytics.totalStock, 0)} kg
            </span>
          </div>

          <div className="mt-3 flex items-center gap-3">
            <DonutRing
              data={analytics.pdYdSlices}
              centerTop={`${analytics.pdPct.toFixed(1)}%`}
              centerBottom="PD"
            />

            <div className="flex-1 space-y-2 text-xs min-w-0">
              <LegendRow
                color={COLOR_SWATCH.PD}
                label="PD"
                kg={analytics.pdWgt}
                pct={analytics.pdPct}
                stockKg={analytics.pdStock}
                stockLabel={t('carbon.fabricStockShort')}
              />
              <LegendRow
                color={COLOR_SWATCH.YD}
                label="YD"
                kg={analytics.ydWgt}
                pct={analytics.ydPct}
                stockKg={analytics.ydStock}
                stockLabel={t('carbon.fabricStockShort')}
              />
              {analytics.otherTypeWgt > 0 && (
                <LegendRow
                  color={COLOR_SWATCH.OTHER_TYPE}
                  label="Other"
                  kg={analytics.otherTypeWgt}
                  pct={analytics.otherTypePct}
                  stockKg={analytics.otherTypeStock}
                  stockLabel={t('carbon.fabricStockShort')}
                />
              )}
            </div>
          </div>
        </div>

        <CardFooterAction
          tag="PD / YD + Kho vải"
          label={activeCard === 'pdyd' ? t('viewingNow') : t('carbon.clickPdYdTable')}
          active={activeCard === 'pdyd'}
        />
      </div>

      {/* Donut 2: Total WHITE / MC.WHITE / IVORY vs Total Order + Fabric Stock */}
      <div
        role="button"
        tabIndex={0}
        onClick={() => onSelectCard('white_total')}
        onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && onSelectCard('white_total')}
        className={cardClass(activeCard === 'white_total')}
      >
        <div>
          <div className="flex items-start justify-between gap-2">
            <div>
              <h3 className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                {t('carbon.donutWhiteTotalTitle')}
              </h3>
              <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                {t('carbon.donutWhiteTotalSub')}
              </p>
            </div>
            <span className="shrink-0 rounded-md border border-blue-500/25 bg-blue-500/10 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-blue-700 dark:text-blue-400">
              {t('carbon.fabricStockShort')}: {formatNumber(analytics.whiteStockTotal, 0)} kg
            </span>
          </div>

          <div className="mt-3 flex items-center gap-3">
            <DonutRing
              data={analytics.whiteTotalSlices}
              centerTop={`${analytics.whiteSharePct.toFixed(1)}%`}
              centerBottom={`${(analytics.whiteOrderTotal / 1000).toFixed(1)}t`}
            />

            <div className="flex-1 space-y-1.5 text-xs min-w-0">
              {analytics.shadeRows.map((s) => (
                <LegendRow
                  key={s.key}
                  color={s.color}
                  label={s.key}
                  kg={s.orderKg}
                  pct={s.sharePct}
                  stockKg={s.stockKg}
                  stockLabel={t('carbon.fabricStockShort')}
                />
              ))}
              <div className="border-t border-zinc-100 pt-1.5 dark:border-zinc-800">
                <LegendRow
                  color={COLOR_SWATCH.OTHER_COLOR}
                  label={t('carbon.otherColorsLabel')}
                  kg={analytics.shades.OTHER.orderKg}
                  pct={Math.max(0, 100 - analytics.whiteSharePct)}
                  muted
                />
              </div>
            </div>
          </div>
        </div>

        <CardFooterAction
          tag={`WgtWorksheet · ${analytics.whiteCountTotal} ${t('orders')}`}
          label={activeCard === 'white_total' ? t('viewingNow') : t('carbon.clickWhiteTotalTable')}
          active={activeCard === 'white_total'}
        />
      </div>

      {/* Donut 3: Dyed + Fabric Stock of WHITE / MC.WHITE / IVORY */}
      <div
        role="button"
        tabIndex={0}
        onClick={() => onSelectCard('white_dyed')}
        onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && onSelectCard('white_dyed')}
        className={cardClass(activeCard === 'white_dyed')}
      >
        <div>
          <div className="flex items-start justify-between gap-2">
            <div>
              <h3 className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                {t('carbon.donutWhiteDyedTitle')}
              </h3>
              <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                {t('carbon.donutWhiteDyedSub')}
              </p>
            </div>
            <span className="inline-flex shrink-0 items-center gap-1 rounded-md border border-blue-500/25 bg-blue-500/10 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-blue-700 dark:text-blue-400">
              <span className="h-1.5 w-1.5 rounded-full bg-blue-600" />
              {t('carbon.fabricStockShort')}
            </span>
          </div>

          <div className="mt-3 flex items-center gap-3">
            <DonutRing
              data={analytics.whiteDyedSlices}
              centerTop={`${analytics.whiteDyedPct.toFixed(1)}%`}
              centerBottom={t('carbon.dyedDoneLabel')}
            />

            <div className="flex-1 space-y-2.5 min-w-0">
              {analytics.shadeRows.map((s) => (
                <div key={s.key} className="space-y-1">
                  <div className="flex items-center justify-between gap-2 text-[11px]">
                    <span className="inline-flex items-center gap-1.5 font-mono font-semibold text-zinc-800 dark:text-zinc-200 whitespace-nowrap">
                      <span
                        className="h-2 w-2 shrink-0 rounded-full"
                        style={{ backgroundColor: s.color }}
                      />
                      {s.key}
                    </span>
                    <span className="font-mono tabular-nums text-[11px] font-bold text-zinc-900 dark:text-zinc-100 whitespace-nowrap">
                      {s.dyedPct.toFixed(1)}%
                    </span>
                  </div>
                  {/* 2-segment bar: Dyed + Fabric WH Stock */}
                  <div className="flex h-1.5 w-full overflow-hidden rounded-full bg-zinc-200 dark:bg-zinc-800">
                    <div
                      className="h-full transition-all duration-500"
                      style={{
                        width: `${Math.min(100, s.dyedPct)}%`,
                        backgroundColor: s.color,
                      }}
                    />
                    {s.stockBarPct > 0 && (
                      <div
                        className="h-full bg-blue-600 dark:bg-blue-400"
                        style={{
                          width: `${Math.min(Math.max(0, 100 - s.dyedPct), s.stockBarPct)}%`,
                        }}
                      />
                    )}
                  </div>
                  <div className="flex items-center justify-between gap-1 font-mono tabular-nums text-[10px] text-zinc-500 dark:text-zinc-400">
                    <span>
                      {formatNumber(s.dyedKg, 0)} / {formatNumber(s.orderKg, 0)} kg
                    </span>
                    {s.stockKg > 0.5 && (
                      <span className="font-semibold text-blue-700 dark:text-blue-400">
                        {t('carbon.fabricStockShort')}: {formatNumber(s.stockKg, 0)}
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        <CardFooterAction
          tag="WgtProduct + Kho vải"
          label={activeCard === 'white_dyed' ? t('viewingNow') : t('carbon.clickWhiteDyedTable')}
          active={activeCard === 'white_dyed'}
        />
      </div>
    </div>
  );
}

function CardFooterAction({ tag, label, active }) {
  return (
    <div className="mt-4 flex items-center justify-between gap-2 border-t border-zinc-100 pt-2.5 text-[11px] dark:border-zinc-800">
      <span className="truncate rounded border border-zinc-200/80 bg-zinc-50 px-1.5 py-0.5 font-mono text-[10px] text-zinc-500 dark:border-zinc-700/80 dark:bg-zinc-900 dark:text-zinc-400">
        {tag}
      </span>
      <span className="inline-flex shrink-0 items-center gap-1 font-medium text-zinc-700 group-hover:text-zinc-950 dark:text-zinc-300 dark:group-hover:text-white">
        {label}
        {active ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
      </span>
    </div>
  );
}

function DonutRing({ data, centerTop, centerBottom }) {
  const safeData =
    data && data.length > 0 ? data : [{ name: 'Empty', value: 1, color: '#e4e4e7' }];

  return (
    <div className="relative h-[108px] w-[108px] shrink-0">
      <ResponsiveContainer width="100%" height="100%">
        <PieChart>
          <Pie
            data={safeData}
            dataKey="value"
            nameKey="name"
            cx="50%"
            cy="50%"
            innerRadius={34}
            outerRadius={50}
            paddingAngle={safeData.length > 1 ? 2 : 0}
            stroke="none"
            isAnimationActive={false}
          >
            {safeData.map((entry, idx) => (
              <Cell key={idx} fill={entry.color} />
            ))}
          </Pie>
          <Tooltip
            formatter={(value) => [`${formatNumber(value, 0)} kg`, '']}
            contentStyle={{
              borderRadius: 10,
              borderColor: '#e4e4e7',
              fontSize: 11,
              padding: '6px 10px',
            }}
          />
        </PieChart>
      </ResponsiveContainer>
      <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
        <span className="font-mono text-xs font-bold leading-tight text-zinc-950 dark:text-zinc-50 tabular-nums">
          {centerTop}
        </span>
        <span className="mt-0.5 text-[9px] font-medium text-zinc-500 dark:text-zinc-400">
          {centerBottom}
        </span>
      </div>
    </div>
  );
}

function LegendRow({ color, label, kg, pct, stockKg, stockLabel, muted = false }) {
  return (
    <div className="space-y-0.5">
      <div className="flex items-center justify-between gap-2 text-[11px]">
        <span
          className={`inline-flex items-center gap-1.5 whitespace-nowrap font-medium ${
            muted ? 'text-zinc-400 dark:text-zinc-500' : 'text-zinc-800 dark:text-zinc-200'
          }`}
        >
          <span className="h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: color }} />
          <span className="font-mono">{label}</span>
        </span>
        <span className="shrink-0 text-right font-mono tabular-nums leading-tight">
          <strong className={muted ? 'text-zinc-500' : 'text-zinc-900 dark:text-zinc-100'}>
            {pct.toFixed(1)}%
          </strong>
          <span className="ml-1.5 text-[10px] text-zinc-400 dark:text-zinc-500">
            {formatNumber(kg, 0)} kg
          </span>
        </span>
      </div>
      {stockKg !== undefined && stockKg > 0.5 && (
        <div className="pl-3.5 text-right font-mono text-[10px] text-blue-700 dark:text-blue-400">
          {stockLabel}: {formatNumber(stockKg, 0)} kg
        </div>
      )}
    </div>
  );
}
