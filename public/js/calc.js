// ============================================================================
//  QII Breakeven Portal — Calculation engine
//  Replicates Breakeven_V2_1127.xlsx:  Input Here → RCR → CapEx & Cash Outflow
//  → Salaries → PNL-CO / PNL-FR → Sales Projection, extended to a 3-year view.
//  Pure functions only (no DOM) so it can be unit-tested in Node.
// ============================================================================

export const num = (v) => (v === null || v === undefined || v === '' || Number.isNaN(+v)) ? null : +v;
const z = (v) => num(v) ?? 0;
const r2 = (v) => Math.round(v * 100) / 100;
export const YEARS = [1, 2, 3];

export function addYears(iso, yrs) {
  if (!iso || !num(yrs)) return '';
  const d = new Date(iso + 'T00:00:00');
  if (isNaN(d)) return '';
  d.setFullYear(d.getFullYear() + Math.floor(+yrs));
  const extraMonths = Math.round((+yrs % 1) * 12);
  if (extraMonths) d.setMonth(d.getMonth() + extraMonths);
  return d.toISOString().slice(0, 10);
}

// ---------------------------------------------------------------- Salaries --
export function minWageFor(sal, region, asOfIso) {
  const r = (sal.regions || []).find((x) => x.name === region);
  if (!r) return { daily: null, tranche: false, region: null };
  const asOf = asOfIso || new Date().toISOString().slice(0, 10);
  if (num(r.tranche) && r.trancheDate && asOf >= r.trancheDate) {
    return { daily: +r.tranche, tranche: true, region: r };
  }
  return { daily: num(r.minWage), tranche: false, region: r };
}

export function sssEmployer(sal, monthly) {
  const s = sal.sss;
  const msc = Math.min(Math.max(Math.ceil(monthly / s.mscStep - 1e-9) * s.mscStep, s.mscMin), s.mscMax);
  return msc * s.rate + (msc <= s.ecThreshold ? s.ecLow : s.ecHigh);
}

export function computeSalaries(sal, region, counts, asOfIso) {
  const mw = minWageFor(sal, region, asOfIso);
  const rows = sal.positions.map((p) => {
    let monthly, daily;
    if (p.basis === 'fixed') { monthly = z(p.monthly); daily = monthly / sal.workDays; }
    else {
      daily = mw.daily == null ? null : mw.daily + (p.basis === 'minwage+' ? z(p.premium) : 0);
      monthly = daily == null ? 0 : daily * sal.workDays;
    }
    const count = z(counts?.[p.key]);
    const ph = monthly * sal.philhealthRate;
    const hdmf = z(sal.hdmf);
    const sss = sssEmployer(sal, monthly);
    return { ...p, count, daily, monthly, ph, hdmf, sss,
      totalSalary: count ? monthly * count : 0,
      employerShare: count ? (ph + hdmf + sss) * count : 0,
      annualBenefits: (ph + hdmf + sss) * 12 };
  });
  const secCount = z(counts?.security);
  const security = { count: secCount, rate: z(sal.securityAgencyRate), total: secCount * z(sal.securityAgencyRate) };
  const salaries = rows.reduce((a, r) => a + r.totalSalary, 0);
  const contrib = rows.reduce((a, r) => a + r.employerShare, 0);
  const headcount = rows.reduce((a, r) => a + r.count, 0);
  return { rows, security, salaries, contrib, headcount, minWage: mw };
}

