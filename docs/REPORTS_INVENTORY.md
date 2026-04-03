# Accurate Report Inventory (Post-Recovery State)

> Corrected inventory reflecting the restored state as of Conversation 24be1702.
> All Core Reports and Count/Loom Reports are now successfully integrated with Backend APIs.

---

## Summary

| Category            | Count | Implementation Status | Backend Integration |
|---------------------|-------|-----------------------|---------------------|
| Core Reports        | 8     | ✅ Fully Implemented   | ✅ API (ReportsController) |
| Count & Loom Details| 12    | ✅ Fully Implemented   | ✅ API (ReportsController - `count-loom/{type}`) |
| Technical Reports   | 6     | ✅ Fully Implemented   | ✅ API (ReportsController) |
| Summary Reports     | 6     | ✅ Fully Implemented   | ✅ API (ReportsController) |
| Reed Space Reports  | 5     | ✅ Fully Implemented   | ✅ API (ReportsController) |
| Average Reports     | 9     | ✅ Fully Implemented   | ✅ API (ReportsController) |
| **TOTAL**           | **46**| **100% Complete**     | **100% Integrated** |

---

## Category 1: Core Reports (Rewritten from Mock to API)

| Report Title | Source File | API Endpoint | Notes |
|---|---|---|---|
| **Group-wise Report** | `GroupWiseReport.tsx` | `/api/Reports/group-wise` | Grouped by Shed, expandable cards |
| **E-Shed & Jacquard** | `EShedJacquardReport.tsx` | `/api/Reports/e-shed-jacquard` | Grouped by Loom Type, Charts |
| **Knotting & Gaitting**| `KnottingGaittingReport.tsx`| `/api/Reports/knotting-gaitting`| Manual entry dialog |
| **Machine-wise** | `MachineWiseReport.tsx` | `/api/Reports/machine-wise` | Shift totals per machine |
| **Detention** | `DetentionReport.tsx` | `/api/Reports/detentions` | Stop minutes & reasons |
| **Monthly Loom** | `MonthlyLoomReport.tsx` | `/api/Reports/monthly-loom` | Day-wise production line chart |
| **Sort Production** | `SortProductionReport.tsx` | `/api/Reports/sort-production` | Sort-wise efficiency |
| **Sort RPM** | `SortRPMReport.tsx` | `/api/Reports/sort-rpm` | Actual vs Standard RPM |
| **Shift-wise** | `ShiftWiseReport.tsx` | *(Aggregated from Machine-wise)* | No direct endpoint; client-side aggregation |

## Category 2: Count & Loom Details (Restored from 13d18edb)

| Report Title | Route | API Endpoint (Type) |
|---|---|---|
| **Weft Count Wise** | `/reports/weft-count-wise` | `/api/Reports/count-loom/weft-count-wise` |
| **Weft Loom Number** | `/reports/weft-loom-number` | `/api/Reports/count-loom/weft-loom-number` |
| **Loom Program** | `/reports/loom-program` | `/api/Reports/count-loom/loom-program` |
| **Loom Details** | *(Tab in CountReports)* | `/api/Reports/count-loom/loom-details` |

## Category 3: Technical Reports (Restored from 13d18edb)

| Report Title | Component | API Endpoint |
|---|---|---|
| **Sort Wise Summary** | `TechnicalReports.tsx` | `/api/Reports/sort-summary` (mapped to count-loom/sort-summary) |
| **Weave Wise** | `TechnicalReports.tsx` | `/api/Reports/technical/weave` (mapped to count-loom/weave-wise) |
| **Frame Wise** | `TechnicalReports.tsx` | `/api/Reports/technical/frame` |
| **AGS Details** | `TechnicalReports.tsx` | `/api/Reports/technical/ags` |
| **Name Selvedge** | `TechnicalReports.tsx` | `/api/Reports/technical/selvedge` |

## Category 4: Average Reports (Restored from 3a8bddeb)

| Report Title | Component | API Endpoint |
|---|---|---|
| **Average (Count, GLM, GSM)** | `AverageReportsPage.tsx` | `/api/Reports/averages` |
| **Technical Averages (EPI, PPI)**| `TechnicalAverageReportsPage.tsx` | `/api/Reports/count-loom/avg-epi`, etc. |

## Category 5: Summary & Reed Space (Restored from c64a9809)

| Report Title | Component | API Endpoint |
|---|---|---|
| **Summary Reports** | `SummaryReportsPage.tsx` | `/api/Reports/summary` |
| **Reed Space Reports** | `ReedSpaceReportsPage.tsx`| `/api/Reports/reed-space` |

---

## Other Components
- `Dashboard.tsx`: Connected to `/api/Reports/dashboard`
- **ShiftEfficiencyReport.tsx**: ✅ API (`/api/Reports/dashboard` -> `shiftPerformance`)
- **MajorDetentionsReport.tsx**: ✅ API (`/api/Reports/dashboard` -> `majorDetentions`)
