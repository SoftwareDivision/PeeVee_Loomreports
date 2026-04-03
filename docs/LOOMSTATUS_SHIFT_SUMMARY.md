# LoomStatus Shift Column Implementation - Summary

## ✅ Changes Completed

### 1. Database Model (`Models/LoomStatus.cs`)
- ✅ Added `Shift` property (string, default "A")
- ✅ Marked as `[Required]`

### 2. DTOs (`DTOs/LoomStatusDtos.cs`)
- ✅ Added `Shift` to `LoomStatusDto`
- ✅ Added `Shift` to `CreateUpdateLoomStatusDto`

### 3. Controller (`Controllers/LoomStatusController.cs`)
- ✅ Updated GET endpoint to filter by shift
- ✅ Updated POST endpoint to include shift in uniqueness check
- ✅ Updated sync-from-external-api to:
  - Accept `shift` query parameter (default "A")
  - Call new external API: `GET /api/Report/GetLoomStatusByShift?date=YYYY-MM-DD&shift=A`
  - Store shift value in database
  - Filter existing records by date AND shift
  - Use EPI/PPI from external API (with SortMaster fallback)
  - Use Description from external API
- ✅ Created `ExternalLoomStatusWithShiftDto` for deserialization

---

## 🔄 Remaining Changes Needed

### Backend - Update PUT Method

**File:** `backend/PeeVee.API/Controllers/LoomStatusController.cs`  
**Line:** ~240 (PutLoomStatus method)

**Change:**
```csharp
// Check for duplicate if changing date, shift or loom
var duplicate = await _context.LoomStatus
    .FirstOrDefaultAsync(ls => 
        ls.ProductionDate == dto.ProductionDate && 
        ls.Shift == dto.Shift &&  // ADD THIS LINE
        ls.LoomNo == dto.LoomNo && 
        ls.LoomStatusId != id);

if (duplicate != null)
{
    return BadRequest(new { message = $"Duplicate record exists for Loom {dto.LoomNo} on {dto.ProductionDate:yyyy-MM-dd} shift {dto.Shift}" });
}

// ... later in the method
loomStatus.Shift = dto.Shift;  // ADD THIS LINE
```

### Backend - Update Bulk Import

**File:** `backend/PeeVee.API/Controllers/LoomStatusController.cs`  
**Line:** ~320 (PostBulkLoomStatuses method)

**Change:** In the bulk import logic, add shift handling similar to POST method

### Frontend - Update TypeScript Types

**File:** `frontend/src/types/masters.ts` or `frontend/src/types/loomStatus.ts`

**Add:**
```typescript
export interface LoomStatus {
    loomStatusId?: number;
    productionDate: string;
    shift: string;  // ADD THIS
    loomNo: number;
    sortNo: string;
    epi?: number;
    ppi?: number;
    description?: string;
    createdAt?: Date;
    updatedAt?: Date;
    loomShed?: string;
    loomType?: string;
}
```

### Frontend - Update Service

**File:** `frontend/src/services/loomStatusService.ts`

**Update:**
```typescript
getLoomStatuses: async (date?: string, shift?: string, loomNo?: number, sortNo?: string): Promise<LoomStatus[]> => {
    const params = new URLSearchParams();
    if (date) params.append('date', date);
    if (shift) params.append('shift', shift);  // ADD THIS
    if (loomNo) params.append('loomNo', loomNo.toString());
    if (sortNo) params.append('sortNo', sortNo);
    
    const response = await api.get(`${API_BASE}?${params.toString()}`);
    return response.data;
},
```

### Frontend - Update UI Component

**File:** `frontend/src/pages/reports/LoomStatusReport.tsx`

**Changes needed:**
1. Add shift column to table
2. Add shift filter dropdown (A, B, C)
3. Include shift when calling sync API
4. Display shift in the data table

---

## 🧪 Testing Steps

### Step 1: Create Migration
```bash
cd backend/PeeVee.API
dotnet ef migrations add AddShiftToLoomStatus
dotnet ef database update
```

### Step 2: Test Sync API
```bash
curl -X POST "http://localhost:5178/api/loomstatus/sync-from-external-api?date=2026-02-01&shift=A" \
  -H "Authorization: Bearer YOUR_TOKEN"
```

Expected response:
```json
{
  "addedCount": 4,
  "updatedCount": 0,
  "skippedCount": 0,
  "message": "Successfully synced 4 records from external API for shift A"
}
```

### Step 3: Test GET API
```bash
curl "http://localhost:5178/api/loomstatus?date=2026-02-01&shift=A"
```

Expected: Array of LoomStatus objects with shift field

### Step 4: Verify Database
```sql
SELECT TOP 10 * FROM LoomStatus 
ORDER BY ProductionDate DESC, Shift, LoomNo;
```

Should show Shift column with values like 'A', 'B', 'C'

---

## 📊 External API Format

The external API returns data in this format:

```json
[
    {
        "date": "2026-02-01T00:00:00+05:30",
        "shift": "A",
        "sortNo": "1001",
        "allLooms": ["158", "159", "593", "071"],
        "total": 4,
        "epi": 75,
        "ppi": 56,
        "description": "15.5pc s comb X 14.6pc z  o/e carded / 50/3 X 56 , 2/1 Z Twill"
    }
]
```

Our DTO maps:
- `date` → Not used (we use query param)
- `shift` → Used for filtering and storage
- `sortNo` → Mapped to `SortNo`
- `allLooms` → Parsed to individual loom numbers
- `total` → Not used (informational only)
- `epi` → Mapped to `EPI`
- `ppi` → Mapped to `PPI`
- `description` → Mapped to `Description`

---

## 🎯 Next Steps

1. **Run migration** to add Shift column to database
2. **Update PUT method** in controller (see above)
3. **Update bulk import** to handle shift
4. **Update frontend types** to include shift
5. **Update frontend service** to pass shift parameter
6. **Update UI** to display and filter by shift
7. **Test end-to-end** sync and display

---

**Created:** March 25, 2026  
**Status:** Backend partially complete, frontend pending
