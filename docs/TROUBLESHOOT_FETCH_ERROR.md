# Troubleshooting "Failed to fetch loom status data" Error

## 🚨 Quick Fixes (Try These First)

### Fix 1: Restart Backend Server
```bash
cd backend/PeeVee.API
dotnet run
```

**Look for:**
```
Now listening on: http://localhost:5178
Application started. Press Ctrl+C to shut down.
```

### Fix 2: Check Database Connection
Run this SQL query:
```sql
USE PeeVeeReports;
GO

-- Check if LoomStatus table exists
SELECT COUNT(*) as TableExists FROM sys.tables WHERE name = 'LoomStatus';

-- If returns 0, table doesn't exist - run migrations
```

### Fix 3: Verify You're Logged In
- Make sure you're authenticated in the frontend
- Token might have expired - try logging out and back in
- Check browser localStorage for auth token

---

## 🔍 Detailed Diagnostics

### Step 1: Check Browser Console (F12)

**Open DevTools → Console tab**

Look for detailed error messages like:

#### **401 Unauthorized**
```
Error: Unauthorized - Please login again
```
**Solution:** Logout and login again

#### **403 Forbidden**
```
Error: Access denied - You do not have permission
```
**Solution:** Your user doesn't have "Loom Status" page permission

#### **500 Internal Server Error**
```
Error: Internal server error: [detailed message]
```
**Solution:** Check backend console for database errors

#### **Network Error**
```
Error: Network error - Cannot connect to server
```
**Solution:** Backend server is not running or wrong port

---

### Step 2: Check Backend Console

**In your terminal where backend is running:**

Look for log messages:

```
[LoomStatus] API called - date: null, loomNo: null, sortNo: null
[LoomStatus] No date provided, using most recent: 2026-03-25
[LoomStatus] Returning 179 records
```

**OR errors:**

```
[LoomStatus] ERROR: Invalid object name 'LoomStatus'
[LoomStatus] ERROR: Login failed for user 'sa'
[LoomStatus] ERROR: Connection timeout
```

---

### Step 3: Test API Directly

**Using curl or Postman:**

```bash
# Test without authentication (should fail with 401)
curl http://localhost:5178/api/loomstatus

# Expected: 401 Unauthorized (this is normal)

# Test with authentication
curl -H "Authorization: Bearer YOUR_TOKEN_HERE" \
     http://localhost:5178/api/loomstatus

# Expected: JSON array with data
```

**If you get:**
- `401` → Need to login
- `403` → Need permissions
- `500` → Database/server error
- Empty response `[]` → No data for selected date
- JSON array → Success! ✓

---

### Step 4: Check Network Tab

**Browser DevTools → Network tab:**

1. Refresh the page
2. Find request: `GET /api/loomstatus?date=...`
3. Click on it
4. Check:
   - **Status Code** (should be 200)
   - **Headers** → Authorization header present?
   - **Response** → Should show data array

**Common Issues:**

| Status | Meaning | Solution |
|--------|---------|----------|
| 200 | Success | Data should display |
| 401 | Unauthorized | Login again |
| 403 | Forbidden | Check permissions |
| 500 | Server Error | Check backend logs |
| (failed) | Network error | Backend not running |

---

## 🐛 Common Root Causes & Solutions

### Issue 1: Backend Not Running

**Symptoms:**
- Network error in browser
- "Cannot connect to server"
- No response from API

**Solution:**
```bash
cd backend/PeeVee.API
dotnet run
```

Wait for:
```
Building...
Now listening on: http://localhost:5178
```

---

### Issue 2: Database Table Doesn't Exist

**Symptoms:**
- 500 error
- Backend shows: "Invalid object name 'LoomStatus'"

**Solution:**
```bash
cd backend/PeeVee.API
dotnet ef database update
```

Or manually create table (see `docs/VERIFY_LOOMSTATUS_TABLE.sql`)

---

### Issue 3: No Data for Selected Date

**Symptoms:**
- Returns empty array `[]`
- No errors