// ------------------------------------------------------------- Resolution --
// Turns raw store input into fully-resolved numbers, tracking which values
// were typed in, auto-computed, or suggested.
export function resolve(store, std, sal) {
  const type = store.type;
  const src = {};
  const I = store.initial || {};
  const RS = store.restructured || {};

  // ---- Initial lease
  const ini = {};
  for (const k of ['area', 'term', 'pctSales', 'basic', 'mgr', 'cusa', 'acu', 'pest', 'advertisingYr', 'constructionBond', 'advMonths', 'depMonths']) ini[k] = num(I[k]);
  ini.commence = I.commence || '';
  ini.expire = I.expire || addYears(I.commence, I.term);
  if (!I.expire && ini.expire) src['initial.expire'] = 'auto';
  ini.advMonths = ini.advMonths ?? 1; ini.depMonths = ini.depMonths ?? 6;
  escalate(ini, I.esc || {}, std, 'initial', src, null);

  // ---- Restructured lease (inherits blanks from initial)
  const res = {};
  for (const k of ['area', 'term', 'pctSales', 'cusa', 'acu', 'pest', 'advertisingYr', 'constructionBond', 'advMonths', 'depMonths']) {
    res[k] = num(RS[k]);
    if (res[k] == null) { res[k] = ini[k]; if (ini[k] != null) src['restructured.' + k] = 'inherit'; }
  }
  res.commence = RS.commence || ini.commence;
  if (!RS.commence && ini.commence) src['restructured.commence'] = 'inherit';
  res.expire = RS.expire || (RS.commence || RS.term ? addYears(res.commence, res.term) : ini.expire);
  if (!RS.expire && res.expire) src['restructured.expire'] = 'auto';
  res.status = RS.status === 'approved' ? 'approved' : 'pending';
  const ded = z(std.restructureDeduction);
  const sugBasic = ini.basic == null ? null : ini.basic - ded;
  const sugMgr = ini.mgr == null ? null : ini.mgr - ded;
  res.suggestedBasic = sugBasic; res.suggestedMgr = sugMgr;
  if (res.status === 'pending') {
    res.basic = sugBasic; res.mgr = sugMgr;
    src['restructured.basic'] = 'suggested'; src['restructured.mgr'] = 'suggested';
  } else {
    res.basic = num(RS.basic); res.mgr = num(RS.mgr);
    if (res.basic == null) { res.basic = sugBasic; src['restructured.basic'] = 'missing'; }
    if (res.mgr == null) { res.mgr = sugMgr; src['restructured.mgr'] = 'missing'; }
  }
  escalate(res, RS.esc || {}, std, 'restructured', src, ini);

  // ---- Monthly rental schedule per year (gross, VAT-exclusive) — RCR
  for (const L of [ini, res]) {
    L.advanceRent = L.mgr != null && L.area != null ? L.advMonths * L.mgr * L.area : null;   // RCR!H8 = MGR x months
    L.securityDeposit = L.mgr != null && L.area != null ? L.depMonths * L.mgr * L.area : null;
    L.rent = YEARS.map((y) => {
      const a = z(L.area);
      const basic = z(L.basicRate[y]) * a, mgr = z(L.mgrRate[y]) * a, cusa = z(L.cusaRate[y]) * a;
      const acu = z(L.acu) * a, pest = z(L.pest) * a, adv = z(L.advertisingYr) / 12;
      const v = 1 + std.vatRate;
      return {
        year: y, basicRatePerSqm: L.basicRate[y], mgrRatePerSqm: L.mgrRate[y], cusaRatePerSqm: L.cusaRate[y],
        basic, mgr, cusa, acu, pest, adv,
        totalBasic: basic + cusa + acu + pest + adv, totalMgr: mgr + cusa + acu + pest + adv,
        net: {
          basic: basic * v - basic * std.whtRent, mgr: mgr * v - mgr * std.whtRent,
          cusa: cusa * v - cusa * std.whtCharges, acu: acu * v - acu * std.whtCharges,
          pest: pest * v - pest * std.whtRent, adv,
        },
      };
    });
    for (const r of L.rent) {
      r.net.totalBasic = r.net.basic + r.net.cusa + r.net.acu + r.net.pest + r.net.adv;
      r.net.totalMgr = r.net.mgr + r.net.cusa + r.net.acu + r.net.pest + r.net.adv;
    }
  }

  // ---- CapEx & Cash Outflow
  const C = store.capex || {};
  const lap = std.lapse;
  const isFR = type === 'FR';
  const items = [
    isFR && { key: 'franchiseFee', label: 'Franchise Fee', amt: z(C.franchiseFee), amtR: z(C.franchiseFee), roi: true, lapse: lap.franchiseFee, kind: 'dep' },
    { key: 'projectCost', label: 'Project Cost (per sq.m x area)', amt: z(C.projectCostPerSqm) * z(ini.area), amtR: z(C.projectCostPerSqm) * z(res.area), roi: true, lapse: lap.projectCost, kind: 'dep' },
    { key: 'pos', label: 'POS System', amt: z(C.pos), amtR: z(C.pos), roi: true, lapse: lap.pos, kind: 'dep' },
    { key: 'allowance', label: 'Allowance, Accommodation & Training', amt: z(C.allowance), amtR: z(C.allowance), roi: true, lapse: lap.allowance, kind: 'amort' },
    { key: 'lgu', label: 'LGU Registration, Fees & Licensing', amt: z(C.lgu), amtR: z(C.lgu), roi: true, lapse: lap.lgu, kind: 'amort' },
    { key: 'preOpening', label: 'Pre-Opening & Opening Expenses', amt: z(C.preOpening), amtR: z(C.preOpening), roi: true, lapse: lap.preOpening, kind: 'amort' },
    { key: 'advanceRent', label: 'Advance Rent', amt: z(ini.advanceRent), amtR: z(res.advanceRent), roi: false },
    { key: 'securityDeposit', label: 'Security Deposit', amt: z(ini.securityDeposit), amtR: z(res.securityDeposit), roi: false },
    { key: 'constructionBond', label: 'Construction Bond', amt: z(ini.constructionBond), amtR: z(res.constructionBond), roi: false },
    isFR && { key: 'securityBond', label: 'Franchise - Security Bond', amt: z(C.securityBond), amtR: z(C.securityBond), roi: false },
  ].filter(Boolean);
  for (const it of items) {
    it.roiAmt = it.roi ? it.amt : 0;
    it.yearly = it.roi && it.lapse ? it.amt / it.lapse : 0;
    it.monthly = it.yearly / 12;
    it.byYear = YEARS.map((y) => (it.roi && it.lapse && y <= Math.ceil(it.lapse) ? it.monthly : 0));
  }
  const capex = {
    items,
    roi: items.reduce((a, i) => a + i.roiAmt, 0),
    cashOutInitial: items.reduce((a, i) => a + i.amt, 0),
    cashOutRestructured: items.reduce((a, i) => a + i.amtR, 0),
    dep: YEARS.map((y, ix) => items.filter((i) => i.kind === 'dep').reduce((a, i) => a + i.byYear[ix], 0)),
    amort: YEARS.map((y, ix) => items.filter((i) => i.kind === 'amort').reduce((a, i) => a + i.byYear[ix], 0)),
  };

  // ---- G&A and Operating cost bases
  let ga, op;
  if (isFR) {
    ga = { ccRate: std.creditCardRate, ccShare: std.creditCardShare, ...std.fr.ga, locked: true };
    op = { ...std.fr.op, locked: true };
  } else {
    const g = store.ga || {}, o = store.op || {};
    ga = { ccRate: num(g.ccRate) ?? std.creditCardRate, ccShare: num(g.ccShare) ?? std.creditCardShare,
      internet: num(g.internet) ?? std.co.ga.internet, misc: num(g.misc) ?? std.co.ga.misc, office: num(g.office) ?? std.co.ga.office };
    op = { packaging: num(o.packaging) ?? std.co.op.packaging, delivery: num(o.delivery) ?? std.co.op.delivery,
      lsm: num(o.lsm) ?? std.co.op.lsm, rmAnnual: num(o.rmAnnual) ?? std.co.op.rmAnnual };
  }
  const vars = { discountPct: num(store.vars?.discountPct) ?? 0.005, indirectPct: num(store.vars?.indirectPct) ?? 0.0025, bankCharge: z(store.vars?.bankCharge) };

  // ---- Payroll (synced from master Salaries)
  const asOf = [ini.commence, new Date().toISOString().slice(0, 10)].filter(Boolean).sort().pop();
  const pay = computeSalaries(sal, store.site?.region, store.manpower, asOf);

  // ---- Sales projection (Sales Projection sheet)
  const sales = salesProjection(store.sales || {});

  return { type, store, std, sal, src, ini, res, capex, ga, op, vars, pay, sales };
}

