import React, { useState, useMemo, useEffect } from 'react';
import {
  Search,
  SlidersHorizontal,
  ArrowUpDown,
  Download,
  Calendar,
  Hash,
  Building2,
  Star,
  Scale,
  PackageCheck,
  Percent,
  CheckCircle2,
  Clock,
  CircleDashed,
  X,
  RotateCw,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Hourglass,
} from 'lucide-react';
import {
  GSM_BUCKETS,
  formatNumber,
  computeFabricInventoryReconciliation,
} from '../utils/dataParser';
import { downloadCsv } from '../utils/exportExcel';
import OverviewDonutsCarbon from './OverviewDonutsCarbon';
import OverviewKorScrubGsmCarbon from './OverviewKorScrubGsmCarbon';
import {
  OverviewFabricAlertCards,
  OverviewFabricDetailTable,
} from './OverviewFabricAlertsCarbon';
import OverviewPendingAndOverdueCarbon from './OverviewPendingAndOverdueCarbon';

// Aggregate raw order rows into Product-Name detail rows (matching Fabric Inventory drill-down style)
function aggregateProductRows(rawList, sortMode = 'wgt_desc') {
  const map = new Map();
  for (const r of rawList) {
    const prodCode = String(r.productCode || '').trim();
    const prodName = String(r.productName || '-').trim();
    const key = `${prodCode}|||${prodName}`;
    if (!map.has(key)) {
      map.set(key, {
        id: key,
        productCode: prodCode,
        productName: prodName,
        productType: r.productType || '',
        pileYarn: r.pileYarn || '',
        gsm: r.gsm || null,
        poSet: new Set(),
        orderCount: 0,
        inboundOrderCount: 0,
        completedCount: 0,
        wgtWorksheet: 0,
        wgtProduct: 0,
        wgtInboundWHSW: 0,
        rollInboundWHSW: 0,
        pdKg: 0,
        ydKg: 0,
        dyeingProgressWgt: 0,
        minShip: null,
        maxShip: null,
        inboundMinShip: null,
        inboundMaxShip: null,
      });
    }
    const p = map.get(key);
    if (r.poCode) p.poSet.add(r.poCode);
    p.orderCount++;
    if (r.wgtInboundWHSW > 0) p.inboundOrderCount++;
    if (r.isDone) p.completedCount++;
    p.wgtWorksheet += r.wgtWorksheet;
    p.wgtProduct += r.wgtProduct;
    p.wgtInboundWHSW += r.wgtInboundWHSW;
    p.rollInboundWHSW += r.rollInboundWHSW || 0;
    if (r.productType === 'PD') p.pdKg += r.wgtWorksheet;
    else if (r.productType === 'YD') p.ydKg += r.wgtWorksheet;
    p.dyeingProgressWgt += r.wgtArrange + r.wgtProduct + r.wgtFinishCard + r.wgtInboundWHSW;

    const ship = r.orderShippingDate?.ymd;
    if (ship) {
      if (!p.minShip || ship < p.minShip) p.minShip = ship;
      if (!p.maxShip || ship > p.maxShip) p.maxShip = ship;
      if (r.wgtInboundWHSW > 0) {
        if (!p.inboundMinShip || ship < p.inboundMinShip) p.inboundMinShip = ship;
        if (!p.inboundMaxShip || ship > p.inboundMaxShip) p.inboundMaxShip = ship;
      }
    }
  }

  return Array.from(map.values())
    .map((p) => {
      const remainingKg = Math.max(0, p.wgtWorksheet - p.wgtInboundWHSW);
      const pctDone = p.wgtWorksheet > 0 ? (p.wgtInboundWHSW / p.wgtWorksheet) * 100 : 0;
      const pctDyed = p.wgtWorksheet > 0 ? (p.wgtProduct / p.wgtWorksheet) * 100 : 0;
      const pdPct = p.wgtWorksheet > 0 ? (p.pdKg / p.wgtWorksheet) * 100 : 0;
      const ydPct = p.wgtWorksheet > 0 ? (p.ydKg / p.wgtWorksheet) * 100 : 0;
      let status = 'NOT_STARTED';
      if (
        p.completedCount === p.orderCount ||
        (p.wgtWorksheet > 0 && p.wgtInboundWHSW >= p.wgtWorksheet * 0.995)
      ) {
        status = 'COMPLETED';
      } else if (p.dyeingProgressWgt > 0) {
        status = 'IN_PROGRESS';
      }
      return {
        ...p,
        poCount: p.poSet.size,
        remainingKg,
        pctDone,
        pctDyed,
        pdPct,
        ydPct,
        status,
      };
    })
    .sort((a, b) => {
      if (sortMode === 'inbound_desc') return b.wgtInboundWHSW - a.wgtInboundWHSW;
      if (sortMode === 'remaining_desc') return b.remainingKg - a.remainingKg;
      if (sortMode === 'undyed_desc') return (b.wgtWorksheet - b.wgtProduct) - (a.wgtWorksheet - a.wgtProduct);
      return b.wgtWorksheet - a.wgtWorksheet;
    });
}

