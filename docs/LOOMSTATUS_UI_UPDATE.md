# LoomStatus UI Update - Single Sync Button with Shift Support

## ✅ Implementation Complete

### **Overview**
Updated the LoomStatus Report UI to implement a simplified single-button sync process that fetches data from the external API based on selected date and shift.

---

## 🎯 Key Changes

### 1. **Single Sync Button**
- **Removed:** Two separate buttons ("Sync from External API" and "Sync EPI/PPI")
- **Added:** Single "Sync Data" button with blue gradient styling
- **Functionality:** Calls external API with currently selected date and shift

### 2. **Shift Selector**
- Added dropdown selector for shifts (A, B, C)
- Default shift: A
- Works in conjunction with date filter

### 3. **Data Flow**
```
User selects Date + Shift → Clicks "Sync Data" 
    ↓
Calls: POST /api/loomstatus/sync-from-external-api?date=YYYY-MM-DD&shift=X
    ↓
Backend calls: GET http://localhost:7089/api/Report/GetLoomStatusByShift?date=YYYY-MM-DD&shift=X
    ↓
Backend processes response and stores in database
    ↓
Frontend refreshes table to show new data
```

---

## 📝 Files Modified

### 1. **Type Definitions** (`src/types/masters.ts`)
```typescript
export interface LoomStatus {
    loomStatusId?: number;
    productionDate: string;
    shift: string;  // ← ADDED
    loomNo: number;
    sortNo: string;
    epi?: number;
    ppi?: number;
    description?: string;
    createdAt?: string;
    updatedAt?: string;
    loomShed?: string;
    loomType?: string;
}
```

### 2. **Service Layer** (`src/services/loomStatusService.ts`)

**Updated getLoomStatuses:**
```typescript
getLoomStatuses: async (date?: string, shift?: string, loomNo?: number, sortNo?: string): Promise<LoomStatus[]> => {
    const params = new URLSearchParams();
    if (date) params.append('date', date);
    if (shift) params.append('shift', shift);  // ← ADDED
    // ... rest of params
}
```

**Updated syncFromExternalApi:**
```typescript
syncFromExternalApi: async (date?: string, shift?: string): Promise<{...}> => {
    const params = new URLSearchParams();
    if (date) params.append('date', date);
    if (shift) params.append('shift', shift);  // ← ADDED
    // ...
}
```

### 3. **UI Component** (`src/pages/reports/LoomStatusReport.tsx`)

#### **State Changes:**
```typescript
const [selectedShift, setSelectedShift] = useState<string>('A');
const [isSyncing, setIsSyncing] = useState(false);
```

#### **Sync Handler:**
```typescript
const handleSyncFromExternal = async () => {
    if (!selectedDate || !selectedShift) {
        toast.error('Please select both date and shift');
        return;
    }

    setIsSyncing(true);
    try {
        const result = await loomStatusService.syncFromExternalApi(selectedDate, selectedShift);
        toast.success(result?.message || `Synced ${result?.addedCount} added, ${result?.updatedCount} updated`);
        await fetchLoomStatuses(); // Refresh data
    } catch (error) {
        toast.error(errorMessage);
    } finally {
        setIsSyncing(false);
    }
};
```

#### **UI Elements:**

**Action Buttons:**
```tsx
<Button 
    variant="outline" 
    onClick={() => checkPermission('edit', handleSyncFromExternal)}
    disabled={isSyncing}
    className="bg-gradient-to-r from-blue-500 to-blue-600 text-white hover:from-blue-600 hover:to-blue-700"
>
    <RefreshCw className={`mr-2 h-4 w-4 ${isSyncing ? 'animate-spin' : ''}`} />
    {isSyncing ? 'Syncing...' : 'Sync Data'}
</Button>
```

**Date & Shift Filter:**
```tsx
<div className="flex items-center gap-4 flex-wrap">
    <Calendar className="h-5 w-5 text-muted-foreground" />
    <Label htmlFor="date-filter">Select Date:</Label>
    <Input
        id="date-filter"
        type="date"
        value={selectedDate}
        onChange={(e) => setSelectedDate(e.target.value)}
        className="max-w-xs"
    />
    
    <div className="flex items-center gap-2 ml-4">
        <Label htmlFor="shift-filter">Shift:</Label>
        <select
            id="shift-filter"
            value={selectedShift}
            onChange={(e) => setSelectedShift(e.target.value)}
            className="border rounded-md px-3 py-1.5 bg-background focus:outline-none focus:ring-2 focus:ring-primary"
        >
            <option value="A">Shift A</option>
            <option value="B">Shift B</option>
            <option value="C">Shift C</option>
        </select>
    </div>
</div>
```

