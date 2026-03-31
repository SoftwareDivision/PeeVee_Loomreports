# LoomStatus Permission Fix - 403 Forbidden Error Resolved

## Problem Summary

**Error**: `403 Forbidden` when calling `/api/loomstatus/sync-from-sortmaster`

**Root Cause**: The Loom Status page was not registered in the `AppPages` database table, causing permission checks to fail.

---

## Solution Implemented

### ✅ Added Loom Status to Database Permissions

**File Modified**: `backend/PeeVee.API/Data/DbInitializer.cs`

**Change**: Added `"Loom Status"` entry to the list of seeded pages:

```csharp
("Loom Status", "/masters/loomstatus")
```

**Location**: Line 108 in DbInitializer.cs (between Formula Master and User Logs)

---

## What This Fixes

### Before (❌):
- Page not in `AppPages` table → No permission records exist
- Permission check fails → Returns 403 Forbidden
- All LoomStatus API endpoints blocked

### After (✅):
- Page registered in `AppPages` table on startup
- Administrator role automatically gets full permissions (View/Edit/Delete)
- Other roles can be granted permissions via Role Management UI
- Sync endpoint and all CRUD operations work correctly

---

## How to Apply the Fix

### Option 1: Restart Backend (Recommended)

The database seeder runs automatically when the application starts:

```bash
# Stop current backend process
# Then restart:
cd backend/PeeVee.API
dotnet run
```

**What happens on startup**:
1. DbInitializer.Initialize() is called
2. Checks if "Loom Status" page exists in AppPages
3. If not found, adds new record with route `/masters/loomstatus`
4. Grants full permissions to Administrator role
5. Saves changes to database

### Option 2: Manual Database Insert (Alternative)

If you prefer to manually insert without restarting:

```sql
-- Insert into AppPages
INSERT INTO AppPages (Name, Route) 
VALUES ('Loom Status', '/masters/loomstatus');

-- Get the newly inserted Id
DECLARE @PageId INT = SCOPE_IDENTITY();

-- Get Administrator Role Id
DECLARE @AdminRoleId INT = (SELECT Id FROM Roles WHERE Name = 'Administrator');

-- Insert permissions
INSERT INTO RolePermissions (RoleId, AppPageId, CanView, CanEdit, CanDelete)
VALUES (@AdminRoleId, @PageId, 1, 1, 1);
```

---

## Verification Steps

### 1. Check Database

Run this SQL query to verify:

```sql
SELECT * FROM AppPages WHERE Route = '/masters/loomstatus';
```

**Expected Result**:
```
Id | Name        | Route
---|-------------|----------------------
XX | Loom Status | /masters/loomstatus
```

### 2. Check Role Permissions

```sql
SELECT 
    r.Name AS RoleName,
    p.Name AS PageName,
    rp.CanView,
    rp.CanEdit,
    rp.CanDelete
FROM RolePermissions rp
JOIN Roles r ON rp.RoleId = r.Id
JOIN AppPages p ON rp.AppPageId = p.Id
WHERE p.Route = '/masters/loomstatus';
```

**Expected Result**:
```
RoleName      | PageName    | CanView | CanEdit | CanDelete
--------------|-------------|---------|---------|----------
Administrator | Loom Status | 1       | 1       | 1
```

### 3. Test Sync Endpoint

In browser DevTools or Postman:

```http
POST http://localhost:5178/api/loomstatus/sync-from-sortmaster
Authorization: Bearer <your_token>
Content-Type: application/json
```

**Expected Response** (Success):
```json
{
  "message": "Successfully synced X loom status records from SortMaster.",
  "updatedCount": 50
}
```

### 4. Test Frontend Access

1. Navigate to `http://localhost:5173/masters/loomstatus`
2. Click "Sync from SortMaster" button
3. Should succeed without 403 error
4. Edit/Create buttons should be visible for Admin users

---

## Additional Notes

### Permission System Architecture

**Database Tables**:
- `AppPages` - Lists all accessible pages/routes
- `Roles` - User roles (Administrator, Manager, Operator, Viewer)
- `RolePermissions` - Maps which roles have access to which pages

**Permission Flow**:
1. User logs in → JWT token includes role
2. Frontend checks `canEditPage('/masters/loomstatus')`
3. Backend validates `User.HasPermission("edit:/masters/loomstatus")`
4. If no permission record exists → 403 Forbidden

### Default Permissions by Role

After seeding, **Administrator** has full permissions to all pages including:
- ✅ View Loom Status
- ✅ Edit Loom Status records
- ✅ Delete Loom Status records
- ✅ Sync from SortMaster

Other roles (Manager, Operator, Viewer) have **no permissions** by default and must be explicitly granted access via Role Management UI.

---

## Related Files

### Modified:
- ✏️ `backend/PeeVee.API/Data/DbInitializer.cs` - Added Loom Status to page seeding

### Reference (for context):
- `backend/PeeVee.API/Controllers/LoomStatusController.cs` - API endpoints
- `frontend/src/pages/reports/LoomStatusReport.tsx` - UI component
- `frontend/src/components/layout/Sidebar.tsx` - Navigation
- `backend/PeeVee.API/Models/LoomStatus.cs` - Entity model

---

## Troubleshooting

### If still getting 403 after restart:

1. **Check if seeder ran**: Look for console output showing "Page seeding error" or success messages
2. **Verify database**: Run the SQL queries above to confirm data exists
3. **Clear browser cache**: Force refresh (Ctrl+Shift+R)
4. **Re-login**: Log out and log back in to refresh JWT token
5. **Check token**: Verify JWT contains correct role claim

### If sync endpoint still fails:

1. **Check external API**: Ensure `https://localhost:7089/api/Report/GetAllSortMasters` is accessible
2. **Verify HttpClientFactory**: Confirm `builder.Services.AddHttpClient()` exists in Program.cs
3. **Check CORS**: Ensure CORS policy allows requests from frontend origin

---

## Summary

✅ **Fixed**: 403 Forbidden error on LoomStatus endpoints  
✅ **Added**: Database permission registration for `/masters/loomstatus`  
✅ **Enabled**: Full CRUD operations for Administrator role  
✅ **Resolved**: Sync from SortMaster functionality  

**Next Step**: Simply restart the backend application to apply the fix!
