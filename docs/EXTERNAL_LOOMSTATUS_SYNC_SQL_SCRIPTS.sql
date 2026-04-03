-- ============================================================================
-- External LoomStatus Sync - SQL Verification Scripts
-- ============================================================================
-- These scripts help verify the external sync implementation
-- Run these in SQL Server Management Studio or Azure Data Studio
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. Check Recent LoomStatus Records
-- ----------------------------------------------------------------------------
-- View the most recently inserted/updated records
SELECT TOP 20 
    ls.LoomStatusId,
    ls.ProductionDate,
    ls.LoomNo,
    ls.SortNo,
    ls.EPI,
    ls.PPI,
    ls.Description,
    ls.CreatedAt,
    ls.UpdatedAt
FROM LoomStatus ls
ORDER BY ls.CreatedAt DESC;

-- ----------------------------------------------------------------------------
-- 2. Verify EPI/PPI Population from SortMaster
-- ----------------------------------------------------------------------------
-- Confirm that EPI and PPI values match SortMaster
SELECT TOP 20
    ls.LoomStatusId,
    ls.ProductionDate,
    ls.LoomNo,
    ls.SortNo,
    ls.EPI AS LoomStatusEPI,
    sm.EndsInch1 AS SortMasterEPI,
    ls.PPI AS LoomStatusPPI,
    sm.PicksInch1 AS SortMasterPPI,
    CASE 
        WHEN ls.EPI = sm.EndsInch1 AND ls.PPI = sm.PicksInch1 THEN '✓ Match'
        ELSE '✗ Mismatch'
    END AS ValidationStatus
FROM LoomStatus ls
INNER JOIN SortMaster sm ON ls.SortNo = sm.SortNo
ORDER BY ls.CreatedAt DESC;

-- ----------------------------------------------------------------------------
-- 3. Find Records with Missing EPI/PPI
-- ----------------------------------------------------------------------------
-- Identify records where EPI or PPI is NULL (might indicate missing SortMaster)
SELECT 
    ls.LoomStatusId,
    ls.ProductionDate,
    ls.LoomNo,
    ls.SortNo,
    ls.EPI,
    ls.PPI,
    ls.Description
FROM LoomStatus ls
WHERE ls.EPI IS NULL OR ls.PPI IS NULL
ORDER BY ls.ProductionDate DESC, ls.LoomNo;

-- ----------------------------------------------------------------------------
-- 4. Check for Duplicate Records
-- ----------------------------------------------------------------------------
-- Should return no rows (unique constraint on ProductionDate + LoomNo)
SELECT 
    ls.ProductionDate,
    ls.LoomNo,
    COUNT(*) as DuplicateCount
FROM LoomStatus ls
GROUP BY ls.ProductionDate, ls.LoomNo
HAVING COUNT(*) > 1
ORDER BY DuplicateCount DESC;

-- ----------------------------------------------------------------------------
-- 5. Daily Summary Statistics
-- ----------------------------------------------------------------------------
-- Get record counts per production date
SELECT 
    ls.ProductionDate,
    COUNT(*) as TotalRecords,
    COUNT(DISTINCT ls.LoomNo) as UniqueLooms,
    COUNT(DISTINCT ls.SortNo) as UniqueSorts,
    AVG(ls.EPI) as AvgEPI,
    AVG(ls.PPI) as AvgPPI,
    MIN(ls.CreatedAt) as FirstRecord,
    MAX(ls.UpdatedAt) as LastUpdate
FROM LoomStatus ls
GROUP BY ls.ProductionDate
ORDER BY ls.ProductionDate DESC;

-- ----------------------------------------------------------------------------
-- 6. Records by Sort Number
-- ----------------------------------------------------------------------------
-- See how many looms are using each sort
SELECT 
    ls.SortNo,
    sm.EndsInch1 as EPI,
    sm.PicksInch1 as PPI,
    sm.Weave,
    COUNT(*) as LoomCount,
    STRING_AGG(CAST(ls.LoomNo AS VARCHAR), ', ') WITHIN GROUP (ORDER BY ls.LoomNo) as LoomNumbers
