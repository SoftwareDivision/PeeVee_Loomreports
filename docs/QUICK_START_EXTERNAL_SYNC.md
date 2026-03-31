# Quick Start Guide: External LoomStatus Sync

## 🚀 How to Use

### Step 1: Ensure Prerequisites

1. **Both backends must be running:**
   - Local backend: `http://localhost:5178` (your main PeeVee.API)
   - External backend: `http://localhost:7089` (source of LoomStatus data)

2. **SortMaster table must have data:**
   ```bash
   # Sync SortMaster first (if needed)
   curl -X POST "http://localhost:5178/api/sortmaster/refresh" \
     -H "Authorization: Bearer YOUR_TOKEN"
   ```

### Step 2: Login and Get Token

```bash
curl -X POST "http://localhost:5178/api/auth/login" \
  -H "Content-Type: application/json" \
  -d '{
    "email": "admin@peevee.com",
    "password": "Admin@123"
  }'
```

Copy the `token` value from the response.

### Step 3: Sync LoomStatus from External API

#### Option A: Sync Today's Data

```bash
curl -X POST "http://localhost:5178/api/loomstatus/sync-from-external-api" \
  -H "Authorization: Bearer YOUR_TOKEN_HERE"
```

#### Option B: Sync Specific Date

```bash
curl -X POST "http://localhost:5178/api/loomstatus/sync-from-external-api?date=2026-03-25" \
  -H "Authorization: Bearer YOUR_TOKEN_HERE"
```

### Step 4: Verify the Results

Expected response:
```json
{
  "message": "Successfully synced 150 records from external API",
  "addedCount": 120,
  "updatedCount": 30,
  "skippedCount": 5,
  "totalProcessed": 155,
  "executionTimeMs": 1250
}
```

### Step 5: View in UI

1. Open browser: `http://localhost:8080/masters/loomstatus`
2. Select the date you synced
3. You should see the imported records with EPI/PPI values populated

---

## 🔧 Frontend Integration (Optional)

If you want to add a button in the UI:

### 1. Update `frontend/src/services/loomStatusService.ts`

Add this method:

```typescript
/**
 * Sync LoomStatus from external API
 */
syncFromExternalApi: async (date?: string): Promise<{ 
    addedCount: number; 
    updatedCount: number; 
    message: string 
}> => {
    const params = new URLSearchParams();
    if (date) params.append('date', date);
    
    const response = await api.post(`${API_BASE}/sync-from-external-api?${params.toString()}`);
    return response.data;
}
```

### 2. Update `frontend/src/pages/reports/LoomStatusReport.tsx`

Add this handler:

```typescript
const handleSyncFromExternal = async () => {
    setIsRefreshing(true);
    try {
        const result = await loomStatusService.syncFromExternalApi(selectedDate);
        toast.success(result.message || "Loom Status synced from external API");
        fetchLoomStatuses();
    } catch (error: any) {
        toast.error(error.response?.data?.message || "Failed to sync from external API");
        console.error(error);
    } finally {
        setIsRefreshing(false);
    }
};
```

Add button in the toolbar:

```typescript
<Button variant="outline" onClick={() => checkPermission('edit', handleSyncFromExternal)}
    disabled={isRefreshing}
>
    <RefreshCw className={`mr-2 h-4 w-4 ${isRefreshing ? 'animate-spin' : ''}`} />
    {isRefreshing ? 'Syncing...' : 'Sync from External'}
</Button>
```

---

## 📊 What Happens During Sync

1. **Fetches data** from external API endpoint
2. **Parses** the "All Looms" field (supports comma, semicolon, or pipe delimiters)
3. **Looks up** each SortNo in the local SortMaster table
4. **Retrieves** EPI (EndsInch1) and PPI (PicksInch1) from SortMaster
5. **Creates/Updates** LoomStatus records with:
   - ProductionDate (from query param or today)
   - LoomNo (parsed from AllLooms)
   - SortNo (from external API)
   - EPI (from SortMaster.EndsInch1)
   - PPI (from SortMaster.PicksInch1)
   - Description (from Quality field)

---

## ⚠️ Common Issues

### Issue 1: "External API service is unavailable"

**Cause:** Cannot connect to `http://localhost:7089`

**Solution:**
```bash
# Check if external backend is running
curl http://localhost:7089/api/health

# If not running, start the external backend service
```

### Issue 2: "SortMaster not found for SortNo=XYZ"

**Cause:** SortNo doesn't exist in local database

**Solution:**
```bash
# Sync SortMaster data first
curl -X POST "http://localhost:5178/api/sortmaster/refresh" \
  -H "Authorization: Bearer YOUR_TOKEN"
```

### Issue 3: No Records Appearing

**Possible causes:**
- External API returned empty data
- Date filter mismatch
- All records skipped due to missing SortMasters

**Debug steps:**
1. Check backend console output
2. Verify external API has data: 
   ```bash
   curl http://localhost:7089/api/Report/loomstatus-report
   ```
3. Check SortMaster table has matching SortNos

---

## 📝 Example Workflow

### Complete Daily Sync Process

```bash
# 1. Login
TOKEN=$(curl -X POST "http://localhost:5178/api/auth/login" \
  -H "Content-Type: application/json" \
  -d '{"email":"admin@peevee.com","password":"Admin@123"}' | jq -r '.token')

# 2. Sync SortMaster (ensures latest EPI/PPI values)
curl -X POST "http://localhost:5178/api/sortmaster/refresh" \
  -H "Authorization: Bearer $TOKEN"

# 3. Sync LoomStatus from external API
curl -X POST "http://localhost:5178/api/loomstatus/sync-from-external-api" \
  -H "Authorization: Bearer $TOKEN"

# 4. Verify data in database
# Run this in SQL Server Management Studio or Azure Data Studio
SELECT TOP 20 * FROM LoomStatus 
ORDER BY CreatedAt DESC;
```

---

## 🎯 Best Practices

1. **Sync SortMaster First**
   - Always refresh SortMaster before LoomStatus sync
   - Ensures EPI/PPI values are up-to-date

2. **Sync Daily**
   - Run sync at end of each production day
   - Keeps local database current

3. **Monitor Logs**
   - Check backend console for warnings
   - Review audit trail periodically

4. **Test with Small Dataset**
   - Use date parameter to test specific dates
   - Verify data before full sync

5. **Backup Before Bulk Operations**
   ```sql
   -- Backup LoomStatus before sync
   SELECT * INTO LoomStatus_Backup_20260325 
   FROM LoomStatus;
   ```

---

## 📈 Performance Tips

- **Typical sync time:** 1-2 seconds for 500 records
- **Database impact:** Single transaction, all changes saved at once
- **Network impact:** One HTTP call to external API
- **Best time to sync:** Off-peak hours (early morning, late evening)

---

## 🔐 Permissions Required

- **Page Permission:** "Loom Status"
- **Role:** Administrator (by default)
- **Actions:** CanView, CanEdit (required to perform sync)

To grant permissions to other roles:
1. Login as admin
2. Go to Role Management
3. Edit role permissions
4. Grant "Loom Status" page access

---

## 📞 Need Help?

1. **Check logs:** Backend console output
2. **Review audit trail:** `SELECT * FROM UserLogs ORDER BY Timestamp DESC`
3. **Verify connectivity:** Test both API endpoints manually
4. **Consult docs:** See `EXTERNAL_LOOMSTATUS_SYNC_IMPLEMENTATION.md`

---

**Last Updated:** March 25, 2026  
**Maintained By:** Development Team
