# LoomStatus Data Sync - Troubleshooting Guide

## ⚠️ Problem: "Cannot read properties of undefined (reading 'message')"

### Cause
The error handling was not checking if the response object exists before accessing `.message`.

### ✅ Fixed
Updated error handling to use optional chaining:
```typescript
// Before (WRONG)
toast.success(result.message || "...");

// After (CORRECT)
toast.success(result?.message || "...");
```

---

## 📊 Why No Data is Being Added to LoomStatus Table

### Understanding the Two-Step Process

There are **TWO different sync operations**:

#### 1️⃣ **Sync from External API** ← Creates NEW records
- **Purpose**: Fetches production data from external system
- **Endpoint**: `POST /api/loomstatus/sync-from-external-api`
- **What it does**: 
  - Calls external API at `http://localhost:7089/api/Report/loomstatus-report`
  - Gets list of SortNo + AllLooms
  - **Creates NEW LoomStatus records** in database
  - Populates EPI/PPI from local SortMaster table

#### 2️⃣ **Sync from SortMaster** ← Updates EXISTING records only
- **Purpose**: Updates EPI/PPI values for records that already exist
- **Endpoint**: `POST /api/loomstatus/sync-from-sortmaster`
- **What it does**:
  - Loops through EXISTING LoomStatus records
  - Updates EPI/PPI from current SortMaster values
  - **Does NOT create new records**

### The Problem

**You were probably clicking "Sync EPI/PPI" button expecting it to fetch data from external API.**

That button ONLY updates existing records - it doesn't create new ones!

---

## 🔧 Solution: How to Get Data Into LoomStatus

### Step 1: Ensure External API is Running

```bash
# Test if external backend is accessible
curl http://localhost:7089/api/Report/loomstatus-report

# Expected response: JSON with records array
{
  "records": [
    {
      "sortNo": "JQVF1209",
      "quality": "Premium Fabric",
      "allLooms": "101,102,103",
      "total": 450.5
    }
  ],
  "totalRecords": 1
}
```

If this fails:
- ✅ Start the external backend on port 7089
- ✅ Check firewall settings
- ✅ Verify network connectivity

### Step 2: Ensure SortMaster Has Data

LoomStatus needs SortMaster to exist first (for EPI/PPI lookup).

```bash
# Sync SortMaster from external API
curl -X POST "http://localhost:5178/api/sortmaster/refresh" \
  -H "Authorization: Bearer YOUR_TOKEN"
```

Or via UI:
1. Go to Masters → Sort Master
2. Click "Refresh from External"

Verify SortMaster has data:
```sql
SELECT COUNT(*) FROM SortMaster;
-- Should return > 0
```

### Step 3: Sync from External API (Create Records)

**Via API:**
```bash
curl -X POST "http://localhost:5178/api/loomstatus/sync-from-external-api" \
  -H "Authorization: Bearer YOUR_TOKEN"
```

**Via UI (NEW BUTTON):**
1. Go to Masters → Loom Status
2. Click **"Sync from External API"** button (newly added)
3. Wait for success message

Expected response:
```json
{
  "addedCount": 120,
  "updatedCount": 0,
  "skippedCount": 5,
  "message": "Successfully synced 120 records from external API"
}
```

### Step 4: Verify Data Was Created

**Check database:**
```sql
SELECT TOP 10 * FROM LoomStatus 
ORDER BY CreatedAt DESC;

-- Should see newly created records
```

**Check via UI:**
- Refresh the Loom Status page
- You should now see records in the table

### Step 5: (Optional) Update EPI/PPI Values

After records exist, you can update their EPI/PPI:

```bash
curl -X POST "http://localhost:5178/api/loomstatus/sync-from-sortmaster" \
  -H "Authorization: Bearer YOUR_TOKEN"
```

Or via UI:
- Click **"Sync EPI/PPI"** button (existing button)

---

## 🎯 Complete Workflow Example

### Daily Sync Process

```bash
# 1. Login to get token
TOKEN=$(curl -X POST "http://localhost:5178/api/auth/login" \
  -H "Content-Type: application/json" \
  -d '{"email":"admin@peevee.com","password":"Admin@123"}' | jq -r '.token')

# 2. Sync SortMaster (ensures latest EPI/PPI values)
curl -X POST "http://localhost:5178/api/sortmaster/refresh" \
  -H "Authorization: Bearer $TOKEN"

# 3. Sync LoomStatus from external API (CREATES RECORDS)
curl -X POST "http://localhost:5178/api/loomstatus/sync-from-external-api" \
  -H "Authorization: Bearer $TOKEN"
  
# Response: {"addedCount": 150, ...}

# 4. Verify in database
sqlcmd -Q "SELECT COUNT(*) FROM LoomStatus WHERE ProductionDate = CAST(GETDATE() AS DATE)"
# Expected: 150 (or whatever count)
```

