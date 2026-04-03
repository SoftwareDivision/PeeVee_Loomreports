# Loom Status Sidebar & SortMaster Sync Fix

## Changes Implemented

### ✅ 1. Loom Status Added to Sidebar

**Location**: Masters section (above User Logs)

**Files Modified**:
- `frontend/src/components/layout/Sidebar.tsx` - Added Loom Status navigation item

**Navigation Path**: 
- **Expanded View**: Masters → Loom Status (with ClipboardList icon)
- **Collapsed View**: Shows ClipboardList icon in tooltip

**Route**: `/masters/loomstatus`

**Permission Required**: `view:/masters/loomstatus`

---

### ✅ 2. SortMaster Refresh Endpoint Enhanced

**Issue**: 500 Internal Server Error when calling `/api/SortMaster/refresh`

**Root Cause**: External API endpoint may not be accessible at `https://localhost:7089`

**Solution Implemented**:
1. Added fallback from HTTPS to HTTP
2. Added detailed error logging to console
3. Improved error response with status codes

**Modified File**: `backend/PeeVee.API/Controllers/SortMasterController.cs`

**Enhanced Code Features**:
```csharp
// Tries HTTPS first, then falls back to HTTP
string baseUrl = "https://localhost:7089";
try {
    response = await client.GetAsync("/api/Report/GetAllSortMasters");
} catch (HttpRequestException) {
    // Fallback to HTTP
    baseUrl = "http://localhost:7089";
    response = await client.GetAsync("/api/Report/GetAllSortMasters");
}
```

---

## How to Fix the 500 Error

### Option 1: Ensure Backend is Running on Port 7089

1. **Check if backend is running**:
   ```bash
   # Look for process on port 7089
   netstat -ano | findstr :7089
   ```

2. **Start backend if not running**:
   ```bash
   cd backend/PeeVee.API
   dotnet run
   ```

3. **Verify external API endpoint exists**:
   ```bash
   curl https://localhost:7089/api/Report/GetAllSortMasters
   # or
   curl http://localhost:7089/api/Report/GetAllSortMasters
   ```

### Option 2: Update Base URL Configuration

If your backend runs on a different port, update the URL in `SortMasterController.cs`:

```csharp
// Change this line:
string baseUrl = "https://localhost:7089";

// To your actual backend URL:
string baseUrl = "https://localhost:YOUR_PORT";
// or
string baseUrl = "http://localhost:YOUR_PORT";
```

### Option 3: Check CORS Configuration

Ensure CORS is properly configured in `Program.cs`:

```csharp
builder.Services.AddCors(options =>
{
    options.AddPolicy("AllowAll", builder =>
    {
        builder.SetIsOriginAllowed(origin => true)
            .AllowAnyMethod()
            .AllowAnyHeader()
            .AllowCredentials();
    });
});
```

---

## Testing the Fix

### Test Loom Status in Sidebar:

1. **Navigate to**: `http://localhost:5173/masters/loomstatus`
2. **Check sidebar**: Should see "Loom Status" under Masters section
3. **Verify permissions**: Edit/Delete buttons should work based on user role

### Test SortMaster Refresh:

1. **Open Browser DevTools** → Network tab
2. **Go to**: Masters → Sort Master
3. **Click "Refresh" button**
4. **Check console logs** for messages like:
   ```
   Attempting to fetch from: https://localhost:7089/api/Report/GetAllSortMasters
   ```
5. **Expected Response** (success):
   ```json
   {
     "message": "Successfully synced 150 sorts from external database.",
     "added": 25,
     "updated": 125,
     "total": 150
   }
   ```
6. **Error Response** (if API unavailable):
   ```json
   {
     "message": "Failed to fetch data from external API",
     "statusCode": 404,
     "reason": "Not Found"
   }
   ```

---

## Debugging Steps

### If you still get 500 error:

1. **Check backend logs** in terminal where `dotnet run` is executing
2. **Look for exception details** in the response body
3. **Verify GetAllSortMasters endpoint exists**:
   - File: `ReportsController.SortMasters.cs`
   - Route: `GET /api/Report/GetAllSortMasters`

### Verify Endpoint Registration:

In `Program.cs`, ensure these lines exist:
```csharp
builder.Services.AddHttpClient(); // For IHttpClientFactory
app.MapControllers(); // Maps all controller routes
```

### Test External API Directly:

```bash
# Using curl
curl -X GET https://localhost:7089/api/Report/GetAllSortMasters \
  -H "Accept: application/json" \
  --insecure

# Or use Postman/Swagger to test the endpoint
```

---

## File Summary

### Modified Files (2):
1. ✏️ `frontend/src/components/layout/Sidebar.tsx` - Added Loom Status navigation
2. ✏️ `backend/PeeVee.API/Controllers/SortMasterController.cs` - Enhanced refresh with fallback

### Related Files (for reference):
- `frontend/src/App.tsx` - Route definition (`/masters/loomstatus`)
- `frontend/src/pages/reports/LoomStatusReport.tsx` - Page component
- `backend/PeeVee.API/Controllers/ReportsController.SortMasters.cs` - External API endpoint

---

## Next Steps

1. ✅ Loom Status is now visible in sidebar under Masters
2. ⚠️ Fix the 500 error by ensuring backend API is accessible
3. 🔄 Test the sync functionality once API is available
4. 📝 Consider adding configuration for base URL in `appsettings.json`

---

## Configuration Enhancement (Optional)

For better maintainability, move the base URL to configuration:

**appsettings.json**:
```json
{
  "ExternalApi": {
    "BaseUrl": "https://localhost:7089"
  }
}
```

**SortMasterController.cs**:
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

This allows changing the URL without recompiling code.