function escalate(L, esc, std, key, src, fallback) {
  const p = std.escalationPct;
  const pick = (field, base) => {
    const v = num(esc[field]);
    if (v != null) return v;
    if (fallback && fallback.escRaw && fallback.escRaw[field] != null && field.startsWith('cusa')) {
      src[key + '.esc.' + field] = 'inherit'; return fallback.escRaw[field];
    }
    if (base == null) return null;
    src[key + '.esc.' + field] = field.startsWith('cusa') ? 'default' : 'auto';
    return field.startsWith('cusa') ? 0 : r2(base * p);
  };
  const b2 = pick('basic2', L.basic), b3 = pick('basic3', L.basic == null ? null : L.basic + z(b2));
  const m2 = pick('mgr2', L.mgr), m3 = pick('mgr3', L.mgr == null ? null : L.mgr + z(m2));
  const c2 = pick('cusa2', L.cusa), c3 = pick('cusa3', L.cusa);
  L.escRaw = { basic2: b2, basic3: b3, mgr2: m2, mgr3: m3, cusa2: c2, cusa3: c3 };
  L.basicRate = { 1: L.basic, 2: L.basic == null ? null : L.basic + z(b2), 3: L.basic == null ? null : L.basic + z(b2) + z(b3) };
  L.mgrRate = { 1: L.mgr, 2: L.mgr == null ? null : L.mgr + z(m2), 3: L.mgr == null ? null : L.mgr + z(m2) + z(m3) };
  L.cusaRate = { 1: L.cusa, 2: L.cusa == null ? null : L.cusa + z(c2), 3: L.cusa == null ? null : L.cusa + z(c2) + z(c3) };
}

