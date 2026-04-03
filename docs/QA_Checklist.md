# PeeVee Loom Reports - Comprehensive System QA Checklist

This document serves as the master checklist to verify that all modules, reports, and administrative panels are fully functional and respect recent architectural, UI, and backend data integrity rules.

## 1. Universal Report Page Standards
*For every report listed in Section 2, strictly verify the following criteria:*

- [ ] **Print Formatting:**
  - [ ] Generates clean, ledger-style HTML tables when printing (`Ctrl+P`).
  - [ ] Graphs, Pie Charts, and unneeded UI components vanish upon print.
  - [ ] Utilizes compact data typesetting (`10px` font, dense `2px/4px` padding) avoiding `Tailwind` padding bleed.
  - [ ] Prints accurately over 1-2 pages vertically/horizontally rather than cropping natively.
- [ ] **Export to Excel:**
  - [ ] Triggering "Export" generates an accurately named `.xlsx` preserving the identical filtered datagrid columns without formatting corruption.
- [ ] **Data Integrity (Excel Importing):**
  - [ ] Defensively blocks entirely blank `.xlsx` documents.
  - [ ] Triggers specific `row-level` Toast error alerts if `LoomNo` maps to non-existent machines in the `LoomMaster`.
  - [ ] Validates `Shift` columns enforce `"A"`, `"B"`, or `"C"` securely.
  - [ ] Retains original raw `YYYY-MM-DD` Excel dates without secretly applying local UTC Timezone offsets locally.
- [ ] **API & Backend Connectivity:**
  - [ ] Component successfully resolves `200 OK` from expected `/api/Reports/X` endpoints without hidden 500 crashes or infinite fetching.
- [ ] **Search & Filtering:**
  - [ ] Date ranges intelligently render historical datasets successfully.
  - [ ] Changing 'Shift' or 'Shed' dropdowns cleanly updates the data array instantly.
  - [ ] Client-side Global Search instantly masks rows unmatching the text typed.
- [ ] **Responsiveness:**
  - [ ] Interactive `DataTables` generate horizontal scrollbars gracefully on mobile devices preventing physical screen overflow.
  - [ ] Graphs dynamically rescale bounding limits respecting `.recharts-responsive-container`.
- [ ] **Math & Data Validation:**
  - [ ] Standard calculations (`Efficiency`, `Avg RPM`, `Avg Pick`, `Total Production`) evaluate flawlessly utilizing cached formulas circumventing N+1 SQL queries.

---

## 2. Core Reports Checklist

### General Production
- [ ] `MonthlyLoomReport`
- [ ] `GroupWiseReport`
- [ ] `ShiftWiseReport`
- [ ] `SortProductionReport`
- [ ] `SortRPMReport`

### Maintenance & Technical
- [ ] `KnottingGaittingReport` *(Import enabled)*
- [ ] `MachineWiseReport` *(Import enabled)*
- [ ] `DetentionReport` *(Import enabled)*
- [ ] `MajorDetentionsReport`

### Shed & Efficiency Overviews
- [ ] `EShedJacquardReport`
- [ ] `ShiftEfficiencyReport`
- [ ] `AverageReportsPage` (EPI, PPI combined)
- [ ] `ReedSpaceReportsPage`
- [ ] `SummaryReportsPage`
- [ ] `ShedWiseSummaryReport`

### Specialty Sorts
- [ ] `WeftCountWiseReport`
- [ ] `WeftLoomNumberReport`
- [ ] `LoomDetailsReportPage`
- [ ] `TechnicalReports` (Sort Summary, Loom Type, Weave Wise, Frame Wise, AGS Details, Name Selvedge)
- [ ] `TechnicalAverageReportsPage` (Avg EPI, Avg PPI, Avg Reed Count)

---

## 3. System Masters Checklist

All underlying operational mappings should handle basic mapping updates efficiently without schema mismatches.
- [ ] `LoomMaster` (Updates loom availability effectively)
- [ ] `SortMaster` (Manages active sorting profiles seamlessly)
- [ ] `ShiftMaster` (Parses 24-H Time inputs explicitly without random AM/PM `.NET` coercion)
- [ ] `FormulaMaster` (Modifications here actively recalculate Efficiency algorithms universally without server rebooting)

---

## 4. Administration & Security Checklist

Confirm enterprise environment structures execute efficiently natively preventing unauthorized bypasses.
- [ ] **User Management** 
  - [ ] Can Create, Edit, and Ban operational user accounts.
- [ ] **Role Management** 
  - [ ] Explicitly limits specific Navigation Routes correctly dropping unapproved buttons.
- [ ] **System Auditing**
  - [ ] `UserLogsPage` successfully tracks and lists user CRUD actions and API imports identically mapping identity traces continuously.
