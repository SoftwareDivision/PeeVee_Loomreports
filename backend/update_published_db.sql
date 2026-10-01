-- Script to update published SQL Server database (PeeVeeReports)
-- Adds missing columns to DetentionData table

USE PeeVeeReports;
GO

IF EXISTS (SELECT 1 FROM INFORMATION_SCHEMA.TABLES WHERE TABLE_NAME = 'DetentionData')
BEGIN
    IF NOT EXISTS (SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_NAME = 'DetentionData' AND COLUMN_NAME = 'ReKnotting')
    BEGIN
        ALTER TABLE [DetentionData] ADD [ReKnotting] DECIMAL(18, 2) NULL;
        PRINT 'Added ReKnotting column to DetentionData.';
    END
    ELSE
    BEGIN
        PRINT 'ReKnotting column already exists.';
    END

    IF NOT EXISTS (SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_NAME = 'DetentionData' AND COLUMN_NAME = 'Maintenance')
    BEGIN
        ALTER TABLE [DetentionData] ADD [Maintenance] DECIMAL(18, 2) NULL;
        PRINT 'Added Maintenance column to DetentionData.';
    END

    IF NOT EXISTS (SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_NAME = 'DetentionData' AND COLUMN_NAME = 'ReedChange')
    BEGIN
        ALTER TABLE [DetentionData] ADD [ReedChange] DECIMAL(18, 2) NULL;
        PRINT 'Added ReedChange column to DetentionData.';
    END
END
GO
