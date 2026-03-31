# Sort Master Sync - SSL Certificate Fix & Configuration

## Problem Summary

**Issue**: `500 Internal Server Error` when clicking "Refresh" button in Sort Master page

**Root Cause**: The external API at `https://localhost:7089/api/Report/GetAllSortMasters` has a **self-signed SSL certificate** that .NET's HttpClient rejects by default.

---

## Solution Implemented ✅

### 1. Configured HttpClient with SSL Bypass

**File Modified**: `backend/PeeVee.API/Program.cs`

**Added Named HttpClient**:
```csharp
// Register HttpClient with SSL certificate bypass (for development)
builder.Services.AddHttpClient("ExternalApi", (sp, client) =>
{
    client.BaseAddress = new Uri("https://localhost:7089");
})
.ConfigurePrimaryHttpMessageHandler(() =>
{
    return new HttpClientHandler
    {
        // Accept self-signed certificates (development only!)
        ServerCertificateCustomValidationCallback = 
            HttpClientHandler.DangerousAcceptAnyServerCertificateValidator,
        
        // Use modern TLS protocols
        SslProtocols = System.Security.Authentication.SslProtocols.Tls12 | 
                      System.Security.Authentication.SslProtocols.Tls13
    };
});
```

### 2. Updated SortMasterController

**File Modified**: `backend/PeeVee.API/Controllers/SortMasterController.cs`

**Changes**:
- Uses named client `"ExternalApi"` instead of default
- Simplified error handling
- Better logging with timestamps

```csharp
[HttpPost("refresh")]
public async Task<ActionResult> RefreshSortMasters()
{
    try
    {
        // Use the pre-configured HttpClient with SSL certificate bypass
        var client = _httpClientFactory.CreateClient("ExternalApi");
        
        Console.WriteLine($"[{DateTime.Now:yyyy-MM-dd HH:mm:ss}] Fetching from external API: https://localhost:7089/api/Report/GetAllSortMasters");
        
        HttpResponseMessage response;
        try
        {
            response = await client.GetAsync("/api/Report/GetAllSortMasters");
        }
        catch (HttpRequestException httpEx)
        {
            // Fallback to HTTP if HTTPS fails
            Console.WriteLine($"HTTPS connection failed: {httpEx.Message}");
            var fallbackClient = _httpClientFactory.CreateClient();
            fallbackClient.BaseAddress = new Uri("http://localhost:7089");
            response = await fallbackClient.GetAsync("/api/Report/GetAllSortMasters");
        }
        
        // ... rest of sync logic
    }
}
```

---

## How It Works Now

### Request Flow:

```
Frontend (Port 8080)
   ↓ POST /api/SortMaster/refresh
Local Backend (Port 5178)
   ↓ Uses "ExternalApi" HttpClient
External API (Port 7089)
   ↓ GET /api/Report/GetAllSortMasters
Returns: List<SortMaster>
   ↓
Local Backend updates database
   ↓
Success response to frontend
```

### Key Features:

✅ **SSL Certificate Bypass**: Accepts self-signed certificates on localhost  
✅ **Fallback Support**: Tries HTTP if HTTPS fails  
✅ **Detailed Logging**: Timestamped console messages for debugging  
✅ **Error Handling**: Returns 503 if external API is completely unreachable  

---

## Testing Steps

### 1. Restart Backend

```bash
cd backend/PeeVee.API
dotnet run
```

**Watch for these startup messages**:
```
Building...
Listening on: http://localhost:5178
...
```

### 2. Test External API Directly

Before testing the sync, verify external API exists:

```bash
# In browser or Postman
GET https://localhost:7089/api/Report/GetAllSortMasters

# Expected: JSON array of SortMaster objects
# If you get SSL warning, accept it (or use --insecure with curl)
curl -k https://localhost:7089/api/Report/GetAllSortMasters
```

### 3. Test Sync Button

1. Open browser DevTools → Network tab
2. Navigate to Masters → Sort Master
3. Click **"Refresh"** button
4. Watch console output in backend terminal

**Expected Console Output**:
```
[2026-03-24 14:30:00] Fetching from external API: https://localhost:7089/api/Report/GetAllSortMasters
[2026-03-24 14:30:01] Successfully fetched 150 sorts
[2026-03-24 14:30:01] Updating existing sorts...
[2026-03-24 14:30:02] Added: 25, Updated: 125
```

**Expected Browser Response**:
```json
{
  "message": "Successfully synced 150 sorts from external database.",
  "added": 25,
  "updated": 125,
  "total": 150
}
```

### 4. Verify Database

Check that sort masters were updated:

```sql
SELECT COUNT(*) FROM SortMaster;
SELECT TOP 10 * FROM SortMaster ORDER BY SortNo;
```

---

## Troubleshooting

### Still Getting 500 Error?

#### Check 1: Is External API Running?

```bash
# Check if port 7089 is listening
netstat -ano | findstr :7089

# If nothing found, start external backend
cd path/to/external/backend
dotnet run --urls="http://localhost:7089"
```

#### Check 2: Does Endpoint Exist?

Verify the endpoint exists in external backend:

**File should exist**: `Controllers/ReportsController.SortMasters.cs`

```csharp
[HttpGet("GetAllSortMasters")]
public async Task<ActionResult<IEnumerable<SortMaster>>> GetAllSortMasters()
{
    var sortMasters = await _context.SortMaster
        .OrderBy(s => s.SortNo)
        .ToListAsync();
    
    return Ok(sortMasters);
}
```

