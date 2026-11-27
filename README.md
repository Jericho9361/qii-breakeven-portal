# QII Breakeven & P&L Portal

A web portal for Toby's Sports Store Operations that turns **Breakeven_V2_1127.xlsx** into a multi-user dashboard. It shows the P&L, breakeven and ROI with a **3-year projection**, with separate tabs for **Company-Owned** and **Franchise** stores.

- Live URL (after deploy): **https://qii-breakeven-portal.web.app**
- Deployment guide: **[DEPLOY.md](DEPLOY.md)**
- Without Firebase config the portal runs in **demo mode**. Open `public/index.html` through any static server (for example `firebase serve`) to try it.

## Sections

| Tab | What it shows |
|---|---|
| **Overview** | Every store of the selected type: governing breakeven (Initial vs Restructured), projected sales, cushion %, ROI, input completeness, and a status pill (Complete / Needs info / Pending mall approval) |
| **PNL Dashboard** | The full P&L in the PNL-CO / PNL-FR layout, in Basic + % and MGR columns (plus "Higher of" at projected sales). Toggles for Initial / Restructured / Compare, Year 1-2-3, and at breakeven / at projected sales. Also shows the 3-year projection, expense mix, rental computation (gross / net of taxes) and CapEx & cash outflow. |
| **Input Data** | A board in the style of monday.com that replaces the *Input Here* sheet. Each row has a status pill (Done · Needs input · Auto · Suggested · Same as initial · Standard). A reminder banner lists the missing fields; click one to jump to it. The 🔔 bell shows missing items across all stores. Edits save automatically. |
| **Salaries Master** | Regional minimum wages and tranches, PhilHealth, HDMF, SSS and position rates. Only **Overall** and **Super Admin** can edit it. Saved changes apply to every store. |
| **Standards & Rates** | Workbook constants: electricity ₱/sq.m, VAT/W/H, COGS, franchise cost base, ₱150 restructure deduction, depreciation lapses, and so on |
| **Accounts** | Super Admin only. Create accounts, set roles and store access, deactivate accounts, send password resets |

## Workbook → portal mapping

| Workbook | Portal |
|---|---|
| Input Here | Input Data board |
| RCR (rental computation) | `calc.js → resolve()` rent schedule; *Rental computation* card |
| CapEx & Cash Outflow | `resolve()` capex; *CapEx & cash outflow* card |
| Salaries | Salaries Master + per-store headcount |
| PNL-CO / PNL-FR | `calc.js → pnl()`; P&L statement |
| Sales Projection | Sales projection group (Low / Mid / High forecast → projected sales) |
| Mall Info | Mall information group |

### Automations added
- **Breakeven sales is solved automatically.** The portal finds the sales level where net income before tax = 0, rounded up to ₱1,000. The workbook had these values typed in by hand.
- **Escalations auto-fill** at 10% of the previous year's Basic and MGR rates (this matches the workbook's 70 → 77 and 85 → 93.5) when left blank.
- **Restructured rate pending mall approval** uses Initial − ₱150/sq.m on Basic and MGR (₱700/850 → ₱550/700, as in the workbook). Blank restructured fields copy the initial values.
- **Advance rent and security deposit** = months × MGR × area. **Expiry date** = commencement + term.
- **Electricity** = area × ₱145 for both Company-Owned and Franchise.
- **Minimum wage tranche** switches on automatically from its effective date.
- **3-year projection**: rent, MGR and CUSA escalate each year. Depreciation and amortization stop after each item's lapse; for example, LGU fees are fully amortized in Year 1. Payback months and 3-year income after tax are also shown.

### Business rules requested
- **Company-Owned**: no NCA, no Franchise Fee, and no Franchise Security Bond in CapEx or cash outflow. General Admin and Operating costs can be edited per store.
- **Franchise**: General Admin and Operating costs are locked to the standard franchise cost base. Overall or Super Admin change them in *Standards & Rates*.
- **Salaries** can be edited only by Overall or Super Admin.

### Corrections to the workbook formulas (please review)
1. **PNL-FR "Net Income after Tax"** used `=SUM(E95:E96)`, which *added* the tax. The portal subtracts it.
2. **PNL-FR Salaries** used `Salaries!I15`, which already includes the security agency, and then added Security Guard again. The portal counts security once.
3. **EBITDA** = net income before tax + depreciation + amortization, as in rows 90/99. The PNL-CO header used income *after* tax.
4. **Corporate tax** is charged only when income is positive.
5. **Restructured CUSA** uses the restructured area. The RCR sheet used the initial area.
6. **Depreciation lapses** come from the CapEx sheet (Allowance 3 yrs, Pre-Opening 3 yrs). The *Input Here* "DEP/AMT" column showed 1 yr for both. You can change them in Standards & Rates.

With the same inputs, the Franchise P&L matches the workbook line by line. The Company-Owned P&L differs only by the NCA and Franchise Fee that were removed on request.

## Project structure
```
public/
  index.html
  css/app.css            dark blue / navy / silver / gold theme
  img/logo.png           Store Operations Department logo
  js/config.js           ← paste Firebase config here
  js/defaults.js         seed Salaries Master, Standards, sample store
  js/calc.js             calculation engine (pure functions)
  js/data.js             Firebase + demo data layer
  js/charts.js           SVG charts
  js/app.js              UI
firestore.rules          role-based security
firebase.json / .firebaserc
.github/workflows/       deploy on push / PR previews
```