**Solution:**
```sql
-- Check what dates have data
USE PeeVeeReports;
GO

SELECT DISTINCT ProductionDate, COUNT(*) as Count 
FROM LoomStatus 
GROUP BY ProductionDate 
ORDER BY ProductionDate DESC;

-- Select one of those dates in the UI
```

---

### Issue 4: Permission Denied

**Symptoms:**
- 403 Forbidden error
- "You don't have permission to view this page"

**Solution:**
1. Login as admin
2. Go to User Management
3. Edit your role
4. Grant "Loom Status" page permission
5. Logout and login again

---

### Issue 5: Wrong Database

**Symptoms:**
- Backend connects but no data
- Wrong database name

**Verify connection string:**
```json
// backend/PeeVee.API/appsettings.json
{
  "ConnectionStrings": {
    "DefaultConnection": "Server=SOFTLAP-2;Database=PeeVeeReports;..."
  }
}
```

**Check it's actually connecting:**
```sql
-- Run in SSMS
SELECT DB_NAME() as CurrentDatabase;
-- Should return: PeeVeeReports
```

---

## 🧪 Complete Diagnostic Script

### PowerShell Script to Test Everything

```powershell
Write-Host "=== LoomStatus Diagnostic ===" -ForegroundColor Cyan

# 1. Test backend is running
Write-Host "`n1. Testing backend connectivity..." -ForegroundColor Yellow
try {
    $response = Invoke-WebRequest -Uri "http://localhost:5178/api/loomstatus" -UseBasicParsing -TimeoutSec 5
    Write-Host "✓ Backend responded with status: $($response.StatusCode)" -ForegroundColor Green
} catch {
    Write-Host "✗ Backend not responding or returned error" -ForegroundColor Red
    Write-Host "Error: $($_.Exception.Message)" -ForegroundColor Red
}

# 2. Check database
Write-Host "`n2. Checking database..." -ForegroundColor Yellow
$connectionString = "Server=SOFTLAP-2;Database=PeeVeeReports;User Id=sa;Password=system;Encrypt=False;TrustServerCertificate=True;"
try {
    $connection = New-Object System.Data.SqlClient.SqlConnection($connectionString)
    $connection.Open()
    Write-Host "✓ Connected to database" -ForegroundColor Green
    
    $command = $connection.CreateCommand()
    $command.CommandText = "SELECT COUNT(*) FROM LoomStatus"
    $count = $command.ExecuteScalar()
    Write-Host "✓ LoomStatus has $count records" -ForegroundColor Green
    $connection.Close()
} catch {
    Write-Host "✗ Database connection failed" -ForegroundColor Red
    Write-Host "Error: $($_.Exception.Message)" -ForegroundColor Red
}

Write-Host "`n=== Diagnostic Complete ===" -ForegroundColor Cyan
```

---

## 📊 Expected Behavior After Fix

### When Page Loads Successfully:

**Frontend Console:**
```
[LoomStatus] Fetched 179 records for date: 2026-03-25
```

**Backend Console:**
```
[LoomStatus] API called - date: null
[LoomStatus] No date provided, using most recent: 2026-03-25
[LoomStatus] Returning 179 records
```

**UI:**
- ✓ Table displays 179 rows
- ✓ Statistics cards show counts
- ✓ No error messages
- ✓ No console errors

---

## 🆘 Still Not Working?

### Collect This Information:

1. **Frontend Console Output** (copy full error)
2. **Backend Console Output** (look for [LoomStatus] logs)
3. **Network Tab Request/Response** (screenshot)
4. **Database Check Results** (run diagnostic queries)

### Then Check:

- ✅ Backend is running on port 5178
- ✅ Frontend is running on port 8080  
- ✅ Database `PeeVeeReports` exists
- ✅ `LoomStatus` table exists
- ✅ You're logged in with valid token
- ✅ Your user has "Loom Status" permission

---

**Last Updated:** March 25, 2026  
**Files Modified:**
- `frontend/src/pages/reports/LoomStatusReport.tsx` - Better error handling
- `backend/PeeVee.API/Controllers/LoomStatusController.cs` - Better error logging
