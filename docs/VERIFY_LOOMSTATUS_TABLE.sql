-- ============================================================================
-- Verify LoomStatus Table in PeeVeeReports Database
-- ============================================================================
-- Server: SOFTLAP-2
-- Database: PeeVeeReports
-- ============================================================================

USE PeeVeeReports;
GO

-- ----------------------------------------------------------------------------
-- 1. Check if LoomStatus Table Exists
-- ----------------------------------------------------------------------------
IF EXISTS (SELECT * FROM sys.tables WHERE name = 'LoomStatus')
    PRINT '✓ LoomStatus table exists';
ELSE
    PRINT '✗ LoomStatus table does NOT exist - needs to be created';
GO

-- ----------------------------------------------------------------------------
-- 2. Check LoomStatus Table Structure
-- ----------------------------------------------------------------------------
SELECT 
    COLUMN_NAME,
    DATA_TYPE,
    CHARACTER_MAXIMUM_LENGTH,
    NUMERIC_PRECISION,
    NUMERIC_SCALE,
    IS_NULLABLE
FROM INFORMATION_SCHEMA.COLUMNS
WHERE TABLE_NAME = 'LoomStatus'
ORDER BY ORDINAL_POSITION;
GO

-- ----------------------------------------------------------------------------
-- 3. Count Records in LoomStatus
-- ----------------------------------------------------------------------------
SELECT COUNT(*) as TotalRecords FROM LoomStatus;
GO

-- ----------------------------------------------------------------------------
-- 4. View Sample Data
-- ----------------------------------------------------------------------------
SELECT TOP 10 
    LoomStatusId,
    ProductionDate,
    LoomNo,
    SortNo,
    EPI,
    PPI,
    Description,
    CreatedAt,
    UpdatedAt
FROM LoomStatus
ORDER BY ProductionDate DESC, CreatedAt DESC;
GO

-- ----------------------------------------------------------------------------
-- 5. Check Available Production Dates
-- ----------------------------------------------------------------------------
SELECT DISTINCT 
    ProductionDate,
    COUNT(*) as RecordCount
FROM LoomStatus
GROUP BY ProductionDate
ORDER BY ProductionDate DESC;
GO

-- ----------------------------------------------------------------------------
-- 6. Check if SortMaster Table Exists (needed for EPI/PPI lookup)
-- ----------------------------------------------------------------------------
IF EXISTS (SELECT * FROM sys.tables WHERE name = 'SortMaster')
    PRINT '✓ SortMaster table exists';
ELSE
    PRINT '✗ SortMaster table does NOT exist - EPI/PPI auto-population will fail';
GO

-- ----------------------------------------------------------------------------
-- 7. Check SortMaster Data (if exists)
-- ----------------------------------------------------------------------------
SELECT TOP 5 
    SortId,
    SortNo,
    EndsInch1 as EPI,
    PicksInch1 as PPI
FROM SortMaster
ORDER BY SortNo;
GO

-- ----------------------------------------------------------------------------
-- 8. Test Join Query (same as API endpoint)
-- ----------------------------------------------------------------------------
SELECT TOP 10
    ls.LoomStatusId,
    ls.ProductionDate,
    ls.LoomNo,
    ls.SortNo,
    ls.EPI,
    ls.PPI,
    ls.Description,
    lm.WvgShed as LoomShed,
    lm.LoomType
FROM LoomStatus ls
LEFT JOIN LoomMaster lm ON ls.LoomNo = lm.LoomNo
ORDER BY ls.ProductionDate DESC, ls.LoomNo;
GO

-- ----------------------------------------------------------------------------
-- 9. Create LoomStatus Table (IF NOT EXISTS)
-- ----------------------------------------------------------------------------
/*
IF NOT EXISTS (SELECT * FROM sys.tables WHERE name = 'LoomStatus')
BEGIN
    CREATE TABLE LoomStatus (
        LoomStatusId INT IDENTITY(1,1) PRIMARY KEY,
        ProductionDate DATE NOT NULL,
        LoomNo INT NOT NULL,
        SortNo NVARCHAR(100) NOT NULL,
        EPI DECIMAL(18,2) NULL,
        PPI DECIMAL(18,2) NULL,
        Description NVARCHAR(MAX) NULL,
        CreatedAt DATETIME2 NOT NULL DEFAULT GETUTCDATE(),
        UpdatedAt DATETIME2 NULL,
        
        -- Foreign keys
        CONSTRAINT FK_LoomStatus_LoomMaster FOREIGN KEY (LoomNo) REFERENCES LoomMaster(LoomNo),
        CONSTRAINT FK_LoomStatus_SortMaster FOREIGN KEY (SortNo) REFERENCES SortMaster(SortNo)
    );
    
    -- Create unique index (one record per loom per date)
    CREATE UNIQUE INDEX IX_LoomStatus_ProductionDate_LoomNo 
    ON LoomStatus(ProductionDate, LoomNo);
    
    -- Create performance indexes
    CREATE INDEX IX_LoomStatus_ProductionDate ON LoomStatus(ProductionDate);
    CREATE INDEX IX_LoomStatus_LoomNo ON LoomStatus(LoomNo);
    CREATE INDEX IX_LoomStatus_SortNo ON LoomStatus(SortNo);
    
    PRINT '✓ LoomStatus table created successfully';
END
ELSE
BEGIN
    PRINT 'ℹ LoomStatus table already exists';
END
GO
*/

-- ----------------------------------------------------------------------------
-- 10. Diagnostic Information
-- ----------------------------------------------------------------------------
PRINT 'Database: PeeVeeReports';
PRINT 'Server: SOFTLAP-2';
PRINT 'Check completed at: ' + CONVERT(VARCHAR, GETDATE(), 120);
GO
