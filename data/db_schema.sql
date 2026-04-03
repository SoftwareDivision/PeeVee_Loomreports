-- Database Schema for PeeVee Loom Reports
-- Tables: Users, LoomMaster, SortMaster, DailyProduction

-- Create Users Table
CREATE TABLE Users (
    UserId INT IDENTITY(1,1) PRIMARY KEY,
    Username NVARCHAR(50) NOT NULL UNIQUE,
    PasswordHash NVARCHAR(255) NOT NULL,
    Role NVARCHAR(20) NOT NULL, -- Examples: 'Admin', 'Operator', 'Manager'
    Email NVARCHAR(100),
    CreatedAt DATETIME DEFAULT GETDATE(),
    IsActive BIT DEFAULT 1
);
GO

-- Create LoomMaster Table
-- Stores static information about each loom
CREATE TABLE LoomMaster (
    LoomId INT IDENTITY(1,1) PRIMARY KEY, -- Internal PK
    Section NVARCHAR(50),
    LoomNo INT NOT NULL UNIQUE, -- The identifier used in production reports (e.g., 613, 1, 2, 3)
    Description NVARCHAR(255),
    Frame NVARCHAR(50),
    LycraAttachment NVARCHAR(10), -- 'YES'/'NO' or similar
    SpecialFeature NVARCHAR(255)
);
GO

-- Create SortMaster Table
-- Stores detailed information about fabric sorts/styles
CREATE TABLE SortMaster (
    SortId INT IDENTITY(1,1) PRIMARY KEY, -- Internal PK
    SortNo NVARCHAR(50) NOT NULL UNIQUE, -- The main identifier used in reports (e.g., '980884')
    
    -- Warp Details
    WarpCount1 NVARCHAR(50),
    WarpYarnType1 NVARCHAR(50),
    WarpMaterial1 NVARCHAR(50),
    WarpBlendPer1 NVARCHAR(50),
    WarpCount2 NVARCHAR(50),
    WarpYarnType2 NVARCHAR(50),
    WarpMaterial2 NVARCHAR(50),
    WarpBlendPer2 NVARCHAR(50),
    
    -- Weft Details
    WeftCount1 NVARCHAR(50),
    WeftYarnType1 NVARCHAR(50),
    WeftMaterial1 NVARCHAR(50),
    WeftBlendPer1 NVARCHAR(50),
    WeftCount2 NVARCHAR(50),
    WeftYarnType2 NVARCHAR(50),
    WeftMaterial2 NVARCHAR(50),
    WeftBlendPer2 NVARCHAR(50),
    WeftCount3 NVARCHAR(50),
    WeftYarnType3 NVARCHAR(50),
    WeftMaterial3 NVARCHAR(50),
    WeftBlendPer3 NVARCHAR(50),
    
    -- Technical Specifications
    EndsInch1 FLOAT,
    EndsInch2 FLOAT,
    ReedCount NVARCHAR(50),
    NoOfEndsDent NVARCHAR(50),
    PicksInch1 FLOAT,
    PicksInch2 FLOAT,
    PicksInch3 FLOAT,
    ReedSpace NVARCHAR(50),
    Weave NVARCHAR(50),
    Direction NVARCHAR(50),
    UnsizedGlm FLOAT,
    UnsizedGsm FLOAT,
    HsnCode NVARCHAR(50),
    Remarks NVARCHAR(MAX)
);
GO

-- Create ShiftMaster Table
CREATE TABLE ShiftMaster (
    ShiftId INT IDENTITY(1,1) PRIMARY KEY,
    ShiftName NVARCHAR(10) NOT NULL UNIQUE, -- 'A', 'B', 'C'
    StartTime TIME,
    EndTime TIME
);
GO

-- Create DailyProduction Table
-- Stores daily production data per loom per shift
CREATE TABLE DailyProduction (
    ProductionId INT IDENTITY(1,1) PRIMARY KEY,
    ProductionDate DATE NOT NULL,
    ShiftName NVARCHAR(10) NOT NULL, -- 'A', 'B', 'C'
    
    LoomNo INT NOT NULL, -- Foreign Key to LoomMaster.LoomNo
    SortNo NVARCHAR(50), -- Typically links to SortMaster.SortNo, but storing as string to allow unlisted sorts
    
    BeamNo NVARCHAR(50),
    RPM INT,
    Efficiency FLOAT,
    RunMinutes FLOAT,
    StopMinutes FLOAT,
    ProductionPick FLOAT, -- 'prodpick'
    ProductionMeters FLOAT, -- 'production'
    
    CreatedAt DATETIME DEFAULT GETDATE(),
    
    -- Constraints
    -- Ensure unique record per loom per shift per date? 
    -- CONSTRAINT UQ_DailyProduction_Loom_Date_Shift UNIQUE (LoomNo, ProductionDate, ShiftName),
    
    CONSTRAINT FK_DailyProduction_LoomMaster FOREIGN KEY (LoomNo) REFERENCES LoomMaster(LoomNo),
    CONSTRAINT FK_DailyProduction_ShiftMaster FOREIGN KEY (ShiftName) REFERENCES ShiftMaster(ShiftName)
    -- Note: Not enforcing FK on SortNo strictly due to potential missing master data, but ideally:
    -- CONSTRAINT FK_DailyProduction_SortMaster FOREIGN KEY (SortNo) REFERENCES SortMaster(SortNo)
);
GO

-- Create Index for faster querying on date ranges
CREATE INDEX IX_DailyProduction_Date ON DailyProduction(ProductionDate);
CREATE INDEX IX_DailyProduction_Loom ON DailyProduction(LoomNo);
CREATE INDEX IX_SortMaster_SortNo ON SortMaster(SortNo);
GO

-- Create LoomStatus Table
-- Stores date-specific loom status with EPI, PPI tracking
CREATE TABLE LoomStatus (
    LoomStatusId INT IDENTITY(1,1) PRIMARY KEY,
    ProductionDate DATE NOT NULL,
    LoomNo INT NOT NULL,
    SortNo NVARCHAR(50) NOT NULL,
    
    -- EPI and PPI from SortMaster for historical tracking
    EPI DECIMAL(18,2),
    PPI DECIMAL(18,2),
    
    Description NVARCHAR(MAX),
    CreatedAt DATETIME DEFAULT GETUTCDATE(),
    UpdatedAt DATETIME NULL,
    
    -- Constraints
    CONSTRAINT FK_LoomStatus_LoomMaster FOREIGN KEY (LoomNo) REFERENCES LoomMaster(LoomNo),
    CONSTRAINT FK_LoomStatus_SortMaster FOREIGN KEY (SortNo) REFERENCES SortMaster(SortNo),
    CONSTRAINT UQ_LoomStatus_Date_Loom UNIQUE (ProductionDate, LoomNo)
);
GO

-- Indexes for performance
CREATE INDEX IX_LoomStatus_ProductionDate ON LoomStatus(ProductionDate);
CREATE INDEX IX_LoomStatus_LoomNo ON LoomStatus(LoomNo);
CREATE INDEX IX_LoomStatus_SortNo ON LoomStatus(SortNo);
GO
