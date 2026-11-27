// ============================================================================
//  Default master data — mirrors the "Breakeven_V2_1127.xlsx" workbook.
//  Salaries + Standards are stored in Firestore (settings/*) and can only be
//  changed by OVERALL or SUPERADMIN accounts. These are the seed values.
// ============================================================================

export const DEFAULT_SALARIES = {
  // Salaries!O5:R23  (Region, Min. Wage, Tranche, Next Tranche date)
  regions: [
    { name: 'NCR', minWage: 755, tranche: 780, trancheDate: '2027-01-20' },
    { name: 'CAR', minWage: 505, tranche: null, trancheDate: '' },
    { name: 'Region 1', minWage: 505, tranche: null, trancheDate: '' },
    { name: 'Region 2', minWage: 500, tranche: null, trancheDate: '' },
    { name: 'Region 3', minWage: 600, tranche: null, trancheDate: '' },
    { name: 'Region 4-A', minWage: 645, tranche: null, trancheDate: '' },
    { name: 'Region 4-B', minWage: 455, tranche: null, trancheDate: '' },
    { name: 'Region 5', minWage: 455, tranche: 480, trancheDate: '2026-12-01' },
    { name: 'Region 6', minWage: 550, tranche: null, trancheDate: '' },
    { name: 'Region 7 - Class A', minWage: 540, tranche: null, trancheDate: '' },
    { name: 'Region 7 - Class B', minWage: 500, tranche: null, trancheDate: '' },
    { name: 'Region 8', minWage: 470, tranche: null, trancheDate: '' },
    { name: 'Region 9', minWage: 464, tranche: null, trancheDate: '' },
    { name: 'Region 10', minWage: 500, tranche: null, trancheDate: '' },
    { name: 'Region 11', minWage: 540, tranche: null, trancheDate: '' },
    { name: 'Region 12', minWage: 460, tranche: null, trancheDate: '' },
    { name: 'Region 13', minWage: 475, tranche: null, trancheDate: '' },
    { name: 'BARMM - Cotabato', minWage: 436, tranche: 461, trancheDate: '2026-12-01' },
    { name: 'BARMM - Other Areas', minWage: 411, tranche: 436, trancheDate: '2026-12-01' },
  ],
  workDays: 26,              // monthly = daily x 26
  philhealthRate: 0.05,      // Salaries!O26
  hdmf: 200,                 // Salaries!O30
  sss: {                     // Salaries!H6 formula
    rate: 0.10, mscMin: 5000, mscMax: 35000, mscStep: 500,
    ecThreshold: 14500, ecLow: 10, ecHigh: 30,
  },
  // Positions (Input Here!B47:B54 + Salaries!B6:B14)
  //   fixed     -> monthly rate set here
  //   minwage   -> regional daily minimum wage x workDays
  //   minwage+  -> (regional daily minimum wage + premium) x workDays
  positions: [
    { key: 'bs',       label: 'Branch Supervisor',       basis: 'fixed',    monthly: 22000 },
    { key: 'abs',      label: 'Asst. Branch Supervisor', basis: 'fixed',    monthly: 18000 },
    { key: 'inv',      label: 'Inventory Asst.',         basis: 'minwage+', premium: 35 },
    { key: 'stringer', label: 'Stringer',                basis: 'minwage' },
    { key: 'clerk',    label: 'Sales Clerk',             basis: 'minwage' },
    { key: 'ee',       label: 'EE Specialist',           basis: 'minwage' },
    { key: 'cashier',  label: 'Cashier',                 basis: 'minwage' },
  ],
  securityAgencyRate: 25000, // Input Here!D54 (per guard / month, agency)
};

export const DEFAULT_STANDARDS = {
  electricityPerSqm: 145,          // Electricity = Area (sq.m) x 145
  restructureDeduction: 150,       // suggested deduction per sq.m when mall has not approved
  escalationPct: 0.10,             // auto-suggested yearly Basic/MGR escalation (10%)
  vatRate: 0.12,
  whtRent: 0.05,                   // 5% W/H on basic, MGR, pest control
  whtCharges: 0.02,                // 2% W/H on CUSA & ACU
  corporateTax: 0.30,
  creditCardShare: 0.30,           // 30% of gross sales paid by card
  creditCardRate: 0.03,            // 3% commission
  taxesLicensesRate: 0.015,        // (Sales x 70%) / 1.12 x 1.5%
  taxesLicensesBase: 0.70,
  insurance: 5000,                 // Php60,000 / year
  // ---- Company-owned ----
  co: {
    cogsPct: 0.68,
    // defaults for NEW company-owned stores (editable per CO store)
    ga: { internet: 3000, misc: 500, office: 400 },
    op: { packaging: 10000, delivery: 35000, lsm: 1000, rmAnnual: 5000 },
  },
  // ---- Franchise (locked - not editable per store) ----
  fr: {
    consignmentPct: 0.40,
    cogsBasePct: 0.60, cogsMarkPct: 0.65,           // COGS = Sales x 60% x 65%
    commissionRate: 0.25,
    directConsignmentShare: 0.65, courseThruShare: 0.35,
    ncaRate: 0.04,                                  // NCA = (Sales - VAT) x 4%
    employeeBenefits: 2000,
    ga: { internet: 3000, misc: 500, office: 400 },
    op: { packaging: 10000, delivery: 35000, lsm: 1000, rmAnnual: 5000 },
  },
  // CapEx depreciation / amortization lapse (years) — CapEx & Cash Outflow!G6:G11
  lapse: { franchiseFee: 3, projectCost: 5, pos: 3, allowance: 3, lgu: 1, preOpening: 3 },
};