export function salesProjection(s) {
  const popToMall = num(s.branchCityPop) && num(s.branchMalls) ? s.branchCityPop / s.branchMalls : null;
  const ba = num(s.battingAvg) ?? 0.37;
  const buying = num(s.entering) != null ? s.entering * ba : null;
  const avgPurchase = buying ? z(s.branchAvgSales) / buying : null;
  const capture = buying != null && popToMall ? buying / popToMall : null;
  const up = s.uplift || { low: 0.1, mid: 0.3, high: 0.5 };
  const level = (u) => {
    if (capture == null || !num(s.cityPop) || !avgPurchase) return null;
    const b = (capture + capture * u) * s.cityPop;
    return { buying: b, entering: ba ? b / ba : null, sales: b * avgPurchase };
  };
  const forecast = { low: level(z(up.low)), mid: level(z(up.mid)), high: level(z(up.high)) };
  const manual = num(s.manualY1);
  const y1 = manual ?? forecast[s.pick || 'mid']?.sales ?? null;
  const g2 = z(s.growthY2), g3 = z(s.growthY3);
  const y = y1 == null ? [null, null, null] : [y1, y1 * (1 + g2), y1 * (1 + g2) * (1 + g3)];
  return { popToMall, buying, avgPurchase, capture, battingAvg: ba, forecast, y,
    source: manual != null ? 'manual' : (y1 != null ? (s.pick || 'mid') : null) };
}

// --------------------------------------------------------------------- P&L --
// scen: 'initial' | 'restructured'   basis: 'basic' | 'mgr' | 'max'
export function pnl(R, scen, basis, year, S) {
  const L = scen === 'restructured' ? R.res : R.ini;
  const rent = L.rent[year - 1];
  const std = R.std, isFR = R.type === 'FR';
  const v = {};
  v.gross = S;
  v.consignment = isFR ? S * std.fr.consignmentPct : 0;
  v.discounts = S * R.vars.discountPct;
  v.net = S - v.consignment - v.discounts;
  v.cogs = isFR ? S * std.fr.cogsBasePct * std.fr.cogsMarkPct : S * std.co.cogsPct;
  v.gp = v.net - v.cogs;

  v.ga_cc = S * R.ga.ccShare * R.ga.ccRate;
  v.ga_bank = R.vars.bankCharge;
  v.ga_internet = z(R.ga.internet); v.ga_misc = z(R.ga.misc); v.ga_office = z(R.ga.office);
  v.ga_total = v.ga_cc + v.ga_bank + v.ga_internet + v.ga_misc + v.ga_office;

  v.op_packaging = z(R.op.packaging); v.op_delivery = z(R.op.delivery);
  v.op_electricity = z(L.area) * std.electricityPerSqm;
  v.op_lsm = z(R.op.lsm); v.op_rm = z(R.op.rmAnnual) / 12;
  v.op_total = v.op_packaging + v.op_delivery + v.op_electricity + v.op_lsm + v.op_rm;

  v.pr_salaries = R.pay.salaries; v.pr_contrib = R.pay.contrib; v.pr_13th = R.pay.salaries / 12;
  v.pr_security = R.pay.security.total; v.pr_benefits = isFR ? z(std.fr.employeeBenefits) : 0;
  v.pr_total = v.pr_salaries + v.pr_contrib + v.pr_13th + v.pr_security + v.pr_benefits;
  v.ctrl_total = v.ga_total + v.op_total + v.pr_total;

  const rentBasic = rent.basic + S * z(L.pctSales), rentMgr = rent.mgr;
  v.ls_rent = basis === 'basic' ? rentBasic : basis === 'mgr' ? rentMgr : Math.max(rentBasic, rentMgr);
  v.rentBasisUsed = basis === 'max' ? (rentBasic >= rentMgr ? 'basic' : 'mgr') : basis;
  v.ls_cusa = rent.cusa; v.ls_acu = rent.acu; v.ls_pest = rent.pest; v.ls_adv = rent.adv;
  v.ls_total = v.ls_rent + v.ls_cusa + v.ls_acu + v.ls_pest + v.ls_adv;

  const exVat = S / (1 + std.vatRate);
  v.ot_indirect = isFR ? (S * std.taxesLicensesBase) / (1 + std.vatRate) * R.vars.indirectPct : (R.vars.indirectPct * S) / (1 + std.vatRate);
  v.ot_insurance = z(std.insurance);
  v.ot_amort = R.capex.amort[year - 1];
  v.ot_dep = R.capex.dep[year - 1];
  v.ot_nca = isFR ? (S - exVat * std.vatRate) * std.fr.ncaRate : 0;   // company-owned: no NCA
  v.ot_taxes = (S * std.taxesLicensesBase) / (1 + std.vatRate) * std.taxesLicensesRate;
  v.ot_total = v.ot_indirect + v.ot_insurance + v.ot_amort + v.ot_dep + v.ot_nca + v.ot_taxes;
  v.nonctrl_total = v.ls_total + v.ot_total;
  v.exp_total = v.ctrl_total + v.nonctrl_total;

  const cons = v.consignment;
  v.oi_direct = isFR ? cons * std.fr.directConsignmentShare * std.fr.commissionRate : 0;
  v.oi_course = isFR ? cons * std.fr.courseThruShare * std.fr.commissionRate : 0;
  v.oi_total = v.oi_direct + v.oi_course;

  v.nibt = v.gp - v.exp_total + v.oi_total;
  v.tax = Math.max(0, v.nibt) * std.corporateTax;
  v.niat = v.nibt - v.tax;
  v.ebitda = v.nibt + v.ot_amort + v.ot_dep;
  return v;
}

