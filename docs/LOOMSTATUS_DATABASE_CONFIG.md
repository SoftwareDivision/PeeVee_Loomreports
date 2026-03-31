# LoomStatus Report - Database Configuration

## ✅ Current Configuration

### Backend Connection String
**File:** `backend/PeeVee.API/appsettings.json`

```json
{
  "ConnectionStrings": {
    "DefaultConnection": "Server=SOFTLAP-2;Database=PeeVeeReports;User Id=sa;Password=system;Encrypt=False;TrustServerCertificate=True;"
  }
}
```

**Configuration:**
- **Server:** SOFTLAP-2
- **Database:** PeeVeeReports
- **Authentication:** SQL Server Authentication (sa)
- **Encryption:** Disabled (for development)

---

## 🎯 LoomStatusReport Page Data Flow

### Complete Request Flow

```
Frontend (http://localhost:8080/masters/loomstatus)
    ↓
    GET /api/loomstatus?date=2026-03-25
    ↓
Backend Controller (LoomStatusController.cs)
    ↓
    SELECT * FROM LoomStatus 
    WHERE ProductionDate = @date
    LEFT JOIN LoomMaster ON ...
    ↓
SQL Server (SOFTLAP-2)
    ↓
Database: PeeVeeReports
Table: LoomStatus
    ↓
Backend returns JSON
    ↓
Frontend displays in table
```

---

## 📋 Verification Steps

### Step 1: Verify Database Tables Exist

Run the diagnostic script:
```sql
-- File: docs/VERIFY_LOOMSTATUS_TABLE.sql
-- Execute in SQL Server Management Studio or Azure Data Studio
```

**Or run these quick checks:**

```sql
USE PeeVeeReports;
GO

-- Check if LoomStatus exists
SELECT COUNT(*) as TableExists 
FROM sys.tables 
WHERE name = 'LoomStatus';
-- Expected: 1 (if exists)

-- Check record count
SELECT COUNT(*) as TotalRecords 
FROM LoomStatus;
-- Expected: > 0 (if data exists)
```

### Step 2: Test API Endpoint

```bash
# Test without date (should return most recent)
curl "http://localhost:5178/api/loomstatus"

# Test with specific date
curl "http://localhost:5178/api/loomstatus?date=2026-03-25"

# Both should return data from PeeVeeReports database
```

### Step 3: Check Frontend

1. Open browser DevTools (F12)
2. Go to Network tab
3. Navigate to: `http://localhost:8080/masters/loomstatus`
4. Find request: `GET /api/loomstatus?date=...`
5. Check response - should show data array

---

## 🔧 Troubleshooting

### Issue 1: "Invalid object name 'LoomStatus'"

**Problem:** Table doesn't exist in PeeVeeReports database

**Solution:** Run migration to create table

```bash
cd backend/PeeVee.API
dotnet ef database update
```

Or manually create table using the SQL in `docs/VERIFY_LOOMSTATUS_TABLE.sql` (section 9)

### Issue 2: Empty Response But Table Exists

**Check:**
1. Does the selected date have data?
   ```sql
   SELECT COUNT(*) FROM LoomStatus 
   WHERE ProductionDate = '2026-03-25';
   ```

2. What dates actually have data?
   ```sql
   SELECT DISTINCT ProductionDate, COUNT(*) 
   FROM LoomStatus 
   GROUP BY ProductionDate;
   ```

### Issue 3: Wrong Database Connection

**Verify connection string is being used:**

In backend console, look for:
```
Now listening on: http://localhost:5178
```

Check appsettings.json is loaded:
```csharp
// In Program.cs or Startup.cs
Console.WriteLine($"Connection String: {builder.Configuration.GetConnectionString("DefaultConnection")}");
```

Should show:
```
Connection String: Server=SOFTLAP-2;Database=PeeVeeReports;...
```

### Issue 4: Foreign Key Errors

If you see FK constraint errors:

```
The INSERT statement conflicted with the FOREIGN KEY constraint
```

**Solution:** Ensure SortMaster and LoomMaster have required records first

```sql
-- Check if SortMaster has data
SELECT COUNT(*) FROM SortMaster;

-- Check if LoomMaster has data  
SELECT COUNT(*) FROM LoomMaster;
```

---

## 📊 Sample Queries for Testing