FROM LoomStatus ls
LEFT JOIN SortMaster sm ON ls.SortNo = sm.SortNo
GROUP BY ls.SortNo, sm.EndsInch1, sm.PicksInch1, sm.Weave
ORDER BY LoomCount DESC;

-- ----------------------------------------------------------------------------
-- 7. Audit Trail - External Sync Operations
-- ----------------------------------------------------------------------------
-- View sync operation logs
SELECT TOP 20
    ul.UserLogId,
    ul.UserId,
    u.Name as UserName,
    ul.Action,
    ul.Details,
    ul.Timestamp
FROM UserLogs ul
LEFT JOIN Users u ON ul.UserId = u.Id
WHERE ul.Action LIKE '%ExternalSync%'
   OR ul.Details LIKE '%external API%'
ORDER BY ul.Timestamp DESC;

-- ----------------------------------------------------------------------------
-- 8. Compare Before/After Sync
-- ----------------------------------------------------------------------------
-- If you have a backup table, compare records
-- Uncomment and modify table name as needed
/*
SELECT 
    COALESCE(b.LoomStatusId, a.LoomStatusId) as Id,
    a.ProductionDate,
    a.LoomNo,
    a.SortNo as BeforeSync,
    b.SortNo as AfterSync,
    a.EPI as BeforeEPI,
    b.EPI as AfterEPI,
    a.PPI as BeforePPI,
    b.PPI as AfterPPI
FROM LoomStatus_Backup_Old b
FULL OUTER JOIN LoomStatus a ON b.LoomStatusId = a.LoomStatusId
WHERE a.SortNo != b.SortNo 
   OR a.EPI != b.EPI 
   OR a.PPI != b.PPI
ORDER BY a.ProductionDate DESC;
*/

-- ----------------------------------------------------------------------------
-- 9. Data Quality Check
-- ----------------------------------------------------------------------------
-- Comprehensive validation of synced data
SELECT 
    ls.LoomStatusId,
    ls.ProductionDate,
    ls.LoomNo,
    ls.SortNo,
    ls.EPI,
    ls.PPI,
    ls.Description,
    -- Validation checks
    CASE 
        WHEN ls.SortNo IS NULL OR ls.SortNo = '' THEN 'Missing SortNo'
        WHEN ls.EPI IS NULL THEN 'Missing EPI'
        WHEN ls.PPI IS NULL THEN 'Missing PPI'
        WHEN NOT EXISTS (SELECT 1 FROM SortMaster sm WHERE sm.SortNo = ls.SortNo) 
            THEN 'SortMaster Not Found'
        WHEN NOT EXISTS (SELECT 1 FROM LoomMaster lm WHERE lm.LoomNo = ls.LoomNo) 
            THEN 'LoomMaster Not Found'
        ELSE '✓ Valid'
    END as ValidationResult
FROM LoomStatus ls
WHERE ls.CreatedAt >= DATEADD(DAY, -7, GETUTCDATE()) -- Last 7 days
ORDER BY ls.CreatedAt DESC;

-- ----------------------------------------------------------------------------
-- 10. Performance Analysis
-- ----------------------------------------------------------------------------
-- Check indexing effectiveness
SELECT 
    OBJECT_NAME(s.object_id) as TableName,
    i.name as IndexName,
    s.user_seeks,
    s.user_scans,
    s.user_lookups,
    s.user_updates,
    CAST((s.user_seeks + s.user_scans + s.user_lookups) * 100.0 / 
         NULLIF(s.user_seeks + s.user_scans + s.user_lookups + s.user_updates, 0) 
         AS DECIMAL(10,2)) as ReadEfficiencyRatio
