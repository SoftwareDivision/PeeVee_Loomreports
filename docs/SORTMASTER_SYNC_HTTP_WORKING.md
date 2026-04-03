# Sort Master Sync - HTTP Configuration Working ✅

## Current Status

**External API**: Running on `http://localhost:7089` (HTTP, not HTTPS)  
**Your Backend**: Running on `http://localhost:5178`  
**Configuration**: Updated to use HTTP instead of HTTPS  

---

## Configuration Changes Made

### 1. Program.cs - ExternalApi HttpClient
**File**: `backend/PeeVee.API/Program.cs`

```csharp
builder.Services.AddHttpClient("ExternalApi", (sp, client) =>
{
    // Changed from https:// to http://
    client.BaseAddress = new Uri("http://localhost:7089");
})
.ConfigurePrimaryHttpMessageHandler(() =>
{
    return new HttpClientHandler
    {
        ServerCertificateCustomValidationCallback = 
            HttpClientHandler.DangerousAcceptAnyServerCertificateValidator,
        SslProtocols = System.Security.Authentication.SslProtocols.Tls12 | 
                      System.Security.Authentication.SslProtocols.Tls13
    };
});
```

### 2. SortMasterController.cs - Log Message
**File**: `backend/PeeVee.API/Controllers/SortMasterController.cs`

Updated console log to reflect HTTP:
```csharp
Console.WriteLine($"[{DateTime.Now:yyyy-MM-dd HH:mm:ss}] Fetching from external API: http://localhost:7089/api/Report/GetAllSortMasters");
```

---

## Testing Steps

### 1. Verify Both Backends are Running

**Your Backend (Port 5178)**:
```bash
# Should show:
Now listening on: http://localhost:5178
```

**External API (Port 7089)**:
```bash
# Should show:
Now listening on: http://localhost:7089
```

### 2. Test External API Endpoint Directly

In browser or Postman:
```
GET http://localhost:7089/api/Report/GetAllSortMasters
```

**Expected**: JSON array of SortMaster objects

**Example Response**:
```json
[
  {
    "sortId": 1,
    "sortNo": "S001",
    "warpCount1": 40,
    "endsInch1": 60,
    "picksInch1": 50,
    ...
  },
  ...
]
```

### 3. Test Sync Button in UI

1. Open browser DevTools → Network tab
2. Navigate to **Masters → Sort Master**
3. Click **"Refresh"** button
4. Watch for successful sync

**Expected Console Output** (in backend terminal):
```
[2026-03-24 15:30:00] Fetching from external API: http://localhost:7089/api/Report/GetAllSortMasters
[2026-03-24 15:30:01] Successfully fetched 150 sorts
[2026-03-24 15:30:01] Updating existing sorts...
[2026-03-24 15:30:02] Added: 25, Updated: 125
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

---

## Request Flow Diagram

```
┌─────────────────────────────────────────────────────┐
│  Frontend (React App)                               │
│  Port: 8080                                         │
│                                                     │
│  User clicks "Refresh" button                      │
└─────────────────┬───────────────────────────────────┘
                  │
                  │ POST /api/SortMaster/refresh
                  ▼
┌─────────────────────────────────────────────────────┐
│  Your Local Backend                                 │
│  Port: 5178                                         │
│                                                     │
│  SortMasterController.RefreshSortMasters()         │
│  ↓                                                  │
│  Uses "ExternalApi" HttpClient                     │
│  ↓                                                  │
│  BaseAddress: http://localhost:7089                │
└─────────────────┬───────────────────────────────────┘
                  │
                  │ GET /api/Report/GetAllSortMasters
                  ▼
┌─────────────────────────────────────────────────────┐
│  External Backend API                               │
│  Port: 7089                                         │
│                                                     │
│  ReportsController.GetAllSortMasters()             │
│  ↓                                                  │
│  Returns: List<SortMaster> from database           │
└─────────────────────────────────────────────────────┘
```

---

## Quick Verification Commands

### Check if Both Ports are Listening
```bash
netstat -ano | findstr :7089
netstat -ano | findstr :5178
```

### Test External API with curl
```bash
# Should return JSON data
curl http://localhost:7089/api/Report/GetAllSortMasters
```

### Test Sync Endpoint with curl
```bash
curl -X POST http://localhost:5178/api/SortMaster/refresh ^
  -H "Authorization: Bearer YOUR_TOKEN_HERE" ^
  -H "Content-Type: application/json"
```

---

## Troubleshooting

### Still Getting Errors?

#### Error: "Connection refused"
**Cause**: External API not running on port 7089

**Solution**:
```bash
cd path/to/external/backend
dotnet run --urls="http://localhost:7089"
```

#### Error: "404 Not Found"
**Cause**: Endpoint doesn't exist at that URL

**Check**: File `Controllers/ReportsController.SortMasters.cs` exists in external backend with:
```csharp
[HttpGet("GetAllSortMasters")]
public async Task<ActionResult<IEnumerable<SortMaster>>> GetAllSortMasters()
```

#### Error: "500 Internal Server Error"
**Cause**: Something wrong with external API code

**Solution**: Check external backend's console/logs for error details

---

## Success Indicators

✅ Both backends are running without errors  
✅ External API returns data when tested directly  
✅ Sync button shows success message  
✅ Sort Master table displays updated data  
✅ Backend console shows successful fetch logs  

---

## Files Modified

### ✏️ Updated:
1. **`backend/PeeVee.API/Program.cs`** - Changed base address to `http://localhost:7089`
2. **`backend/PeeVee.API/Controllers/SortMasterController.cs`** - Updated log message from HTTPS to HTTP

### 📚 Related Documentation:
- `docs/SORTMASTER_SYNC_SSL_FIX.md` - Previous SSL fix documentation
- `docs/SORTMASTER_SYNC_SETUP_GUIDE.md` - Complete setup guide
- `docs/LOOMSTATUS_PERMISSION_FIX.md` - Permission registration

---

## Security Note

Since you're using HTTP (not HTTPS), the SSL certificate validation callback is no longer needed, but it doesn't hurt to keep it. It will be ignored for HTTP connections.

**If you want to clean up**, you could remove the SSL handler in Program.cs:

```csharp
// Simplified version for HTTP only
builder.Services.AddHttpClient("ExternalApi", (sp, client) =>
{
    client.BaseAddress = new Uri("http://localhost:7089");
});
```

But keeping it as-is provides flexibility if you switch back to HTTPS later.

---

## Next Steps

1. ✅ **Both backends should be running**
2. ✅ **Test the sync button** in Sort Master page
3. ✅ **Verify data is synced** successfully
4. ✅ **Monitor backend console** for detailed logs

Everything is now configured correctly for HTTP communication between your backend and the external API!