---

## 🐛 Common Issues & Solutions

### Issue 1: "External API service is unavailable"

**Symptoms:**
- Error: 503 Service Unavailable
- Cannot connect to localhost:7089

**Solution:**
```bash
# Check if external backend is running
curl http://localhost:7089/api/health

# If not running, start it
cd path/to/external/backend
dotnet run
```

### Issue 2: "SortMaster not found for SortNo=XYZ"

**Symptoms:**
- Console shows warnings during sync
- Some records skipped
- `skippedCount > 0`

**Solution:**
```bash
# Sync SortMaster first
curl -X POST "http://localhost:5178/api/sortmaster/refresh" \
  -H "Authorization: Bearer $TOKEN"

# Or manually add missing SortMaster records
INSERT INTO SortMaster (SortNo, EndsInch1, PicksInch1)
VALUES ('XYZ', 144.00, 96.00);
```

### Issue 3: "No records appearing in UI"

**Possible causes:**
1. Wrong date selected
2. External API returned empty data
3. All records skipped

**Debug steps:**

**Step A: Check external API directly**
```bash
curl http://localhost:7089/api/Report/loomstatus-report?date=2026-03-25
```

**Step B: Check backend console logs**
Look for messages like:
```
[2026-03-25 14:30:45] Starting external LoomStatus sync...
[2026-03-25 14:30:46] Received 150 records from external API
[2026-03-25 14:30:46] Loaded 200 SortMasters from database
[2026-03-25 14:30:47] Added: 120, Updated: 30, Skipped: 5
```

**Step C: Check database directly**
```sql
-- Check if any records exist
SELECT COUNT(*) FROM LoomStatus;

-- Check for today
SELECT COUNT(*) FROM LoomStatus 
WHERE ProductionDate = CAST(GETDATE() AS DATE);

-- Check most recent records
SELECT TOP 10 * FROM LoomStatus 
ORDER BY CreatedAt DESC;
```

**Step D: Check audit logs**
```sql
SELECT * FROM UserLogs 
WHERE Action LIKE '%ExternalSync%' 
ORDER BY Timestamp DESC;
```

### Issue 4: "Duplicate record error"

**Symptoms:**
- Database constraint violation
- Can't insert duplicate (ProductionDate + LoomNo)

**Cause:**
Unique constraint prevents duplicates.

**Solution:**
This is handled automatically by upsert logic. If you see this error, it's a bug - report it.

---

## 📋 Checklist: Before Syncing

- [ ] External backend is running on port 7089
- [ ] SortMaster table has data (run SortMaster refresh first)
- [ ] You're logged in as admin or have "Loom Status" permission
- [ ] Correct production date is selected
- [ ] Network connectivity to both backends

---

## 🔍 How to Test if It's Working

### Quick Test

1. **Clear existing data** (optional):
   ```sql
   DELETE FROM LoomStatus 
   WHERE ProductionDate = '2026-03-25';
   ```

2. **Run external sync**:
   ```bash
   curl -X POST "http://localhost:5178/api/loomstatus/sync-from-external-api?date=2026-03-25" \
     -H "Authorization: Bearer $TOKEN"
   ```

3. **Check response**:
   ```json
   {
     "addedCount": 50,      // ← Should be > 0
     "updatedCount": 0,
     "skippedCount": 0,
     "message": "Successfully synced..."
   }
   ```

4. **Verify in database**:
   ```sql
   SELECT COUNT(*) FROM LoomStatus 
   WHERE ProductionDate = '2026-03-25';
   -- Should match addedCount
   ```

5. **Verify in UI**:
   - Go to Loom Status page
   - Select date 2026-03-25
   - Should see records in table

---

## 🎉 Success Indicators

You'll know it's working when:

✅ Backend console shows:
```
✓ External sync completed in 1250ms: 120 added, 30 updated, 5 skipped
```

✅ API response includes:
- `addedCount > 0` (new records created)
- `message` field with success text

✅ Database has new records:
```sql
SELECT * FROM LoomStatus 
WHERE CreatedAt >= DATEADD(MINUTE, -5, GETUTCDATE());
```

✅ UI displays:
- Toast notification: "Successfully synced X records"
- Table shows new records
- Statistics cards update with counts

---

## 📞 Still Having Issues?

1. **Check all backend logs** in terminal/console
2. **Verify both APIs are accessible** (test with curl)
3. **Review SQL queries** in verification scripts
4. **Check UserLogs table** for detailed error messages
5. **Ensure JWT token is valid** and not expired

---

**Last Updated:** March 25, 2026  
**Related Files:**
- `backend/PeeVee.API/Controllers/LoomStatusController.cs`
- `frontend/src/services/loomStatusService.ts`
- `frontend/src/pages/reports/LoomStatusReport.tsx`