**Table with Shift Column:**
```tsx
<TableHeader>
    <TableRow>
        <TableHead>Date</TableHead>
        <TableHead>Shift</TableHead>  // ← NEW COLUMN
        <TableHead>Loom No</TableHead>
        <TableHead>Sort No</TableHead>
        <TableHead>EPI</TableHead>
        <TableHead>PPI</TableHead>
        <TableHead>Description</TableHead>
        <TableHead className="text-right">Actions</TableHead>
    </TableRow>
</TableHeader>
<TableBody>
    {/* ... */}
    <TableCell>{format(new Date(status.productionDate), 'MMM dd, yyyy')}</TableCell>
    <TableCell className="font-medium">{status.shift || '-'}</TableCell>  // ← NEW CELL
    {/* ... */}
</TableBody>
```

---

## 🔧 How It Works

### **Step-by-Step Process:**

1. **User selects date** from date picker
2. **User selects shift** (A/B/C) from dropdown
3. **User clicks "Sync Data" button**
4. **Frontend validation** checks if both date and shift are selected
5. **API Call:**
   ```
   POST /api/loomstatus/sync-from-external-api?date=2026-02-01&shift=A
   Authorization: Bearer <token>
   ```
6. **Backend calls external API:**
   ```
   GET http://localhost:7089/api/Report/GetLoomStatusByShift?date=2026-02-01&shift=A
   ```
7. **External API returns:**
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
           "description": "15.5pc s comb X 14.6pc z o/e carded / 50/3 X 56 , 2/1 Z Twill"
       }
   ]
   ```
8. **Backend processes data:**
   - Parses `allLooms` array into individual loom numbers
   - For each loom in `allLooms`:
     - Creates/updates LoomStatus record
     - Sets ProductionDate, Shift, LoomNo, SortNo, EPI, PPI, Description
   - Returns counts: `{ addedCount, updatedCount, skippedCount }`
9. **Frontend shows success message** with sync statistics
10. **Frontend refreshes table** to display newly synced data

---

## 🎨 UI Features

### **Visual Feedback:**
- ✅ **Spinning icon** during sync
- ✅ **Button state change** (Sync Data → Syncing...)
- ✅ **Toast notifications** for success/error
- ✅ **Blue gradient button** for prominence

### **Error Handling:**
- ❌ Missing date/shift → "Please select both date and shift"
- ❌ External API unavailable → "External API is unavailable - Please ensure external backend is running on port 7089"
- ❌ Network error → "Network error - Cannot connect to external API"
- ❌ Server error → Detailed error message from response

---

## 📊 External API Response Mapping

| External API Field | Internal Database Field | Notes |
|-------------------|------------------------|-------|
| `date` | `ProductionDate` | Used from query param |
| `shift` | `Shift` | Used from query param |
| `sortNo` | `SortNo` | Direct mapping |
| `allLooms[]` | `LoomNo` | Array expanded to multiple records |
| `total` | - | Informational only |
| `epi` | `EPI` | From external API or fallback to SortMaster |
| `ppi` | `PPI` | From external API or fallback to SortMaster |
| `description` | `Description` | Direct mapping |

---

## 🧪 Testing Steps

### **Test 1: Basic Sync**
1. Open page: `http://localhost:8080/masters/loomstatus`
2. Select date: `2026-02-01`
3. Select shift: `A`
4. Click "Sync Data"
5. **Expected:** Success message showing added/updated counts
6. **Expected:** Table displays records with shift='A'

### **Test 2: Different Shift**
1. Change shift to: `B`
2. Click "Sync Data" again
3. **Expected:** Syncs data for shift B
4. **Expected:** Table automatically refreshes to show shift B records

### **Test 3: Error Handling**
1. Stop external backend (port 7089)
2. Click "Sync Data"
3. **Expected:** Error message about external API being unavailable

### **Test 4: Validation**
1. Don't select date
2. Click "Sync Data"
3. **Expected:** Error "Please select both date and shift"

---

## 🎯 Benefits

### **Before:**
- ❌ Multiple confusing buttons
- ❌ No shift selection
- ❌ Unclear which operation does what
- ❌ Manual date entry in sync dialog

### **After:**
- ✅ Single clear "Sync Data" button
- ✅ Integrated shift selector
- ✅ Uses current date/shift selection
- ✅ Automatic refresh after sync
- ✅ Better error messages
- ✅ Visual feedback during sync

---

## 📝 Migration Required

**Don't forget to run:**
```bash
cd backend/PeeVee.API
dotnet ef migrations add AddShiftToLoomStatus
dotnet ef database update
```

This adds the `Shift` column to the `LoomStatus` table in the database.

---

## 🚀 Ready to Use

The implementation is complete and ready for testing. Make sure to:

1. ✅ Run database migration
2. ✅ Restart backend server
3. ✅ Ensure external API is running on port 7089
4. ✅ Test sync functionality with different dates and shifts

---

**Created:** March 25, 2026  
**Status:** ✅ Complete - Ready for Testing
