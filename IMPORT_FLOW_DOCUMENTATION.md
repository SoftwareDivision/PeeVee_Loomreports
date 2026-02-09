# Production Data Import - Complete Flow Documentation

## Overview
This document describes the complete data flow from CSV/Excel file upload to database storage.

## Architecture

### Frontend Components
1. **ImportPage.tsx** - Main page for data import
2. **ExcelUpload.tsx** - File upload component with drag-and-drop
3. **csvParser.ts** - CSV file parser
4. **excelParser.ts** - Excel file parser
5. **productionService.ts** - API service for backend communication

### Backend Components
1. **ProductionController.cs** - API controller
2. **DailyProduction.cs** - Database model
3. **AppDbContext.cs** - Entity Framework context

## Data Flow

### 1. File Upload (Frontend)
```
User uploads file → ExcelUpload component
  ↓
File type detection (CSV or Excel)
  ↓
Appropriate parser (csvParser.ts or excelParser.ts)
  ↓
Parse filename for date and shift
  ↓
Validate columns
  ↓
Parse each row and validate data
  ↓
Return ExcelImportResult with preview data
```

### 2. Data Preview
```
ExcelImportResult displayed to user
  ↓
Shows:
  - File name
  - Parsed date and shift
  - Number of rows
  - Any errors
  - Preview of first 5 rows
```

### 3. Confirm Import (Frontend → Backend)
```
User clicks "Confirm Import"
  ↓
handleConfirmImport() called
  ↓
Convert ProductionLog[] to DailyProductionDTO[]
  ↓
POST to /api/Production/upload
  ↓
Backend receives data
```

### 4. Database Storage (Backend)
```
ProductionController.UploadProduction()
  ↓
Begin transaction
  ↓
Group by date and shift
  ↓
For each group:
  - Delete existing records (same date/shift)
  - Insert new records
  ↓
Commit transaction
  ↓
Return success response
```

## Data Mapping

### CSV Columns → Database Fields
| CSV Column | Database Field | Type | Notes |
|------------|---------------|------|-------|
| loom | LoomNo | int | Required |
| style | SortNo | string | Optional |
| beam | BeamNo | string | Optional |
| RPM | RPM | int | Optional |
| effi | Efficiency | double | 0-100, normalized to 0-1 |
| run | RunMinutes | double | Minutes |
| stop | StopMinutes | double | Minutes |
| prodpick | ProductionPick | double | Optional |
| production | ProductionMeters | double | Required |

### Filename → Database Fields
| Filename Part | Database Field | Format |
|---------------|---------------|--------|
| DD.MM.YY | ProductionDate | Converted to YYYY-MM-DD |
| X (A/B/C) | ShiftName | A, B, or C |

## API Endpoints

### POST /api/Production/upload
**Request Body:**
```json
[
  {
    "productionDate": "2025-12-01",
    "shiftName": "A",
    "loomNo": 1,
    "sortNo": "980884",
    "beamNo": "B868D",
    "rpm": 866,
    "efficiency": 0.954,
    "runMinutes": 457.9,
    "stopMinutes": 22.1,
    "productionPick": 396.3,
    "productionMeters": 121.3
  }
]
```

**Response:**
```json
{
  "count": 616,
  "message": "Production data uploaded successfully"
}
```

### GET /api/Production
**Query Parameters:**
- `date` (optional): Filter by date (YYYY-MM-DD)
- `shift` (optional): Filter by shift (A/B/C)

**Response:**
```json
[
  {
    "productionId": 1,
    "productionDate": "2025-12-01T00:00:00",
    "shiftName": "A",
    "loomNo": 1,
    "sortNo": "980884",
    "beamNo": "B868D",
    "rpm": 866,
    "efficiency": 0.954,
    "runMinutes": 457.9,
    "stopMinutes": 22.1,
    "productionPick": 396.3,
    "productionMeters": 121.3,
    "createdAt": "2026-02-09T05:14:52Z"
  }
]
```

## Database Schema

### DailyProduction Table
```sql
CREATE TABLE DailyProduction (
    ProductionId INT PRIMARY KEY IDENTITY,
    ProductionDate DATETIME NOT NULL,
    ShiftName NVARCHAR(MAX) NOT NULL,
    LoomNo INT NOT NULL,
    SortNo NVARCHAR(MAX) NULL,
    BeamNo NVARCHAR(MAX) NULL,
    RPM INT NULL,
    Efficiency FLOAT NULL,
    RunMinutes FLOAT NULL,
    StopMinutes FLOAT NULL,
    ProductionPick FLOAT NULL,
    ProductionMeters FLOAT NULL,
    CreatedAt DATETIME NOT NULL DEFAULT GETUTCDATE()
);
```

## Testing Steps

### 1. Start Backend
```bash
cd backend/PeeVee.API
dotnet run
```
Backend should start on http://localhost:5178

### 2. Start Frontend
```bash
cd frontend
npm run dev
```
Frontend should start on http://localhost:5173

### 3. Upload Test File
1. Navigate to Import Data page
2. Upload one of the CSV files:
   - `01.12.25 A.csv`
   - `01.12.25 B.csv`
   - `01.12.25 C.csv`
3. Verify preview shows correct data
4. Click "Confirm Import"
5. Check for success toast message

### 4. Verify Database
```sql
-- Check total records
SELECT COUNT(*) FROM DailyProduction;

-- Check records for specific date/shift
SELECT * FROM DailyProduction 
WHERE ProductionDate = '2025-12-01' 
AND ShiftName = 'A';

-- Check summary
SELECT 
    ProductionDate,
    ShiftName,
    COUNT(*) as RecordCount,
    AVG(Efficiency) as AvgEfficiency,
    SUM(ProductionMeters) as TotalProduction
FROM DailyProduction
GROUP BY ProductionDate, ShiftName
ORDER BY ProductionDate, ShiftName;
```

## Error Handling

### Frontend Validation
- Invalid filename format
- Missing required columns
- Invalid data types
- Out of range values (efficiency > 100, negative values)

### Backend Validation
- Empty request body
- Database connection errors
- Transaction rollback on failure

### User Feedback
- Success: Green toast with record count
- Error: Red toast with error message
- Loading: "Uploading..." button state

## Key Features

1. **Duplicate Prevention**: Existing records for same date/shift are deleted before inserting new ones
2. **Transaction Safety**: All database operations in a transaction
3. **Data Validation**: Both frontend and backend validation
4. **User Feedback**: Clear success/error messages
5. **Preview**: User can review data before confirming
6. **Multi-format Support**: Both CSV and Excel files

## Configuration

### Frontend API URL
File: `frontend/src/services/apiClient.ts`
```typescript
export const API_BASE_URL = 'http://localhost:5178/api';
```

### Backend Database Connection
File: `backend/PeeVee.API/appsettings.json`
```json
{
  "ConnectionStrings": {
    "DefaultConnection": "Server=...;Database=...;..."
  }
}
```