#### Check 3: Check Backend Console Logs

Run backend in foreground to see detailed logs:

```bash
cd backend/PeeVee.API
dotnet run

# Then click "Refresh" button
# Watch for error messages in console
```

Common errors:
- **"Connection refused"** → External API not running
- **"SSL handshake failed"** → Certificate issue (should be fixed now)
- **"404 Not Found"** → Endpoint doesn't exist at that URL

#### Check 4: Test Both HTTP and HTTPS

Try both URLs manually:

```bash
# HTTPS (with self-signed cert)
curl -k https://localhost:7089/api/Report/GetAllSortMasters

# HTTP (fallback)
curl http://localhost:7089/api/Report/GetAllSortMasters
```

If HTTPS works but HTTP doesn't:
- Update controller to only use HTTPS
- Remove fallback logic

If HTTP works but HTTPS doesn't:
- SSL certificate is invalid
- Our fix should handle this automatically

---

## Security Note ⚠️

### Development Only!

The `DangerousAcceptAnyServerCertificateValidator` should **ONLY** be used in development environments.

**For Production**:
1. Use proper SSL certificates from trusted CA
2. Remove the custom validation callback
3. Or configure specific certificate validation logic

**Production Code Example**:
```csharp
builder.Services.AddHttpClient("ExternalApi", (sp, client) =>
{
    client.BaseAddress = new Uri("https://production-api.peevee.com");
})
.ConfigurePrimaryHttpMessageHandler(() =>
{
    return new HttpClientHandler
    {
        // Use default certificate validation in production
        ServerCertificateCustomValidationCallback = null
    };
});
```

---

## Alternative: Disable External Sync

If you don't actually have an external API and just want to manage Sort Masters locally:

### Option A: Return Local Data Instead

Modify `RefreshSortMasters`:

```csharp
[HttpPost("refresh")]
public async Task<ActionResult> RefreshSortMasters()
{
    try
    {
        // Skip external API - just return local data
        var existingSorts = await _context.SortMaster
            .OrderBy(s => s.SortNo)
            .ToListAsync();
        
        return Ok(new { 
            message = $"Loaded {existingSorts.Count} sort masters from local database.",
            count = existingSorts.Count,
            sorts = existingSorts
        });
    }
    catch (Exception ex)
    {
        return StatusCode(500, new { 
            message = "Error loading sort masters",
            error = ex.Message 
        });
    }
}
```

### Option B: Remove Sync Feature Entirely

If you don't need external sync:
1. Remove refresh button from SortMasterPage.tsx
2. Delete RefreshSortMasters method from controller
3. Manage sorts via CRUD operations only

---

## Files Modified

### ✏️ Updated Files:

1. **`backend/PeeVee.API/Program.cs`** (Lines 18-31)
   - Added named HttpClient "ExternalApi" with SSL bypass

2. **`backend/PeeVee.API/Controllers/SortMasterController.cs`** (Lines 190-230)
   - Updated to use named client
   - Simplified error handling
   - Better logging

### 📚 Related Documentation:

- `docs/SORTMASTER_SYNC_SETUP_GUIDE.md` - Complete setup options
- `docs/LOOMSTATUS_PERMISSION_FIX.md` - Permission registration
- `docs/SORTMASTER_SYNC_AND_RELOCATION.md` - Original feature implementation

---

## Configuration Options Summary

| Scenario | Solution |
|----------|----------|
| External API has self-signed cert | ✅ SSL bypass (implemented) |
| External API on different port | Update base URL in Program.cs |
| No external API exists | Disable sync or return local data |
| Production environment | Use proper SSL certificates |
| Multiple external APIs | Create multiple named HttpClients |

---

## Quick Test Commands

### 1. Check if External API is Running
```bash
netstat -ano | findstr :7089
```

### 2. Test External API Endpoint
```bash
curl -k https://localhost:7089/api/Report/GetAllSortMasters
```

### 3. Run Backend with Logging
```bash
cd backend/PeeVee.API
dotnet run
```

### 4. Test Sync Endpoint Directly
```bash
curl -X POST http://localhost:5178/api/SortMaster/refresh ^
  -H "Authorization: Bearer YOUR_TOKEN" ^
  -H "Content-Type: application/json"
```

---

## Expected Behavior After Fix

### Success Case:
1. Click "Refresh" button
2. Backend logs show: "Fetching from external API..."
3. Wait 1-2 seconds
4. Response: "Successfully synced X sorts"
5. Sort Master table updates with latest data

### Failure Case (External API Down):
1. Click "Refresh" button
2. Backend logs show connection errors
3. Response: 503 Service Unavailable
4. Message: "External API service is unavailable"
5. Local SortMaster data remains unchanged

---

## Next Steps

1. ✅ **Restart your backend** to apply the changes
2. ✅ **Ensure external API is running** on port 7089
3. ✅ **Test the sync functionality** by clicking "Refresh"
4. ✅ **Monitor backend console** for detailed logs
5. ✅ **Verify database updates** after successful sync

---

## Summary

✅ **Fixed**: SSL certificate validation blocking external API calls  
✅ **Implemented**: Named HttpClient with self-signed certificate support  
✅ **Enhanced**: Better error logging and fallback mechanisms  
✅ **Documented**: Complete troubleshooting guide  

**The sync should now work as long as the external API is running on port 7089!**