export default function OrderOverviewCarbon({
  rows,
  fabricRows = [],
  fabricReconciliation: externalReconciliation,
  fabricMode: externalFabricMode,
  onChangeFabricMode,
  stockByOrderId: externalStockByOrderId,
  alertDays = 9,
  onNavigateSection,
  sdate,
  onChangeSdate,
  onLoadStartDate,
  onResetCurrentMonth,
  loading,
  t,
}) {
  // Click any card -> opens ONLY 1 clean table below
  const [activeCard, setActiveCard] = useState(null); // null | 'total' | 'inbound' | 'remaining' | 'fabric_productcode' | 'fabric_matched' | 'fabric_orphan' | 'fabric_shortage' | 'pdyd' | 'white_total' | 'white_dyed' | 'kor' | 'scrub' | 'gsm'
  const [localFabricMode, setLocalFabricMode] = useState('po'); // fallback if uncontrolled
  const fabricMode = externalFabricMode || localFabricMode;
  const setFabricMode = onChangeFabricMode || setLocalFabricMode;
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL'); // 'ALL' | 'COMPLETED' | 'IN_PROGRESS' | 'NOT_STARTED'
  const [pdYdFilter, setPdYdFilter] = useState('ALL'); // 'ALL' | 'HAS_PD' | 'HAS_YD'
  const [whiteColorFilter, setWhiteColorFilter] = useState('ALL'); // 'ALL' | 'WHITE' | 'MC.WHITE' | 'IVORY'
  const [gsmBucketFilter, setGsmBucketFilter] = useState('ALL'); // 'ALL' | '<=200' | ... | '>600'
  const [sortBy, setSortBy] = useState('wgt_desc'); // 'wgt_desc' | 'inbound_desc' | 'remaining_desc' | 'pct_asc' | 'ship_asc'
  const [expandedRows, setExpandedRows] = useState({});

  function toggleExpandRow(key) {
    setExpandedRows((prev) => ({ ...prev, [key]: !prev[key] }));
  }

  useEffect(() => {
    setExpandedRows({});
    if (activeCard === 'total') setSortBy('wgt_desc');
    else if (activeCard === 'inbound') setSortBy('inbound_desc');
    else if (activeCard === 'remaining') setSortBy('remaining_desc');
  }, [activeCard]);

  // Exact overall totals strictly from WgtWorksheet & WgtInboundWHSW
  const stats = useMemo(() => {
    let totalWorksheet = 0;
    let totalInbound = 0;
    const allBuyers = new Set();
    const inboundBuyers = new Set();

    for (const r of rows) {
      totalWorksheet += r.wgtWorksheet;
      totalInbound += r.wgtInboundWHSW;
      allBuyers.add(r.customer);
      if (r.wgtInboundWHSW > 0) inboundBuyers.add(r.customer);
    }

    const completionPct = totalWorksheet > 0 ? (totalInbound / totalWorksheet) * 100 : 0;
    const netRemaining = Math.max(0, totalWorksheet - totalInbound);

    const validShipDates = rows
      .map((r) => r.orderShippingDate?.ymd)
      .filter(Boolean)
      .sort();

    return {
      orderCount: rows.length,
      buyerCount: allBuyers.size,
      inboundBuyerCount: inboundBuyers.size,
      totalWorksheet,
      totalInbound,
      completionPct,
      netRemaining,
      minDate: validShipDates[0] || sdate,
      maxDate: validShipDates[validShipDates.length - 1] || '-',
    };
  }, [rows, sdate]);

  // Group ALL rows strictly by Buyer (CustomerDyeingName)
  const groupedBuyers = useMemo(() => {
    const map = new Map();
    for (const r of rows) {
      const key = r.customer;
      if (!map.has(key)) {
        map.set(key, {
          customer: key,
          orderCount: 0,
          inboundOrderCount: 0,
          completedCount: 0,
          wgtWorksheet: 0,
          wgtInboundWHSW: 0,
          rollInboundWHSW: 0,
          pcsInboundWHSW: 0,
          pdKg: 0,
          ydKg: 0,
          otherKg: 0,
          dyeingProgressWgt: 0,
          minShip: null,
          maxShip: null,
          inboundMinShip: null,
          inboundMaxShip: null,
          rawOrders: [],
        });
      }
      const b = map.get(key);
      b.rawOrders.push(r);
      b.orderCount++;
      if (r.wgtInboundWHSW > 0) b.inboundOrderCount++;
      if (r.isDone) b.completedCount++;
      b.wgtWorksheet += r.wgtWorksheet;
      b.wgtInboundWHSW += r.wgtInboundWHSW;
      b.rollInboundWHSW += r.rollInboundWHSW || 0;
      b.pcsInboundWHSW += r.pcsInboundWHSW || 0;
      if (r.productType === 'PD') b.pdKg += r.wgtWorksheet;
      else if (r.productType === 'YD') b.ydKg += r.wgtWorksheet;
      else b.otherKg += r.wgtWorksheet;
      b.dyeingProgressWgt += r.wgtArrange + r.wgtProduct + r.wgtFinishCard + r.wgtInboundWHSW;

      const ship = r.orderShippingDate?.ymd;
      if (ship) {
        if (!b.minShip || ship < b.minShip) b.minShip = ship;
        if (!b.maxShip || ship > b.maxShip) b.maxShip = ship;
        if (r.wgtInboundWHSW > 0) {
          if (!b.inboundMinShip || ship < b.inboundMinShip) b.inboundMinShip = ship;
          if (!b.inboundMaxShip || ship > b.inboundMaxShip) b.inboundMaxShip = ship;
        }
      }
    }

    return Array.from(map.values()).map((b) => {
      const pctDone = b.wgtWorksheet > 0 ? (b.wgtInboundWHSW / b.wgtWorksheet) * 100 : 0;
      const pdPct = b.wgtWorksheet > 0 ? (b.pdKg / b.wgtWorksheet) * 100 : 0;
      const ydPct = b.wgtWorksheet > 0 ? (b.ydKg / b.wgtWorksheet) * 100 : 0;
      const remainingKg = Math.max(0, b.wgtWorksheet - b.wgtInboundWHSW);
      let status = 'NOT_STARTED';
      if (b.completedCount === b.orderCount || (b.wgtWorksheet > 0 && b.wgtInboundWHSW >= b.wgtWorksheet * 0.995)) {
        status = 'COMPLETED';
      } else if (b.dyeingProgressWgt > 0) {
        status = 'IN_PROGRESS';
      }
      const products = aggregateProductRows(b.rawOrders, 'wgt_desc');
      const inboundProducts = aggregateProductRows(
        b.rawOrders.filter((r) => r.wgtInboundWHSW > 0),
        'inbound_desc'
      );
      return {
        ...b,
        products,
        inboundProducts,
        pdPct,
        ydPct,
        pctDone,
        remainingKg,
        status,
      };
    });
  }, [rows]);

  // Filtered & sorted Buyer rows for the active summary card
  const buyerRows = useMemo(() => {
    if (!activeCard) return [];
    let list = groupedBuyers;
    if (activeCard === 'inbound') {
      list = groupedBuyers.filter((b) => b.wgtInboundWHSW > 0);
    } else if (activeCard === 'remaining') {
      list = groupedBuyers.filter((b) => b.status !== 'COMPLETED');
    }

    const q = search.trim().toLowerCase();
    const filtered = list.filter((b) => {
      if (activeCard !== 'inbound' && statusFilter !== 'ALL' && b.status !== statusFilter) return false;
      if (q) {
        const matchCust = b.customer.toLowerCase().includes(q);
        const matchProd = b.products.some(
          (p) =>
            p.productName.toLowerCase().includes(q) ||
            p.productCode.toLowerCase().includes(q)
        );
        if (!matchCust && !matchProd) return false;
      }
      return true;
    });

    return [...filtered].sort((a, b) => {
      if (sortBy === 'inbound_desc') return b.wgtInboundWHSW - a.wgtInboundWHSW;
      if (sortBy === 'remaining_desc') return b.remainingKg - a.remainingKg;
      if (sortBy === 'pct_asc') return a.pctDone - b.pctDone;
      if (sortBy === 'ship_asc') {
        return (a.minShip || '9999-99-99').localeCompare(b.minShip || '9999-99-99');
      }
      return b.wgtWorksheet - a.wgtWorksheet;
    });
  }, [activeCard, groupedBuyers, search, statusFilter, sortBy]);

  // Exact totals for the visible Buyer table
  const tableTotals = useMemo(() => {
    let orders = 0;
    let inboundOrders = 0;
    let wgtWorksheet = 0;
    let wgtInboundWHSW = 0;
    let rollInboundWHSW = 0;
    let pcsInboundWHSW = 0;
    for (const b of buyerRows) {
      orders += b.orderCount;
      inboundOrders += b.inboundOrderCount;
      wgtWorksheet += b.wgtWorksheet;
      wgtInboundWHSW += b.wgtInboundWHSW;
      rollInboundWHSW += b.rollInboundWHSW;
      pcsInboundWHSW += b.pcsInboundWHSW;
    }
    const remainingKg = Math.max(0, wgtWorksheet - wgtInboundWHSW);
    const pctDone = wgtWorksheet > 0 ? (wgtInboundWHSW / wgtWorksheet) * 100 : 0;
    return {
      orders,
      inboundOrders,
      wgtWorksheet,
      wgtInboundWHSW,
      rollInboundWHSW,
      pcsInboundWHSW,
      remainingKg,
      pctDone,
    };
  }, [buyerRows]);

  const openBuyerCount = useMemo(
    () => groupedBuyers.filter((b) => b.status !== 'COMPLETED').length,
    [groupedBuyers]
  );

  // Fabric Warehouse Inventory (PFP21430) reconciliation against active order plan
  const fabricReconciliation = useMemo(
    () => externalReconciliation || computeFabricInventoryReconciliation(rows, fabricRows),
    [externalReconciliation, rows, fabricRows]
  );

  const activeStockByOrderId =
    externalStockByOrderId ||
    (fabricMode === 'productcode'
      ? fabricReconciliation.stockByOrderIdProd
      : fabricReconciliation.stockByOrderIdPo);

  // PD vs YD grouped by Buyer (for Donut 1 interactive table)
  const pdYdBuyerRows = useMemo(() => {
    if (activeCard !== 'pdyd') return [];
    const q = search.trim().toLowerCase();
    return groupedBuyers
      .filter((b) => {
        if (pdYdFilter === 'HAS_PD' && b.pdKg <= 0) return false;
        if (pdYdFilter === 'HAS_YD' && b.ydKg <= 0) return false;
        if (q && !b.customer.toLowerCase().includes(q)) return false;
        return true;
      })
      .sort((a, b) => b.wgtWorksheet - a.wgtWorksheet);
  }, [activeCard, groupedBuyers, pdYdFilter, search]);

  const pdYdTotals = useMemo(() => {
    let orders = 0;
    let pdKg = 0;
    let ydKg = 0;
    let wgtWorksheet = 0;
    let wgtInboundWHSW = 0;
    for (const b of pdYdBuyerRows) {
      orders += b.orderCount;
      pdKg += b.pdKg;
      ydKg += b.ydKg;
      wgtWorksheet += b.wgtWorksheet;
      wgtInboundWHSW += b.wgtInboundWHSW;
    }
    return {
      orders,
      pdKg,
      ydKg,
      wgtWorksheet,
      wgtInboundWHSW,
      pdPct: wgtWorksheet > 0 ? (pdKg / wgtWorksheet) * 100 : 0,
      ydPct: wgtWorksheet > 0 ? (ydKg / wgtWorksheet) * 100 : 0,
      pctDone: wgtWorksheet > 0 ? (wgtInboundWHSW / wgtWorksheet) * 100 : 0,
    };
  }, [pdYdBuyerRows]);

  // Grouped WHITE / MC.WHITE / IVORY summary by Buyer x Shade (for Donut 2 & Donut 3)
  const whiteShadeRows = useMemo(() => {
    if (activeCard !== 'white_total' && activeCard !== 'white_dyed') return [];
    const q = search.trim().toLowerCase();
    const map = new Map();

    for (const r of rows) {
      if (r.whiteColorGroup === 'OTHER') continue;
      if (whiteColorFilter !== 'ALL' && r.whiteColorGroup !== whiteColorFilter) continue;
      if (
        q &&
        !`${r.customer} ${r.whiteColorGroup} ${r.productName} ${r.productCode}`
          .toLowerCase()
          .includes(q)
      ) {
        continue;
      }

      const key = `${r.customer}|||${r.whiteColorGroup}`;
      if (!map.has(key)) {
        map.set(key, {
          id: key,
          customer: r.customer,
          whiteColorGroup: r.whiteColorGroup,
          orderCount: 0,
          wgtWorksheet: 0,
          wgtProduct: 0,
          wgtInboundWHSW: 0,
          minShip: null,
          maxShip: null,
          rawOrders: [],
        });
      }
      const g = map.get(key);
      g.rawOrders.push(r);
      g.orderCount++;
      g.wgtWorksheet += r.wgtWorksheet;
      g.wgtProduct += r.wgtProduct;
      g.wgtInboundWHSW += r.wgtInboundWHSW;
      const ship = r.orderShippingDate?.ymd;
      if (ship) {
        if (!g.minShip || ship < g.minShip) g.minShip = ship;
        if (!g.maxShip || ship > g.maxShip) g.maxShip = ship;
      }
    }

    const list = Array.from(map.values()).map((g) => ({
      ...g,
      products: aggregateProductRows(
        g.rawOrders,
        activeCard === 'white_dyed' ? 'undyed_desc' : 'wgt_desc'
      ),
      undyedKg: Math.max(0, g.wgtWorksheet - g.wgtProduct),
      pctDyed: g.wgtWorksheet > 0 ? (g.wgtProduct / g.wgtWorksheet) * 100 : 0,
    }));

    if (activeCard === 'white_dyed') {
      return list.sort((a, b) => b.undyedKg - a.undyedKg || b.wgtWorksheet - a.wgtWorksheet);
    }
    return list.sort((a, b) => b.wgtWorksheet - a.wgtWorksheet);
  }, [activeCard, rows, whiteColorFilter, search]);

  const whiteTotals = useMemo(() => {
    let orderCount = 0;
    let wgtWorksheet = 0;
    let wgtProduct = 0;
    let wgtInboundWHSW = 0;
    for (const r of whiteShadeRows) {
      orderCount += r.orderCount;
      wgtWorksheet += r.wgtWorksheet;
      wgtProduct += r.wgtProduct;
      wgtInboundWHSW += r.wgtInboundWHSW;
    }
    return {
      orderCount,
      wgtWorksheet,
      wgtProduct,
      wgtInboundWHSW,
      undyedKg: Math.max(0, wgtWorksheet - wgtProduct),
      pctDyed: wgtWorksheet > 0 ? (wgtProduct / wgtWorksheet) * 100 : 0,
    };
  }, [whiteShadeRows]);

  // Kor / Body Scrub breakdown by Shipment Batch (Đợt 1, Đợt 2...)
  const korScrubBatches = useMemo(() => {
    if (activeCard !== 'kor' && activeCard !== 'scrub') return [];
    const target = activeCard === 'kor' ? 'KOR' : 'SCRUB';
    const map = new Map();
    for (const r of rows) {
      if (r.korScrubGroup !== target) continue;
      const key = r.orderShippingDate?.ymd || '__INVALID__';
      if (!map.has(key)) {
        map.set(key, {
          shipDate: key === '__INVALID__' ? null : key,
          rawDate: r.orderShippingDate?.raw || '',
          isInvalid: key === '__INVALID__',
          orderCount: 0,
          pdKg: 0,
          ydKg: 0,
          wgtWorksheet: 0,
          wgtInboundWHSW: 0,
          rawOrders: [],
        });
      }
      const b = map.get(key);
      b.rawOrders.push(r);
      b.orderCount++;
      if (r.productType === 'PD') b.pdKg += r.wgtWorksheet;
      else if (r.productType === 'YD') b.ydKg += r.wgtWorksheet;
      b.wgtWorksheet += r.wgtWorksheet;
      b.wgtInboundWHSW += r.wgtInboundWHSW;
    }

    const valid = Array.from(map.values())
      .filter((x) => !x.isInvalid)
      .sort((a, b) => a.shipDate.localeCompare(b.shipDate))
      .map((x, idx) => ({
        ...x,
        batchNo: idx + 1,
        products: aggregateProductRows(x.rawOrders, 'wgt_desc'),
        remainingKg: Math.max(0, x.wgtWorksheet - x.wgtInboundWHSW),
        pctDone: x.wgtWorksheet > 0 ? (x.wgtInboundWHSW / x.wgtWorksheet) * 100 : 0,
      }));
    const invalid = Array.from(map.values())
      .filter((x) => x.isInvalid)
      .map((x) => ({
        ...x,
        batchNo: null,
        products: aggregateProductRows(x.rawOrders, 'wgt_desc'),
        remainingKg: Math.max(0, x.wgtWorksheet - x.wgtInboundWHSW),
        pctDone: x.wgtWorksheet > 0 ? (x.wgtInboundWHSW / x.wgtWorksheet) * 100 : 0,
      }));
    return [...valid, ...invalid];
  }, [activeCard, rows]);

  const korScrubTotals = useMemo(() => {
    let orders = 0;
    let wgtWorksheet = 0;
    let wgtInboundWHSW = 0;
    for (const b of korScrubBatches) {
      orders += b.orderCount;
      wgtWorksheet += b.wgtWorksheet;
      wgtInboundWHSW += b.wgtInboundWHSW;
    }
    return {
      orders,
      wgtWorksheet,
      wgtInboundWHSW,
      remainingKg: Math.max(0, wgtWorksheet - wgtInboundWHSW),
      pctDone: wgtWorksheet > 0 ? (wgtInboundWHSW / wgtWorksheet) * 100 : 0,
    };
  }, [korScrubBatches]);

  // GSM Summary Table (6 GSM groups when gsmBucketFilter='ALL', or Buyer breakdown inside a selected GSM tier)
  const gsmTableData = useMemo(() => {
    if (activeCard !== 'gsm') return { mode: 'groups', rows: [], totals: null };
    const totalOrderAll = stats.totalWorksheet;

    if (gsmBucketFilter === 'ALL') {
      const map = new Map(
        GSM_BUCKETS.map((b) => [b.key, { id: b.key, label: b.label, orderCount: 0, wgtWorksheet: 0, wgtInboundWHSW: 0 }])
      );
      for (const r of rows) {
        const g = map.get(r.gsmBucket);
        if (!g) continue;
        g.orderCount++;
        g.wgtWorksheet += r.wgtWorksheet;
        g.wgtInboundWHSW += r.wgtInboundWHSW;
      }
      const list = GSM_BUCKETS.map((b) => {
        const g = map.get(b.key);
        return {
          ...g,
          remainingKg: Math.max(0, g.wgtWorksheet - g.wgtInboundWHSW),
          sharePct: totalOrderAll > 0 ? (g.wgtWorksheet / totalOrderAll) * 100 : 0,
          pctDone: g.wgtWorksheet > 0 ? (g.wgtInboundWHSW / g.wgtWorksheet) * 100 : 0,
        };
      });
      return {
        mode: 'groups',
        rows: list,
        totals: {
          orderCount: stats.orderCount,
          wgtWorksheet: stats.totalWorksheet,
          wgtInboundWHSW: stats.totalInbound,
          remainingKg: stats.netRemaining,
          pctDone: stats.completionPct,
        },
      };
    }

    // Buyer breakdown inside the chosen GSM bucket
    const q = search.trim().toLowerCase();
    const buyerMap = new Map();
    let bucketOrders = 0;
    let bucketWgt = 0;
    let bucketInb = 0;
    for (const r of rows) {
      if (r.gsmBucket !== gsmBucketFilter) continue;
      if (q && !r.customer.toLowerCase().includes(q)) continue;
      bucketOrders++;
      bucketWgt += r.wgtWorksheet;
      bucketInb += r.wgtInboundWHSW;
      if (!buyerMap.has(r.customer)) {
        buyerMap.set(r.customer, {
          id: r.customer,
          label: r.customer,
          orderCount: 0,
          wgtWorksheet: 0,
          wgtInboundWHSW: 0,
          rawOrders: [],
        });
      }
      const b = buyerMap.get(r.customer);
      b.rawOrders.push(r);
      b.orderCount++;
      b.wgtWorksheet += r.wgtWorksheet;
      b.wgtInboundWHSW += r.wgtInboundWHSW;
    }

    const list = Array.from(buyerMap.values())
      .map((b) => ({
        ...b,
        products: aggregateProductRows(b.rawOrders, 'wgt_desc'),
        remainingKg: Math.max(0, b.wgtWorksheet - b.wgtInboundWHSW),
        sharePct: totalOrderAll > 0 ? (b.wgtWorksheet / totalOrderAll) * 100 : 0,
        pctDone: b.wgtWorksheet > 0 ? (b.wgtInboundWHSW / b.wgtWorksheet) * 100 : 0,
      }))
      .sort((a, b) => b.wgtWorksheet - a.wgtWorksheet);

    return {
      mode: 'buyers',
      rows: list,
      totals: {
        orderCount: bucketOrders,
        wgtWorksheet: bucketWgt,
        wgtInboundWHSW: bucketInb,
        remainingKg: Math.max(0, bucketWgt - bucketInb),
        pctDone: bucketWgt > 0 ? (bucketInb / bucketWgt) * 100 : 0,
      },
    };
  }, [activeCard, gsmBucketFilter, rows, search, stats]);

  function handleSelectGsmBucket(bucketKey) {
    if (activeCard === 'gsm' && gsmBucketFilter === bucketKey) {
      setGsmBucketFilter('ALL');
    } else {
      setActiveCard('gsm');
      setGsmBucketFilter(bucketKey);
    }
  }

  function handleExportKorScrubCsv() {
    if (!korScrubBatches.length) return;
    const headers = [
      t('carbon.batchesCol'),
      t('shippingDate'),
      t('orders'),
      'WgtWorksheet (kg)',
      t('carbon.deliveredSewingLabel') + ' (kg)',
      t('carbon.remainingBalance') + ' (kg)',
      t('pctDone'),
    ];
    const data = korScrubBatches.map((b) => [
      b.isInvalid ? t('carbon.invalidDateBatch') : t('carbon.batchLabel', { n: b.batchNo }),
      b.shipDate || b.rawDate || '-',
      b.orderCount,
      b.wgtWorksheet.toFixed(2),
      b.wgtInboundWHSW.toFixed(2),
      b.remainingKg.toFixed(2),
      `${b.pctDone.toFixed(1)}%`,
    ]);
    downloadCsv(`${activeCard}-batches-${sdate}.csv`, headers, data);
  }

  function handleExportGsmCsv() {
    if (!gsmTableData.rows.length) return;
    const headers = [
      gsmTableData.mode === 'groups' ? t('carbon.gsmGroupCol') : t('buyerName'),
      t('orders'),
      'WgtWorksheet (kg)',
      '% Total',
      t('carbon.deliveredSewingLabel') + ' (kg)',
      t('carbon.remainingBalance') + ' (kg)',
      t('pctDone'),
    ];
    const data = gsmTableData.rows.map((g) => [
      g.label,
      g.orderCount,
      g.wgtWorksheet.toFixed(2),
      `${g.sharePct.toFixed(1)}%`,
      g.wgtInboundWHSW.toFixed(2),
      g.remainingKg.toFixed(2),
      `${g.pctDone.toFixed(1)}%`,
    ]);
    downloadCsv(`gsm-summary-${gsmBucketFilter}-${sdate}.csv`, headers, data);
  }

  function toggleCard(cardId) {
    if (cardId === 'gsm' && activeCard !== 'gsm') {
      setGsmBucketFilter('ALL');
    }
    setActiveCard((prev) => (prev === cardId ? null : cardId));
  }

  function handleExportPdYdCsv() {
    if (!pdYdBuyerRows.length) return;
    const headers = [
      t('buyerName'),
      t('orders'),
      'PD (kg)',
      'PD %',
      'YD (kg)',
      'YD %',
      'WgtWorksheet (kg)',
      'WgtInboundWHSW (kg)',
      t('pctDone'),
    ];
    const data = pdYdBuyerRows.map((b) => [
      b.customer,
      b.orderCount,
      b.pdKg.toFixed(2),
      `${b.pdPct.toFixed(1)}%`,
      b.ydKg.toFixed(2),
      `${b.ydPct.toFixed(1)}%`,
      b.wgtWorksheet.toFixed(2),
      b.wgtInboundWHSW.toFixed(2),
      `${b.pctDone.toFixed(1)}%`,
    ]);
    downloadCsv(`overview-pd-yd-by-buyer-${sdate}.csv`, headers, data);
  }

  function handleExportWhiteCsv() {
    if (!whiteShadeRows.length) return;
    const headers = [
      t('carbon.colorGroupCol'),
      t('buyerName'),
      t('orders'),
      t('carbon.shipRangeCol'),
      'WgtWorksheet (kg)',
      'WgtProduct (kg)',
      'WgtInboundWHSW (kg)',
      '% Dyed',
    ];
    const data = whiteShadeRows.map((r) => [
      r.whiteColorGroup,
      r.customer,
      r.orderCount,
      r.minShip && r.maxShip ? `${r.minShip} -> ${r.maxShip}` : '-',
      r.wgtWorksheet.toFixed(2),
      r.wgtProduct.toFixed(2),
      r.wgtInboundWHSW.toFixed(2),
      `${(r.wgtWorksheet > 0 ? (r.wgtProduct / r.wgtWorksheet) * 100 : 0).toFixed(1)}%`,
    ]);
    downloadCsv(`white-mcwhite-ivory-by-buyer-${sdate}.csv`, headers, data);
  }

  function handleExportCsv() {
    if (!buyerRows.length) return;
    if (activeCard === 'inbound') {
      const headers = [
        t('buyerName'),
        t('carbon.ordersWithInbound'),
        t('carbon.shipRangeCol'),
        `${t('rolls')} (Roll)`,
        `${t('carbon.cardInboundLabel')} (kg)`,
        `% ${t('carbon.cardInboundLabel')}`,
      ];
      const data = buyerRows.map((b) => {
        const sharePct =
          tableTotals.wgtInboundWHSW > 0
            ? (b.wgtInboundWHSW / tableTotals.wgtInboundWHSW) * 100
            : 0;
        return [
          b.customer,
          b.inboundOrderCount,
          b.inboundMinShip && b.inboundMaxShip
            ? `${b.inboundMinShip} -> ${b.inboundMaxShip}`
            : '-',
          Math.round(b.rollInboundWHSW),
          b.wgtInboundWHSW.toFixed(2),
          `${sharePct.toFixed(1)}%`,
        ];
      });
      downloadCsv(`delivered-to-sewing-by-buyer-${sdate}.csv`, headers, data);
      return;
    }
    const headers = [
      t('buyerName'),
      t('orders'),
      t('status'),
      t('carbon.shipRangeCol'),
      'WgtWorksheet (kg)',
      `${t('carbon.cardInboundLabel')} (kg)`,
      t('carbon.remainingBalance') + ' (kg)',
      t('pctDone'),
    ];
    const data = buyerRows.map((b) => [
      b.customer,
      b.orderCount,
      b.status,
      b.minShip && b.maxShip ? `${b.minShip} -> ${b.maxShip}` : '-',
      b.wgtWorksheet.toFixed(2),
      b.wgtInboundWHSW.toFixed(2),
      b.remainingKg.toFixed(2),
      `${b.pctDone.toFixed(1)}%`,
    ]);
    downloadCsv(`order-overview-by-buyer-${activeCard}-${sdate}.csv`, headers, data);
  }

  function cycleSort() {
    const order = ['wgt_desc', 'inbound_desc', 'remaining_desc', 'pct_asc', 'ship_asc'];
    const next = order[(order.indexOf(sortBy) + 1) % order.length];
    setSortBy(next);
  }

  const sortLabels = {
    wgt_desc: 'WgtWorksheet ↓',
    inbound_desc: 'WgtInboundWHSW ↓',
    remaining_desc: t('carbon.sortRemainingDesc'),
    pct_asc: '% ↑',
    ship_asc: t('carbon.sortShipDate'),
  };

  return (
    <div className="space-y-6">
      {/* Page Title & Start-Date Control Bar */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-2xl font-semibold tracking-tight text-zinc-950 dark:text-zinc-50">
              {t('carbon.overviewHeading')}
            </h1>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-zinc-200 bg-zinc-50 px-2.5 py-0.5 font-mono text-xs text-zinc-600 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-400">
              <Calendar className="h-3 w-3" />
              {stats.minDate} → {stats.maxDate}
            </span>
          </div>
          <p className="text-xs text-zinc-500 dark:text-zinc-400">
            {t('carbon.overviewDesc')}
          </p>
        </div>

        {/* Single Start Date Picker -> Automatically loads through end of all orders */}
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
            <kbd className="hidden sm:inline-flex h-4 min-w-4 items-center justify-center rounded border border-white/20 bg-white/10 px-1 font-mono text-[10px] dark:border-zinc-900/20 dark:bg-zinc-900/10">
              R
            </kbd>
          </button>
        </form>
      </div>

      {/* 3 Core Summary Cards (STRICTLY WgtWorksheet, WgtInboundWHSW, %) */}
      <div className="grid gap-4 md:grid-cols-3">
        <SummaryCard
          active={activeCard === 'total'}
          onClick={() => toggleCard('total')}
          icon={Scale}
          label={t('carbon.cardTotalLabel')}
          columnTag="WgtWorksheet"
          value={`${formatNumber(stats.totalWorksheet, 1)} kg`}
          sub={`${formatNumber(stats.buyerCount)} ${t('carbon.buyersUnit')} · ${formatNumber(stats.orderCount)} ${t('orders')}`}
          actionLabel={activeCard === 'total' ? t('viewingNow') : t('carbon.clickTotalTable')}
        />

        <SummaryCard
          active={activeCard === 'inbound'}
          onClick={() => toggleCard('inbound')}
          icon={PackageCheck}
          label={t('carbon.cardInboundLabel')}
          columnTag="WgtInboundWHSW"
          value={`${formatNumber(stats.totalInbound, 1)} kg`}
          sub={`${formatNumber(stats.inboundBuyerCount)} / ${formatNumber(stats.buyerCount)} ${t('carbon.buyersUnit')}`}
          actionLabel={activeCard === 'inbound' ? t('viewingNow') : t('carbon.clickInboundTable')}
          accent="green"
        />

        <SummaryCard
          active={activeCard === 'remaining'}
          onClick={() => toggleCard('remaining')}
          icon={Percent}
          label={t('carbon.cardRateLabel')}
          columnTag={`${t('carbon.cardInboundLabel')} / ${t('carbon.cardTotalLabel')}`}
          value={`${stats.completionPct.toFixed(1)}%`}
          sub={`${t('carbon.remainingBalance')}: ${formatNumber(stats.netRemaining, 1)} kg (${formatNumber(openBuyerCount)} ${t('carbon.buyersUnit')})`}
          actionLabel={activeCard === 'remaining' ? t('viewingNow') : t('carbon.clickRemainingTable')}
          progressPct={stats.completionPct}
        />
      </div>

      {/* Row 1 Detail Table — Opens IMMEDIATELY below the 3 Core Summary Cards */}
      {(activeCard === 'total' || activeCard === 'inbound' || activeCard === 'remaining') && (
        <div className="rounded-xl border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-[#141416] overflow-hidden">
          {/* Carbon Table Toolbar */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-200 px-4 py-3 dark:border-zinc-800">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 mr-1">
                {activeCard === 'total'
                  ? t('carbon.tableTitleTotal')
                  : activeCard === 'inbound'
                  ? t('carbon.tableTitleInbound')
                  : t('carbon.tableTitleRemaining')}
              </span>
              <span className="rounded-full border border-zinc-200 bg-zinc-50 px-2 py-0.5 font-mono text-[11px] font-medium text-zinc-600 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300">
                {formatNumber(buyerRows.length)} {t('carbon.buyersUnit')}
              </span>

              {/* Search Buyer */}
              <div className="relative ml-1">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-400" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder={t('carbon.searchOrders')}
                  className="h-8 w-52 rounded-lg border border-zinc-200 bg-white pl-8 pr-2.5 text-xs text-zinc-900 placeholder-zinc-400 focus:border-zinc-400 focus:outline-none dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-100"
                />
              </div>

              {/* Status Filter (only for total / remaining views) */}
              {activeCard !== 'inbound' && (
                <div className="relative inline-flex items-center">
                  <SlidersHorizontal className="pointer-events-none absolute left-2.5 h-3.5 w-3.5 text-zinc-500" />
                  <select
                    value={statusFilter}
                    onChange={(e) => setStatusFilter(e.target.value)}
                    className="h-8 rounded-lg border border-zinc-200 bg-zinc-50 pl-8 pr-3 text-xs font-medium text-zinc-700 hover:bg-zinc-100 focus:outline-none dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300 cursor-pointer"
                  >
                    <option value="ALL">{t('status')}: {t('all')}</option>
                    <option value="COMPLETED">{t('carbon.statusCompleted')}</option>
                    <option value="IN_PROGRESS">{t('carbon.statusInProgress')}</option>
                    <option value="NOT_STARTED">{t('carbon.statusNotStarted')}</option>
                  </select>
                </div>
              )}
            </div>

            {/* Right Toolbar Icons */}
            <div className="flex items-center gap-1.5">
              {activeCard !== 'inbound' && (
                <button
                  type="button"
                  onClick={cycleSort}
                  className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-2.5 text-xs font-medium text-zinc-600 hover:bg-zinc-50 hover:text-zinc-900 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800 cursor-pointer"
                >
                  <ArrowUpDown className="h-3.5 w-3.5" />
                  <span>{sortLabels[sortBy]}</span>
                </button>
              )}

              <button
                type="button"
                onClick={handleExportCsv}
                title={t('exportCsv')}
                className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-2.5 text-xs font-medium text-zinc-600 hover:bg-zinc-50 hover:text-zinc-900 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800 cursor-pointer"
              >
                <Download className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">CSV</span>
              </button>

              <button
                type="button"
                onClick={() => setActiveCard(null)}
                title={t('closePanel')}
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-zinc-200 bg-white text-zinc-500 hover:bg-zinc-50 hover:text-zinc-900 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800 cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          {/* Dedicated Table for "Hàng giao may" (shows ONLY delivered-to-sewing quantities, NOT total order columns) */}
          {activeCard === 'inbound' ? (
            <div className="overflow-x-auto max-h-[480px]">
              <table className="w-full text-left text-[13px]">
                <thead className="sticky top-0 bg-white dark:bg-[#141416]">
                  <tr className="border-b border-zinc-200 text-xs font-medium text-zinc-500 dark:border-zinc-800 dark:text-zinc-400">
                    <th className="py-2.5 pl-4 pr-3 font-medium">
                      <span className="inline-flex items-center gap-1.5">
                        <Building2 className="h-3.5 w-3.5 text-zinc-400" />
                        {t('buyerName')}
                      </span>
                    </th>
                    <th className="px-3 py-2.5 text-right font-medium whitespace-nowrap">
                      <span className="inline-flex items-center justify-end gap-1.5">
                        <Hash className="h-3.5 w-3.5 text-zinc-400" />
                        {t('carbon.ordersWithInbound')}
                      </span>
                    </th>
                    <th className="px-3 py-2.5 font-medium whitespace-nowrap">
                      <span className="inline-flex items-center gap-1.5">
                        <Calendar className="h-3.5 w-3.5 text-zinc-400" />
                        {t('carbon.shipRangeCol')}
                      </span>
                    </th>
                    <th className="px-3 py-2.5 text-right font-medium whitespace-nowrap">
                      {t('rolls')}
                    </th>
                    <th className="px-3 py-2.5 text-right font-medium whitespace-nowrap">
                      <span className="inline-flex items-center justify-end gap-1.5">
                        <PackageCheck className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                        {t('carbon.cardInboundLabel')} (kg)
                      </span>
                    </th>
                    <th className="py-2.5 pl-3 pr-4 text-right font-medium whitespace-nowrap">
                      <span className="inline-flex items-center justify-end gap-1.5">
                        <Percent className="h-3.5 w-3.5 text-zinc-400" />
                        {t('carbon.cardInboundLabel')}
                      </span>
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800/70">
                  {buyerRows.map((b) => {
                    const rowKey = `inb:${b.customer}`;
                    const isOpen = Boolean(expandedRows[rowKey]);
                    const sharePct =
                      tableTotals.wgtInboundWHSW > 0
                        ? (b.wgtInboundWHSW / tableTotals.wgtInboundWHSW) * 100
                        : 0;
                    return (
                      <React.Fragment key={b.customer}>
                        <tr
                          onClick={() => toggleExpandRow(rowKey)}
                          className={`cursor-pointer transition-colors ${
                            isOpen
                              ? 'bg-zinc-50 dark:bg-zinc-900/70'
                              : 'hover:bg-zinc-50/80 dark:hover:bg-zinc-900/60'
                          }`}
                        >
                          <td className="py-3 pl-4 pr-3 font-medium text-zinc-900 dark:text-zinc-100 max-w-[300px]">
                            <div className="flex items-center gap-2">
                              <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded border border-zinc-200 bg-white text-zinc-500 dark:border-zinc-700 dark:bg-zinc-900">
                                {isOpen ? (
                                  <ChevronDown className="h-3.5 w-3.5" />
                                ) : (
                                  <ChevronRight className="h-3.5 w-3.5" />
                                )}
                              </span>
                              <div className="min-w-0">
                                <div className="truncate font-semibold" title={b.customer}>
                                  {b.customer}
                                </div>
                                <div className="text-[10px] font-mono text-zinc-400">
                                  {b.inboundProducts.length} {t('productName')}
                                </div>
                              </div>
                            </div>
                          </td>
                          <td className="px-3 py-3 text-right font-mono tabular-nums text-xs text-zinc-600 dark:text-zinc-400 whitespace-nowrap">
                            {formatNumber(b.inboundOrderCount)}
                          </td>
                          <td className="px-3 py-3 whitespace-nowrap">
                            <span className="font-mono text-xs text-zinc-600 dark:text-zinc-400">
                              {b.inboundMinShip && b.inboundMaxShip
                                ? b.inboundMinShip === b.inboundMaxShip
                                  ? b.inboundMinShip
                                  : `${b.inboundMinShip} → ${b.inboundMaxShip}`
                                : '-'}
                            </span>
                          </td>
                          <td className="px-3 py-3 text-right font-mono tabular-nums text-xs text-zinc-600 dark:text-zinc-400 whitespace-nowrap">
                            {formatNumber(b.rollInboundWHSW, 0)}
                          </td>
                          <td className="px-3 py-3 text-right font-mono tabular-nums text-xs font-semibold text-emerald-700 dark:text-emerald-400 whitespace-nowrap">
                            {formatNumber(b.wgtInboundWHSW, 1)}
                          </td>
                          <td className="py-3 pl-3 pr-4 text-right whitespace-nowrap">
                            <div className="flex items-center justify-end gap-2.5">
                              <div className="h-2 w-20 overflow-hidden rounded-full bg-zinc-200 dark:bg-zinc-800">
                                <div
                                  className="h-full rounded-full bg-emerald-600 dark:bg-emerald-400 transition-all duration-500"
                                  style={{ width: `${Math.min(100, Math.max(0, sharePct))}%` }}
                                />
                              </div>
                              <span className="w-12 text-right font-mono tabular-nums text-xs font-semibold text-zinc-800 dark:text-zinc-200">
                                {sharePct.toFixed(1)}%
                              </span>
                            </div>
                          </td>
                        </tr>

                        {isOpen &&
                          b.inboundProducts.map((p) => {
                            const pShare =
                              b.wgtInboundWHSW > 0
                                ? (p.wgtInboundWHSW / b.wgtInboundWHSW) * 100
                                : 0;
                            return (
                              <tr
                                key={`${rowKey}-${p.id}`}
                                className="bg-zinc-50/70 dark:bg-zinc-900/40 text-xs"
                              >
                                <td className="py-2 pl-11 pr-3 max-w-[300px]">
                                  <ProductDetailCell item={p} />
                                </td>
                                <td className="px-3 py-2 text-right font-mono tabular-nums text-[11px] text-zinc-500 whitespace-nowrap">
                                  {formatNumber(p.inboundOrderCount)}
                                </td>
                                <td className="px-3 py-2 whitespace-nowrap font-mono text-[11px] text-zinc-500">
                                  {p.inboundMinShip && p.inboundMaxShip
                                    ? p.inboundMinShip === p.inboundMaxShip
                                      ? p.inboundMinShip
                                      : `${p.inboundMinShip} → ${p.inboundMaxShip}`
                                    : '-'}
                                </td>
                                <td className="px-3 py-2 text-right font-mono tabular-nums text-[11px] text-zinc-500 whitespace-nowrap">
                                  {formatNumber(p.rollInboundWHSW, 0)}
                                </td>
                                <td className="px-3 py-2 text-right font-mono tabular-nums text-[11px] font-semibold text-emerald-700 dark:text-emerald-400 whitespace-nowrap">
                                  {formatNumber(p.wgtInboundWHSW, 1)}
                                </td>
                                <td className="py-2 pl-3 pr-4 text-right font-mono tabular-nums text-[11px] text-zinc-500 whitespace-nowrap">
                                  {pShare.toFixed(1)}%
                                </td>
                              </tr>
                            );
                          })}
                      </React.Fragment>
                    );
                  })}
                  {buyerRows.length === 0 && (
                    <tr>
                      <td colSpan={6} className="py-12 text-center text-xs text-zinc-400">
                        {t('noData')}
                      </td>
                    </tr>
                  )}
                </tbody>
                {buyerRows.length > 0 && (
                  <tfoot>
                    <tr className="border-t border-zinc-200 bg-zinc-50 font-semibold text-zinc-900 dark:border-zinc-800 dark:bg-zinc-900/80 dark:text-zinc-100">
                      <td className="py-3 pl-4 pr-3 text-xs uppercase tracking-wide">
                        {t('carbon.totalRowLabel')} ({formatNumber(buyerRows.length)} {t('carbon.buyersUnit')})
                      </td>
                      <td className="px-3 py-3 text-right font-mono tabular-nums text-xs">
                        {formatNumber(tableTotals.inboundOrders)}
                      </td>
                      <td className="px-3 py-3" />
                      <td className="px-3 py-3 text-right font-mono tabular-nums text-xs">
                        {formatNumber(tableTotals.rollInboundWHSW, 0)}
                      </td>
                      <td className="px-3 py-3 text-right font-mono tabular-nums text-xs text-emerald-700 dark:text-emerald-400">
                        {formatNumber(tableTotals.wgtInboundWHSW, 1)}
                      </td>
                      <td className="py-3 pl-3 pr-4 text-right font-mono tabular-nums text-xs">
                        100.0%
                      </td>
                    </tr>
                  </tfoot>
                )}
              </table>
            </div>
          ) : (
          /* Buyer-Grouped Carbon Table (Total Orders / Remaining Balance) */
          <div className="overflow-x-auto max-h-[480px]">
            <table className="w-full text-left text-[13px]">
              <thead>
                <tr className="border-b border-zinc-200 text-xs font-medium text-zinc-500 dark:border-zinc-800 dark:text-zinc-400">
                  <th className="py-2.5 pl-4 pr-3 font-medium">
                    <span className="inline-flex items-center gap-1.5">
                      <Building2 className="h-3.5 w-3.5 text-zinc-400" />
                      {t('buyerName')}
                    </span>
                  </th>
                  <th className="px-3 py-2.5 text-right font-medium whitespace-nowrap">
                    <span className="inline-flex items-center justify-end gap-1.5">
                      <Hash className="h-3.5 w-3.5 text-zinc-400" />
                      {t('orders')}
                    </span>
                  </th>
                  <th className="px-3 py-2.5 font-medium whitespace-nowrap">
                    <span className="inline-flex items-center gap-1.5">
                      <Star className="h-3.5 w-3.5 text-zinc-400" />
                      {t('status')}
                    </span>
                  </th>
                  <th className="px-3 py-2.5 font-medium whitespace-nowrap">
                    <span className="inline-flex items-center gap-1.5">
                      <Calendar className="h-3.5 w-3.5 text-zinc-400" />
                      {t('carbon.shipRangeCol')}
                    </span>
                  </th>
                  <th className="px-3 py-2.5 text-right font-medium whitespace-nowrap">
                    <span className="inline-flex items-center justify-end gap-1.5">
                      <Scale className="h-3.5 w-3.5 text-zinc-400" />
                      WgtWorksheet (kg)
                    </span>
                  </th>
                  <th className="px-3 py-2.5 text-right font-medium whitespace-nowrap">
                    <span className="inline-flex items-center justify-end gap-1.5">
                      <PackageCheck className="h-3.5 w-3.5 text-zinc-400" />
                      {t('carbon.cardInboundLabel')} (kg)
                    </span>
                  </th>
                  <th className="px-3 py-2.5 text-right font-medium whitespace-nowrap">
                    <span className="inline-flex items-center justify-end gap-1.5">
                      <Hourglass className="h-3.5 w-3.5 text-zinc-400" />
                      {t('carbon.remainingBalance')} (kg)
                    </span>
                  </th>
                  <th className="py-2.5 pl-3 pr-4 text-right font-medium whitespace-nowrap">
                    <span className="inline-flex items-center justify-end gap-1.5">
                      <Percent className="h-3.5 w-3.5 text-zinc-400" />
                      {t('pctDone')}
                    </span>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800/70">
                {buyerRows.map((b) => {
                  const rowKey = `core:${b.customer}`;
                  const isOpen = Boolean(expandedRows[rowKey]);
                  const pctClamped = Math.min(100, Math.max(0, b.pctDone));
                  const childProducts =
                    activeCard === 'remaining'
                      ? [...b.products].sort((a, z) => z.remainingKg - a.remainingKg)
                      : b.products;
                  return (
                    <React.Fragment key={b.customer}>
                      <tr
                        onClick={() => toggleExpandRow(rowKey)}
                        className={`cursor-pointer transition-colors ${
                          isOpen
                            ? 'bg-zinc-50 dark:bg-zinc-900/70'
                            : 'hover:bg-zinc-50/80 dark:hover:bg-zinc-900/60'
                        }`}
                      >
                        <td className="py-3 pl-4 pr-3 font-medium text-zinc-900 dark:text-zinc-100 max-w-[290px]">
                          <div className="flex items-center gap-2">
                            <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded border border-zinc-200 bg-white text-zinc-500 dark:border-zinc-700 dark:bg-zinc-900">
                              {isOpen ? (
                                <ChevronDown className="h-3.5 w-3.5" />
                              ) : (
                                <ChevronRight className="h-3.5 w-3.5" />
                              )}
                            </span>
                            <div className="min-w-0">
                              <div className="truncate font-semibold" title={b.customer}>
                                {b.customer}
                              </div>
                              <div className="text-[10px] font-mono text-zinc-400">
                                {b.products.length} {t('productName')}
                              </div>
                            </div>
                          </div>
                        </td>
                        <td className="px-3 py-3 text-right font-mono tabular-nums text-xs text-zinc-600 dark:text-zinc-400 whitespace-nowrap">
                          {formatNumber(b.orderCount)}
                        </td>
                        <td className="px-3 py-3 whitespace-nowrap">
                          <CarbonStatusBadge status={b.status} t={t} />
                        </td>
                        <td className="px-3 py-3 whitespace-nowrap">
                          <span className="font-mono text-xs text-zinc-600 dark:text-zinc-400">
                            {b.minShip && b.maxShip
                              ? b.minShip === b.maxShip
                                ? b.minShip
                                : `${b.minShip} → ${b.maxShip}`
                              : '-'}
                          </span>
                        </td>
                        <td className="px-3 py-3 text-right font-mono tabular-nums text-xs font-medium text-zinc-900 dark:text-zinc-100 whitespace-nowrap">
                          {formatNumber(b.wgtWorksheet, 1)}
                        </td>
                        <td className="px-3 py-3 text-right font-mono tabular-nums text-xs font-medium text-emerald-700 dark:text-emerald-400 whitespace-nowrap">
                          {formatNumber(b.wgtInboundWHSW, 1)}
                        </td>
                        <td className="px-3 py-3 text-right font-mono tabular-nums text-xs text-zinc-600 dark:text-zinc-400 whitespace-nowrap">
                          {formatNumber(b.remainingKg, 1)}
                        </td>
                        <td className="py-3 pl-3 pr-4 text-right whitespace-nowrap">
                          <div className="flex items-center justify-end gap-2.5">
                            <div className="h-2 w-20 overflow-hidden rounded-full bg-zinc-200 dark:bg-zinc-800">
                              <div
                                className="h-full rounded-full bg-emerald-600 dark:bg-emerald-400 transition-all duration-500"
                                style={{ width: `${pctClamped}%` }}
                              />
                            </div>
                            <span className="w-12 text-right font-mono tabular-nums text-xs font-semibold text-zinc-800 dark:text-zinc-200">
                              {b.pctDone.toFixed(1)}%
                            </span>
                          </div>
                        </td>
                      </tr>

                      {isOpen &&
                        childProducts.map((p) => (
                          <tr
                            key={`${rowKey}-${p.id}`}
                            className="bg-zinc-50/70 dark:bg-zinc-900/40 text-xs"
                          >
                            <td className="py-2 pl-11 pr-3 max-w-[290px]">
                              <ProductDetailCell item={p} showType />
                            </td>
                            <td className="px-3 py-2 text-right font-mono tabular-nums text-[11px] text-zinc-500 whitespace-nowrap">
                              {formatNumber(p.orderCount)}
                            </td>
                            <td className="px-3 py-2 whitespace-nowrap">
                              <CarbonStatusBadge status={p.status} t={t} />
                            </td>
                            <td className="px-3 py-2 whitespace-nowrap font-mono text-[11px] text-zinc-500">
                              {p.minShip && p.maxShip
                                ? p.minShip === p.maxShip
                                  ? p.minShip
                                  : `${p.minShip} → ${p.maxShip}`
                                : '-'}
                            </td>
                            <td className="px-3 py-2 text-right font-mono tabular-nums text-[11px] font-medium text-zinc-800 dark:text-zinc-200 whitespace-nowrap">
                              {formatNumber(p.wgtWorksheet, 1)}
                            </td>
                            <td className="px-3 py-2 text-right font-mono tabular-nums text-[11px] font-medium text-emerald-700 dark:text-emerald-400 whitespace-nowrap">
                              {formatNumber(p.wgtInboundWHSW, 1)}
                            </td>
                            <td className="px-3 py-2 text-right font-mono tabular-nums text-[11px] text-zinc-500 whitespace-nowrap">
                              {formatNumber(p.remainingKg, 1)}
                            </td>
                            <td className="py-2 pl-3 pr-4 text-right whitespace-nowrap">
                              <div className="flex items-center justify-end gap-2">
                                <div className="h-1.5 w-16 overflow-hidden rounded-full bg-zinc-200 dark:bg-zinc-800">
                                  <div
                                    className="h-full rounded-full bg-emerald-600 dark:bg-emerald-400"
                                    style={{ width: `${Math.min(100, Math.max(0, p.pctDone))}%` }}
                                  />
                                </div>
                                <span className="w-11 text-right font-mono tabular-nums text-[11px] font-semibold text-zinc-700 dark:text-zinc-300">
                                  {p.pctDone.toFixed(1)}%
                                </span>
                              </div>
                            </td>
                          </tr>
                        ))}
                    </React.Fragment>
                  );
                })}
                {buyerRows.length === 0 && (
                  <tr>
                    <td colSpan={8} className="py-12 text-center text-xs text-zinc-400">
                      {t('noData')}
                    </td>
                  </tr>
                )}
              </tbody>

              {/* Grand Total Footer Row */}
              {buyerRows.length > 0 && (
                <tfoot>
                  <tr className="border-t border-zinc-200 bg-zinc-50 font-semibold text-zinc-900 dark:border-zinc-800 dark:bg-zinc-900/80 dark:text-zinc-100">
                    <td className="py-3 pl-4 pr-3 text-xs uppercase tracking-wide">
                      {t('carbon.totalRowLabel')} ({formatNumber(buyerRows.length)} {t('carbon.buyersUnit')})
                    </td>
                    <td className="px-3 py-3 text-right font-mono tabular-nums text-xs">
                      {formatNumber(tableTotals.orders)}
                    </td>
                    <td className="px-3 py-3" />
                    <td className="px-3 py-3" />
                    <td className="px-3 py-3 text-right font-mono tabular-nums text-xs">
                      {formatNumber(tableTotals.wgtWorksheet, 1)}
                    </td>
                    <td className="px-3 py-3 text-right font-mono tabular-nums text-xs text-emerald-700 dark:text-emerald-400">
                      {formatNumber(tableTotals.wgtInboundWHSW, 1)}
                    </td>
                    <td className="px-3 py-3 text-right font-mono tabular-nums text-xs">
                      {formatNumber(tableTotals.remainingKg, 1)}
                    </td>
                    <td className="py-3 pl-3 pr-4 text-right font-mono tabular-nums text-xs whitespace-nowrap">
                      <div className="flex items-center justify-end gap-2.5">
                        <div className="h-2 w-20 overflow-hidden rounded-full bg-zinc-200 dark:bg-zinc-700">
                          <div
                            className="h-full rounded-full bg-emerald-600 dark:bg-emerald-400 transition-all duration-500"
                            style={{ width: `${Math.min(100, Math.max(0, tableTotals.pctDone))}%` }}
                          />
                        </div>
                        <span className="w-12 text-right font-semibold">
                          {tableTotals.pctDone.toFixed(1)}%
                        </span>
                      </div>
                    </td>
                  </tr>
                </tfoot>
              )}
            </table>
          </div>
          )}
        </div>
      )}

      {/* Row 2: Unified Fabric Warehouse & Order Mass-Balance Cards (Detail opens right below the 4 cards) */}
      <OverviewFabricAlertCards
        reconciliation={fabricReconciliation}
        fabricMode={fabricMode}
        onChangeFabricMode={setFabricMode}
        activeCard={activeCard}
        onSelectCard={toggleCard}
        detailSlot={
          (activeCard === 'fabric_matched' ||
            activeCard === 'fabric_productcode' ||
            activeCard === 'fabric_orphan' ||
            activeCard === 'fabric_shortage') && (
            <OverviewFabricDetailTable
              activeCard={activeCard}
              fabricMode={fabricMode}
              reconciliation={fabricReconciliation}
              sdate={sdate}
              onClose={() => setActiveCard(null)}
              t={t}
            />
          )
        }
        t={t}
      />

      {/* Row 3: Executive WIP & Risk Summary (Dyed Pending Sewing + Overdue -9d Alerts + Waiting Fabric) */}
      <OverviewPendingAndOverdueCarbon
        rows={rows}
        stockByOrderId={activeStockByOrderId}
        alertDays={alertDays}
        onNavigateSection={onNavigateSection}
        t={t}
      />

      {/* Row 4: 3 Carbon Donut Charts + Inline Detail Table right below */}
      <OverviewDonutsCarbon
        rows={rows}
        stockByOrderId={activeStockByOrderId}
        activeCard={activeCard}
        onSelectCard={toggleCard}
        t={t}
      />

      {activeCard === 'pdyd' && (
        <div className="rounded-xl border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-[#141416] overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-200 px-4 py-3 dark:border-zinc-800">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                {t('carbon.tableTitlePdYd')}
              </span>
              <span className="rounded-full border border-zinc-200 bg-zinc-50 px-2 py-0.5 font-mono text-[11px] font-medium text-zinc-600 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300">
                {formatNumber(pdYdBuyerRows.length)} {t('carbon.buyersUnit')}
              </span>

              <div className="relative ml-1">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-400" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder={t('carbon.searchOrders')}
                  className="h-8 w-48 rounded-lg border border-zinc-200 bg-white pl-8 pr-2.5 text-xs text-zinc-900 placeholder-zinc-400 focus:border-zinc-400 focus:outline-none dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-100"
                />
              </div>

              <select
                value={pdYdFilter}
                onChange={(e) => setPdYdFilter(e.target.value)}
                className="h-8 rounded-lg border border-zinc-200 bg-zinc-50 px-2.5 text-xs font-medium text-zinc-700 hover:bg-zinc-100 focus:outline-none dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300 cursor-pointer"
              >
                <option value="ALL">{t('carbon.filterAllBuyers')}</option>
                <option value="HAS_PD">{t('carbon.filterHasPd')}</option>
                <option value="HAS_YD">{t('carbon.filterHasYd')}</option>
              </select>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={handleExportPdYdCsv}
                className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-2.5 text-xs font-medium text-zinc-600 hover:bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300 cursor-pointer"
              >
                <Download className="h-3.5 w-3.5" />
                <span>CSV</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveCard(null)}
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-zinc-200 bg-white text-zinc-500 hover:bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-400 cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          <div className="overflow-x-auto max-h-[480px]">
            <table className="w-full text-left text-[13px]">
              <thead className="sticky top-0 bg-white dark:bg-[#141416]">
                <tr className="border-b border-zinc-200 text-xs font-medium text-zinc-500 dark:border-zinc-800 dark:text-zinc-400">
                  <th className="py-2.5 pl-4 pr-2 font-medium">{t('buyerName')}</th>
                  <th className="px-2.5 py-2.5 text-right font-medium whitespace-nowrap"># {t('orders')}</th>
                  <th className="px-2.5 py-2.5 font-medium whitespace-nowrap">{t('carbon.splitPdYdCol')}</th>
                  <th className="px-2.5 py-2.5 text-right font-medium whitespace-nowrap">PD (kg)</th>
                  <th className="px-2.5 py-2.5 text-right font-medium whitespace-nowrap">YD (kg)</th>
                  <th className="px-2.5 py-2.5 text-right font-medium whitespace-nowrap">Worksheet (kg)</th>
                  <th className="py-2.5 pl-2.5 pr-4 text-right font-medium whitespace-nowrap">{t('pctDone')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800/70">
                {pdYdBuyerRows.map((b) => {
                  const rowKey = `pdyd:${b.customer}`;
                  const isOpen = Boolean(expandedRows[rowKey]);
                  const childProducts = b.products.filter((p) => {
                    if (pdYdFilter === 'HAS_PD' && p.pdKg <= 0) return false;
                    if (pdYdFilter === 'HAS_YD' && p.ydKg <= 0) return false;
                    return true;
                  });
                  return (
                    <React.Fragment key={b.customer}>
                      <tr
                        onClick={() => toggleExpandRow(rowKey)}
                        className={`cursor-pointer transition-colors ${
                          isOpen
                            ? 'bg-zinc-50 dark:bg-zinc-900/70'
                            : 'hover:bg-zinc-50/80 dark:hover:bg-zinc-900/50'
                        }`}
                      >
                        <td className="py-2.5 pl-4 pr-2 max-w-[260px] font-medium text-zinc-900 dark:text-zinc-100">
                          <div className="flex items-center gap-2">
                            <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded border border-zinc-200 bg-white text-zinc-500 dark:border-zinc-700 dark:bg-zinc-900">
                              {isOpen ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
                            </span>
                            <div className="min-w-0">
                              <div className="truncate font-semibold" title={b.customer}>
                                {b.customer}
                              </div>
                              <div className="text-[10px] font-mono text-zinc-400">
                                {childProducts.length} {t('productName')}
                              </div>
                            </div>
                          </div>
                        </td>
                        <td className="px-2.5 py-2.5 text-right font-mono tabular-nums text-xs text-zinc-600 dark:text-zinc-400 whitespace-nowrap">
                          {formatNumber(b.orderCount)}
                        </td>
                        <td className="px-2.5 py-2.5 min-w-[140px]">
                          <div className="space-y-1">
                            <div className="flex h-2 w-full overflow-hidden rounded-full bg-zinc-200 dark:bg-zinc-800">
                              {b.pdPct > 0 && (
                                <div className="h-full bg-teal-600 dark:bg-teal-400" style={{ width: `${Math.min(100, b.pdPct)}%` }} />
                              )}
                              {b.ydPct > 0 && (
                                <div className="h-full bg-violet-600 dark:bg-violet-400" style={{ width: `${Math.min(100, b.ydPct)}%` }} />
                              )}
                            </div>
                            <div className="flex items-center gap-2 font-mono text-[10px]">
                              <span className="font-semibold text-teal-700 dark:text-teal-400">PD {b.pdPct.toFixed(1)}%</span>
                              <span className="font-semibold text-violet-700 dark:text-violet-400">YD {b.ydPct.toFixed(1)}%</span>
                            </div>
                          </div>
                        </td>
                        <td className="px-2.5 py-2.5 text-right font-mono tabular-nums text-xs font-medium text-teal-700 dark:text-teal-400 whitespace-nowrap">
                          {formatNumber(b.pdKg, 1)}
                        </td>
                        <td className="px-2.5 py-2.5 text-right font-mono tabular-nums text-xs font-medium text-violet-700 dark:text-violet-400 whitespace-nowrap">
                          {formatNumber(b.ydKg, 1)}
                        </td>
                        <td className="px-2.5 py-2.5 text-right font-mono tabular-nums text-xs font-semibold text-zinc-900 dark:text-zinc-100 whitespace-nowrap">
                          {formatNumber(b.wgtWorksheet, 1)}
                        </td>
                        <td className="py-2.5 pl-2.5 pr-4 text-right whitespace-nowrap">
                          <div className="flex items-center justify-end gap-2">
                            <div className="h-2 w-16 overflow-hidden rounded-full bg-zinc-200 dark:bg-zinc-800">
                              <div
                                className="h-full rounded-full bg-emerald-600 dark:bg-emerald-400"
                                style={{ width: `${Math.min(100, Math.max(0, b.pctDone))}%` }}
                              />
                            </div>
                            <span className="w-11 text-right font-mono tabular-nums text-xs font-semibold text-zinc-800 dark:text-zinc-200">
                              {b.pctDone.toFixed(1)}%
                            </span>
                          </div>
                        </td>
                      </tr>

                      {isOpen &&
                        childProducts.map((p) => (
                          <tr
                            key={`${rowKey}-${p.id}`}
                            className="bg-zinc-50/70 dark:bg-zinc-900/40 text-xs"
                          >
                            <td className="py-2 pl-11 pr-2 max-w-[260px]">
                              <ProductDetailCell item={p} showType />
                            </td>
                            <td className="px-2.5 py-2 text-right font-mono tabular-nums text-[11px] text-zinc-500 whitespace-nowrap">
                              {formatNumber(p.orderCount)}
                            </td>
                            <td className="px-2.5 py-2 min-w-[140px]">
                              <div className="flex items-center gap-2 font-mono text-[10px]">
                                {p.pdKg > 0 && (
                                  <span className="font-semibold text-teal-700 dark:text-teal-400">
                                    PD {p.pdPct.toFixed(0)}%
                                  </span>
                                )}
                                {p.ydKg > 0 && (
                                  <span className="font-semibold text-violet-700 dark:text-violet-400">
                                    YD {p.ydPct.toFixed(0)}%
                                  </span>
                                )}
                              </div>
                            </td>
                            <td className="px-2.5 py-2 text-right font-mono tabular-nums text-[11px] text-teal-700 dark:text-teal-400 whitespace-nowrap">
                              {formatNumber(p.pdKg, 1)}
                            </td>
                            <td className="px-2.5 py-2 text-right font-mono tabular-nums text-[11px] text-violet-700 dark:text-violet-400 whitespace-nowrap">
                              {formatNumber(p.ydKg, 1)}
                            </td>
                            <td className="px-2.5 py-2 text-right font-mono tabular-nums text-[11px] font-medium text-zinc-800 dark:text-zinc-200 whitespace-nowrap">
                              {formatNumber(p.wgtWorksheet, 1)}
                            </td>
                            <td className="py-2 pl-2.5 pr-4 text-right font-mono tabular-nums text-[11px] text-zinc-600 dark:text-zinc-300 whitespace-nowrap">
                              {p.pctDone.toFixed(1)}%
                            </td>
                          </tr>
                        ))}
                    </React.Fragment>
                  );
                })}
              </tbody>
              {pdYdBuyerRows.length > 0 && (
                <tfoot>
                  <tr className="border-t border-zinc-200 bg-zinc-50 font-semibold text-zinc-900 dark:border-zinc-800 dark:bg-zinc-900/80 dark:text-zinc-100">
                    <td className="py-2.5 pl-4 pr-2 text-xs uppercase">
                      {t('carbon.totalRowLabel')} ({formatNumber(pdYdBuyerRows.length)} {t('carbon.buyersUnit')})
                    </td>
                    <td className="px-2.5 py-2.5 text-right font-mono tabular-nums text-xs">
                      {formatNumber(pdYdTotals.orders)}
                    </td>
                    <td className="px-2.5 py-2.5 font-mono text-[11px]">
                      <span className="text-teal-700 dark:text-teal-400">PD {pdYdTotals.pdPct.toFixed(1)}%</span>
                      {' · '}
                      <span className="text-violet-700 dark:text-violet-400">YD {pdYdTotals.ydPct.toFixed(1)}%</span>
                    </td>
                    <td className="px-2.5 py-2.5 text-right font-mono tabular-nums text-xs text-teal-700 dark:text-teal-400">
                      {formatNumber(pdYdTotals.pdKg, 1)}
                    </td>
                    <td className="px-2.5 py-2.5 text-right font-mono tabular-nums text-xs text-violet-700 dark:text-violet-400">
                      {formatNumber(pdYdTotals.ydKg, 1)}
                    </td>
                    <td className="px-2.5 py-2.5 text-right font-mono tabular-nums text-xs">
                      {formatNumber(pdYdTotals.wgtWorksheet, 1)}
                    </td>
                    <td className="py-2.5 pl-2.5 pr-4 text-right font-mono tabular-nums text-xs">
                      {pdYdTotals.pctDone.toFixed(1)}%
                    </td>
                  </tr>
                </tfoot>
              )}
            </table>
          </div>
        </div>
      )}

      {(activeCard === 'white_total' || activeCard === 'white_dyed') && (
        <div className="rounded-xl border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-[#141416] overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-200 px-4 py-3 dark:border-zinc-800">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                {activeCard === 'white_dyed' ? t('carbon.tableTitleWhiteDyed') : t('carbon.tableTitleWhite')}
              </span>
              <span className="rounded-full border border-zinc-200 bg-zinc-50 px-2 py-0.5 font-mono text-[11px] font-medium text-zinc-600 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300">
                {formatNumber(whiteShadeRows.length)} {t('orders')}
              </span>

              <div className="relative ml-1">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-400" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder={t('carbon.searchOrders')}
                  className="h-8 w-48 rounded-lg border border-zinc-200 bg-white pl-8 pr-2.5 text-xs text-zinc-900 placeholder-zinc-400 focus:border-zinc-400 focus:outline-none dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-100"
                />
              </div>

              <select
                value={whiteColorFilter}
                onChange={(e) => setWhiteColorFilter(e.target.value)}
                className="h-8 rounded-lg border border-zinc-200 bg-zinc-50 px-2.5 text-xs font-medium text-zinc-700 hover:bg-zinc-100 focus:outline-none dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300 cursor-pointer"
              >
                <option value="ALL">{t('carbon.allWhiteColors')}</option>
                <option value="WHITE">WHITE</option>
                <option value="MC.WHITE">MC.WHITE</option>
                <option value="IVORY">IVORY</option>
              </select>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={handleExportWhiteCsv}
                className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-2.5 text-xs font-medium text-zinc-600 hover:bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300 cursor-pointer"
              >
                <Download className="h-3.5 w-3.5" />
                <span>CSV</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveCard(null)}
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-zinc-200 bg-white text-zinc-500 hover:bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-400 cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          <div className="overflow-x-auto max-h-[460px]">
            <table className="w-full text-left text-[13px]">
              <thead className="sticky top-0 bg-white dark:bg-[#141416]">
                <tr className="border-b border-zinc-200 text-xs font-medium text-zinc-500 dark:border-zinc-800 dark:text-zinc-400">
                  <th className="py-2.5 pl-4 pr-2 font-medium whitespace-nowrap">{t('carbon.colorGroupCol')}</th>
                  <th className="px-2.5 py-2.5 font-medium">{t('buyerName')}</th>
                  <th className="px-2.5 py-2.5 text-right font-medium whitespace-nowrap"># {t('orders')}</th>
                  <th className="px-2.5 py-2.5 font-medium whitespace-nowrap">{t('carbon.shipRangeCol')}</th>
                  <th className="px-2.5 py-2.5 text-right font-medium whitespace-nowrap">Worksheet (kg)</th>
                  <th className="px-2.5 py-2.5 text-right font-medium whitespace-nowrap">Product (kg)</th>
                  <th className="py-2.5 pl-2.5 pr-4 text-right font-medium whitespace-nowrap">% {t('carbon.dyedDoneLabel')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800/70">
                {whiteShadeRows.map((r) => {
                  const rowKey = `white:${r.id}`;
                  const isOpen = Boolean(expandedRows[rowKey]);
                  const pctDyed = r.wgtWorksheet > 0 ? (r.wgtProduct / r.wgtWorksheet) * 100 : 0;
                  const badgeCls =
                    r.whiteColorGroup === 'WHITE'
                      ? 'border-sky-600/20 bg-sky-500/10 text-sky-700 dark:text-sky-400'
                      : r.whiteColorGroup === 'MC.WHITE'
                      ? 'border-cyan-600/20 bg-cyan-500/10 text-cyan-700 dark:text-cyan-400'
                      : 'border-amber-600/25 bg-amber-500/15 text-amber-800 dark:text-amber-400';
                  return (
                    <React.Fragment key={r.id}>
                      <tr
                        onClick={() => toggleExpandRow(rowKey)}
                        className={`cursor-pointer transition-colors ${
                          isOpen
                            ? 'bg-zinc-50 dark:bg-zinc-900/70'
                            : 'hover:bg-zinc-50/80 dark:hover:bg-zinc-900/50'
                        }`}
                      >
                        <td className="py-2.5 pl-4 pr-2 whitespace-nowrap">
                          <div className="flex items-center gap-2">
                            <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded border border-zinc-200 bg-white text-zinc-500 dark:border-zinc-700 dark:bg-zinc-900">
                              {isOpen ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
                            </span>
                            <span className={`inline-flex rounded-md border px-2 py-0.5 font-mono text-[11px] font-semibold ${badgeCls}`}>
                              {r.whiteColorGroup}
                            </span>
                          </div>
                        </td>
                        <td className="px-2.5 py-2.5 max-w-[260px] font-medium text-zinc-900 dark:text-zinc-100">
                          <div className="truncate font-semibold" title={r.customer}>
                            {r.customer}
                          </div>
                          <div className="text-[10px] font-mono text-zinc-400">
                            {r.products.length} {t('productName')}
                          </div>
                        </td>
                        <td className="px-2.5 py-2.5 text-right font-mono tabular-nums text-xs text-zinc-600 dark:text-zinc-400 whitespace-nowrap">
                          {formatNumber(r.orderCount)}
                        </td>
                        <td className="px-2.5 py-2.5 font-mono text-xs text-zinc-600 dark:text-zinc-400 whitespace-nowrap">
                          {r.minShip && r.maxShip
                            ? r.minShip === r.maxShip
                              ? r.minShip
                              : `${r.minShip} → ${r.maxShip}`
                            : '-'}
                        </td>
                        <td className="px-2.5 py-2.5 text-right font-mono tabular-nums text-xs font-medium text-zinc-900 dark:text-zinc-100 whitespace-nowrap">
                          {formatNumber(r.wgtWorksheet, 1)}
                        </td>
                        <td className="px-2.5 py-2.5 text-right font-mono tabular-nums text-xs font-medium text-sky-700 dark:text-sky-400 whitespace-nowrap">
                          {formatNumber(r.wgtProduct, 1)}
                        </td>
                        <td className="py-2.5 pl-2.5 pr-4 text-right whitespace-nowrap">
                          <div className="flex items-center justify-end gap-2">
                            <div className="h-2 w-16 overflow-hidden rounded-full bg-zinc-200 dark:bg-zinc-800">
                              <div
                                className="h-full rounded-full bg-sky-600 dark:bg-sky-400"
                                style={{ width: `${Math.min(100, Math.max(0, pctDyed))}%` }}
                              />
                            </div>
                            <span className="w-11 text-right font-mono tabular-nums text-xs font-semibold text-zinc-800 dark:text-zinc-200">
                              {pctDyed.toFixed(1)}%
                            </span>
                          </div>
                        </td>
                      </tr>

                      {isOpen &&
                        r.products.map((p) => (
                          <tr
                            key={`${rowKey}-${p.id}`}
                            className="bg-zinc-50/70 dark:bg-zinc-900/40 text-xs"
                          >
                            <td colSpan={2} className="py-2 pl-11 pr-2 max-w-[340px]">
                              <ProductDetailCell item={p} showType />
                            </td>
                            <td className="px-2.5 py-2 text-right font-mono tabular-nums text-[11px] text-zinc-500 whitespace-nowrap">
                              {formatNumber(p.orderCount)}
                            </td>
                            <td className="px-2.5 py-2 font-mono text-[11px] text-zinc-500 whitespace-nowrap">
                              {p.minShip && p.maxShip
                                ? p.minShip === p.maxShip
                                  ? p.minShip
                                  : `${p.minShip} → ${p.maxShip}`
                                : '-'}
                            </td>
                            <td className="px-2.5 py-2 text-right font-mono tabular-nums text-[11px] font-medium text-zinc-800 dark:text-zinc-200 whitespace-nowrap">
                              {formatNumber(p.wgtWorksheet, 1)}
                            </td>
                            <td className="px-2.5 py-2 text-right font-mono tabular-nums text-[11px] font-medium text-sky-700 dark:text-sky-400 whitespace-nowrap">
                              {formatNumber(p.wgtProduct, 1)}
                            </td>
                            <td className="py-2 pl-2.5 pr-4 text-right font-mono tabular-nums text-[11px] font-semibold text-zinc-700 dark:text-zinc-300 whitespace-nowrap">
                              {p.pctDyed.toFixed(1)}%
                            </td>
                          </tr>
                        ))}
                    </React.Fragment>
                  );
                })}
              </tbody>
              {whiteShadeRows.length > 0 && (
                <tfoot>
                  <tr className="border-t border-zinc-200 bg-zinc-50 font-semibold text-zinc-900 dark:border-zinc-800 dark:bg-zinc-900/80 dark:text-zinc-100">
                    <td colSpan={2} className="py-2.5 pl-4 pr-2 text-xs uppercase">
                      {t('carbon.totalRowLabel')} ({formatNumber(whiteShadeRows.length)})
                    </td>
                    <td className="px-2.5 py-2.5 text-right font-mono tabular-nums text-xs">
                      {formatNumber(whiteTotals.orderCount)}
                    </td>
                    <td className="px-2.5 py-2.5" />
                    <td className="px-2.5 py-2.5 text-right font-mono tabular-nums text-xs">
                      {formatNumber(whiteTotals.wgtWorksheet, 1)}
                    </td>
                    <td className="px-2.5 py-2.5 text-right font-mono tabular-nums text-xs text-sky-700 dark:text-sky-400">
                      {formatNumber(whiteTotals.wgtProduct, 1)}
                    </td>
                    <td className="py-2.5 pl-2.5 pr-4 text-right font-mono tabular-nums text-xs">
                      {whiteTotals.pctDyed.toFixed(1)}%
                    </td>
                  </tr>
                </tfoot>
              )}
            </table>
          </div>
        </div>
      )}

      {/* Row 5: Kor & Body Scrub (Detail opens right below Kor/Scrub) + GSM ComposedChart */}
      <OverviewKorScrubGsmCarbon
        rows={rows}
        stockByOrderId={activeStockByOrderId}
        activeCard={activeCard}
        selectedGsmBucket={gsmBucketFilter}
        onSelectCard={toggleCard}
        onSelectGsmBucket={handleSelectGsmBucket}
        korScrubDetailSlot={
          (activeCard === 'kor' || activeCard === 'scrub') && (
            <div className="rounded-xl border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-[#141416] overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-200 px-4 py-3 dark:border-zinc-800">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                {activeCard === 'kor' ? t('carbon.tableTitleKor') : t('carbon.tableTitleScrub')}
              </span>
              <span className="rounded-full border border-zinc-200 bg-zinc-50 px-2 py-0.5 font-mono text-[11px] font-medium text-zinc-600 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300">
                {korScrubBatches.length} {t('carbon.totalBatches')}
              </span>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={handleExportKorScrubCsv}
                className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-2.5 text-xs font-medium text-zinc-600 hover:bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300 cursor-pointer"
              >
                <Download className="h-3.5 w-3.5" />
                <span>CSV</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveCard(null)}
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
                  <th className="py-2.5 pl-4 pr-2 font-medium whitespace-nowrap">{t('carbon.batchesCol')}</th>
                  <th className="px-2.5 py-2.5 font-medium whitespace-nowrap">{t('shippingDate')}</th>
                  <th className="px-2.5 py-2.5 text-right font-medium whitespace-nowrap"># {t('orders')}</th>
                  <th className="px-2.5 py-2.5 text-right font-medium whitespace-nowrap">Worksheet (kg)</th>
                  <th className="px-2.5 py-2.5 text-right font-medium whitespace-nowrap">{t('carbon.deliveredSewingLabel')} (kg)</th>
                  <th className="px-2.5 py-2.5 text-right font-medium whitespace-nowrap">{t('carbon.remainingBalance')} (kg)</th>
                  <th className="py-2.5 pl-2.5 pr-4 text-right font-medium whitespace-nowrap">{t('pctDone')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800/70">
                {korScrubBatches.map((b, idx) => {
                  const rowKey = `ks:${b.shipDate || 'inv'}-${idx}`;
                  const isOpen = Boolean(expandedRows[rowKey]);
                  return (
                    <React.Fragment key={rowKey}>
                      <tr
                        onClick={() => toggleExpandRow(rowKey)}
                        className={`cursor-pointer transition-colors ${
                          isOpen
                            ? 'bg-zinc-50 dark:bg-zinc-900/70'
                            : 'hover:bg-zinc-50/80 dark:hover:bg-zinc-900/50'
                        }`}
                      >
                        <td className="py-2.5 pl-4 pr-2 whitespace-nowrap">
                          <div className="flex items-center gap-2">
                            <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded border border-zinc-200 bg-white text-zinc-500 dark:border-zinc-700 dark:bg-zinc-900">
                              {isOpen ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
                            </span>
                            <span className="inline-flex rounded border border-zinc-200 bg-zinc-50 px-2 py-0.5 font-mono text-[11px] font-semibold text-zinc-800 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200">
                              {b.isInvalid ? t('carbon.invalidDateBatch') : t('carbon.batchLabel', { n: b.batchNo })}
                            </span>
                            <span className="text-[10px] font-mono text-zinc-400">
                              {b.products.length} {t('productName')}
                            </span>
                          </div>
                        </td>
                        <td className="px-2.5 py-2.5 font-mono text-xs font-medium text-zinc-800 dark:text-zinc-200 whitespace-nowrap">
                          {b.shipDate || b.rawDate || '-'}
                        </td>
                        <td className="px-2.5 py-2.5 text-right font-mono tabular-nums text-xs text-zinc-600 dark:text-zinc-400">
                          {formatNumber(b.orderCount)}
                        </td>
                        <td className="px-2.5 py-2.5 text-right font-mono tabular-nums text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                          {formatNumber(b.wgtWorksheet, 1)}
                        </td>
                        <td className="px-2.5 py-2.5 text-right font-mono tabular-nums text-xs font-medium text-emerald-700 dark:text-emerald-400">
                          {formatNumber(b.wgtInboundWHSW, 1)}
                        </td>
                        <td className="px-2.5 py-2.5 text-right font-mono tabular-nums text-xs text-zinc-600 dark:text-zinc-400">
                          {formatNumber(b.remainingKg, 1)}
                        </td>
                        <td className="py-2.5 pl-2.5 pr-4 text-right whitespace-nowrap">
                          <div className="flex items-center justify-end gap-2">
                            <div className="h-2 w-20 overflow-hidden rounded-full bg-zinc-200 dark:bg-zinc-800">
                              <div
                                className="h-full rounded-full bg-emerald-600 dark:bg-emerald-400"
                                style={{ width: `${Math.min(100, Math.max(0, b.pctDone))}%` }}
                              />
                            </div>
                            <span className="w-12 text-right font-mono tabular-nums text-xs font-semibold text-zinc-800 dark:text-zinc-200">
                              {b.pctDone.toFixed(1)}%
                            </span>
                          </div>
                        </td>
                      </tr>

                      {isOpen &&
                        b.products.map((p) => (
                          <tr
                            key={`${rowKey}-${p.id}`}
                            className="bg-zinc-50/70 dark:bg-zinc-900/40 text-xs"
                          >
                            <td colSpan={2} className="py-2 pl-11 pr-2 max-w-[340px]">
                              <ProductDetailCell item={p} showType />
                            </td>
                            <td className="px-2.5 py-2 text-right font-mono tabular-nums text-[11px] text-zinc-500">
                              {formatNumber(p.orderCount)}
                            </td>
                            <td className="px-2.5 py-2 text-right font-mono tabular-nums text-[11px] font-medium text-zinc-800 dark:text-zinc-200">
                              {formatNumber(p.wgtWorksheet, 1)}
                            </td>
                            <td className="px-2.5 py-2 text-right font-mono tabular-nums text-[11px] font-medium text-emerald-700 dark:text-emerald-400">
                              {formatNumber(p.wgtInboundWHSW, 1)}
                            </td>
                            <td className="px-2.5 py-2 text-right font-mono tabular-nums text-[11px] text-zinc-500">
                              {formatNumber(p.remainingKg, 1)}
                            </td>
                            <td className="py-2 pl-2.5 pr-4 text-right font-mono tabular-nums text-[11px] font-semibold text-zinc-700 dark:text-zinc-300 whitespace-nowrap">
                              {p.pctDone.toFixed(1)}%
                            </td>
                          </tr>
                        ))}
                    </React.Fragment>
                  );
                })}
              </tbody>
              {korScrubBatches.length > 0 && (
                <tfoot>
                  <tr className="border-t border-zinc-200 bg-zinc-50 font-semibold text-zinc-900 dark:border-zinc-800 dark:bg-zinc-900/80 dark:text-zinc-100">
                    <td colSpan={2} className="py-2.5 pl-4 pr-2 text-xs uppercase">
                      {t('carbon.totalRowLabel')} ({korScrubBatches.length} {t('carbon.totalBatches')})
                    </td>
                    <td className="px-2.5 py-2.5 text-right font-mono tabular-nums text-xs">
                      {formatNumber(korScrubTotals.orders)}
                    </td>
                    <td className="px-2.5 py-2.5 text-right font-mono tabular-nums text-xs">
                      {formatNumber(korScrubTotals.wgtWorksheet, 1)}
                    </td>
                    <td className="px-2.5 py-2.5 text-right font-mono tabular-nums text-xs text-emerald-700 dark:text-emerald-400">
                      {formatNumber(korScrubTotals.wgtInboundWHSW, 1)}
                    </td>
                    <td className="px-2.5 py-2.5 text-right font-mono tabular-nums text-xs">
                      {formatNumber(korScrubTotals.remainingKg, 1)}
                    </td>
                    <td className="py-2.5 pl-2.5 pr-4 text-right font-mono tabular-nums text-xs">
                      {korScrubTotals.pctDone.toFixed(1)}%
                    </td>
                  </tr>
                </tfoot>
              )}
            </table>
          </div>
        </div>
          )
        }
        t={t}
      />

      {/* Row 5B Detail Table — Opens IMMEDIATELY below the GSM Chart & Mini-Cards */}
      {activeCard === 'gsm' ? (
        <div className="rounded-xl border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-[#141416] overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-200 px-4 py-3 dark:border-zinc-800">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                {t('carbon.tableTitleGsm')}
              </span>
              <select
                value={gsmBucketFilter}
                onChange={(e) => setGsmBucketFilter(e.target.value)}
                className="h-8 rounded-lg border border-zinc-200 bg-zinc-50 px-2.5 font-mono text-xs font-medium text-zinc-700 hover:bg-zinc-100 focus:outline-none dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300 cursor-pointer"
              >
                <option value="ALL">{t('carbon.allGsmGroups')}</option>
                {GSM_BUCKETS.map((b) => (
                  <option key={b.key} value={b.key}>
                    GSM {b.label}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={handleExportGsmCsv}
                className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-2.5 text-xs font-medium text-zinc-600 hover:bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300 cursor-pointer"
              >
                <Download className="h-3.5 w-3.5" />
                <span>CSV</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveCard(null)}
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-zinc-200 bg-white text-zinc-500 hover:bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-400 cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          <div className="overflow-x-auto max-h-[460px]">
            <table className="w-full text-left text-[13px]">
              <thead className="sticky top-0 bg-white dark:bg-[#141416]">
                <tr className="border-b border-zinc-200 text-xs font-medium text-zinc-500 dark:border-zinc-800 dark:text-zinc-400">
                  <th className="py-2.5 pl-4 pr-2 font-medium">
                    {gsmTableData.mode === 'groups' ? t('carbon.gsmGroupCol') : t('buyerName')}
                  </th>
                  <th className="px-2.5 py-2.5 text-right font-medium whitespace-nowrap"># {t('orders')}</th>
                  <th className="px-2.5 py-2.5 text-right font-medium whitespace-nowrap">Worksheet (kg)</th>
                  <th className="px-2.5 py-2.5 text-right font-medium whitespace-nowrap">% {t('carbon.shareOfFactoryOrder')}</th>
                  <th className="px-2.5 py-2.5 text-right font-medium whitespace-nowrap">{t('carbon.deliveredSewingLabel')} (kg)</th>
                  <th className="px-2.5 py-2.5 text-right font-medium whitespace-nowrap">{t('carbon.remainingBalance')} (kg)</th>
                  <th className="py-2.5 pl-2.5 pr-4 text-right font-medium whitespace-nowrap">{t('pctDone')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800/70">
                {gsmTableData.rows.map((g) => {
                  const isBuyerMode = gsmTableData.mode === 'buyers';
                  const rowKey = `gsm:${gsmBucketFilter}:${g.id}`;
                  const isOpen = isBuyerMode && Boolean(expandedRows[rowKey]);
                  return (
                    <React.Fragment key={g.id}>
                      <tr
                        onClick={() =>
                          gsmTableData.mode === 'groups'
                            ? setGsmBucketFilter(g.id)
                            : toggleExpandRow(rowKey)
                        }
                        className={`cursor-pointer transition-colors ${
                          isOpen
                            ? 'bg-zinc-50 dark:bg-zinc-900/70'
                            : 'hover:bg-zinc-50/80 dark:hover:bg-zinc-900/50'
                        }`}
                      >
                        <td className="py-2.5 pl-4 pr-2 font-medium text-zinc-900 dark:text-zinc-100">
                          {gsmTableData.mode === 'groups' ? (
                            <span className="inline-flex rounded-md border border-zinc-200 bg-zinc-50 px-2 py-0.5 font-mono text-xs font-bold text-zinc-800 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200">
                              GSM {g.label}
                            </span>
                          ) : (
                            <div className="flex items-center gap-2 max-w-[280px]">
                              <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded border border-zinc-200 bg-white text-zinc-500 dark:border-zinc-700 dark:bg-zinc-900">
                                {isOpen ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
                              </span>
                              <div className="min-w-0">
                                <div className="truncate font-semibold" title={g.label}>{g.label}</div>
                                <div className="text-[10px] font-mono text-zinc-400">
                                  {(g.products || []).length} {t('productName')}
                                </div>
                              </div>
                            </div>
                          )}
                        </td>
                        <td className="px-2.5 py-2.5 text-right font-mono tabular-nums text-xs text-zinc-600 dark:text-zinc-400">
                          {formatNumber(g.orderCount)}
                        </td>
                        <td className="px-2.5 py-2.5 text-right font-mono tabular-nums text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                          {formatNumber(g.wgtWorksheet, 1)}
                        </td>
                        <td className="px-2.5 py-2.5 text-right font-mono tabular-nums text-xs text-zinc-600 dark:text-zinc-400">
                          {g.sharePct.toFixed(1)}%
                        </td>
                        <td className="px-2.5 py-2.5 text-right font-mono tabular-nums text-xs font-medium text-emerald-700 dark:text-emerald-400">
                          {formatNumber(g.wgtInboundWHSW, 1)}
                        </td>
                        <td className="px-2.5 py-2.5 text-right font-mono tabular-nums text-xs text-zinc-600 dark:text-zinc-400">
                          {formatNumber(g.remainingKg, 1)}
                        </td>
                        <td className="py-2.5 pl-2.5 pr-4 text-right whitespace-nowrap">
                          <div className="flex items-center justify-end gap-2">
                            <div className="h-2 w-20 overflow-hidden rounded-full bg-zinc-200 dark:bg-zinc-800">
                              <div
                                className="h-full rounded-full bg-emerald-600 dark:bg-emerald-400"
                                style={{ width: `${Math.min(100, Math.max(0, g.pctDone))}%` }}
                              />
                            </div>
                            <span className="w-12 text-right font-mono tabular-nums text-xs font-semibold text-zinc-800 dark:text-zinc-200">
                              {g.pctDone.toFixed(1)}%
                            </span>
                          </div>
                        </td>
                      </tr>

                      {isOpen &&
                        (g.products || []).map((p) => (
                          <tr
                            key={`${rowKey}-${p.id}`}
                            className="bg-zinc-50/70 dark:bg-zinc-900/40 text-xs"
                          >
                            <td className="py-2 pl-11 pr-2 max-w-[300px]">
                              <ProductDetailCell item={p} showGsm />
                            </td>
                            <td className="px-2.5 py-2 text-right font-mono tabular-nums text-[11px] text-zinc-500">
                              {formatNumber(p.orderCount)}
                            </td>
                            <td className="px-2.5 py-2 text-right font-mono tabular-nums text-[11px] font-medium text-zinc-800 dark:text-zinc-200">
                              {formatNumber(p.wgtWorksheet, 1)}
                            </td>
                            <td className="px-2.5 py-2 text-right font-mono tabular-nums text-[11px] text-zinc-500">
                              {(stats.totalWorksheet > 0 ? (p.wgtWorksheet / stats.totalWorksheet) * 100 : 0).toFixed(1)}%
                            </td>
                            <td className="px-2.5 py-2 text-right font-mono tabular-nums text-[11px] font-medium text-emerald-700 dark:text-emerald-400">
                              {formatNumber(p.wgtInboundWHSW, 1)}
                            </td>
                            <td className="px-2.5 py-2 text-right font-mono tabular-nums text-[11px] text-zinc-500">
                              {formatNumber(p.remainingKg, 1)}
                            </td>
                            <td className="py-2 pl-2.5 pr-4 text-right font-mono tabular-nums text-[11px] font-semibold text-zinc-700 dark:text-zinc-300 whitespace-nowrap">
                              {p.pctDone.toFixed(1)}%
                            </td>
                          </tr>
                        ))}
                    </React.Fragment>
                  );
                })}
              </tbody>
              {gsmTableData.totals && (
                <tfoot>
                  <tr className="border-t border-zinc-200 bg-zinc-50 font-semibold text-zinc-900 dark:border-zinc-800 dark:bg-zinc-900/80 dark:text-zinc-100">
                    <td className="py-2.5 pl-4 pr-2 text-xs uppercase">
                      {t('carbon.totalRowLabel')}
                    </td>
                    <td className="px-2.5 py-2.5 text-right font-mono tabular-nums text-xs">
                      {formatNumber(gsmTableData.totals.orderCount)}
                    </td>
                    <td className="px-2.5 py-2.5 text-right font-mono tabular-nums text-xs">
                      {formatNumber(gsmTableData.totals.wgtWorksheet, 1)}
                    </td>
                    <td className="px-2.5 py-2.5 text-right font-mono tabular-nums text-xs">
                      {gsmBucketFilter === 'ALL'
                        ? '100.0%'
                        : `${(stats.totalWorksheet > 0 ? (gsmTableData.totals.wgtWorksheet / stats.totalWorksheet) * 100 : 0).toFixed(1)}%`}
                    </td>
                    <td className="px-2.5 py-2.5 text-right font-mono tabular-nums text-xs text-emerald-700 dark:text-emerald-400">
                      {formatNumber(gsmTableData.totals.wgtInboundWHSW, 1)}
                    </td>
                    <td className="px-2.5 py-2.5 text-right font-mono tabular-nums text-xs">
                      {formatNumber(gsmTableData.totals.remainingKg, 1)}
                    </td>
                    <td className="py-2.5 pl-2.5 pr-4 text-right font-mono tabular-nums text-xs">
                      {gsmTableData.totals.pctDone.toFixed(1)}%
                    </td>
                  </tr>
                </tfoot>
              )}
            </table>
          </div>
        </div>
      ) : !activeCard ? (
        <div className="flex items-center justify-center rounded-xl border border-dashed border-zinc-200 bg-zinc-50/60 px-6 py-8 text-center dark:border-zinc-800 dark:bg-zinc-900/30">
          <p className="text-xs text-zinc-500 dark:text-zinc-400">
            {t('carbon.emptyDetailPrompt')}
          </p>
        </div>
      ) : null}
    </div>
  );
}

function SummaryCard({
  active,
  onClick,
  icon: Icon,
  label,
  columnTag,
  value,
  sub,
  actionLabel,
  accent,
  progressPct,
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`group flex flex-col justify-between rounded-xl border p-5 text-left transition cursor-pointer ${
        active
          ? 'border-zinc-400 bg-zinc-50/90 shadow-xs dark:border-zinc-500 dark:bg-zinc-900/90'
          : 'border-zinc-200 bg-white hover:border-zinc-400 dark:border-zinc-800 dark:bg-[#18181b] dark:hover:border-zinc-600'
      }`}
    >
      <div>
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400">{label}</span>
          <Icon className="h-4 w-4 text-zinc-400 dark:text-zinc-500" strokeWidth={1.75} />
        </div>

        <div className="mt-3 flex items-baseline gap-2">
          <span
            className={`font-mono text-2xl font-semibold tracking-tight tabular-nums sm:text-[28px] ${
              accent === 'green'
                ? 'text-emerald-700 dark:text-emerald-400'
                : 'text-zinc-950 dark:text-zinc-50'
            }`}
          >
            {value}
          </span>
        </div>

        {typeof progressPct === 'number' && (
          <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-zinc-200 dark:bg-zinc-800">
            <div
              className="h-full rounded-full bg-emerald-600 dark:bg-emerald-400 transition-all duration-500"
              style={{ width: `${Math.min(100, Math.max(0, progressPct))}%` }}
            />
          </div>
        )}

        <p className="mt-2 text-xs text-zinc-500 dark:text-zinc-400">{sub}</p>
      </div>

      <div className="mt-4 flex items-center justify-between gap-2 border-t border-zinc-100 pt-3 text-[11px] dark:border-zinc-800">
        <span className="truncate rounded border border-zinc-200/80 bg-zinc-50 px-1.5 py-0.5 font-mono text-[10px] text-zinc-500 dark:border-zinc-700/80 dark:bg-zinc-900 dark:text-zinc-400">
          {columnTag}
        </span>
        <span className="inline-flex shrink-0 items-center gap-1 font-medium text-zinc-700 group-hover:text-zinc-950 dark:text-zinc-300 dark:group-hover:text-white">
          {actionLabel}
          {active ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
        </span>
      </div>
    </button>
  );
}

function CarbonStatusBadge({ status, t }) {
  if (status === 'COMPLETED') {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-600/20 bg-emerald-500/10 px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-emerald-700 dark:border-emerald-500/25 dark:bg-emerald-500/15 dark:text-emerald-400">
        <CheckCircle2 className="h-3 w-3" />
        {t('carbon.statusCompleted')}
      </span>
    );
  }
  if (status === 'IN_PROGRESS') {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full border border-yellow-600/25 bg-yellow-500/15 px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-yellow-800 dark:border-yellow-500/25 dark:bg-yellow-500/15 dark:text-yellow-400">
        <Clock className="h-3 w-3" />
        {t('carbon.statusInProgress')}
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-zinc-500/20 bg-zinc-500/10 px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-zinc-600 dark:border-zinc-600/40 dark:bg-zinc-800 dark:text-zinc-400">
      <CircleDashed className="h-3 w-3" />
      {t('carbon.statusNotStarted')}
    </span>
  );
}

function ProductDetailCell({ item, showType = false, showGsm = false }) {
  return (
    <div className="flex flex-col min-w-0">
      <div className="flex flex-wrap items-center gap-1.5">
        {item.productCode && (
          <span className="rounded border border-zinc-200 bg-white px-1.5 py-0 font-mono text-[10px] font-semibold text-zinc-900 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100">
            {item.productCode}
          </span>
        )}
        {item.poCount > 0 && (
          <span className="font-mono text-[10px] text-zinc-400">
            {item.poCount} PO
          </span>
        )}
        {showType && item.productType && (
          <span
            className={`rounded px-1 py-0 font-mono text-[9px] font-semibold ${
              item.productType === 'PD'
                ? 'bg-teal-500/10 text-teal-700 dark:text-teal-400'
                : item.productType === 'YD'
                ? 'bg-violet-500/10 text-violet-700 dark:text-violet-400'
                : 'bg-zinc-200/80 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-400'
            }`}
          >
            {item.productType}
          </span>
        )}
        {showGsm && item.gsm && (
          <span className="rounded bg-zinc-200/80 px-1 py-0 font-mono text-[9px] font-semibold text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300">
            {item.gsm} GSM
          </span>
        )}
      </div>
      <span
        className="mt-0.5 truncate text-[11px] text-zinc-700 dark:text-zinc-300"
        title={item.productName}
      >
        {item.productName}
      </span>
    </div>
  );
}
