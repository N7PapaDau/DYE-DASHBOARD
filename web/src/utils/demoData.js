// Synthetic Demo Dataset (100% fictional buyers/POs — ZERO real company data in GitHub)

function formatYmd(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}${m}${d}`;
}

function formatIso(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function addDays(base, delta) {
  const d = new Date(base);
  d.setDate(d.getDate() + delta);
  return d;
}

// Deterministic pseudo-random generator so Demo mode looks consistent every load
function mulberry32(seed) {
  let a = seed;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function generateDemoRows(referenceDate = new Date()) {
  const rng = mulberry32(20261207);

  const buyers = [
    { name: 'GLOBAL TOWEL CORP (DEMO KOR)', code: 'GTC', weight: 3.2 },
    { name: 'GLOBAL TOWEL CORP (DEMO SCRUB)', code: 'GTS', weight: 0.7 },
    { name: 'SEOUL LIVING MART (DEMO)', code: 'SLM', weight: 2.1 },
    { name: 'PACIFIC HOME JP (DEMO)', code: 'PHJ', weight: 1.7 },
    { name: 'EURO BATH TEXTILE (DEMO)', code: 'EBT', weight: 1.5 },
    { name: 'METRO RETAIL ASIA (DEMO)', code: 'MRA', weight: 1.3 },
    { name: 'OCEANIC SPA GROUP (DEMO)', code: 'OSG', weight: 1.1 },
    { name: 'NORDIC COTTON CO. (DEMO)', code: 'NCC', weight: 0.9 },
    { name: 'SUNRISE DEPT STORE (DEMO)', code: 'SDS', weight: 0.8 },
    { name: 'DOMESTIC WHOLESALE (DEMO)', code: 'DOM', weight: 0.9 },
  ];

  const yarns = [
    { name: 'CD 30S/2 (10)', types: ['PD', 'YD'] },
    { name: 'CD 20S/1 (19)', types: ['PD'] },
    { name: 'NTW (CM 40S/1 + PV 80S/1)', types: ['PD'] },
    { name: 'Siro 20S/1', types: ['YD', 'PD'] },
    { name: 'CM 13S/1', types: ['PD'] },
    { name: 'CD 20S/2 (8)', types: ['PD', 'YD'] },
    { name: 'Micro Poly 150D', types: ['Shower'] },
  ];

  const items = [
    { label: 'LIGHT TOWEL 34x80', w: 34, l: 80, gsm: 185 },
    { label: 'SPORTS TOWEL 40x100', w: 40, l: 100, gsm: 275 },
    { label: 'FACE TOWEL 34x80', w: 34, l: 80, gsm: 380 },
    { label: 'BATH TOWEL 60x120', w: 60, l: 120, gsm: 455 },
    { label: 'HOTEL BATH 70x140', w: 70, l: 140, gsm: 560 },
    { label: 'LUXURY POOL 80x160', w: 80, l: 160, gsm: 650 },
    { label: 'SHOWER SCRUB', w: 28, l: 90, gsm: 190 },
  ];

  const colors = ['NAVY', 'IVORY', 'WHITE', 'MC.WHITE', 'LIGHT GREY', 'SAGE', 'CREAM', 'BEIGE', 'BLUE', 'CHARCOAL', 'PINK'];

  // Spread from start of current month out to +460 days (covers 2027 through early 2028+)
  const dayOffsets = [
    -5, -3, -2, -1, 0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 12, 16, 21, 28,
    35, 48, 62, 78, 95, 118, 145, 175, 210, 250, 295, 340, 390, 440,
  ];

  const rows = [];
  const totalRows = 220;

  for (let i = 0; i < totalRows; i++) {
    // Weighted buyer selection
    const totalW = buyers.reduce((acc, b) => acc + b.weight, 0);
    let pick = rng() * totalW;
    let buyer = buyers[0];
    for (const b of buyers) {
      pick -= b.weight;
      if (pick <= 0) {
        buyer = b;
        break;
      }
    }

    const yarnObj = yarns[Math.floor(rng() * yarns.length)];
    const productType = yarnObj.types[Math.floor(rng() * yarnObj.types.length)];
    const item = productType === 'Shower' ? items[6] : items[Math.floor(rng() * 6)];
    const color = colors[Math.floor(rng() * colors.length)];

    const offset = dayOffsets[Math.floor(rng() * dayOffsets.length)];
    const shipDate = addDays(referenceDate, offset);
    const dyeEndDate = addDays(shipDate, -10);
    const dyeStartDate = addDays(dyeEndDate, -6);
    const weaveEndDate = addDays(dyeStartDate, -3);
    const weaveStartDate = addDays(weaveEndDate, -5);
    const reqDate = addDays(weaveStartDate, -12);

    const rolls = Math.max(1, Math.round(1 + rng() * 14));
    const kgPerRoll = 85 + rng() * 135;
    const wgtWorksheet = Math.round(rolls * kgPerRoll);
    const pcsPerKg = productType === 'Shower' ? 180 : 1000 / ((item.w * item.l * item.gsm) / 10000);
    const pcsWorksheet = Math.round(wgtWorksheet * pcsPerKg);
    const mtsWorksheet = Math.round(wgtWorksheet * 1.45);

    // Completion ratio based on how close shipping date is
    let progress;
    if (offset < -12) {
      progress = rng() < 0.92 ? 1.01 : 0.65;
    } else if (offset <= 0) {
      progress = rng() < 0.72 ? 1.01 : 0.35 + rng() * 0.45;
    } else if (offset <= 9) {
      progress = rng() < 0.45 ? 1.0 : rng() * 0.72;
    } else if (offset <= 35) {
      progress = rng() < 0.35 ? 1.0 : rng() * 0.6;
    } else {
      progress = rng() < 0.15 ? 1.0 : rng() * 0.25;
    }

    const isDone = progress >= 0.99;
    const wgtArrange = Number((wgtWorksheet * Math.min(1.03, progress + (isDone ? 0 : rng() * 0.12))).toFixed(2));
    const wgtProduct = Number((wgtWorksheet * Math.min(1.03, progress + (isDone ? 0 : rng() * 0.08))).toFixed(2));
    const wgtFinishCard = Number((wgtProduct * (isDone ? 1 : 0.85 + rng() * 0.15)).toFixed(2));
    const wgtInboundWHSW = Number((wgtFinishCard * (isDone ? 1 : 0.78 + rng() * 0.22)).toFixed(2));
    const wgtMangle = productType === 'Shower' ? 0 : Number((wgtProduct * (rng() < 0.85 ? 1 : 0)).toFixed(2));
    const wgtInbound = !isDone && rng() < 0.4 ? Number((wgtWorksheet * (0.2 + rng() * 0.6)).toFixed(2)) : 0;

    const factor = wgtWorksheet > 0 ? wgtInboundWHSW / wgtWorksheet : 0;
    const wsNo = `DEMO${formatYmd(reqDate).slice(2)}${String(i + 1).padStart(3, '0')}`;

    rows.push({
      KEY_DyeingWorksheetNo: wsNo,
      DyeingWorksheetNo: wsNo,
      DateRequestDyeing: formatYmd(reqDate),
      POCODE: `${buyer.code}${formatYmd(reqDate).slice(4)}${String(100 + i)}`,
      DateDyeingStart: formatYmd(dyeStartDate),
      DateDyeingEndPlan: formatYmd(addDays(dyeEndDate, 1)),
      DateDyeingEnd: formatIso(dyeEndDate),
      DateWeavingStart: formatYmd(weaveStartDate),
      DateWeavingEnd: formatYmd(weaveEndDate),
      DateRequestTransfer: '',
      OrderShippingDate: formatYmd(shipDate),
      DateProdPanding: formatYmd(shipDate),
      RatePrepare: (factor * 100).toFixed(2),
      CustomerDyeingName: buyer.name,
      ProductCode: `DM-${String(1000 + (i % 80))}`,
      ProductName: `${buyer.code} ${productType} ${item.label} ${color}`,
      PileYarn: yarnObj.name,
      ProductType: productType,
      Width: item.w.toFixed(2),
      Length: item.l.toFixed(2),
      GSM: item.gsm.toFixed(2),
      Anti: rng() < 0.35 ? '1' : '0',
      Morexella: rng() < 0.15 ? '1' : '0',
      HighAbsorption: rng() < 0.2 ? '1' : '0',
      Dty: rng() < 0.08 ? '1' : '',
      CheckAutoSewing: rng() < 0.25 ? '1' : '0',
      CheckLoop: rng() < 0.22 ? '1' : '0',
      Check2Label: rng() < 0.1 ? '1' : '0',
      RollWorksheet: rolls,
      PcsWorksheet: pcsWorksheet,
      WgtWorksheet: wgtWorksheet,
      MtsWorksheet: mtsWorksheet,
      RollInbound: wgtInbound > 0 ? Math.max(1, Math.round(rolls * 0.5)) : 0,
      WgtInbound: wgtInbound,
      RollArrange: Math.round(rolls * (wgtArrange / Math.max(1, wgtWorksheet))),
      PcsArrange: Math.round(pcsWorksheet * (wgtArrange / Math.max(1, wgtWorksheet))),
      WgtArrange: wgtArrange,
      RollProduct: Math.round(rolls * (wgtProduct / Math.max(1, wgtWorksheet))),
      PcsProduct: Math.round(pcsWorksheet * (wgtProduct / Math.max(1, wgtWorksheet))),
      WgtProduct: wgtProduct,
      RollMangle: wgtMangle > 0 ? Math.round(rolls * (wgtMangle / Math.max(1, wgtWorksheet))) : 0,
      WgtMangle: wgtMangle,
      RollFinishCard: Math.round(rolls * (wgtFinishCard / Math.max(1, wgtWorksheet))),
      PcsFinishCard: Math.round(pcsWorksheet * (wgtFinishCard / Math.max(1, wgtWorksheet))),
      WgtFinishCard: wgtFinishCard,
      RollInboundWHSW: Math.round(rolls * factor),
      PcsInboundWHSW: Math.round(pcsWorksheet * factor),
      WgtInboundWHSW: wgtInboundWHSW,
      WgtProductBalance: Number((wgtProduct - wgtWorksheet).toFixed(2)),
      PercentProductBalance: (factor * 100).toFixed(2),
      Remark: `${rolls} ROLLS ${kgPerRoll.toFixed(1)}KG (DEMO)`,
      Key_STT: isDone ? '2' : '',
      Key_OrderSheetNo: `OS-DEMO-${String(200 + (i % 40))}`,
    });
  }

  // Add 1 synthetic date-typo anomaly and 1 synthetic Mangle double-entry anomaly to showcase Data Quality checks
  if (rows.length > 5) {
    rows[rows.length - 1].OrderShippingDate = '25050811';
    rows[rows.length - 1].DateDyeingEnd = '2505-08-01';
    rows[2].WgtMangle = Number((rows[2].WgtProduct * 2).toFixed(2));
  }

  return rows;
}

// Synthetic PFP21430 (dye-request-inbound) Grey Fabric WH inventory matching some demo orders + orphan stock
export function generateDemoFabricStock(demoOrders = [], referenceDate = new Date()) {
  const rng = mulberry32(20261208);
  const stockRows = [];
  let seq = 1;

  // 1. Create grey fabric rolls matching ~65% of incomplete demo orders (some sufficient, some partial)
  for (const o of demoOrders) {
    if (o.Key_STT === '2') continue;
    const wgtPlan = Number(o.WgtWorksheet) || 0;
    const processed = Math.max(Number(o.WgtArrange) || 0, Number(o.WgtProduct) || 0, Number(o.WgtInboundWHSW) || 0);
    const needed = Math.max(0, wgtPlan - processed);
    if (needed <= 5) continue;

    const r = rng();
    if (r < 0.32) continue; // 32% have 0 kg fabric yet (no stock)
    const ratio = r < 0.72 ? 0.25 + rng() * 0.5 : 1.02; // 40% partial shortage, 28% sufficient
    const targetKg = needed * ratio;
    const rollCount = Math.max(1, Math.min(8, Math.round(targetKg / 120)));
    const kgEach = Number((targetKg / rollCount).toFixed(2));
    const acceptDate = formatYmd(addDays(referenceDate, -Math.floor(2 + rng() * 25)));

    for (let k = 0; k < rollCount; k++) {
      stockRows.push({
        Key_FabricInBoundNo: `IGP-DEMO-${String(seq).padStart(5, '0')}`,
        Key_FabricInBoundSeq: String(k + 1).padStart(3, '0'),
        Key_FabricInBoundSno: '001',
        DateAccept: acceptDate,
        InboundType: 'Production',
        FabricInBoundNo: `IGP-DEMO-${String(seq).padStart(5, '0')}`,
        POCODE: o.POCODE,
        ProductCode: o.ProductCode,
        CustomerName: o.CustomerDyeingName,
        ProductGroupName: o.ProductName,
        BuyerColorName: 'GREY',
        PileYarn: o.PileYarn,
        RollInBound: 1,
        PcsInBound: Math.round(kgEach * 8),
        WgtInBound: kgEach,
        MtsInbound: Number((kgEach * 1.45).toFixed(2)),
        MachineName: `W${1 + (seq % 2)}-${String(10 + (seq % 35))}`,
        WareHouseGroup: 'Fabric WH',
        WareHouseName: 'Grey Fabric WH',
        WarehouseLocation: `A-${1 + (seq % 6)}`,
        WareHousePosition: `R${1 + (seq % 12)}`,
        Remark: '',
      });
      seq++;
    }
  }

  // 2. Orphan grey fabric rolls: some share ProductCode with active demo orders (cross-PO reusable!), some do not
  const activeDemoProd1 = demoOrders[1]?.ProductCode || 'DM-1001';
  const activeDemoCust1 = demoOrders[1]?.CustomerDyeingName || 'SEOUL LIVING MART (DEMO)';
  const activeDemoProd2 = demoOrders[4]?.ProductCode || 'DM-1004';
  const activeDemoCust2 = demoOrders[4]?.CustomerDyeingName || 'GLOBAL TOWEL CORP (DEMO KOR)';

  const orphanTemplates = [
    { customer: activeDemoCust1, po: 'SLM-OLD-240901', prod: activeDemoProd1, name: 'FACE TOWEL CROSS-PO REUSABLE', color: 'IVORY', yarn: 'CD 20S/1 (19)', yearOffset: -120, rolls: 6 },
    { customer: activeDemoCust2, po: 'GTC-OLD-251015', prod: activeDemoProd2, name: 'HOTEL TOWEL CROSS-PO REUSABLE', color: 'NAVY', yarn: 'CM 13S/1', yearOffset: -95, rolls: 8 },
    { customer: 'PACIFIC HOME JP (DEMO)', po: 'PHJ-OLD-250312', prod: 'DM-902', name: 'BATH TOWEL ARCHIVE', color: 'WHITE', yarn: 'CD 30S/2 (10)', yearOffset: -260, rolls: 5 },
    { customer: 'EURO BATH TEXTILE (DEMO)', po: 'EBT-OLD-230820', prod: 'DM-904', name: 'POOL TOWEL CANCELLED', color: 'SAGE', yarn: 'Siro 20S/1', yearOffset: -640, rolls: 4 },
  ];

  for (const tpl of orphanTemplates) {
    for (let k = 0; k < tpl.rolls; k++) {
      const kg = Number((95 + rng() * 65).toFixed(1));
      stockRows.push({
        Key_FabricInBoundNo: `IGP-OLD-${String(seq).padStart(5, '0')}`,
        Key_FabricInBoundSeq: String(k + 1).padStart(3, '0'),
        Key_FabricInBoundSno: '001',
        DateAccept: formatYmd(addDays(referenceDate, tpl.yearOffset - k * 2)),
        InboundType: 'Production',
        FabricInBoundNo: `IGP-OLD-${String(seq).padStart(5, '0')}`,
        POCODE: tpl.po,
        ProductCode: tpl.prod,
        CustomerName: tpl.customer,
        ProductGroupName: tpl.name,
        BuyerColorName: tpl.color,
        PileYarn: tpl.yarn,
        RollInBound: 1,
        PcsInBound: Math.round(kg * 7),
        WgtInBound: kg,
        MtsInbound: Number((kg * 1.4).toFixed(2)),
        MachineName: 'W1-12',
        WareHouseGroup: 'Fabric WH',
        WareHouseName: 'Grey Fabric WH',
        WarehouseLocation: 'OLD-Z1',
        WareHousePosition: `B${k + 1}`,
        Remark: 'DEMO ORPHAN PO',
      });
      seq++;
    }
  }

  // 3. Synthetic FABRIC-color whole rolls (same ProductGroupName -> split round-robin across all colors)
  const demoFabricBase = demoOrders.find((o) => o.Key_STT !== '2' && o.ProductName);
  if (demoFabricBase) {
    const parts = String(demoFabricBase.ProductName).trim().split(' ');
    const baseGroup = parts.length > 1 ? parts.slice(0, -1).join(' ') : demoFabricBase.ProductName;
    for (let k = 0; k < 6; k++) {
      const kg = Number((135 + rng() * 55).toFixed(1));
      stockRows.push({
        Key_FabricInBoundNo: `IGP-FAB-${String(seq).padStart(5, '0')}`,
        Key_FabricInBoundSeq: String(k + 1).padStart(3, '0'),
        Key_FabricInBoundSno: '001',
        DateAccept: formatYmd(addDays(referenceDate, -18 - k)),
        InboundType: 'Production',
        FabricInBoundNo: `IGP-FAB-${String(seq).padStart(5, '0')}`,
        POCODE: `FAB-POOL-${String(100 + k)}`,
        ProductCode: 'DM-FAB-001',
        CustomerName: demoFabricBase.CustomerDyeingName,
        ProductGroupName: baseGroup,
        BuyerColorName: 'FABRIC',
        PileYarn: demoFabricBase.PileYarn,
        RollInBound: 1,
        PcsInBound: Math.round(kg * 8),
        WgtInBound: kg,
        MtsInbound: Number((kg * 1.45).toFixed(2)),
        MachineName: 'W2-05',
        WareHouseGroup: 'Fabric WH',
        WareHouseName: 'Grey Fabric WH',
        WarehouseLocation: 'FAB-A1',
        WareHousePosition: `F${k + 1}`,
        Remark: 'DEMO FABRIC POOL',
      });
      seq++;
    }
  }

  // 4. Two Balance rolls with EMPTY POCODE (mirrors real ERP Balance rows)
  stockRows.push(
    {
      Key_FabricInBoundNo: 'IGB-DEMO-00001',
      Key_FabricInBoundSeq: '001',
      Key_FabricInBoundSno: '001',
      DateAccept: '20220602',
      InboundType: 'Balance',
      FabricInBoundNo: 'IGB-DEMO-00001',
      POCODE: '',
      ProductCode: 'DM-998',
      CustomerName: 'GLOBAL TOWEL CORP (DEMO KOR)',
      ProductGroupName: 'BALANCE LOT A',
      BuyerColorName: 'IVORY',
      PileYarn: '',
      RollInBound: 1,
      PcsInBound: 920,
      WgtInBound: 113.5,
      MtsInbound: 0,
      MachineName: '',
      WareHouseGroup: 'Fabric WH',
      WareHouseName: 'Grey Fabric WH',
      WarehouseLocation: 'BAL-1',
      WareHousePosition: 'P1',
      Remark: 'Balance stock',
    },
    {
      Key_FabricInBoundNo: 'IGB-DEMO-00002',
      Key_FabricInBoundSeq: '002',
      Key_FabricInBoundSno: '001',
      DateAccept: '20210418',
      InboundType: 'Balance',
      FabricInBoundNo: 'IGB-DEMO-00002',
      POCODE: '',
      ProductCode: 'DM-999',
      CustomerName: 'SEOUL LIVING MART (DEMO)',
      ProductGroupName: 'BALANCE LOT B',
      BuyerColorName: 'WHITE',
      PileYarn: '',
      RollInBound: 1,
      PcsInBound: 760,
      WgtInBound: 96.0,
      MtsInbound: 0,
      MachineName: '',
      WareHouseGroup: 'Fabric WH',
      WareHouseName: 'Grey Fabric WH',
      WarehouseLocation: 'BAL-2',
      WareHousePosition: 'P2',
      Remark: 'Balance stock',
    }
  );

  return stockRows;
}