FROM sys.dm_db_index_usage_stats s
INNER JOIN sys.indexes i ON s.object_id = i.object_id AND s.index_id = i.index_id
WHERE OBJECT_NAME(s.object_id) = 'LoomStatus'
ORDER BY s.user_seeks DESC;

-- ----------------------------------------------------------------------------
-- 11. Sync Results Summary
-- ----------------------------------------------------------------------------
-- Create a temporary summary table for analysis
CREATE TABLE #SyncSummary (
    ProductionDate DATE,
    TotalRecords INT,
    RecordsWithEPI INT,
    RecordsWithPPI INT,
    AvgEPI DECIMAL(18,2),
    AvgPPI DECIMAL(18,2),
    UniqueSorts INT,
    UniqueLooms INT
);

INSERT INTO #SyncSummary
SELECT 
    ProductionDate,
    COUNT(*) as TotalRecords,
    SUM(CASE WHEN EPI IS NOT NULL THEN 1 ELSE 0 END) as RecordsWithEPI,
    SUM(CASE WHEN PPI IS NOT NULL THEN 1 ELSE 0 END) as RecordsWithPPI,
    AVG(EPI) as AvgEPI,
    AVG(PPI) as AvgPPI,
    COUNT(DISTINCT SortNo) as UniqueSorts,
    COUNT(DISTINCT LoomNo) as UniqueLooms
FROM LoomStatus
GROUP BY ProductionDate
ORDER BY ProductionDate DESC;

SELECT * FROM #SyncSummary;
DROP TABLE #SyncSummary;

-- ----------------------------------------------------------------------------
-- 12. Foreign Key Integrity Check
-- ----------------------------------------------------------------------------
-- Ensure all foreign keys reference valid records
SELECT 
    'Orphaned SortNo References' as IssueType,
    ls.LoomStatusId,
    ls.SortNo,
    'SortMaster' as MissingTable
FROM LoomStatus ls
LEFT JOIN SortMaster sm ON ls.SortNo = sm.SortNo
WHERE sm.SortNo IS NULL AND ls.SortNo IS NOT NULL

UNION ALL

SELECT 
    'Orphaned LoomNo References' as IssueType,
    ls.LoomStatusId,
    CAST(ls.LoomNo AS VARCHAR) as SortNo,
    'LoomMaster' as MissingTable
FROM LoomStatus ls
LEFT JOIN LoomMaster lm ON ls.LoomNo = lm.LoomNo
WHERE lm.LoomNo IS NULL AND ls.LoomNo IS NOT NULL
ORDER BY IssueType, LoomStatusId;

-- ----------------------------------------------------------------------------
-- 13. Recent Changes (Last 24 Hours)
-- ----------------------------------------------------------------------------
-- Track recent inserts and updates
SELECT 
    ls.LoomStatusId,
    ls.ProductionDate,
    ls.LoomNo,
    ls.SortNo,
    ls.EPI,
    ls.PPI,
    ls.Description,
    ls.CreatedAt,
    ls.UpdatedAt,
    CASE 
        WHEN DATEDIFF(MINUTE, ls.CreatedAt, GETUTCDATE()) < 60 THEN 'Just created'
        WHEN DATEDIFF(MINUTE, ls.UpdatedAt, GETUTCDATE()) < 60 THEN 'Just updated'
        ELSE 'Older change'
    END as ChangeRecency
FROM LoomStatus ls
WHERE ls.CreatedAt >= DATEADD(HOUR, -24, GETUTCDATE())
   OR ls.UpdatedAt >= DATEADD(HOUR, -24, GETUTCDATE())
ORDER BY ls.UpdatedAt DESC, ls.CreatedAt DESC;

-- ----------------------------------------------------------------------------
-- 14. Cleanup Script (Use with Caution!)
-- ----------------------------------------------------------------------------
-- Delete test records or specific date range
-- WARNING: This will permanently delete data!
/*
BEGIN TRANSACTION;

-- Preview what will be deleted
SELECT COUNT(*) as RecordsToDelete
FROM LoomStatus
WHERE ProductionDate = '2026-03-25'; -- Change date as needed

-- If count looks correct, uncomment the DELETE
-- DELETE FROM LoomStatus
-- WHERE ProductionDate = '2026-03-25';

-- Review then commit or rollback
-- COMMIT TRANSACTION;
-- ROLLBACK TRANSACTION;
*/

