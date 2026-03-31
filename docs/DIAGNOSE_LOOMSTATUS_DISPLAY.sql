-- ============================================================================
-- LoomStatus Display Issue - Diagnostic Queries
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. Check What Dates Exist in LoomStatus Table
-- ----------------------------------------------------------------------------
SELECT DISTINCT 
    ProductionDate,
    COUNT(*) as RecordCount,
    MIN(LoomNo) as MinLoom,
    MAX(LoomNo) as MaxLoom,
    STRING_AGG(DISTINCT SortNo, ', ') as SortNumbers
FROM LoomStatus
GROUP BY ProductionDate
ORDER BY ProductionDate DESC;

-- ----------------------------------------------------------------------------
-- 2. Check Most Recent Records
-- ----------------------------------------------------------------------------
SELECT TOP 20 *
FROM LoomStatus
ORDER BY CreatedAt DESC, ProductionDate DESC;

-- ----------------------------------------------------------------------------
-- 3. Check if Today's Date Has Data
-- ----------------------------------------------------------------------------
DECLARE @Today DATE = CAST(GETDATE() AS DATE);

SELECT 
    @Today as SelectedDate,
    COUNT(*) as RecordCountForToday
FROM LoomStatus
WHERE ProductionDate = @Today;

-- ----------------------------------------------------------------------------
-- 4. Find Date Mismatch
-- ----------------------------------------------------------------------------
-- This shows if the frontend date format doesn't match database
SELECT 
    ProductionDate,
    CONVERT(VARCHAR, ProductionDate, 120) as ISO_Format,
    CONVERT(VARCHAR, ProductionDate, 101) as US_Format,
    COUNT(*) as Count
FROM LoomStatus
GROUP BY ProductionDate
ORDER BY ProductionDate DESC;

-- ----------------------------------------------------------------------------
-- 5. Check for NULL or Invalid Dates
-- ----------------------------------------------------------------------------
SELECT 
    COUNT(*) as NullDateRecords
FROM LoomStatus
WHERE ProductionDate IS NULL;

-- ----------------------------------------------------------------------------
-- 6. Sample Data by Date
-- ----------------------------------------------------------------------------
SELECT TOP 5
    ProductionDate,
    LoomNo,
    SortNo,
    EPI,
    PPI,
    Description,
    CreatedAt
FROM LoomStatus
ORDER BY ProductionDate DESC, LoomNo;

-- ----------------------------------------------------------------------------
-- 7. Update All Records to Today's Date (IF NEEDED)
-- USE WITH CAUTION - ONLY FOR TESTING!
-- ----------------------------------------------------------------------------
/*
-- Preview what will change
SELECT 
    ProductionDate as OldDate,
    CAST(GETDATE() AS DATE) as NewDate,
    COUNT(*) as AffectedRows
FROM LoomStatus
GROUP BY ProductionDate;

-- Execute update (uncomment with caution!)
-- UPDATE LoomStatus
-- SET ProductionDate = CAST(GETDATE() AS DATE)
-- WHERE ProductionDate <> CAST(GETDATE() AS DATE);
*/

-- ----------------------------------------------------------------------------
-- 8. Check Backend Logs for Actual Query
-- ----------------------------------------------------------------------------
-- Run this query to see what date the frontend is actually sending:
-- Check browser Network tab for the actual API call:
-- GET http://localhost:5178/api/loomstatus?date=YYYY-MM-DD

PRINT 'Check the browser Network tab to see what date is being sent';
PRINT 'Then compare with dates available in the table above';
