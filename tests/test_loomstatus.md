# LoomStatus Feature - Test Guide

## Backend API Endpoints

### 1. Test GetLoomStatusReport
```http
GET https://localhost:7089/api/report/loomstatus-report?date=2024-01-15
Authorization: Bearer {token}
```

### 2. Test CRUD Operations

#### Get All LoomStatuses (with filters)
```http
GET https://localhost:7089/api/loomstatus?date=2024-01-15
Authorization: Bearer {token}
```

#### Get by ID
```http
GET https://localhost:7089/api/loomstatus/1
Authorization: Bearer {token}
```

#### Create New Record
```http
POST https://localhost:7089/api/loomstatus
Content-Type: application/json
Authorization: Bearer {token}

{
  "productionDate": "2024-01-15",
  "loomNo": 101,
  "sortNo": "JQVF1209",
  "epi": 144.00,
  "ppi": 96.00,
  "description": "Test record"
}
```

#### Update Record
```http
PUT https://localhost:7089/api/loomstatus/1
Content-Type: application/json
Authorization: Bearer {token}

{
  "productionDate": "2024-01-15",
  "loomNo": 101,
  "sortNo": "JQVF1209",
  "epi": 145.00,
  "ppi": 97.00,
  "description": "Updated record"
}
```

#### Delete Record
```http
DELETE https://localhost:7089/api/loomstatus/1
Authorization: Bearer {token}
```

### 3. Bulk Import
```http
POST https://localhost:7089/api/loomstatus/bulk
Content-Type: application/json
Authorization: Bearer {token}

[
  {
    "productionDate": "2024-01-15",
    "loomNo": 101,
    "sortNo": "JQVF1209",
    "epi": 144.00,
    "ppi": 96.00,
    "description": "Bulk import 1"
  },
  {
    "productionDate": "2024-01-15",
    "loomNo": 102,
    "sortNo": "JQVF1210",
    "epi": 150.00,
    "ppi": 100.00,
    "description": "Bulk import 2"
  }
]
```

### 4. Sync EPI/PPI from SortMaster
```http
POST https://localhost:7089/api/loomstatus/sync-from-sortmaster
Authorization: Bearer {token}
```

## Frontend Testing

### Access the Page
1. Navigate to: `http://localhost:5173/reports/loom-status`
2. Login with valid credentials
3. Verify page loads correctly

### Test Features
- [ ] Date filter works and fetches data for selected date
- [ ] Statistics cards display correct values
- [ ] Search functionality filters records
- [ ] Pagination works correctly
- [ ] Add new record dialog opens
- [ ] Form validation works
- [ ] Auto-fill EPI/PPI when selecting Sort No
- [ ] Edit existing record
- [ ] Delete record confirmation
- [ ] Export to Excel downloads file
- [ ] Print button opens print dialog
- [ ] Import dialog opens
- [ ] Sync EPI/PPI button works

## Database Verification

### Check Table Structure
```sql
SELECT COLUMN_NAME, DATA_TYPE, IS_NULLABLE
FROM INFORMATION_SCHEMA.COLUMNS
WHERE TABLE_NAME = 'LoomStatus'
ORDER BY ORDINAL_POSITION;
```

### Verify Sample Data
```sql
SELECT TOP 10 *
FROM LoomStatus
ORDER BY ProductionDate DESC, LoomNo;
```

### Check Relationships
```sql
SELECT 
    ls.ProductionDate,
    ls.LoomNo,
    lm.WvgShed,
    ls.SortNo,
    sm.EndsInch1 as SortMaster_EPI,
    ls.EPI as Stored_EPI,
    sm.PicksInch1 as SortMaster_PPI,
    ls.PPI as Stored_PPI
FROM LoomStatus ls
LEFT JOIN LoomMaster lm ON ls.LoomNo = lm.LoomNo
LEFT JOIN SortMaster sm ON ls.SortNo = sm.SortNo
WHERE ls.ProductionDate = '2024-01-15';
```

## Permission Setup

Make sure to register the page permissions in the database:

```sql
-- Check if pages exist
SELECT * FROM AppPages WHERE Name LIKE '%Loom Status%';

-- If not found, you may need to add them via the admin interface
-- or directly insert:
INSERT INTO AppPages (Name, Route, Icon, Category)
VALUES 
('Loom Status', '/reports/loom-status', 'ClipboardList', 'count-loom');
```

## Common Issues & Solutions

### Issue: Foreign Key Constraint Failed
**Solution**: Ensure the SortNo exists in SortMaster table before creating LoomStatus record.

### Issue: Duplicate Record Error
**Solution**: Each (ProductionDate, LoomNo) combination must be unique. Update existing record instead.

### Issue: EPI/PPI Not Auto-Filling
**Solution**: Verify that the selected SortNo exists in SortMaster and has EndsInch1/PicksInch1 values.

### Issue: Permission Denied
**Solution**: 
1. Login as admin
2. Go to Role Management
3. Grant "view:loom-status", "edit:loom-status", "delete:loom-status" permissions
4. Or assign Administrator role for full access