### Query 1: Get All Data by Date
```sql
USE PeeVeeReports;
GO

SELECT 
    ls.ProductionDate,
    ls.LoomNo,
    ls.SortNo,
    ls.EPI,
    ls.PPI,
    ls.Description,
    lm.WvgShed,
    lm.LoomType
FROM LoomStatus ls
LEFT JOIN LoomMaster lm ON ls.LoomNo = lm.LoomNo
ORDER BY ls.ProductionDate DESC, ls.LoomNo;
```

### Query 2: Get Specific Date
```sql
DECLARE @SelectedDate DATE = '2026-03-25';

SELECT * FROM LoomStatus
WHERE ProductionDate = @SelectedDate
ORDER BY LoomNo;
```

### Query 3: Get Most Recent Date
```sql
SELECT TOP 1 ProductionDate, COUNT(*) as RecordCount
FROM LoomStatus
GROUP BY ProductionDate
ORDER BY ProductionDate DESC;
```

### Query 4: Summary Statistics
```sql
SELECT 
    ProductionDate,
    COUNT(DISTINCT LoomNo) as UniqueLooms,
    COUNT(DISTINCT SortNo) as UniqueSorts,
    AVG(EPI) as AvgEPI,
    AVG(PPI) as AvgPPI
FROM LoomStatus
GROUP BY ProductionDate
ORDER BY ProductionDate DESC;
```

---

## 🎯 Quick Database Verification

### PowerShell Script

```powershell
# Test database connection
$connectionString = "Server=SOFTLAP-2;Database=PeeVeeReports;User Id=sa;Password=system;Encrypt=False;TrustServerCertificate=True;"
$connection = New-Object System.Data.SqlClient.SqlConnection($connectionString)

try {
    $connection.Open()
    Write-Host "✓ Connected to PeeVeeReports database" -ForegroundColor Green
    
    $command = $connection.CreateCommand()
    $command.CommandText = "SELECT COUNT(*) FROM LoomStatus"
    $result = $command.ExecuteScalar()
    
    Write-Host "✓ LoomStatus has $result records" -ForegroundColor Green
}
catch {
    Write-Host "✗ Error: $($_.Exception.Message)" -ForegroundColor Red
}
finally {
    $connection.Close()
}
```

### Bash/cURL Test

```bash
# Test backend can access database
curl -X GET "http://localhost:5178/api/loomstatus" \
  -H "Accept: application/json"

# Should return JSON array with data
# If error, check backend logs for database connection issues
```

---

## 🔐 Security Notes

### Current Configuration (Development)
- **SQL Authentication:** Using sa account
- **Password:** system (change in production!)
- **Encryption:** Disabled
- **Trust Server Certificate:** Enabled

### Production Recommendations
```json
{
  "ConnectionStrings": {
    "DefaultConnection": "Server=SOFTLAP-2;Database=PeeVeeReports;User Id=app_user;Password=STRONG_PASSWORD_HERE;Encrypt=True;TrustServerCertificate=False;MultipleActiveResultSets=true;"
  }
}
```

**Best Practices:**
1. Use Windows Authentication if possible
2. Create dedicated app user (don't use sa)
3. Enable encryption
4. Use strong passwords
5. Implement connection pooling

---

## 📝 Summary

### What's Configured:
✅ Backend connects to `Server=SOFTLAP-2;Database=PeeVeeReports`  
✅ LoomStatus table is queried via API  
✅ Frontend fetches data from this database  
✅ Automatic fallback to most recent date when no date selected  

### To Verify It's Working:
1. Run diagnostic SQL queries
2. Test API endpoints directly
3. Check frontend network requests
4. Verify data appears in UI

### Common Issues:
❌ Table doesn't exist → Run migrations  
❌ No data for selected date → Check available dates  
❌ Connection string wrong → Verify appsettings.json  
❌ Foreign key errors → Check related tables  

---

**Files Referenced:**
- `backend/PeeVee.API/appsettings.json` - Connection strings
- `backend/PeeVee.API/Data/AppDbContext.cs` - Database context
- `backend/PeeVee.API/Controllers/LoomStatusController.cs` - API endpoint
- `frontend/src/pages/reports/LoomStatusReport.tsx` - UI component
- `docs/VERIFY_LOOMSTATUS_TABLE.sql` - Diagnostic queries

**Last Updated:** March 25, 2026