-- ----------------------------------------------------------------------------
-- 15. Backup Current State
-- ----------------------------------------------------------------------------
-- Create a backup table before running sync operations
/*
DECLARE @BackupSuffix NVARCHAR(50) = CONVERT(NVARCHAR, GETDATE(), 112) + '_' + 
                                      REPLACE(CONVERT(NVARCHAR, GETDATE(), 108), ':', '');

DECLARE @BackupTableName NVARCHAR(100) = 'LoomStatus_Backup_' + @BackupSuffix;

DECLARE @SQL NVARCHAR(MAX) = 'SELECT * INTO ' + @BackupTableName + ' FROM LoomStatus';

EXEC sp_executesql @SQL;

PRINT 'Backup created: ' + @BackupTableName;
*/

-- ----------------------------------------------------------------------------
-- 16. Sample Data Generator (for Testing)
-- ----------------------------------------------------------------------------
-- Insert test data manually (if external API is not available)
/*
INSERT INTO LoomStatus (ProductionDate, LoomNo, SortNo, EPI, PPI, Description, CreatedAt)
VALUES 
    ('2026-03-25', 999, 'TEST001', 144.00, 96.00, 'Test Record 1', GETUTCDATE()),
    ('2026-03-25', 998, 'TEST002', 120.50, 88.25, 'Test Record 2', GETUTCDATE())
ON DUPLICATE KEY UPDATE
    SortNo = VALUES(SortNo),
    EPI = VALUES(EPI),
    PPI = VALUES(PPI),
    Description = VALUES(Description),
    UpdatedAt = GETUTCDATE();
*/

-- ----------------------------------------------------------------------------
-- 17. Index Maintenance
-- ----------------------------------------------------------------------------
-- Check index fragmentation on LoomStatus table
SELECT 
    OBJECT_NAME(ips.object_id) AS TableName,
    i.name AS IndexName,
    ips.avg_fragmentation_in_percent,
    ips.page_count,
    CASE 
        WHEN ips.avg_fragmentation_in_percent > 30 THEN 'REBUILD'
        WHEN ips.avg_fragmentation_in_percent > 5 THEN 'REORGANIZE'
        ELSE 'OK'
    END as RecommendedAction
FROM sys.dm_db_index_physical_stats(DB_ID(), NULL, NULL, NULL, 'LIMITED) ips
INNER JOIN sys.indexes i ON ips.object_id = i.object_id AND ips.index_id = i.index_id
WHERE OBJECT_NAME(ips.object_id) = 'LoomStatus'
ORDER BY ips.avg_fragmentation_in_percent DESC;

-- ----------------------------------------------------------------------------
-- 18. Space Usage
-- ----------------------------------------------------------------------------
-- Check table size and growth
SELECT 
    t.NAME AS TableName,
    p.rows AS RowCounts,
    SUM(a.total_pages) * 8 AS TotalSpaceKB,
    SUM(a.used_pages) * 8 AS UsedSpaceKB,
    (SUM(a.total_pages) - SUM(a.used_pages)) * 8 AS UnusedSpaceKB
FROM sys.tables t
INNER JOIN sys.indexes i ON t.OBJECT_ID = i.object_id
INNER JOIN sys.partitions p ON i.object_id = p.OBJECT_ID AND i.index_id = p.index_id
INNER JOIN sys.allocation_units a ON p.partition_id = a.container_id
WHERE t.NAME = 'LoomStatus'
GROUP BY t.Name, p.Rows
ORDER BY TotalSpaceKB DESC;

-- ============================================================================
-- End of Verification Scripts
-- ============================================================================
