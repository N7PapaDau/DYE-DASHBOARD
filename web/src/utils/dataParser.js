// ERP Data Parser, Anomaly Detector & Analytics Engine

export function toNumber(val) {
  if (val === null || val === undefined || val === '') return 0;
  if (typeof val === 'number') return Number.isFinite(val) ? val : 0;
  const cleaned = String(val).replace(/,/g, '').trim();
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : 0;
}

export function parseErpDate(raw) {
  if (!raw) return { raw: '', ymd: null, dateObj: null, invalid: false };
  const s = String(raw).trim();
  if (!s) return { raw: '', ymd: null, dateObj: null, invalid: false };

  let y, m, d;
  const m8 = s.match(/^(\d{4})(\d{2})(\d{2})$/);
  const mDash = s.match(/^(\d{4})-(\d{2})-(\d{2})/);

  if (m8) {
    y = Number(m8[1]);
    m = Number(m8[2]);
    d = Number(m8[3]);
  } else if (mDash) {
    y = Number(mDash[1]);
    m = Number(mDash[2]);
    d = Number(mDash[3]);
  } else {
    return { raw: s, ymd: null, dateObj: null, invalid: true };
  }

  // Flag obvious typos like year 2505
  if (y < 2018 || y > 2035 || m < 1 || m > 12 || d < 1 || d > 31) {
    return { raw: s, ymd: null, dateObj: null, invalid: true };
  }

  const dateObj = new Date(y, m - 1, d);
  const ymd = `${String(y).padStart(4, '0')}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
  const quarter = `Q${Math.ceil(m / 3)}`;
  return {
    raw: s,
    ymd,
    year: String(y),
    month: `${y}-${String(m).padStart(2, '0')}`,
    quarter: `${y}-${quarter}`,
    day: ymd,
    dateObj,
    invalid: false,
  };
}

export function normalizeProductType(raw) {
  const val = String(raw || '').trim();
  if (!val) return 'Other';
  const upper = val.toUpperCase();
  if (upper === 'PD') return 'PD';
  if (upper === 'YD') return 'YD';
  if (upper === 'SHOWER') return 'Shower';
  return val;
}

// Extract trailing white/ivory shade from ERP ProductName (strips trailing codes like "(WH-0000-02-FC)")
export function classifyWhiteColor(productName) {
  const raw = String(productName || '').trim().toUpperCase();
  if (!raw) return 'OTHER';
  const clean = raw.replace(/(\s*[\(\[][^\)\]]*[\)\]])+\s*$/, '').trim();
  if (/(?:^|[\s\-/])(MC\.?\s*WHITE|MC\.?\s*WHT|M\.WHITE)$/.test(clean)) {
    return 'MC.WHITE';
  }
  if (
    /(?:^|[\s\-/])((?:OFF|SNOW|PURE|OPT|OPTICAL|MILK|NATURAL|SUPER|BRIGHT)?[\s\-.]*WHITE|WHT)$/.test(
      clean
    )
  ) {
    return 'WHITE';
  }
  if (
    /(?:^|[\s\-/])((?:L|LIGHT|D|DARK|OFF|CREAM|NATURAL|WARM)?[\s\-.]*IVORY|IVR)$/.test(
      clean
    )
  ) {
    return 'IVORY';
  }
  return 'OTHER';
}

export const GSM_BUCKETS = [
  { key: '<=200', label: '≤ 200' },
  { key: '201-300', label: '201–300' },
  { key: '301-400', label: '301–400' },
  { key: '401-500', label: '401–500' },
  { key: '501-600', label: '501–600' },
  { key: '>600', label: '> 600' },
];

export function classifyGsmBucket(gsmVal) {
  const g = toNumber(gsmVal);
  if (g <= 200) return '<=200';
  if (g <= 300) return '201-300';
  if (g <= 400) return '301-400';
  if (g <= 500) return '401-500';
  if (g <= 600) return '501-600';
  return '>600';
}

// Classify Kor (SONGWOL INTERNATIONAL CO., LTD. excluding SCRUB) vs Body Scrub (SONGWOL INTERNATIONAL CO., LTD. (SCRUB))
export function classifyKorScrub(customerName) {
  const norm = String(customerName || '').trim().replace(/\s+/g, ' ').toUpperCase();
  if (!norm) return 'OTHER';
  if (
    (norm.includes('SONGWOL INTERNATIONAL') && norm.includes('SCRUB')) ||
    norm.includes('(DEMO SCRUB)')
  ) {
    return 'SCRUB';
  }
  if (norm === 'SONGWOL INTERNATIONAL CO., LTD.' || norm.includes('(DEMO KOR)')) {
    return 'KOR';
  }
  return 'OTHER';
}

// RFC4180 CSV parser (handles quoted commas & embedded newlines in ERP Remark column)
export function parseCsvText(csvText) {
  const text = csvText.replace(/^\uFEFF/, '');
  const rows = [];
  let row = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    const next = text[i + 1];
    if (inQuotes) {
      if (ch === '"' && next === '"') {
        field += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        field += ch;
      }
    } else {
      if (ch === '"') {
        inQuotes = true;
      } else if (ch === ',') {
        row.push(field);
        field = '';
      } else if (ch === '\r' && next === '\n') {
        row.push(field);
        rows.push(row);
        row = [];
        field = '';
        i++;
      } else if (ch === '\n' || ch === '\r') {
        row.push(field);
        rows.push(row);
        row = [];
        field = '';
      } else {
        field += ch;
      }
    }
  }
  if (field.length > 0 || row.length > 0) {
    row.push(field);
    rows.push(row);
  }
  if (rows.length < 2) return [];
  const headers = rows[0].map((h) => h.trim());
  return rows
    .slice(1)
    .filter((r) => r.some((cell) => String(cell || '').trim() !== ''))
    .map((r) => {
      const obj = {};
      headers.forEach((h, idx) => {
        obj[h] = r[idx] ?? '';
      });
      return obj;
    });
}

export function normalizeErpRows(rawRows, alertDays = 9, referenceDate = new Date()) {
  const refMidnight = new Date(
    referenceDate.getFullYear(),
    referenceDate.getMonth(),
    referenceDate.getDate()
  );

  return (rawRows || []).map((r, idx) => {
    const wgtWorksheet = toNumber(r.WgtWorksheet);
    const rollWorksheet = toNumber(r.RollWorksheet);
    const pcsWorksheet = toNumber(r.PcsWorksheet);
    const mtsWorksheet = toNumber(r.MtsWorksheet);

    const wgtInbound = toNumber(r.WgtInbound);
    const rollInbound = toNumber(r.RollInbound);

    const wgtArrange = toNumber(r.WgtArrange);
    const rollArrange = toNumber(r.RollArrange);
    const pcsArrange = toNumber(r.PcsArrange);

    const wgtProduct = toNumber(r.WgtProduct);
    const rollProduct = toNumber(r.RollProduct);
    const pcsProduct = toNumber(r.PcsProduct);

    const wgtMangle = toNumber(r.WgtMangle);
    const rollMangle = toNumber(r.RollMangle);

    const wgtFinishCard = toNumber(r.WgtFinishCard);
    const rollFinishCard = toNumber(r.RollFinishCard);
    const pcsFinishCard = toNumber(r.PcsFinishCard);

    const wgtInboundWHSW = toNumber(r.WgtInboundWHSW);
    const rollInboundWHSW = toNumber(r.RollInboundWHSW);
    const pcsInboundWHSW = toNumber(r.PcsInboundWHSW);

    const keyStt = String(r.Key_STT ?? '').trim();
    const isClosed = keyStt === '2';
    const pctDone = wgtWorksheet > 0 ? (wgtInboundWHSW / wgtWorksheet) * 100 : 0;
    const isDone = isClosed || (wgtWorksheet > 0 && wgtInboundWHSW >= wgtWorksheet * 0.99);
    const remainingKg = Math.max(0, wgtWorksheet - wgtInboundWHSW);

    const dateRequest = parseErpDate(r.DateRequestDyeing);
    const dateWeavingStart = parseErpDate(r.DateWeavingStart);
    const dateWeavingEnd = parseErpDate(r.DateWeavingEnd);
    const dateDyeingStart = parseErpDate(r.DateDyeingStart);
    const dateDyeingEndPlan = parseErpDate(r.DateDyeingEndPlan);
    const dateDyeingEnd = parseErpDate(r.DateDyeingEnd);
    const orderShippingDate = parseErpDate(r.OrderShippingDate);

    let daysToShip = null;
    let dyeDeadlineYmd = null;
    if (orderShippingDate.dateObj) {
      daysToShip = Math.round((orderShippingDate.dateObj.getTime() - refMidnight.getTime()) / 86400000);
      const dl = new Date(orderShippingDate.dateObj);
      dl.setDate(dl.getDate() - alertDays);
      dyeDeadlineYmd = `${dl.getFullYear()}-${String(dl.getMonth() + 1).padStart(2, '0')}-${String(
        dl.getDate()
      ).padStart(2, '0')}`;
    }

    let alertLevel = 'safe';
    if (isDone) {
      alertLevel = 'done';
    } else if (orderShippingDate.invalid || daysToShip === null) {
      alertLevel = 'anomaly';
    } else if (daysToShip < 0) {
      alertLevel = 'overdue';
    } else if (daysToShip <= alertDays) {
      alertLevel = 'urgent';
    }

    const hasInvalidDate =
      orderShippingDate.invalid ||
      dateDyeingStart.invalid ||
      dateDyeingEnd.invalid ||
      dateRequest.invalid;

    const hasMangleAnomaly = wgtProduct > 0 && wgtMangle > wgtProduct * 1.5;
    const hasMissingWeavingEnd = !String(r.DateWeavingEnd || '').trim();

    return {
      id: `${r.DyeingWorksheetNo || r.KEY_DyeingWorksheetNo || 'ROW'}-${idx}`,
      worksheetNo: String(r.DyeingWorksheetNo || r.KEY_DyeingWorksheetNo || '').trim(),
      poCode: String(r.POCODE || '').trim(),
      orderSheetNo: String(r.Key_OrderSheetNo || '').trim(),
      customer: String(r.CustomerDyeingName || 'Unknown').trim().replace(/\s+/g, ' '),
      productCode: String(r.ProductCode || '').trim(),
      productName: String(r.ProductName || '').trim(),
      pileYarn: String(r.PileYarn || 'N/A').trim(),
      productType: normalizeProductType(r.ProductType),
      whiteColorGroup: classifyWhiteColor(r.ProductName),
      korScrubGroup: classifyKorScrub(r.CustomerDyeingName),
      gsmBucket: classifyGsmBucket(r.GSM),
      width: toNumber(r.Width),
      length: toNumber(r.Length),
      gsm: toNumber(r.GSM),
      anti: String(r.Anti || '0').trim() === '1',
      morexella: String(r.Morexella || '0').trim() === '1',
      highAbsorption: String(r.HighAbsorption || '0').trim() === '1',
      dty: String(r.Dty || '').trim() === '1',
      checkLoop: String(r.CheckLoop || '0').trim() === '1',
      checkAutoSewing: String(r.CheckAutoSewing || '0').trim() === '1',
      check2Label: String(r.Check2Label || '0').trim() === '1',
      dyeDeadlineYmd,
      remark: String(r.Remark || '').trim(),
      keyStt,
      isClosed,
      isDone,
      pctDone,
      remainingKg,
      wgtWorksheet,
      rollWorksheet,
      pcsWorksheet,
      mtsWorksheet,
      wgtInbound,
      rollInbound,
      wgtArrange,
      rollArrange,
      pcsArrange,
      wgtProduct,
      rollProduct,
      pcsProduct,
      wgtMangle,
      rollMangle,
      wgtFinishCard,
      rollFinishCard,
      pcsFinishCard,
      wgtInboundWHSW,
      rollInboundWHSW,
      pcsInboundWHSW,
      dateRequest,
      dateWeavingStart,
      dateWeavingEnd,
      dateDyeingStart,
      dateDyeingEndPlan,
      dateDyeingEnd,
      orderShippingDate,
      daysToShip,
      alertLevel,
      hasInvalidDate,
      hasMangleAnomaly,
      hasMissingWeavingEnd,
    };
  });
}

export function computeOrderPlanSummary(rows) {
  const s = {
    orderCount: rows.length,
    closedCount: 0,
    openCount: 0,
    wgtWorksheet: 0,
    rollWorksheet: 0,
    pcsWorksheet: 0,
    wgtInbound: 0,
    rollInbound: 0,
    wgtArrange: 0,
    rollArrange: 0,
    wgtProduct: 0,
    rollProduct: 0,
    pcsProduct: 0,
    wgtMangle: 0,
    rollMangle: 0,
    wgtFinishCard: 0,
    rollFinishCard: 0,
    wgtInboundWHSW: 0,
    rollInboundWHSW: 0,
    pcsInboundWHSW: 0,
    remainingKg: 0,
    overdueCount: 0,
    urgentCount: 0,
    alertRemainingKg: 0,
  };

  for (const r of rows) {
    if (r.isDone) s.closedCount++;
    else s.openCount++;

    s.wgtWorksheet += r.wgtWorksheet;
    s.rollWorksheet += r.rollWorksheet;
    s.pcsWorksheet += r.pcsWorksheet;
    s.wgtInbound += r.wgtInbound;
    s.rollInbound += r.rollInbound;
    s.wgtArrange += r.wgtArrange;
    s.rollArrange += r.rollArrange;
    s.wgtProduct += r.wgtProduct;
    s.rollProduct += r.rollProduct;
    s.pcsProduct += r.pcsProduct;
    s.wgtMangle += r.wgtMangle;
    s.rollMangle += r.rollMangle;
    s.wgtFinishCard += r.wgtFinishCard;
    s.rollFinishCard += r.rollFinishCard;
    s.wgtInboundWHSW += r.wgtInboundWHSW;
    s.rollInboundWHSW += r.rollInboundWHSW;
    s.pcsInboundWHSW += r.pcsInboundWHSW;
    s.remainingKg += r.remainingKg;

    if (r.alertLevel === 'overdue') {
      s.overdueCount++;
      s.alertRemainingKg += r.remainingKg;
    } else if (r.alertLevel === 'urgent') {
      s.urgentCount++;
      s.alertRemainingKg += r.remainingKg;
    }
  }

  s.pctInboundDone = s.wgtWorksheet > 0 ? (s.wgtInboundWHSW / s.wgtWorksheet) * 100 : 0;
  s.pctDyed = s.wgtWorksheet > 0 ? (s.wgtProduct / s.wgtWorksheet) * 100 : 0;
  s.pctFinishCard = s.wgtWorksheet > 0 ? (s.wgtFinishCard / s.wgtWorksheet) * 100 : 0;
  s.alertCount = s.overdueCount + s.urgentCount;
  return s;
}

export function computeBuyerYarnBreakdown(rows) {
  const buyerMap = new Map();
  const yarnMap = new Map();
  const flatMap = new Map();

  for (const r of rows) {
    // 1. Buyer aggregate
    if (!buyerMap.has(r.customer)) {
      buyerMap.set(r.customer, {
        customer: r.customer,
        orders: 0,
        wgtWorksheet: 0,
        wgtProduct: 0,
        wgtFinishCard: 0,
        wgtInboundWHSW: 0,
        wgtInbound: 0,
        pdKg: 0,
        ydKg: 0,
        showerKg: 0,
        otherKg: 0,
        subMap: new Map(),
      });
    }
    const b = buyerMap.get(r.customer);
    b.orders++;
    b.wgtWorksheet += r.wgtWorksheet;
    b.wgtProduct += r.wgtProduct;
    b.wgtFinishCard += r.wgtFinishCard;
    b.wgtInboundWHSW += r.wgtInboundWHSW;
    b.wgtInbound += r.wgtInbound;
    if (r.productType === 'PD') b.pdKg += r.wgtWorksheet;
    else if (r.productType === 'YD') b.ydKg += r.wgtWorksheet;
    else if (r.productType === 'Shower') b.showerKg += r.wgtWorksheet;
    else b.otherKg += r.wgtWorksheet;

    const subKey = `${r.productType}|||${r.pileYarn}`;
    if (!b.subMap.has(subKey)) {
      b.subMap.set(subKey, {
        customer: r.customer,
        productType: r.productType,
        pileYarn: r.pileYarn,
        orders: 0,
        wgtWorksheet: 0,
        wgtProduct: 0,
        wgtFinishCard: 0,
        wgtInboundWHSW: 0,
        wgtInbound: 0,
      });
    }
    const sub = b.subMap.get(subKey);
    sub.orders++;
    sub.wgtWorksheet += r.wgtWorksheet;
    sub.wgtProduct += r.wgtProduct;
    sub.wgtFinishCard += r.wgtFinishCard;
    sub.wgtInboundWHSW += r.wgtInboundWHSW;
    sub.wgtInbound += r.wgtInbound;

    // 2. Yarn aggregate
    if (!yarnMap.has(r.pileYarn)) {
      yarnMap.set(r.pileYarn, {
        pileYarn: r.pileYarn,
        orders: 0,
        wgtWorksheet: 0,
        wgtProduct: 0,
        wgtInboundWHSW: 0,
        pdKg: 0,
        ydKg: 0,
      });
    }
    const y = yarnMap.get(r.pileYarn);
    y.orders++;
    y.wgtWorksheet += r.wgtWorksheet;
    y.wgtProduct += r.wgtProduct;
    y.wgtInboundWHSW += r.wgtInboundWHSW;
    if (r.productType === 'PD') y.pdKg += r.wgtWorksheet;
    else if (r.productType === 'YD') y.ydKg += r.wgtWorksheet;

    // 3. Flat aggregate
    const flatKey = `${r.customer}|||${r.productType}|||${r.pileYarn}`;
    if (!flatMap.has(flatKey)) {
      flatMap.set(flatKey, {
        customer: r.customer,
        productType: r.productType,
        pileYarn: r.pileYarn,
        orders: 0,
        wgtWorksheet: 0,
        wgtProduct: 0,
        wgtFinishCard: 0,
        wgtInboundWHSW: 0,
        wgtInbound: 0,
      });
    }
    const f = flatMap.get(flatKey);
    f.orders++;
    f.wgtWorksheet += r.wgtWorksheet;
    f.wgtProduct += r.wgtProduct;
    f.wgtFinishCard += r.wgtFinishCard;
    f.wgtInboundWHSW += r.wgtInboundWHSW;
    f.wgtInbound += r.wgtInbound;
  }

  const buyers = Array.from(buyerMap.values())
    .map((b) => {
      const children = Array.from(b.subMap.values())
        .map((c) => ({
          ...c,
          pctDone: c.wgtWorksheet > 0 ? (c.wgtInboundWHSW / c.wgtWorksheet) * 100 : 0,
        }))
        .sort((a, z) => z.wgtWorksheet - a.wgtWorksheet);
      return {
        ...b,
        pctDone: b.wgtWorksheet > 0 ? (b.wgtInboundWHSW / b.wgtWorksheet) * 100 : 0,
        children,
      };
    })
    .sort((a, z) => z.wgtWorksheet - a.wgtWorksheet);

  const yarns = Array.from(yarnMap.values())
    .map((y) => ({
      ...y,
      pctDone: y.wgtWorksheet > 0 ? (y.wgtInboundWHSW / y.wgtWorksheet) * 100 : 0,
    }))
    .sort((a, z) => z.wgtWorksheet - a.wgtWorksheet);

  const flatRows = Array.from(flatMap.values())
    .map((f) => ({
      ...f,
      pctDone: f.wgtWorksheet > 0 ? (f.wgtInboundWHSW / f.wgtWorksheet) * 100 : 0,
    }))
    .sort((a, z) => z.wgtWorksheet - a.wgtWorksheet);

  return { buyers, yarns, flatRows };
}

export function computeDelayAlerts(rows) {
  const alertRows = rows
    .filter((r) => r.alertLevel === 'overdue' || r.alertLevel === 'urgent')
    .sort((a, b) => (a.daysToShip ?? 9999) - (b.daysToShip ?? 9999));

  const custMap = new Map();
  let overdueCount = 0;
  let urgentCount = 0;
  let overdueKg = 0;
  let urgentKg = 0;

  for (const r of alertRows) {
    if (r.alertLevel === 'overdue') {
      overdueCount++;
      overdueKg += r.remainingKg;
    } else {
      urgentCount++;
      urgentKg += r.remainingKg;
    }
    if (!custMap.has(r.customer)) {
      custMap.set(r.customer, {
        customer: r.customer,
        overdueCount: 0,
        urgentCount: 0,
        totalAlerts: 0,
        orderKg: 0,
        inboundDoneKg: 0,
        remainingKg: 0,
        earliestShip: r.orderShippingDate.ymd,
        minDaysToShip: r.daysToShip,
      });
    }
    const c = custMap.get(r.customer);
    c.totalAlerts++;
    if (r.alertLevel === 'overdue') c.overdueCount++;
    else c.urgentCount++;
    c.orderKg += r.wgtWorksheet;
    c.inboundDoneKg += r.wgtInboundWHSW;
    c.remainingKg += r.remainingKg;
    if (r.daysToShip !== null && (c.minDaysToShip === null || r.daysToShip < c.minDaysToShip)) {
      c.minDaysToShip = r.daysToShip;
      c.earliestShip = r.orderShippingDate.ymd;
    }
  }

  const byCustomer = Array.from(custMap.values()).sort((a, b) => {
    if (b.overdueCount !== a.overdueCount) return b.overdueCount - a.overdueCount;
    return b.remainingKg - a.remainingKg;
  });

  return {
    overdueCount,
    urgentCount,
    totalAlerts: overdueCount + urgentCount,
    overdueKg,
    urgentKg,
    totalAtRiskKg: overdueKg + urgentKg,
    byCustomer,
    alertRows,
  };
}

export function computeCustomerStageComparison(rows) {
  const map = new Map();
  for (const r of rows) {
    if (!map.has(r.customer)) {
      map.set(r.customer, {
        customer: r.customer,
        orders: 0,
        wgtWorksheet: 0,
        wgtProduct: 0,
        wgtFinishCard: 0,
        wgtInboundWHSW: 0,
        wgtInbound: 0,
        alertCount: 0,
      });
    }
    const c = map.get(r.customer);
    c.orders++;
    c.wgtWorksheet += r.wgtWorksheet;
    c.wgtProduct += r.wgtProduct;
    c.wgtFinishCard += r.wgtFinishCard;
    c.wgtInboundWHSW += r.wgtInboundWHSW;
    c.wgtInbound += r.wgtInbound;
    if (r.alertLevel === 'overdue' || r.alertLevel === 'urgent') c.alertCount++;
  }

  return Array.from(map.values()).map((c) => ({
    ...c,
    dyedDiff: c.wgtProduct - c.wgtWorksheet,
    dyedPct: c.wgtWorksheet > 0 ? (c.wgtProduct / c.wgtWorksheet) * 100 : 0,
    finishToInboundGap: c.wgtFinishCard - c.wgtInboundWHSW,
    finishToInboundPct: c.wgtFinishCard > 0 ? (c.wgtInboundWHSW / c.wgtFinishCard) * 100 : 0,
    overallPct: c.wgtWorksheet > 0 ? (c.wgtInboundWHSW / c.wgtWorksheet) * 100 : 0,
  }));
}

export function computeTimeSeries(rows, granularity = 'month', dateField = 'orderShippingDate') {
  const bucketMap = new Map();

  for (const r of rows) {
    const parsed = r[dateField];
    if (!parsed || !parsed.ymd || parsed.invalid) continue;
    const key = parsed[granularity];
    if (!key) continue;

    if (!bucketMap.has(key)) {
      bucketMap.set(key, {
        period: key,
        orders: 0,
        wgtWorksheet: 0,
        wgtProduct: 0,
        wgtFinishCard: 0,
        wgtInboundWHSW: 0,
        wgtInbound: 0,
        pdKg: 0,
        ydKg: 0,
        showerKg: 0,
      });
    }
    const b = bucketMap.get(key);
    b.orders++;
    b.wgtWorksheet += r.wgtWorksheet;
    b.wgtProduct += r.wgtProduct;
    b.wgtFinishCard += r.wgtFinishCard;
    b.wgtInboundWHSW += r.wgtInboundWHSW;
    b.wgtInbound += r.wgtInbound;
    if (r.productType === 'PD') b.pdKg += r.wgtWorksheet;
    else if (r.productType === 'YD') b.ydKg += r.wgtWorksheet;
    else if (r.productType === 'Shower') b.showerKg += r.wgtWorksheet;
  }

  return Array.from(bucketMap.values())
    .sort((a, b) => a.period.localeCompare(b.period))
    .map((b) => ({
      ...b,
      pctDone: b.wgtWorksheet > 0 ? Number(((b.wgtInboundWHSW / b.wgtWorksheet) * 100).toFixed(1)) : 0,
      pctDyed: b.wgtWorksheet > 0 ? Number(((b.wgtProduct / b.wgtWorksheet) * 100).toFixed(1)) : 0,
    }));
}

export function computeDataAnomalies(rows) {
  const invalidDates = rows.filter((r) => r.hasInvalidDate);
  const mangleAnomalies = rows.filter((r) => r.hasMangleAnomaly);
  const missingWeaving = rows.filter((r) => r.hasMissingWeavingEnd);
  return {
    invalidDates,
    mangleAnomalies,
    missingWeaving,
    totalCount: invalidDates.length + mangleAnomalies.length + missingWeaving.length,
  };
}

export function formatNumber(n, decimals = 0) {
  if (n === null || n === undefined || Number.isNaN(n)) return '0';
  return Number(n).toLocaleString('en-US', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}

// Normalize PFP21430 (dye-request-inbound) fabric warehouse inventory rows
export function normalizeFabricStockRows(rawRows) {
  return (rawRows || []).map((r, idx) => {
    const poCode = String(r.POCODE ?? '').trim();
    const productCode = String(r.ProductCode ?? '').trim();
    const customer = String(r.CustomerName || 'Unknown').trim().replace(/\s+/g, ' ');
    const productGroupName = String(r.ProductGroupName ?? '').trim();
    const buyerColorName = String(r.BuyerColorName ?? '').trim();
    const pileYarn = String(r.PileYarn ?? '').trim();
    const inboundType = String(r.InboundType ?? '').trim() || 'Production';
    const fabricInBoundNo = String(r.FabricInBoundNo || r.Key_FabricInBoundNo || '').trim();
    const requestInboundNo = String(r.Key_RequestInboundNo ?? '').trim();
    const machineName = String(r.MachineName ?? '').trim();
    const warehouseName = String(r.WareHouseName ?? '').trim();
    const warehouseLocation = String(r.WarehouseLocation ?? '').trim();
    const warehousePosition = String(r.WareHousePosition ?? '').trim();
    const remark = String(r.Remark ?? '').trim();
    const dateAccept = parseErpDate(r.DateAccept);

    const wgtInBound = toNumber(r.WgtInBound ?? r.wgtinbound ?? r.WgtInbound);
    const rollInBound = toNumber(r.RollInBound ?? r.rollinbound ?? r.RollInbound) || (wgtInBound > 0 ? 1 : 0);
    const pcsInBound = toNumber(r.PcsInBound ?? r.pcsinbound ?? r.PcsInbound);
    const mtsInbound = toNumber(r.MtsInbound ?? r.mtsinbound);

    return {
      id: `${fabricInBoundNo || 'FAB'}-${r.Key_FabricInBoundSeq || ''}-${r.Key_FabricInBoundSno || idx}-${idx}`,
      poCode,
      productCode,
      customer,
      productGroupName,
      buyerColorName,
      pileYarn,
      inboundType,
      fabricInBoundNo,
      requestInboundNo,
      machineName,
      warehouseName,
      warehouseLocation,
      warehousePosition,
      remark,
      dateAccept,
      wgtInBound,
      rollInBound,
      pcsInBound,
      mtsInbound,
    };
  });
}

// Compute physically-exact grey fabric metrics for a single order row:
// - committedKg: total fabric already issued/processed past Grey Fabric WH (WgtArrange / WgtProduct / WgtFinishCard / WgtInboundWHSW)
// - arrangedPendingKg: fabric already issued out of Grey Fabric WH (WgtArrange) & in dyeing WIP, NOT yet delivered to sewing
// - neededFabricKg: exact grey fabric STILL needed from Grey Fabric WH (PFP21430)
// Exact row identity: min(wgtWorksheet, wgtInboundWHSW) + arrangedPendingKg + neededFabricKg === wgtWorksheet
export function getOrderFabricMetrics(r) {
  const wgtWorksheet = Math.max(0, Number(r?.wgtWorksheet) || 0);
  const wgtArrange = Math.max(0, Number(r?.wgtArrange) || 0);
  const wgtProduct = Math.max(0, Number(r?.wgtProduct) || 0);
  const wgtFinishCard = Math.max(0, Number(r?.wgtFinishCard) || 0);
  const wgtInboundWHSW = Math.max(0, Number(r?.wgtInboundWHSW) || 0);

  const deliveredCappedKg = Math.min(wgtWorksheet, wgtInboundWHSW);
  const committedKg = Math.max(wgtArrange, wgtProduct, wgtFinishCard, wgtInboundWHSW);
  const arrangedPendingKg = Math.max(0, Math.min(wgtWorksheet, committedKg) - deliveredCappedKg);
  const neededFabricKg = Math.max(0, wgtWorksheet - deliveredCappedKg - arrangedPendingKg);
  const inDyeWipKg = Math.max(0, Math.min(wgtWorksheet, wgtProduct) - deliveredCappedKg);

  return {
    committedKg,
    arrangedPendingKg,
    neededFabricKg,
    inDyeWipKg,
  };
}

// Reconcile Grey Fabric WH inventory (PFP21430) against active Dyeing Order Plan (dye-product-plan-state)
export function computeFabricInventoryReconciliation(orderRows, fabricRows) {
  // 1. Aggregate active orders by POCODE AND by ProductCode (same ProductCode can be dyed across different POs)
  const orderByPo = new Map();
  const activePoSet = new Set();
  const activeProductCodeSet = new Set();
  const orderByProductCode = new Map();

  for (const r of orderRows || []) {
    const po = String(r.poCode || '').trim();
    const prodCode = String(r.productCode || '').trim();
    const key = po || `__NO_PO__${r.worksheetNo || r.id}`;
    if (po) activePoSet.add(po);
    if (prodCode) activeProductCodeSet.add(prodCode);

    // Deduct both Delivered to Sewing (WgtInboundWHSW) AND Already Prepared / Issued from WH (WgtArrange)
    // so that: Total Orders - Delivered to Sewing - Prepared (WgtArrange) - Applied Stock - Shortage ≈ 0
    const { arrangedPendingKg, neededFabricKg, inDyeWipKg } = getOrderFabricMetrics(r);
    const ship = r.orderShippingDate?.ymd;

    if (!orderByPo.has(key)) {
      orderByPo.set(key, {
        key,
        poCode: po,
        customer: r.customer,
        productCode: prodCode,
        productName: r.productName,
        pileYarn: r.pileYarn,
        productType: r.productType,
        worksheetNos: [],
        orderCount: 0,
        allDone: true,
        wgtWorksheet: 0,
        wgtArrange: 0,
        wgtProduct: 0,
        wgtFinishCard: 0,
        wgtInboundWHSW: 0,
        arrangedPendingKg: 0,
        inDyeWipKg: 0,
        neededFabricKg: 0,
        earliestShip: null,
        minDaysToShip: null,
      });
    }
    const g = orderByPo.get(key);
    g.orderCount++;
    if (r.worksheetNo) g.worksheetNos.push(r.worksheetNo);
    if (!r.isDone) g.allDone = false;
    g.wgtWorksheet += r.wgtWorksheet;
    g.wgtArrange += r.wgtArrange;
    g.wgtProduct += r.wgtProduct;
    g.wgtFinishCard += r.wgtFinishCard;
    g.wgtInboundWHSW += r.wgtInboundWHSW;
    g.arrangedPendingKg += arrangedPendingKg;
    g.inDyeWipKg += inDyeWipKg;
    g.neededFabricKg += neededFabricKg;
    if (ship && (!g.earliestShip || ship < g.earliestShip)) {
      g.earliestShip = ship;
    }
    if (r.daysToShip !== null && (g.minDaysToShip === null || r.daysToShip < g.minDaysToShip)) {
      g.minDaysToShip = r.daysToShip;
    }

    // Aggregate by ProductCode -> Customer reference
    const prodKey = prodCode || `__NO_PRODCODE__${r.productName || r.id}`;
    if (!orderByProductCode.has(prodKey)) {
      orderByProductCode.set(prodKey, {
        productCode: prodCode,
        productName: r.productName,
        pileYarn: r.pileYarn,
        productType: r.productType,
        orderCount: 0,
        poSet: new Set(),
        wgtWorksheet: 0,
        wgtArrange: 0,
        wgtProduct: 0,
        wgtInboundWHSW: 0,
        arrangedPendingKg: 0,
        inDyeWipKg: 0,
        neededFabricKg: 0,
        earliestShip: null,
        customerMap: new Map(),
      });
    }
    const pg = orderByProductCode.get(prodKey);
    pg.orderCount++;
    if (po) pg.poSet.add(po);
    pg.wgtWorksheet += r.wgtWorksheet;
    pg.wgtArrange += r.wgtArrange;
    pg.wgtProduct += r.wgtProduct;
    pg.wgtInboundWHSW += r.wgtInboundWHSW;
    pg.arrangedPendingKg += arrangedPendingKg;
    pg.inDyeWipKg += inDyeWipKg;
    pg.neededFabricKg += neededFabricKg;
    if (ship && (!pg.earliestShip || ship < pg.earliestShip)) {
      pg.earliestShip = ship;
    }

    if (!pg.customerMap.has(r.customer)) {
      pg.customerMap.set(r.customer, {
        customer: r.customer,
        orderCount: 0,
        poSet: new Set(),
        wgtWorksheet: 0,
        wgtArrange: 0,
        wgtProduct: 0,
        wgtInboundWHSW: 0,
        arrangedPendingKg: 0,
        inDyeWipKg: 0,
        neededFabricKg: 0,
        earliestShip: null,
      });
    }
    const pc = pg.customerMap.get(r.customer);
    pc.orderCount++;
    if (po) pc.poSet.add(po);
    pc.wgtWorksheet += r.wgtWorksheet;
    pc.wgtArrange += r.wgtArrange;
    pc.wgtProduct += r.wgtProduct;
    pc.wgtInboundWHSW += r.wgtInboundWHSW;
    pc.arrangedPendingKg += arrangedPendingKg;
    pc.inDyeWipKg += inDyeWipKg;
    pc.neededFabricKg += neededFabricKg;
    if (ship && (!pc.earliestShip || ship < pc.earliestShip)) {
      pc.earliestShip = ship;
    }
  }

  // Helper: normalize text for Customer + ProductGroupName matching
  const normKey = (s) => String(s || '').trim().replace(/\s+/g, ' ').toUpperCase();
  const isFabricColorRoll = (f) => normKey(f.buyerColorName).startsWith('FABRIC');
  const matchesProductGroup = (orderProductName, groupNameUpper) => {
    if (!groupNameUpper || groupNameUpper.length < 2) return false;
    const pn = normKey(orderProductName);
    return pn === groupNameUpper || pn.startsWith(`${groupNameUpper} `);
  };

  // Helper: Round-robin WHOLE-ROLL allocation (NEVER splits a roll!)
  // Priority: earliest shipping date first, then largest remaining need.
  // Stops once every eligible color/order is covered; surplus rolls stay unallocated.
  function allocateWholeRollsRoundRobin(poolRolls, targets) {
    const allocByKey = new Map();
    const allocatedRollIds = new Set();
    let allocatedKg = 0;
    let allocatedRolls = 0;

    if (!poolRolls.length || !targets.length) {
      return { allocByKey, allocatedRollIds, allocatedKg, allocatedRolls };
    }

    // FIFO by oldest DateAccept, then largest roll weight
    const sortedRolls = [...poolRolls].sort((a, b) => {
      const da = a.dateAccept?.ymd || '9999-99-99';
      const db = b.dateAccept?.ymd || '9999-99-99';
      if (da !== db) return da.localeCompare(db);
      return b.wgtInBound - a.wgtInBound;
    });

    // Eligible targets with remaining need > 0.5 kg, sorted earliest shipping date first
    const queue = targets
      .filter((t) => t.remNeed > 0.5)
      .sort((a, b) => {
        const sa = a.earliestShip || '9999-99-99';
        const sb = b.earliestShip || '9999-99-99';
        if (sa !== sb) return sa.localeCompare(sb);
        return b.remNeed - a.remNeed;
      })
      .map((t) => ({ ...t }));

    if (!queue.length) {
      return { allocByKey, allocatedRollIds, allocatedKg, allocatedRolls };
    }

    let cursor = 0;
    for (const roll of sortedRolls) {
      let assignedIdx = -1;
      for (let step = 0; step < queue.length; step++) {
        const idx = (cursor + step) % queue.length;
        if (queue[idx].remNeed > 0.5) {
          assignedIdx = idx;
          break;
        }
      }
      if (assignedIdx === -1) break; // All colors/orders in this group are now 100% covered!

      const target = queue[assignedIdx];
      // Assign the ENTIRE roll without splitting
      target.remNeed = Math.max(0, target.remNeed - roll.wgtInBound);
      allocatedRollIds.add(roll.id);
      allocatedKg += roll.wgtInBound;
      allocatedRolls += roll.rollInBound;

      if (!allocByKey.has(target.key)) {
        allocByKey.set(target.key, { kg: 0, rolls: 0, groupName: roll.productGroupName });
      }
      const rec = allocByKey.get(target.key);
      rec.kg += roll.wgtInBound;
      rec.rolls += roll.rollInBound;

      cursor = (assignedIdx + 1) % queue.length;
    }

    return { allocByKey, allocatedRollIds, allocatedKg, allocatedRolls };
  }

  // 2A. Pass 1 over fabricRows: separate direct POCODE matches, FABRIC color pool rolls, and other rolls
  let totalStockKg = 0;
  let totalStockRolls = 0;
  let samePoMatchedKg = 0;
  let samePoMatchedRolls = 0;
  let crossPoReusableKg = 0;
  let crossPoReusableRolls = 0;

  const matchedStockByPo = new Map();
  const stockByProductCode = new Map();
  const fabricPoolByGroup = new Map(); // key = `${normCust}|||${normPg}` -> { cust, pg, rolls: [] }

  for (const f of fabricRows || []) {
    totalStockKg += f.wgtInBound;
    totalStockRolls += f.rollInBound;

    const isMatched = Boolean(f.poCode) && activePoSet.has(f.poCode);
    const hasActiveProductCode = Boolean(f.productCode) && activeProductCodeSet.has(f.productCode);
    const isFabricPool = !isMatched && !hasActiveProductCode && isFabricColorRoll(f) && normKey(f.productGroupName).length >= 2;

    // Aggregate direct POCODE and exact ProductCode rolls
    if (f.productCode && (isMatched || hasActiveProductCode)) {
      if (!stockByProductCode.has(f.productCode)) {
        stockByProductCode.set(f.productCode, {
          productCode: f.productCode,
          samePoStockKg: 0,
          samePoRolls: 0,
          crossPoStockKg: 0,
          crossPoRolls: 0,
          totalStockKg: 0,
          totalRolls: 0,
          samePoByCustomer: new Map(),
          crossPoCodes: new Set(),
          locations: new Set(),
          oldestAccept: null,
        });
      }
      const sp = stockByProductCode.get(f.productCode);
      sp.totalStockKg += f.wgtInBound;
      sp.totalRolls += f.rollInBound;
      if (isMatched) {
        sp.samePoStockKg += f.wgtInBound;
        sp.samePoRolls += f.rollInBound;
        const poOrder = orderByPo.get(f.poCode);
        const targetCust = poOrder?.customer || f.customer;
        sp.samePoByCustomer.set(targetCust, (sp.samePoByCustomer.get(targetCust) || 0) + f.wgtInBound);
      } else {
        sp.crossPoStockKg += f.wgtInBound;
        sp.crossPoRolls += f.rollInBound;
        sp.crossPoCodes.add(f.poCode || '(Balance)');
      }
      if (f.warehouseLocation) sp.locations.add(f.warehouseLocation);
      if (f.dateAccept?.ymd && (!sp.oldestAccept || f.dateAccept.ymd < sp.oldestAccept)) {
        sp.oldestAccept = f.dateAccept.ymd;
      }
    }

    if (isMatched) {
      samePoMatchedKg += f.wgtInBound;
      samePoMatchedRolls += f.rollInBound;

      if (!matchedStockByPo.has(f.poCode)) {
        matchedStockByPo.set(f.poCode, {
          poCode: f.poCode,
          wgtInBound: 0,
          rollInBound: 0,
          pcsInBound: 0,
          oldestAccept: null,
          locations: new Set(),
        });
      }
      const m = matchedStockByPo.get(f.poCode);
      m.wgtInBound += f.wgtInBound;
      m.rollInBound += f.rollInBound;
      m.pcsInBound += f.pcsInBound;
      if (f.dateAccept?.ymd && (!m.oldestAccept || f.dateAccept.ymd < m.oldestAccept)) {
        m.oldestAccept = f.dateAccept.ymd;
      }
      if (f.warehouseLocation) m.locations.add(f.warehouseLocation);
    } else if (hasActiveProductCode) {
      crossPoReusableKg += f.wgtInBound;
      crossPoReusableRolls += f.rollInBound;
    } else if (isFabricPool) {
      const custNorm = normKey(f.customer);
      const pgNorm = normKey(f.productGroupName);
      const poolKey = `${custNorm}|||${pgNorm}`;
      if (!fabricPoolByGroup.has(poolKey)) {
        fabricPoolByGroup.set(poolKey, {
          poolKey,
          custNorm,
          pgNorm,
          productGroupName: f.productGroupName,
          rolls: [],
        });
      }
      fabricPoolByGroup.get(poolKey).rolls.push(f);
    }
  }

  // 2B. Allocate whole FABRIC rolls round-robin to matching active orders (BOTH PO mode & ProductCode mode)
  const fabricAllocByPo = new Map();
  const allocatedPoRollIds = new Set();
  const matchedFabricGroupKeysPo = new Set();
  let fabricAllocPoKg = 0;
  let fabricAllocPoRolls = 0;

  const fabricAllocByProd = new Map();
  const allocatedProdRollIds = new Set();
  const matchedFabricGroupKeysProd = new Set();
  let fabricAllocProdKg = 0;
  let fabricAllocProdRolls = 0;

  const allPoEntries = Array.from(orderByPo.values());
  const allProdEntries = Array.from(orderByProductCode.entries());

  for (const pool of fabricPoolByGroup.values()) {
    // Targets in PO mode
    const poTargets = [];
    for (const g of allPoEntries) {
      if (normKey(g.customer) !== pool.custNorm) continue;
      if (!matchesProductGroup(g.productName, pool.pgNorm)) continue;
      matchedFabricGroupKeysPo.add(pool.poolKey);
      const ownStock = g.poCode ? (matchedStockByPo.get(g.poCode)?.wgtInBound || 0) : 0;
      const remNeed = Math.max(0, g.neededFabricKg - ownStock);
      if (remNeed > 0.5) {
        poTargets.push({ key: g.key, earliestShip: g.earliestShip, remNeed });
      }
    }
    const poRes = allocateWholeRollsRoundRobin(pool.rolls, poTargets);
    fabricAllocPoKg += poRes.allocatedKg;
    fabricAllocPoRolls += poRes.allocatedRolls;
    for (const id of poRes.allocatedRollIds) allocatedPoRollIds.add(id);
    for (const [k, rec] of poRes.allocByKey.entries()) {
      const prev = fabricAllocByPo.get(k) || { kg: 0, rolls: 0, groupName: rec.groupName };
      prev.kg += rec.kg;
      prev.rolls += rec.rolls;
      fabricAllocByPo.set(k, prev);
    }

    // Targets in ProductCode mode
    const prodTargets = [];
    for (const [prodKey, pg] of allProdEntries) {
      // Check if this ProductCode has orders from the same Customer matching ProductGroupName
      let custMatched = false;
      for (const c of pg.customerMap.values()) {
        if (normKey(c.customer) === pool.custNorm) {
          custMatched = true;
          break;
        }
      }
      if (!custMatched) continue;
      if (!matchesProductGroup(pg.productName, pool.pgNorm)) continue;
      matchedFabricGroupKeysProd.add(pool.poolKey);
      const sp = pg.productCode ? stockByProductCode.get(pg.productCode) : null;
      const ownProdStock = sp ? sp.totalStockKg : 0;
      const remNeed = Math.max(0, pg.neededFabricKg - ownProdStock);
      if (remNeed > 0.5) {
        prodTargets.push({ key: prodKey, earliestShip: pg.earliestShip, remNeed });
      }
    }
    const prodRes = allocateWholeRollsRoundRobin(pool.rolls, prodTargets);
    fabricAllocProdKg += prodRes.allocatedKg;
    fabricAllocProdRolls += prodRes.allocatedRolls;
    for (const id of prodRes.allocatedRollIds) allocatedProdRollIds.add(id);
    for (const [k, rec] of prodRes.allocByKey.entries()) {
      const prev = fabricAllocByProd.get(k) || { kg: 0, rolls: 0, groupName: rec.groupName };
      prev.kg += rec.kg;
      prev.rolls += rec.rolls;
      fabricAllocByProd.set(k, prev);
    }
  }

  // 2C. Build exact Orphan / Non-order lists (rolls NOT matched by PO and NOT allocated from FABRIC pool in PO mode)
  let orphanStockKg = 0;
  let orphanStockRolls = 0;
  let noPoCodeKg = 0;
  let noPoCodeRolls = 0;
  let outsideOrderKg = 0;
  let outsideOrderRolls = 0;
  let trulyOrphanKg = 0;
  let trulyOrphanRolls = 0;
  let fabricSurplusPoKg = 0;
  let fabricSurplusPoRolls = 0;

  const orphanGroupMap = new Map();
  const orphanBuyerMap = new Map();
  const prodOrphanGroupMap = new Map();

  // Chart aggregates (Customer & Intake Period) for BOTH PO mode and ProductCode mode
  const chartCustPoMap = new Map();
  const chartCustProdMap = new Map();
  const chartPeriodPoMap = new Map();
  const chartPeriodProdMap = new Map();

  function addChartBucket(map, key, label, kg, inOrder, rolls) {
    if (!map.has(key)) {
      map.set(key, { key, label, totalKg: 0, inOrderKg: 0, noOrderKg: 0, rolls: 0 });
    }
    const b = map.get(key);
    b.totalKg += kg;
    b.rolls += rolls;
    if (inOrder) b.inOrderKg += kg;
    else b.noOrderKg += kg;
  }

  const currentYearNum = new Date().getFullYear();

  for (const f of fabricRows || []) {
    const isMatched = Boolean(f.poCode) && activePoSet.has(f.poCode);
    const hasActiveProductCode = Boolean(f.productCode) && activeProductCodeSet.has(f.productCode);
    const isAllocPo = allocatedPoRollIds.has(f.id);
    const isAllocProd = allocatedProdRollIds.has(f.id);

    const inOrderPo = isMatched || isAllocPo;
    const inOrderProd = isMatched || hasActiveProductCode || isAllocProd;
    const custLabel = f.customer || 'Unknown';
    addChartBucket(chartCustPoMap, custLabel, custLabel, f.wgtInBound, inOrderPo, f.rollInBound);
    addChartBucket(chartCustProdMap, custLabel, custLabel, f.wgtInBound, inOrderProd, f.rollInBound);

    let periodKey = 'Unknown';
    if (f.dateAccept?.year) {
      const yNum = Number(f.dateAccept.year);
      periodKey = yNum < currentYearNum ? f.dateAccept.year : f.dateAccept.month;
    }
    addChartBucket(chartPeriodPoMap, periodKey, periodKey, f.wgtInBound, inOrderPo, f.rollInBound);
    addChartBucket(chartPeriodProdMap, periodKey, periodKey, f.wgtInBound, inOrderProd, f.rollInBound);

    if (isMatched) continue;

    const isFabricPool = !hasActiveProductCode && isFabricColorRoll(f) && normKey(f.productGroupName).length >= 2;
    const poolKey = isFabricPool ? `${normKey(f.customer)}|||${normKey(f.productGroupName)}` : '';
    const isFabricSurplusPo = isFabricPool && !isAllocPo && matchedFabricGroupKeysPo.has(poolKey);
    const isFabricSurplusProd = isFabricPool && !isAllocProd && matchedFabricGroupKeysProd.has(poolKey);

    // Truly orphan in ProductCode mode = not matched by PO, not matched by ProductCode, not allocated as FABRIC roll
    if (!hasActiveProductCode && !isAllocProd) {
      trulyOrphanKg += f.wgtInBound;
      trulyOrphanRolls += f.rollInBound;

      const pReason = isFabricSurplusProd
        ? 'fabric_surplus'
        : !f.poCode
        ? 'no_pocode'
        : 'outside_orders';
      const pKey = f.poCode
        ? `PO:${f.poCode}|${f.productCode}|${pReason}`
        : `NOPO:${f.customer}|${f.productCode}|${f.fabricInBoundNo}`;
      if (!prodOrphanGroupMap.has(pKey)) {
        prodOrphanGroupMap.set(pKey, {
          id: pKey,
          reason: pReason,
          reusableByProductCode: false,
          isFabricSurplus: isFabricSurplusProd,
          inboundType: f.inboundType,
          poCode: f.poCode,
          productCode: f.productCode,
          customer: f.customer,
          productGroupName: f.productGroupName,
          buyerColorName: f.buyerColorName,
          pileYarn: f.pileYarn,
          wgtInBound: 0,
          rollInBound: 0,
          pcsInBound: 0,
          oldestAccept: null,
          latestAccept: null,
          locations: new Set(),
        });
      }
      const pog = prodOrphanGroupMap.get(pKey);
      pog.wgtInBound += f.wgtInBound;
      pog.rollInBound += f.rollInBound;
      pog.pcsInBound += f.pcsInBound;
      if (f.dateAccept?.ymd) {
        if (!pog.oldestAccept || f.dateAccept.ymd < pog.oldestAccept) pog.oldestAccept = f.dateAccept.ymd;
        if (!pog.latestAccept || f.dateAccept.ymd > pog.latestAccept) pog.latestAccept = f.dateAccept.ymd;
      }
      if (f.warehouseLocation) pog.locations.add(f.warehouseLocation);
    }

    // Orphan in PO mode = not matched by PO and not allocated as whole FABRIC roll
    if (isAllocPo) continue;

    orphanStockKg += f.wgtInBound;
    orphanStockRolls += f.rollInBound;

    if (isFabricSurplusPo) {
      fabricSurplusPoKg += f.wgtInBound;
      fabricSurplusPoRolls += f.rollInBound;
    }

    const reason = isFabricSurplusPo
      ? 'fabric_surplus'
      : !f.poCode
      ? 'no_pocode'
      : 'outside_orders';
    if (!f.poCode) {
      noPoCodeKg += f.wgtInBound;
      noPoCodeRolls += f.rollInBound;
    } else {
      outsideOrderKg += f.wgtInBound;
      outsideOrderRolls += f.rollInBound;
    }

    const groupKey = f.poCode
      ? `PO:${f.poCode}|${f.productCode}|${reason}`
      : `NOPO:${f.customer}|${f.productCode}|${f.fabricInBoundNo}`;
    if (!orphanGroupMap.has(groupKey)) {
      orphanGroupMap.set(groupKey, {
        id: groupKey,
        reason,
        reusableByProductCode: hasActiveProductCode || isAllocProd,
        isFabricSurplus: isFabricSurplusPo,
        inboundType: f.inboundType,
        poCode: f.poCode,
        productCode: f.productCode,
        customer: f.customer,
        productGroupName: f.productGroupName,
        buyerColorName: f.buyerColorName,
        pileYarn: f.pileYarn,
        wgtInBound: 0,
        rollInBound: 0,
        pcsInBound: 0,
        oldestAccept: null,
        latestAccept: null,
        locations: new Set(),
      });
    }
    const og = orphanGroupMap.get(groupKey);
    og.wgtInBound += f.wgtInBound;
    og.rollInBound += f.rollInBound;
    og.pcsInBound += f.pcsInBound;
    if (f.dateAccept?.ymd) {
      if (!og.oldestAccept || f.dateAccept.ymd < og.oldestAccept) og.oldestAccept = f.dateAccept.ymd;
      if (!og.latestAccept || f.dateAccept.ymd > og.latestAccept) og.latestAccept = f.dateAccept.ymd;
    }
    if (f.warehouseLocation) og.locations.add(f.warehouseLocation);

    if (!orphanBuyerMap.has(f.customer)) {
      orphanBuyerMap.set(f.customer, {
        customer: f.customer,
        wgtInBound: 0,
        rollInBound: 0,
        poSet: new Set(),
        noPoRolls: 0,
        oldestAccept: null,
        items: [],
      });
    }
    const ob = orphanBuyerMap.get(f.customer);
    ob.wgtInBound += f.wgtInBound;
    ob.rollInBound += f.rollInBound;
    if (f.poCode) ob.poSet.add(f.poCode);
    else ob.noPoRolls += f.rollInBound;
    if (f.dateAccept?.ymd && (!ob.oldestAccept || f.dateAccept.ymd < ob.oldestAccept)) {
      ob.oldestAccept = f.dateAccept.ymd;
    }
  }

  const matchedStockKg = samePoMatchedKg + fabricAllocPoKg;
  const matchedStockRolls = samePoMatchedRolls + fabricAllocPoRolls;

  const orphanItems = Array.from(orphanGroupMap.values())
    .map((og) => ({
      ...og,
      locationText: Array.from(og.locations).slice(0, 3).join(', ') || '-',
    }))
    .sort((a, b) => b.wgtInBound - a.wgtInBound);

  const prodOrphanItems = Array.from(prodOrphanGroupMap.values())
    .map((og) => ({
      ...og,
      locationText: Array.from(og.locations).slice(0, 3).join(', ') || '-',
    }))
    .sort((a, b) => b.wgtInBound - a.wgtInBound);

  // Attach grouped PO items to each orphan buyer for expandable tree view
  for (const item of orphanItems) {
    const ob = orphanBuyerMap.get(item.customer);
    if (ob) ob.items.push(item);
  }

  const orphanBuyers = Array.from(orphanBuyerMap.values())
    .map((ob) => ({
      customer: ob.customer,
      wgtInBound: ob.wgtInBound,
      rollInBound: ob.rollInBound,
      poCount: ob.items.length,
      noPoRolls: ob.noPoRolls,
      oldestAccept: ob.oldestAccept,
      items: ob.items,
    }))
    .sort((a, b) => b.wgtInBound - a.wgtInBound);

  // 3. Compare Active Orders against Matched Stock (Direct POCODE + Allocated Whole FABRIC Rolls)
  const matchedOrderItems = [];
  const shortageOrders = [];
  const shortageBuyerMap = new Map();

  let totalOrderKg = 0;
  let totalDeliveredSewingKg = 0;
  let totalWgtArrangeKg = 0;
  let totalArrangedPendingKg = 0;
  let totalInDyeWipKg = 0;
  let totalNeededFabricKg = 0;
  let appliedMatchedStockKg = 0;
  let surplusOnPoKg = 0;
  let shortageTotalKg = 0;
  let shortageOrderNeedKg = 0;
  let shortageStockKg = 0;
  let partialShortageCount = 0;
  let partialShortageKg = 0;
  let zeroStockCount = 0;
  let zeroStockShortageKg = 0;

  for (const g of orderByPo.values()) {
    totalOrderKg += g.wgtWorksheet;
    totalDeliveredSewingKg += g.wgtInboundWHSW;
    totalWgtArrangeKg += g.wgtArrange;
    totalArrangedPendingKg += g.arrangedPendingKg;
    totalInDyeWipKg += g.inDyeWipKg;
    totalNeededFabricKg += g.neededFabricKg;

    const stock = g.poCode ? matchedStockByPo.get(g.poCode) : null;
    const directPoStockKg = stock ? stock.wgtInBound : 0;
    const directPoRolls = stock ? stock.rollInBound : 0;
    const fabAlloc = fabricAllocByPo.get(g.key);
    const fabricPoolKg = fabAlloc ? fabAlloc.kg : 0;
    const fabricPoolRolls = fabAlloc ? fabAlloc.rolls : 0;

    const stockKg = directPoStockKg + fabricPoolKg;
    const stockRolls = directPoRolls + fabricPoolRolls;
    const neededKg = g.neededFabricKg;
    const shortageKg = Math.max(0, neededKg - stockKg);
    appliedMatchedStockKg += Math.min(neededKg, stockKg);
    surplusOnPoKg += Math.max(0, stockKg - neededKg);
    const coveragePct = neededKg > 0 ? Math.min(100, (stockKg / neededKg) * 100) : 100;
    const isShortage = neededKg > 0.5 && shortageKg > 0.5;

    if (stockKg > 0) {
      matchedOrderItems.push({
        id: g.key,
        poCode: g.poCode || g.worksheetNos[0] || '-',
        customer: g.customer,
        productName: g.productName,
        productCode: g.productCode,
        pileYarn: g.pileYarn,
        productType: g.productType,
        earliestShip: g.earliestShip,
        orderCount: g.orderCount,
        wgtWorksheet: g.wgtWorksheet,
        wgtArrange: g.wgtArrange,
        wgtProduct: g.wgtProduct,
        wgtInboundWHSW: g.wgtInboundWHSW,
        arrangedPendingKg: g.arrangedPendingKg,
        inDyeWipKg: g.inDyeWipKg,
        neededFabricKg: neededKg,
        directPoStockKg,
        directPoRolls,
        fabricPoolKg,
        fabricPoolRolls,
        hasFabricPool: fabricPoolKg > 0.05,
        stockKg,
        stockRolls,
        shortageKg,
        coveragePct,
        isShortage,
        oldestAccept: stock?.oldestAccept || null,
        locationText: stock ? Array.from(stock.locations).slice(0, 3).join(', ') || '-' : '-',
      });
    }

    if (isShortage) {
      const shortageType = stockKg > 0.05 ? 'partial' : 'none';
      shortageTotalKg += shortageKg;
      shortageOrderNeedKg += neededKg;
      shortageStockKg += stockKg;
      if (shortageType === 'partial') {
        partialShortageCount++;
        partialShortageKg += shortageKg;
      } else {
        zeroStockCount++;
        zeroStockShortageKg += shortageKg;
      }

      const item = {
        id: g.key,
        poCode: g.poCode || g.worksheetNos[0] || '-',
        worksheetNo: g.worksheetNos[0] || '',
        customer: g.customer,
        productName: g.productName,
        productCode: g.productCode,
        pileYarn: g.pileYarn,
        productType: g.productType,
        earliestShip: g.earliestShip,
        minDaysToShip: g.minDaysToShip,
        orderCount: g.orderCount,
        wgtWorksheet: g.wgtWorksheet,
        wgtArrange: g.wgtArrange,
        wgtProduct: g.wgtProduct,
        wgtInboundWHSW: g.wgtInboundWHSW,
        arrangedPendingKg: g.arrangedPendingKg,
        inDyeWipKg: g.inDyeWipKg,
        neededFabricKg: neededKg,
        directPoStockKg,
        fabricPoolKg,
        fabricPoolRolls,
        stockKg,
        stockRolls,
        shortageKg,
        coveragePct,
        shortageType,
      };
      shortageOrders.push(item);

      if (!shortageBuyerMap.has(g.customer)) {
        shortageBuyerMap.set(g.customer, {
          customer: g.customer,
          poCount: 0,
          partialCount: 0,
          zeroCount: 0,
          wgtWorksheet: 0,
          wgtArrange: 0,
          wgtProduct: 0,
          wgtInboundWHSW: 0,
          arrangedPendingKg: 0,
          inDyeWipKg: 0,
          neededFabricKg: 0,
          fabricPoolKg: 0,
          fabricPoolRolls: 0,
          stockKg: 0,
          shortageKg: 0,
          earliestShip: null,
          items: [],
        });
      }
      const sb = shortageBuyerMap.get(g.customer);
      sb.poCount++;
      if (shortageType === 'partial') sb.partialCount++;
      else sb.zeroCount++;
      sb.wgtWorksheet += g.wgtWorksheet;
      sb.wgtArrange += g.wgtArrange;
      sb.wgtProduct += g.wgtProduct;
      sb.wgtInboundWHSW += g.wgtInboundWHSW;
      sb.arrangedPendingKg += g.arrangedPendingKg;
      sb.inDyeWipKg += g.inDyeWipKg;
      sb.neededFabricKg += neededKg;
      sb.fabricPoolKg += fabricPoolKg;
      sb.fabricPoolRolls += fabricPoolRolls;
      sb.stockKg += stockKg;
      sb.shortageKg += shortageKg;
      if (g.earliestShip && (!sb.earliestShip || g.earliestShip < sb.earliestShip)) {
        sb.earliestShip = g.earliestShip;
      }
      sb.items.push(item);
    }
  }

  matchedOrderItems.sort((a, b) => b.stockKg - a.stockKg);
  shortageOrders.sort((a, b) => b.shortageKg - a.shortageKg);

  const shortageBuyers = Array.from(shortageBuyerMap.values())
    .map((sb) => ({
      ...sb,
      coveragePct: sb.neededFabricKg > 0 ? Math.min(100, (sb.stockKg / sb.neededFabricKg) * 100) : 100,
      items: sb.items.sort((a, b) => b.shortageKg - a.shortageKg),
    }))
    .sort((a, b) => b.shortageKg - a.shortageKg);

  // 4. ProductCode-based reconciliation (Same-PO + Cross-PO ProductCode + Allocated Whole FABRIC Rolls)
  const productCodeItems = [];
  const productCodeCustomerMap = new Map();
  let crossPoProductCodeCount = 0;
  let realShortageTotalKg = 0;
  let realShortageProductCodeCount = 0;
  let realShortagePartialCount = 0;
  let realShortageZeroCount = 0;
  let appliedProductCodeStockKg = 0;
  let surplusOnProductCodeKg = 0;

  for (const [prodKey, pg] of orderByProductCode.entries()) {
    const sp = pg.productCode ? stockByProductCode.get(pg.productCode) : null;
    const samePoStockKg = sp ? sp.samePoStockKg : 0;
    const samePoRolls = sp ? sp.samePoRolls : 0;
    const crossPoStockKg = sp ? sp.crossPoStockKg : 0;
    const crossPoRolls = sp ? sp.crossPoRolls : 0;
    const fabAlloc = fabricAllocByProd.get(prodKey);
    const fabricPoolKg = fabAlloc ? fabAlloc.kg : 0;
    const fabricPoolRolls = fabAlloc ? fabAlloc.rolls : 0;

    const totalProdStockKg = samePoStockKg + crossPoStockKg + fabricPoolKg;
    const totalProdRolls = samePoRolls + crossPoRolls + fabricPoolRolls;

    const neededKg = pg.neededFabricKg;
    const shortageByPoKg = Math.max(0, neededKg - samePoStockKg);
    const shortageAfterProductCodeKg = Math.max(0, neededKg - totalProdStockKg);
    const surplusAfterProductCodeKg = Math.max(0, totalProdStockKg - neededKg);
    appliedProductCodeStockKg += Math.min(neededKg, totalProdStockKg);
    surplusOnProductCodeKg += surplusAfterProductCodeKg;

    const coveragePct =
      neededKg > 0 ? Math.min(100, (totalProdStockKg / neededKg) * 100) : 100;
    const hasCrossPoReusable = crossPoStockKg > 0.05 || fabricPoolKg > 0.05;
    const hasFabricPool = fabricPoolKg > 0.05;
    const isStillShort = neededKg > 0.5 && shortageAfterProductCodeKg > 0.5;

    if (hasCrossPoReusable) crossPoProductCodeCount++;
    if (isStillShort) {
      realShortageProductCodeCount++;
      realShortageTotalKg += shortageAfterProductCodeKg;
      if (totalProdStockKg > 0.05) realShortagePartialCount++;
      else realShortageZeroCount++;
    }

    const custList = Array.from(pg.customerMap.values())
      .map((c) => {
        const custSamePoKg = sp?.samePoByCustomer.get(c.customer) || 0;
        const custNeedKg = c.neededFabricKg;
        const custRemNeed = Math.max(0, custNeedKg - custSamePoKg);
        return {
          customer: c.customer,
          orderCount: c.orderCount,
          poCount: c.poSet.size,
          wgtWorksheet: c.wgtWorksheet,
          wgtArrange: c.wgtArrange,
          wgtProduct: c.wgtProduct,
          wgtInboundWHSW: c.wgtInboundWHSW,
          arrangedPendingKg: c.arrangedPendingKg,
          inDyeWipKg: c.inDyeWipKg,
          neededFabricKg: custNeedKg,
          samePoStockKg: custSamePoKg,
          remNeedAfterSamePo: custRemNeed,
          earliestShip: c.earliestShip,
        };
      })
      .sort((a, b) => b.wgtWorksheet - a.wgtWorksheet);

    const primaryCustomer = custList[0]?.customer || 'Unknown';
    const crossPoList = sp ? Array.from(sp.crossPoCodes) : [];

    const item = {
      id: pg.productCode || pg.productName,
      productCode: pg.productCode || '-',
      productName: pg.productName,
      pileYarn: pg.pileYarn,
      productType: pg.productType,
      primaryCustomer,
      customerCount: custList.length,
      customers: custList,
      poCount: pg.poSet.size,
      orderCount: pg.orderCount,
      earliestShip: pg.earliestShip,
      wgtWorksheet: pg.wgtWorksheet,
      wgtArrange: pg.wgtArrange,
      wgtProduct: pg.wgtProduct,
      wgtInboundWHSW: pg.wgtInboundWHSW,
      arrangedPendingKg: pg.arrangedPendingKg,
      inDyeWipKg: pg.inDyeWipKg,
      neededFabricKg: neededKg,
      samePoStockKg,
      samePoRolls,
      crossPoStockKg,
      crossPoRolls,
      fabricPoolKg,
      fabricPoolRolls,
      hasFabricPool,
      crossPoList,
      totalStockKg: totalProdStockKg,
      totalRolls: totalProdRolls,
      shortageByPoKg,
      shortageAfterProductCodeKg,
      surplusAfterProductCodeKg,
      coveragePct,
      hasCrossPoReusable,
      isStillShort,
      locationText: sp ? Array.from(sp.locations).slice(0, 3).join(', ') || '-' : '-',
    };
    productCodeItems.push(item);

    const totalRemNeed = custList.reduce((acc, c) => acc + c.remNeedAfterSamePo, 0);
    const totalCustWgt = custList.reduce((acc, c) => acc + c.wgtWorksheet, 0);

    for (const c of custList) {
      let share = 0;
      if (custList.length === 1) share = 1;
      else if (totalRemNeed > 0) share = c.remNeedAfterSamePo / totalRemNeed;
      else if (totalCustWgt > 0) share = c.wgtWorksheet / totalCustWgt;

      const allocCrossKg = crossPoStockKg * share;
      const allocFabKg = fabricPoolKg * share;
      const allocFabRolls = custList.length === 1 ? fabricPoolRolls : Math.round(fabricPoolRolls * share);
      const allocTotalKg = c.samePoStockKg + allocCrossKg + allocFabKg;
      const allocShortKg = Math.max(0, c.neededFabricKg - allocTotalKg);
      const allocCovPct =
        c.neededFabricKg > 0 ? Math.min(100, (allocTotalKg / c.neededFabricKg) * 100) : 100;

      if (!productCodeCustomerMap.has(c.customer)) {
        productCodeCustomerMap.set(c.customer, {
          customer: c.customer,
          productCodeCount: 0,
          poCount: 0,
          wgtWorksheet: 0,
          wgtArrange: 0,
          wgtProduct: 0,
          wgtInboundWHSW: 0,
          arrangedPendingKg: 0,
          inDyeWipKg: 0,
          neededFabricKg: 0,
          samePoStockKg: 0,
          crossPoStockKg: 0,
          fabricPoolKg: 0,
          fabricPoolRolls: 0,
          totalStockKg: 0,
          shortageAfterProductCodeKg: 0,
          earliestShip: null,
          items: [],
        });
      }
      const cb = productCodeCustomerMap.get(c.customer);
      cb.productCodeCount++;
      cb.poCount += c.poCount;
      cb.wgtWorksheet += c.wgtWorksheet;
      cb.wgtArrange += c.wgtArrange;
      cb.wgtProduct += c.wgtProduct;
      cb.wgtInboundWHSW += c.wgtInboundWHSW;
      cb.arrangedPendingKg += c.arrangedPendingKg;
      cb.inDyeWipKg += c.inDyeWipKg;
      cb.neededFabricKg += c.neededFabricKg;
      cb.samePoStockKg += c.samePoStockKg;
      cb.crossPoStockKg += allocCrossKg;
      cb.fabricPoolKg += allocFabKg;
      cb.fabricPoolRolls += allocFabRolls;
      cb.totalStockKg += allocTotalKg;
      cb.shortageAfterProductCodeKg += allocShortKg;
      if (c.earliestShip && (!cb.earliestShip || c.earliestShip < cb.earliestShip)) {
        cb.earliestShip = c.earliestShip;
      }
      cb.items.push({
        productCode: item.productCode,
        productName: item.productName,
        pileYarn: item.pileYarn,
        poCount: c.poCount,
        earliestShip: c.earliestShip,
        wgtWorksheet: c.wgtWorksheet,
        wgtArrange: c.wgtArrange,
        wgtProduct: c.wgtProduct,
        wgtInboundWHSW: c.wgtInboundWHSW,
        arrangedPendingKg: c.arrangedPendingKg,
        inDyeWipKg: c.inDyeWipKg,
        neededFabricKg: c.neededFabricKg,
        samePoStockKg: c.samePoStockKg,
        crossPoStockKg: allocCrossKg,
        fabricPoolKg: allocFabKg,
        fabricPoolRolls: allocFabRolls,
        hasFabricPool: allocFabKg > 0.05,
        crossPoList,
        totalStockKg: allocTotalKg,
        shortageAfterProductCodeKg: allocShortKg,
        coveragePct: allocCovPct,
        hasCrossPoReusable: allocCrossKg > 0.05 || allocFabKg > 0.05,
        isStillShort: c.neededFabricKg > 0.5 && allocShortKg > 0.5,
      });
    }
  }

  productCodeItems.sort(
    (a, b) => b.totalStockKg - a.totalStockKg || b.wgtWorksheet - a.wgtWorksheet
  );

  const productCodeByCustomer = Array.from(productCodeCustomerMap.values())
    .map((cb) => ({
      ...cb,
      coveragePct:
        cb.neededFabricKg > 0 ? Math.min(100, (cb.totalStockKg / cb.neededFabricKg) * 100) : 100,
      items: cb.items.sort(
        (a, b) => b.totalStockKg - a.totalStockKg || b.shortageAfterProductCodeKg - a.shortageAfterProductCodeKg
      ),
    }))
    .sort((a, b) => b.totalStockKg - a.totalStockKg || b.wgtWorksheet - a.wgtWorksheet);

  const productCodeUsableTotalKg = samePoMatchedKg + crossPoReusableKg + fabricAllocProdKg;
  const productCodeUsableTotalRolls = samePoMatchedRolls + crossPoReusableRolls + fabricAllocProdRolls;

  const balanceDeltaPoKg =
    totalOrderKg -
    totalDeliveredSewingKg -
    totalArrangedPendingKg -
    appliedMatchedStockKg -
    shortageTotalKg;
  const balanceDeltaPoPct = totalOrderKg > 0 ? (balanceDeltaPoKg / totalOrderKg) * 100 : 0;

  const balanceDeltaProductCodeKg =
    totalOrderKg -
    totalDeliveredSewingKg -
    totalArrangedPendingKg -
    appliedProductCodeStockKg -
    realShortageTotalKg;
  const balanceDeltaProductCodePct =
    totalOrderKg > 0 ? (balanceDeltaProductCodeKg / totalOrderKg) * 100 : 0;

  const finalizeCustChart = (map) =>
    Array.from(map.values())
      .sort((a, b) => b.totalKg - a.totalKg)
      .slice(0, 10)
      .map((x) => ({
        name: x.label.length > 16 ? `${x.label.slice(0, 16)}…` : x.label,
        fullName: x.label,
        totalKg: Math.round(x.totalKg),
        inOrderKg: Math.round(x.inOrderKg),
        noOrderKg: Math.round(x.noOrderKg),
        inOrderPct: x.totalKg > 0 ? Number(((x.inOrderKg / x.totalKg) * 100).toFixed(1)) : 0,
        rolls: x.rolls,
      }));

  const finalizePeriodChart = (map) =>
    Array.from(map.values())
      .filter((x) => x.key !== 'Unknown')
      .sort((a, b) => a.key.localeCompare(b.key))
      .map((x) => ({
        name: x.label,
        fullName: x.label,
        totalKg: Math.round(x.totalKg),
        inOrderKg: Math.round(x.inOrderKg),
        noOrderKg: Math.round(x.noOrderKg),
        inOrderPct: x.totalKg > 0 ? Number(((x.inOrderKg / x.totalKg) * 100).toFixed(1)) : 0,
        rolls: x.rolls,
      }));

  // 5. Distribute PO-mode and ProductCode-mode matched stock down to individual order row IDs
  //    (strictly preserving exact totals with zero double-counting for Donut & GSM charts)
  const stockByOrderIdPo = new Map();
  const stockByOrderIdProd = new Map();

  const poRowsByKey = new Map();
  const prodRowsByKey = new Map();
  for (const r of orderRows || []) {
    const po = String(r.poCode || '').trim();
    const poKey = po || `__NO_PO__${r.worksheetNo || r.id}`;
    if (!poRowsByKey.has(poKey)) poRowsByKey.set(poKey, []);
    poRowsByKey.get(poKey).push(r);

    const prodCode = String(r.productCode || '').trim();
    const prodKey = prodCode || `__NO_PRODCODE__${r.productName || r.id}`;
    if (!prodRowsByKey.has(prodKey)) prodRowsByKey.set(prodKey, []);
    prodRowsByKey.get(prodKey).push(r);
  }

  function distributeToRows(rowList, totalKg, targetMap) {
    if (!rowList || !rowList.length || totalKg <= 0) return;
    if (rowList.length === 1) {
      targetMap.set(rowList[0].id, (targetMap.get(rowList[0].id) || 0) + totalKg);
      return;
    }
    const needWeights = rowList.map((r) => getOrderFabricMetrics(r).neededFabricKg);
    const sumNeed = needWeights.reduce((a, b) => a + b, 0);
    if (sumNeed > 0) {
      rowList.forEach((r, i) => {
        targetMap.set(r.id, (targetMap.get(r.id) || 0) + totalKg * (needWeights[i] / sumNeed));
      });
      return;
    }
    const remWeights = rowList.map((r) => Math.max(0, r.wgtWorksheet - r.wgtInboundWHSW));
    const sumRem = remWeights.reduce((a, b) => a + b, 0);
    if (sumRem > 0) {
      rowList.forEach((r, i) => {
        targetMap.set(r.id, (targetMap.get(r.id) || 0) + totalKg * (remWeights[i] / sumRem));
      });
      return;
    }
    const sumWgt = rowList.reduce((a, r) => a + r.wgtWorksheet, 0);
    rowList.forEach((r) => {
      const share = sumWgt > 0 ? r.wgtWorksheet / sumWgt : 1 / rowList.length;
      targetMap.set(r.id, (targetMap.get(r.id) || 0) + totalKg * share);
    });
  }

  for (const g of orderByPo.values()) {
    const directKg = g.poCode ? (matchedStockByPo.get(g.poCode)?.wgtInBound || 0) : 0;
    const fabKg = fabricAllocByPo.get(g.key)?.kg || 0;
    distributeToRows(poRowsByKey.get(g.key), directKg + fabKg, stockByOrderIdPo);
  }

  for (const [prodKey, pg] of orderByProductCode.entries()) {
    const sp = pg.productCode ? stockByProductCode.get(pg.productCode) : null;
    const fabKg = fabricAllocByProd.get(prodKey)?.kg || 0;
    const totalProdKg = (sp ? sp.totalStockKg : 0) + fabKg;
    distributeToRows(prodRowsByKey.get(prodKey), totalProdKg, stockByOrderIdProd);
  }

  return {
    hasData: (fabricRows || []).length > 0,
    summary: {
      totalOrderKg,
      totalDeliveredSewingKg,
      totalRemainingOrderKg: Math.max(0, totalOrderKg - totalDeliveredSewingKg),
      totalWgtArrangeKg,
      totalArrangedPendingKg,
      totalNeededFabricKg,
      totalInDyeWipKg,
      totalStockKg,
      totalStockRolls,
      samePoMatchedKg,
      samePoMatchedRolls,
      fabricAllocPoKg,
      fabricAllocPoRolls,
      fabricAllocProdKg,
      fabricAllocProdRolls,
      fabricSurplusPoKg,
      fabricSurplusPoRolls,
      matchedStockKg,
      matchedStockRolls,
      appliedMatchedStockKg,
      surplusOnPoKg,
      matchedPoCount: matchedOrderItems.length,
      matchedSharePct: totalStockKg > 0 ? (matchedStockKg / totalStockKg) * 100 : 0,
      productCodeUsableTotalKg,
      productCodeUsableTotalRolls,
      appliedProductCodeStockKg,
      surplusOnProductCodeKg,
      productCodeUsableSharePct:
        totalStockKg > 0 ? (productCodeUsableTotalKg / totalStockKg) * 100 : 0,
      crossPoReusableKg,
      crossPoReusableRolls,
      crossPoProductCodeCount,
      activeProductCodeCount: productCodeItems.length,
      productCodeCustomerCount: productCodeByCustomer.length,
      trulyOrphanKg,
      trulyOrphanRolls,
      trulyOrphanSharePct: totalStockKg > 0 ? (trulyOrphanKg / totalStockKg) * 100 : 0,
      realShortageTotalKg,
      realShortageProductCodeCount,
      realShortagePartialCount,
      realShortageZeroCount,
      orphanStockKg,
      orphanStockRolls,
      orphanPoCount: orphanItems.length,
      orphanBuyerCount: orphanBuyers.length,
      orphanSharePct: totalStockKg > 0 ? (orphanStockKg / totalStockKg) * 100 : 0,
      noPoCodeKg,
      noPoCodeRolls,
      outsideOrderKg,
      outsideOrderRolls,
      shortagePoCount: shortageOrders.length,
      shortageBuyerCount: shortageBuyers.length,
      shortageTotalKg,
      shortageOrderNeedKg,
      shortageStockKg,
      partialShortageCount,
      partialShortageKg,
      zeroStockCount,
      zeroStockShortageKg,
      balanceDeltaPoKg,
      balanceDeltaPoPct,
      balanceDeltaProductCodeKg,
      balanceDeltaProductCodePct,
    },
    matchedOrderItems,
    productCodeItems,
    productCodeByCustomer,
    orphanItems,
    prodOrphanItems,
    orphanBuyers,
    shortageOrders,
    shortageBuyers,
    charts: {
      byCustomerPo: finalizeCustChart(chartCustPoMap),
      byCustomerProd: finalizeCustChart(chartCustProdMap),
      byPeriodPo: finalizePeriodChart(chartPeriodPoMap),
      byPeriodProd: finalizePeriodChart(chartPeriodProdMap),
    },
    stockByOrderIdPo,
    stockByOrderIdProd,
  };
}