// Linear solve: NIBT(S) = a + b*S  →  S = -a/b, rounded up to the nearest step.
export function breakeven(R, scen, basis, year, step = 1000) {
  if (basis === 'max') {
    const a = breakeven(R, scen, 'basic', year, step), b = breakeven(R, scen, 'mgr', year, step);
    if (a == null || b == null) return null;
    return Math.max(a, b);
  }
  const n0 = pnl(R, scen, basis, year, 0).nibt;
  const n1 = pnl(R, scen, basis, year, 1_000_000).nibt;
  const slope = (n1 - n0) / 1_000_000;
  if (slope <= 0) return null;
  const s = -n0 / slope;
  if (s <= 0) return 0;
  return Math.ceil(s / step - 1e-9) * step;
}

export function kpis(R, scen, basis, year, S) {
  const v = pnl(R, scen, basis, year, S);
  const capex = R.capex.roi;
  const roiM = v.ebitda > 0 ? capex / v.ebitda : null;
  return { sales: S, v, ebitda: v.ebitda, capex, roiMonths: roiM, roiYears: roiM == null ? null : roiM / 12,
    rateOfReturn: capex ? v.ebitda / capex : null, avgDaily: S / 30 };
}

// Full 3-year model for a scenario
export function model(R, scen) {
  const out = { scen, years: [] };
  for (const y of YEARS) {
    const be = { basic: breakeven(R, scen, 'basic', y), mgr: breakeven(R, scen, 'mgr', y), max: breakeven(R, scen, 'max', y) };
    const proj = R.sales.y[y - 1];
    out.years.push({
      year: y, be,
      atBE: { basic: be.basic == null ? null : kpis(R, scen, 'basic', y, be.basic), mgr: be.mgr == null ? null : kpis(R, scen, 'mgr', y, be.mgr) },
      projected: proj == null ? null : { sales: proj, basic: kpis(R, scen, 'basic', y, proj), mgr: kpis(R, scen, 'mgr', y, proj), max: kpis(R, scen, 'max', y, proj) },
      beyondTerm: num((scen === 'restructured' ? R.res : R.ini).term) != null && y > (scen === 'restructured' ? R.res : R.ini).term,
    });
  }
  // payback on projected sales ("higher of" rent) using cumulative EBITDA vs ROI capex
  let cum = 0, payback = null;
  for (const yr of out.years) {
    if (!yr.projected) { payback = undefined; break; }
    for (let m = 1; m <= 12; m++) {
      cum += yr.projected.max.ebitda;
      if (payback == null && cum >= R.capex.roi) payback = (yr.year - 1) * 12 + m;
    }
  }
  out.cumEbitda3 = payback === undefined ? null : cum;
  out.payback = payback ?? null;
  out.cumNiat3 = out.years.every((y) => y.projected) ? out.years.reduce((a, y) => a + y.projected.max.v.niat * 12, 0) : null;
  return out;
}

