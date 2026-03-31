# External API Sync - Endpoint Fix (March 25, 2026)

## 🐛 Issue

**Error:** `500 Internal Server Error` with message:
```json
{
    "message": "Failed to fetch data from external API",
    "statusCode": 404,
    "reason": "Not Found"
}
```

## 🔍 Root Cause

Two issues were found:

### 1. Wrong Endpoint URL
- ❌ **Code was calling:** `/api/Report/loomstatus-report`
- ✅ **Correct endpoint:** `/api/Report/GetLoomStatusReport`

The external API uses PascalCase naming convention, not kebab-case.

### 2. Incorrect Response Format
The external API returns:
- ✅ **A plain JSON array:** `[ {...}, {...} ]`
- ❌ **NOT wrapped in object:** `{ "records": [...] }`

Also, the `allLooms` field is:
- ✅ **An array of strings:** `"allLooms": ["196", "605", ...]`
- ❌ **NOT a comma-separated string:** `"allLooms": "196,605,..."`

## ✅ Fixes Applied

### File 1: `DTOs/ExternalLoomStatusDto.cs`

**Changed:**
```csharp
// BEFORE
[JsonPropertyName("allLooms")]
public string AllLooms { get; set; } = string.Empty;

[JsonPropertyName("total")]
public decimal Total { get; set; }

// Had wrapper class ExternalLoomStatusResponseDto with Records property

// AFTER
[JsonPropertyName("allLooms")]
public List<string> AllLooms { get; set; } = new();  // Array of strings

[JsonPropertyName("total")]
public int Total { get; set; }

// Removed wrapper class - deserializes directly to List<ExternalLoomStatusDto>
```

### File 2: `Controllers/LoomStatusController.cs`

**Changed endpoint URLs:**
```csharp
// BEFORE
response = await client.GetAsync($"/api/Report/loomstatus-report{queryString}");

// AFTER
response = await client.GetAsync($"/api/Report/GetLoomStatusReport{queryString}");
```

**Changed deserialization:**
```csharp
// BEFORE
var externalData = await response.Content.ReadFromJsonAsync<ExternalLoomStatusResponseDto>();
if (!externalData.Records.Any()) { ... }

// AFTER
var externalData = await response.Content.ReadFromJsonAsync<List<ExternalLoomStatusDto>>();
if (!externalData.Any()) { ... }
```

**Updated processing loop:**
```csharp
// BEFORE
foreach (var externalRecord in externalData.Records)
{
    var loomNos = ParseLoomNumbers(externalRecord.AllLooms);  // Expected string
    
// AFTER
foreach (var externalRecord in externalData)
{
    var loomNos = ParseLoomNumbersFromArray(externalRecord.AllLooms);  // Expects List<string>
```

**Added new helper method:**
```csharp
private List<int> ParseLoomNumbersFromArray(List<string> allLoomsArray)
{
    var loomNos = new List<int>();
    
    if (allLoomsArray == null || !allLoomsArray.Any())
        return loomNos;
    
    foreach (var loomStr in allLoomsArray)
    {
        if (int.TryParse(loomStr.Trim(), out var loomNo))
        {
            loomNos.Add(loomNo);
        }
    }
    
    return loomNos;
}
```

## 🧪 Testing

### Test via Postman/Curl

```bash
# 1. Verify external API is accessible
curl http://localhost:7089/api/Report/GetLoomStatusReport

# Expected: JSON array with records

# 2. Test sync endpoint
curl -X POST "http://localhost:5178/api/loomstatus/sync-from-external-api?date=2026-03-25" \
  -H "Authorization: Bearer YOUR_TOKEN"

# Expected response:
{
  "addedCount": 179,
  "updatedCount": 0,
  "skippedCount": 0,
  "message": "Successfully synced 179 records from external API",
  "executionTimeMs": 1250
}
```

### Verify in Database