// Empty store skeleton
export function blankStore(type) {
  return {
    type,                       // 'CO' | 'FR'
    site: { name: '', address: '', province: '', region: '', city: '', mall: '' },
    initial: {
      area: null, term: null, commence: '', expire: '', pctSales: null,
      basic: null, mgr: null, cusa: null, acu: null, pest: null,
      advMonths: 1, depMonths: 6, advertisingYr: null, constructionBond: null,
      esc: { basic2: null, basic3: null, mgr2: null, mgr3: null, cusa2: null, cusa3: null },
    },
    restructured: {
      status: 'pending',        // 'pending' (use suggested -150) | 'approved' (mall approved rates)
      area: null, term: null, commence: '', expire: '', pctSales: null,
      basic: null, mgr: null, cusa: null, acu: null, pest: null,
      advMonths: null, depMonths: null, advertisingYr: null, constructionBond: null,
      esc: { basic2: null, basic3: null, mgr2: null, mgr3: null, cusa2: null, cusa3: null },
    },
    capex: { projectCostPerSqm: null, pos: null, franchiseFee: null, securityBond: null,
             allowance: null, lgu: null, preOpening: null },
    vars: { discountPct: 0.005, indirectPct: 0.0025, bankCharge: 0 },
    // Company-owned only (editable). Franchise uses Standards.
    ga: { ccRate: 0.03, ccShare: 0.30, internet: 3000, misc: 500, office: 400 },
    op: { packaging: 10000, delivery: 35000, lsm: 1000, rmAnnual: 5000 },
    manpower: { bs: null, abs: null, inv: null, stringer: null, clerk: null, ee: null, cashier: null, security: null },
    sales: {
      cityPop: null, malls: null, barangays: null, district: '',
      branch: '', distance: '', branchCity: '', branchCityPop: null, branchMalls: null,
      branchAvgSales: null, monthsCovered: '', entering: null, battingAvg: 0.37,
      uplift: { low: 0.10, mid: 0.30, high: 0.50 },
      pick: 'mid', manualY1: null, growthY2: null, growthY3: null,
    },
    mall: { yearOpened: '', floors: '', occupancy: '', footWeekday: '', footWeekend: '',
            tenantsInline: '', tenantsShort: '', tenantsCounter: '', entrMain: '', entrParking: '',
            parking: '', groceryBasket: '', groceryCounters: '', govOffices: '', terminal: '',
            terminalType: '', upcoming: '' },
    notes: '',
  };
}

// Sample store = the values inside the workbook (Toby's SM TAGUM)
export function sampleStore(type) {
  const s = blankStore(type);
  s.site = { name: type === 'CO' ? "Toby's SM TAGUM" : "Toby's SM TAGUM (Franchise sample)",
    address: '348-350 SM Tagum, National Highway, Poblacion, Tagum City',
    province: 'Davao del Norte', region: 'Region 11', city: 'Tagum City', mall: 'SM City Tagum' };
  Object.assign(s.initial, { area: 207.74, term: 2, commence: '2027-04-30', expire: '2029-04-30',
    pctSales: 0.03, basic: 700, mgr: 850, cusa: 150, acu: 150, pest: 2.5,
    advMonths: 1, depMonths: 6, advertisingYr: 30000, constructionBond: 100000,
    esc: { basic2: 70, basic3: 77, mgr2: 85, mgr3: 93.5, cusa2: 5, cusa3: 5 } });
  Object.assign(s.restructured, { status: 'pending',
    esc: { basic2: null, basic3: null, mgr2: null, mgr3: null, cusa2: 5, cusa3: 10 } });
  s.capex = { projectCostPerSqm: 32000, pos: 200000, franchiseFee: 800000, securityBond: 1500000,
    allowance: 200000, lgu: 50000, preOpening: 50000 };
  s.manpower = { bs: 1, abs: 0, inv: 1, stringer: 1, clerk: 1, ee: 1, cashier: 1, security: 0 };
  Object.assign(s.sales, { cityPop: 300042, malls: 2, barangays: 12, district: 'Poblacion',
    branch: 'Ayala Abreeza', distance: '100km', branchCity: 'Davao City', branchCityPop: 1848947,
    branchMalls: 4, branchAvgSales: 2600000, monthsCovered: 'Jan-Jul 2026', entering: 3000, battingAvg: 0.37 });
  return s;
}