// ------------------------------------------------------- Completeness check --
// Monday.com-style status for every field the Input board shows.
export function checklist(store, std) {
  const t = store.type;
  const I = store.initial || {}, RS = store.restructured || {}, C = store.capex || {}, S = store.sales || {}, M = store.manpower || {};
  const has = (v) => !(v === null || v === undefined || v === '');
  const it = (group, path, label, val, req = true, extra = {}) => ({ group, path, label, status: has(val) ? 'done' : (req ? 'missing' : 'optional'), required: req, ...extra });
  const items = [
    it('site', 'site.name', 'Store Name', store.site?.name),
    it('site', 'site.address', 'Store Address', store.site?.address),
    it('site', 'site.province', 'Province', store.site?.province),
    it('site', 'site.region', 'Region (for salaries)', store.site?.region),
    it('site', 'site.city', 'Area (City / Municipality)', store.site?.city),
    it('site', 'site.mall', 'Mall', store.site?.mall, false),
    it('lease', 'initial.area', 'Area Size (sq.m)', I.area),
    it('lease', 'initial.term', 'Term (years)', I.term),
    it('lease', 'initial.commence', 'Commencement Date', I.commence),
    it('lease', 'initial.pctSales', '% of Sales', I.pctSales),
    it('lease', 'initial.basic', 'Basic Rent / sq.m', I.basic),
    it('lease', 'initial.mgr', 'MGR / sq.m', I.mgr),
    it('lease', 'initial.cusa', 'CUSA / sq.m', I.cusa),
    it('lease', 'initial.acu', 'ACU / sq.m', I.acu),
    it('lease', 'initial.pest', 'Pest Control / sq.m', I.pest),
    it('lease', 'initial.advertisingYr', 'Advertising per year', I.advertisingYr),
    it('lease', 'initial.constructionBond', 'Construction Bond', I.constructionBond),
    { group: 'restructured', path: 'restructured.status', label: 'Mall approval of restructured rate',
      status: RS.status === 'approved' ? (has(RS.basic) && has(RS.mgr) ? 'done' : 'missing') : 'suggested', required: true,
      hint: RS.status === 'approved' ? 'Enter the mall-approved Basic & MGR rates' : 'Pending mall approval — using suggested −₱' + std.restructureDeduction + '/sq.m' },
    it('capex', 'capex.projectCostPerSqm', 'Project Cost per sq.m', C.projectCostPerSqm),
    it('capex', 'capex.pos', 'POS System', C.pos),
    t === 'FR' && it('capex', 'capex.franchiseFee', 'Franchise Fee', C.franchiseFee),
    t === 'FR' && it('capex', 'capex.securityBond', 'Franchise - Security Bond', C.securityBond),
    it('capex', 'capex.allowance', 'Allowance, Accommodation & Training', C.allowance),
    it('capex', 'capex.lgu', 'LGU Registration, Fees & Licensing', C.lgu),
    it('capex', 'capex.preOpening', 'Pre-Opening & Opening Expenses', C.preOpening),
    { group: 'manpower', path: 'manpower.bs', label: 'Manpower headcount', required: true,
      status: Object.values(M).some((v) => num(v) > 0) ? 'done' : 'missing' },
    { group: 'sales', path: 'sales.manualY1', label: 'Projected monthly sales (forecast or manual)', required: true,
      status: has(S.manualY1) || (has(S.cityPop) && has(S.entering) && has(S.branchAvgSales) && has(S.branchCityPop) && has(S.branchMalls)) ? 'done' : 'missing' },
    it('sales', 'sales.growthY2', 'Sales growth Year 2', S.growthY2, false),
    it('sales', 'sales.growthY3', 'Sales growth Year 3', S.growthY3, false),
    it('mall', 'mall.footWeekday', 'Mall footcount', store.mall?.footWeekday, false),
  ].filter(Boolean);
  const req = items.filter((i) => i.required);
  const done = req.filter((i) => i.status === 'done' || i.status === 'suggested').length;
  return { items, missing: items.filter((i) => i.status === 'missing'), pct: req.length ? Math.round((done / req.length) * 100) : 100,
    pendingMall: RS.status !== 'approved' };
}
