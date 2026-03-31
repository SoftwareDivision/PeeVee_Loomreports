# Sort Master External API Sync - Setup Guide

## Problem Summary

**Error**: `500 Internal Server Error` when calling `/api/SortMaster/refresh`

**Root Cause**: The refresh endpoint tries to fetch data from an external API at `localhost:7089`, but this service is either:
1. Not running
2. Not configured
3. Doesn't have the required endpoint

---

## Architecture Overview

```
┌─────────────────────────────────────────────────────────────┐
│                   Your Local Backend                         │
│                   (Port 5178)                                │
│                                                              │
│  ┌──────────────────┐                                       │
│  │ SortMaster       │◄─── POST /api/SortMaster/refresh     │
│  │ Controller       │                                       │
│  └────────┬─────────┘                                       │
│           │                                                  │
│           │ HTTP Request                                     │
│           ▼                                                  │
│  ┌──────────────────────────────────────────────────────┐   │
│  │  External API Client (HttpClientFactory)             │   │
│  └────────┬─────────────────────────────────────────────┘   │
│           │                                                  │
│           │ Calls: http://localhost:7089                    │
│           │      /api/Report/GetAllSortMasters              │
│           ▼                                                  │
└───────────┼──────────────────────────────────────────────────┘
            │
            │ Should connect to:
            ▼
┌─────────────────────────────────────────────────────────────┐
│              EXTERNAL BACKEND SERVICE                        │
│              (Port 7089 - MUST BE RUNNING)                   │
│                                                              │
│  ┌──────────────────┐                                       │
│  │ ReportsController│                                       │
│  │ .SortMasters.cs  │◄─── GET /api/Report/GetAllSortMasters│
│  └──────────────────┘                                       │
│                                                              │
│  Returns: List<SortMaster>                                  │
└─────────────────────────────────────────────────────────────┘
```

---

## Solution Options

### Option 1: Start External Backend Service (If It Exists)

**If you have a separate backend instance running on port 7089:**

1. **Ensure it's running**:
   ```bash
   # Check if something is listening on port 7089
   netstat -ano | findstr :7089
   
   # If nothing found, start the external backend
   cd path/to/external/backend
   dotnet run --urls="http://localhost:7089"
   ```

2. **Verify the endpoint exists**:
   - File should exist: `Controllers/ReportsController.SortMasters.cs`
   - Route: `GET /api/Report/GetAllSortMasters`
   
3. **Test the endpoint directly**:
   ```bash
   curl http://localhost:7089/api/Report/GetAllSortMasters
   ```

4. **Retry the sync**:
   - Go to Sort Master page
   - Click "Refresh" button
   - Should now work

---

### Option 2: Configure Different External URL (If API is Elsewhere)

**If the external API runs on a different server/port:**

Update `SortMasterController.cs`:

```csharp
[HttpPost("refresh")]
public async Task<ActionResult> RefreshSortMasters()
{
    try
    {
        var client = _httpClientFactory.CreateClient();
        
        // CHANGE THIS URL to your actual external API location
        string baseUrl = "https://your-external-api-domain.com";
        // or
        string baseUrl = "http://192.168.1.100:7089";
        
        client.BaseAddress = new Uri(baseUrl);
        
        // ... rest of code
    }
}
```

**Better approach - Use Configuration**:

1. **Add to appsettings.json**:
   ```json
   {
     "ExternalApi": {
       "BaseUrl": "http://your-external-api:7089",
       "Enabled": true
     }
   }
   ```

2. **Update controller to read from config**:
   ```csharp
   private readonly string _externalApiBaseUrl;
   
   public SortMasterController(
       AppDbContext context, 
       IAuditService audit,
       IHttpClientFactory httpClientFactory,
       IConfiguration config)
   {
       _context = context;
       _audit = audit;
       _httpClientFactory = httpClientFactory;
       _externalApiBaseUrl = config["ExternalApi:BaseUrl"];
   }
   
   // Then use:
   client.BaseAddress = new Uri(_externalApiBaseUrl);
   ```

---

### Option 3: Disable External Sync (Use Direct Database Access)

**If you don't have an external API and just want to manage Sort Master locally:**

Modify the refresh method to skip external API call:

```csharp
[HttpPost("refresh")]
public async Task<ActionResult> RefreshSortMasters()
{
    try
    {
        // Skip external API - just return current local data
        var existingSorts = await _context.SortMaster
            .OrderBy(s => s.SortNo)
            .ToListAsync();
        
        return Ok(new { 
            message = $"Successfully loaded {existingSorts.Count} sort masters from local database.",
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

**Or remove the refresh button entirely** if not needed.

---

### Option 4: Create Mock External API for Testing

**If you need to test but don't have external API yet:**

Create a simple mock endpoint in your own backend:

```csharp
// Add to Program.cs or a test controller
app.MapGet("/mock/external/sorts", async (AppDbContext context) =>
{
    return await context.SortMaster.OrderBy(s => s.SortNo).ToListAsync();
});
```

Then update SortMasterController to call your mock endpoint during development.

---

## Enhanced Error Handling (Already Implemented ✅)

I've updated the `RefreshSortMasters` method with better error reporting:

**Features**:
- ✅ Tries HTTPS first, then falls back to HTTP
- ✅ Detailed console logging with timestamps
- ✅ Specific error messages for connection failures
- ✅ Returns 503 Service Unavailable if external API is down
- ✅ Includes exception details in response for debugging

**Example Error Response** (when API is unavailable):
```json
{
  "message": "External API service is unavailable",
  "error": "Connection failed",
  "details": "Cannot connect to external API at http://localhost:7089. Please ensure the external backend is running on port 7089.",
  "exceptionMessage": "Connection refused..."
}
```

---

## Testing Steps

### Test Connection:

1. **Check if external API is accessible**:
   ```bash
   # In browser or Postman
   GET http://localhost:7089/api/Report/GetAllSortMasters
   
   # Expected: JSON array of SortMaster objects
   # If fails: External API is not running
   ```

2. **Check backend console logs**:
   ```bash
   # When you click "Refresh" button, look for:
   [2026-03-24 HH:mm:ss] Attempting to fetch from: https://localhost:7089/api/Report/GetAllSortMasters
   ```

3. **Test sync endpoint**:
   ```bash
   curl -X POST http://localhost:5178/api/SortMaster/refresh \
     -H "Authorization: Bearer YOUR_TOKEN" \
     -H "Content-Type: application/json"
   ```

### Expected Responses:

**Success** (External API reachable):
```json
{
  "message": "Successfully synced 150 sorts from external database.",
  "added": 25,
  "updated": 125,
  "total": 150
}
```

**Failure** (External API unreachable):
```json
{
  "message": "External API service is unavailable",
  "error": "Connection failed",
  "details": "Cannot connect to external API at http://localhost:7089..."
}
```

---

## Common Scenarios

### Scenario A: Development Environment
**You're developing locally and don't have external API:**

→ **Solution**: Use Option 3 (disable external sync) or Option 4 (create mock)

### Scenario B: Production with Two Backends
**You have production backend on 7089 and dev backend on 5178:**

→ **Solution**: Ensure production backend is running and accessible (Option 1)

### Scenario C: Cloud-Based External API
**Your external API is hosted in cloud/on different server:**

→ **Solution**: Update base URL to point to cloud API (Option 2)

### Scenario D: Migrating to Single Database
**You want to consolidate into one backend:**

→ **Solution**: Remove external sync logic, manage Sort Masters via CRUD operations only

---

## Recommendation

Based on typical PeeVee setup, here's what I recommend:

**For Development**:
- Disable external sync (Option 3)
- Manage Sort Masters directly via UI CRUD operations
- Use seed data or manual entry

**For Production**:
- If you actually have two separate backend systems → Use Option 1
- If you only have one backend → Disable sync (Option 3)

**The sync feature was designed for scenarios where:**
- Multiple factories with separate databases
- Central master data management system
- Data replication from legacy systems

**If none of these apply to you, you probably don't need external sync.**

---

## Files Modified

### Updated:
- ✏️ `backend/PeeVee.API/Controllers/SortMasterController.cs` - Enhanced error handling and logging

### Reference:
- `backend/PeeVee.API/Controllers/ReportsController.SortMasters.cs` - External API endpoint (must exist on port 7089)
- `backend/PeeVee.API/Program.cs` - HttpClientFactory registration

---

## Next Steps

1. **Decide which option applies to your setup** (1-4 above)
2. **If Option 1**: Start the external backend on port 7089
3. **If Option 2**: Update the base URL configuration
4. **If Option 3**: Modify or disable the refresh endpoint
5. **Test the sync functionality**
6. **Monitor backend console logs for debugging**

---

## Quick Fix Command

If you just want to see what error you're getting:

```bash
# Run backend in foreground to see logs
cd backend/PeeVee.API
dotnet run

# Then click "Refresh" button in UI
# Watch console output for detailed error messages
```

The enhanced logging will show exactly where the connection is failing.