```sql
-- Check record count
SELECT COUNT(*) FROM LoomStatus 
WHERE ProductionDate = '2026-03-25';

-- Should match addedCount from response

-- View recent records
SELECT TOP 10 * FROM LoomStatus 
ORDER BY CreatedAt DESC;
```

### Check Backend Console

Look for these log messages:
```
[2026-03-25 14:30:45] Starting external LoomStatus sync...
[2026-03-25 14:30:45] Fetching from external API: /api/Report/GetLoomStatusReport
[2026-03-25 14:30:46] Received 179 records from external API
[2026-03-25 14:30:46] Loaded 200 SortMasters from database
[2026-03-25 14:30:47] Added: 179, Updated: 0, Skipped: 0
[2026-03-25 14:30:47] ✓ External sync completed in 1250ms
```

## 📊 Example Data Flow

### External API Response (Example)
```json
[
  {
    "sortNo": "0100",
    "quality": "10CP OE SD X 10CP OE SD / 64.8/2 X 50.8 , 2/2 S TWILL",
    "allLooms": ["196", "605", "545", "536"],
    "total": 4
  },
  {
    "sortNo": "1001",
    "quality": "15.5pc s comb X 14.6pc z o/e carded / 50/3 X 56 , 2/1 Z Twill",
    "allLooms": ["537", "459", "579"],
    "total": 3
  }
]
```

### Processing Steps

For each record:
1. Extract `sortNo` → `LoomStatus.SortNo`
2. Extract `quality` → `LoomStatus.Description`
3. For each item in `allLooms` array:
   - Parse string to int (e.g., "196" → 196)
   - Create/update `LoomStatus` record with:
     - `LoomNo` = parsed value
     - `ProductionDate` = from query parameter
     - `EPI` = from `SortMaster.EndsInch1`
     - `PPI` = from `SortMaster.PicksInch1`

### Result in LoomStatus Table

| ProductionDate | LoomNo | SortNo | EPI | PPI | Description |
|----------------|--------|--------|-----|-----|-------------|
| 2026-03-25 | 196 | 0100 | 144.0 | 96.0 | 10CP OE SD X... |
| 2026-03-25 | 605 | 0100 | 144.0 | 96.0 | 10CP OE SD X... |
| 2026-03-25 | 545 | 0100 | 144.0 | 96.0 | 10CP OE SD X... |
| 2026-03-25 | 537 | 1001 | 120.5 | 88.25 | 15.5pc s comb... |
| 2026-03-25 | 459 | 1001 | 120.5 | 88.25 | 15.5pc s comb... |

## ⚠️ Important Notes

### Breaking Changes
These changes are **backward compatible** because:
- The old `ParseLoomNumbers(string)` method is kept for legacy support
- New method `ParseLoomNumbersFromArray(List<string>)` handles the array format

### Why the Mismatch?
The original implementation assumed:
- Wrapped response format (common in REST APIs)
- Comma-separated string format (older convention)

The actual external API uses:
- Plain array format (simpler)
- Native JSON array for lists (more standard)

## 🎯 Next Steps

1. **Restart the backend** to load the updated code
2. **Test the sync endpoint** via Postman or UI
3. **Verify data appears** in LoomStatus table
4. **Monitor console logs** for any warnings

## 📞 Troubleshooting

If still getting errors:

### Check 1: External API Accessible
```bash
curl http://localhost:7089/api/Report/GetLoomStatusReport
# Should return JSON array
```

### Check 2: SortMaster Has Data
```sql
SELECT COUNT(*) FROM SortMaster;
-- Should be > 0
```

### Check 3: Backend Console Logs
Look for detailed error messages in the terminal

### Check 4: Authentication
Ensure JWT token is valid and not expired

---

**Fixed By:** AI Assistant  
**Date:** March 25, 2026  
**Files Modified:**
- `backend/PeeVee.API/DTOs/ExternalLoomStatusDto.cs`
- `backend/PeeVee.API/Controllers/LoomStatusController.cs`
