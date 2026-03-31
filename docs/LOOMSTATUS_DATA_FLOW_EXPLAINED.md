# LoomStatus Data Flow - Visual Guide

## 🔄 Two-Step Sync Process Explained

```mermaid
graph LR
    A[Empty Database] -->|Step 1: Sync External API| B[Records Created]
    B -->|Step 2: Sync SortMaster| C[EPI/PPI Updated]
    
    style A fill:#ff6b6b,color:#fff
    style B fill:#ffd43b,color:#000
    style C fill:#51cf66,color:#fff
```

---

## ❌ Problem: Clicking Only "Sync EPI/PPI"

```mermaid
graph LR
    A[Empty Database] -->|Click Sync EPI/PPI| B[Still Empty!]
    
    style A fill:#ff6b6b,color:#fff
    style B fill:#ff6b6b,color:#fff
    
    note[This button only UPDATES existing records\nIt does NOT CREATE new records!]
    
    style note fill:#ffe066,stroke:#f59f00
```

**Why no data appears:**
- "Sync EPI/PPI" = Updates EXISTING records
- If no records exist → Nothing to update → No effect!

---

## ✅ Solution: Use Both Buttons in Order

### Step 1: Create Records (NEW BUTTON)

```mermaid
graph TD
    A[Click 'Sync from External API'] --> B[Call External API]
    B --> C[Get Production Data]
    C --> D[Parse AllLooms Field]
    D --> E[For Each Loom Number]
    E --> F{SortMaster Exists?}
    F -->|Yes| G[CREATE LoomStatus Record]
    F -->|No| H[Skip Record]
    G --> I[Save to Database]
    I --> J[Records Appear in UI!]
    
    style A fill:#228be6,color:#fff
    style G fill:#51cf66,color:#fff
    style H fill:#ffa94d,color:#000
    style J fill:#51cf66,color:#fff
```

**What happens:**
1. Calls `http://localhost:7089/api/Report/loomstatus-report`
2. Gets response: `{ "records": [...] }`
3. For each record:
   - Parses "AllLooms" field → individual loom numbers
   - Looks up SortNo in local SortMaster table
   - Gets EPI from `SortMaster.EndsInch1`
   - Gets PPI from `SortMaster.PicksInch1`
   - **INSERTS** new LoomStatus record
4. Result: **New records created!**

### Step 2: Update EPI/PPI (EXISTING BUTTON)

```mermaid
graph TD
    A[Click 'Sync EPI/PPI'] --> B[Load Existing LoomStatus Records]
    B --> C[For Each Record]
    C --> D{SortMaster Found?}
    D -->|Yes| E[UPDATE EPI/PPI Values]
    D -->|No| F[Skip Record]
    E --> G[Save Changes]
    G --> H[EPI/PPI Updated!]
    
    style A fill:#228be6,color:#fff
    style E fill:#ffd43b,color:#000
    style H fill:#ffd43b,color:#000
```

**What happens:**
1. Loads ALL existing LoomStatus records
2. For each record:
   - Finds matching SortMaster by SortNo
   - Updates EPI to current `SortMaster.EndsInch1`
   - Updates PPI to current `SortMaster.PicksInch1`
   - **UPDATES** existing record
3. Result: **EPI/PPI values refreshed!**

---

## 📊 Complete Data Flow Diagram

```mermaid
sequenceDiagram
    participant User
    participant UI as Frontend UI
    participant LC as LoomStatusController
    participant ExtAPI as External API
    participant DB as Local Database
    participant SM as SortMaster Table
    participant LS as LoomStatus Table
    
    Note over User,LS: PHASE 1: Create Records (NEW BUTTON)
    User->>UI: Click "Sync from External API"
    UI->>LC: POST /sync-from-external-api
    
    LC->>ExtAPI: GET /api/Report/loomstatus-report
    ExtAPI-->>LC: JSON with records
    
    LC->>SM: Load all SortMasters
    SM-->>LC: Dictionary of SortNo→Data
    
    loop For each external record
        LC->>LC: Parse AllLooms string
        loop For each loom number
            LC->>SM: Lookup SortNo
            SM-->>LC: SortMaster entity
            
            alt SortMaster exists
                LC->>LS: Check if exists (Date+Loom)
                
                alt New record
                    LC->>LS: INSERT new record
                    Note over LS: ProductionDate<br/>LoomNo<br/>SortNo<br/>EPI (from SM)<br/>PPI (from SM)<br/>Description
                else Exists already
                    LC->>LS: UPDATE if changed
                end
            else SortMaster missing
                LC->>LC: Skip this record
            end
        end
    end
    
    LC->>DB: SaveChangesAsync()
    DB-->>LC: Success
    
    LC-->>UI: Return results
    UI-->>User: Show success toast + refresh table
    
    Note over User,LS: PHASE 2: Update EPI/PPI (EXISTING BUTTON)
    User->>UI: Click "Sync EPI/PPI"
    UI->>LC: POST /sync-from-sortmaster
    
    LC->>LS: Load all LoomStatus records
    LS-->>LC: List of records
    
    loop For each LoomStatus record
        LC->>SM: Find matching SortMaster
        SM-->>LC: SortMaster entity
        
        alt SortMaster found
            LC->>LS: UPDATE EPI/PPI
            Note over LS: Set EPI = SM.EndsInch1<br/>Set PPI = SM.PicksInch1
        else Not found
            LC->>LC: Skip record
        end
    end
    
    LC->>DB: SaveChangesAsync()
    DB-->>LC: Success
    
    LC-->>UI: Return results
    UI-->>User: Show success toast + refresh table
```

---

## 🗂️ Database State Transitions

### Before Any Sync
```sql
LoomStatus table:
┌──────────────┬─────────┬─────────┬─────┬─────┐
│ProductionDate│ LoomNo  │ SortNo  │ EPI │ PPI │
├──────────────┼─────────┼─────────┼─────┼─────┤
│              │         │         │     │     │  ← EMPTY!
└──────────────┴─────────┴─────────┴─────┴─────┘
```

### After External API Sync
```sql
LoomStatus table:
┌──────────────┬─────────┬──────────┬──────┬──────┐
│ProductionDate│ LoomNo  │ SortNo   │ EPI  │ PPI  │
├──────────────┼─────────┼──────────┼──────┼──────┤
│  2026-03-25  │   101   │ JQVF1209 │144.0 │ 96.0 │  ← NEW RECORD
│  2026-03-25  │   102   │ JQVF1209 │144.0 │ 96.0 │  ← NEW RECORD
│  2026-03-25  │   103   │ JQVF1210 │120.5 │ 88.25│  ← NEW RECORD
└──────────────┴─────────┴──────────┴──────┴──────┘
```

### After SortMaster Sync
```sql
LoomStatus table:
┌──────────────┬─────────┬──────────┬──────┬──────┐
│ProductionDate│ LoomNo  │ SortNo   │ EPI  │ PPI  │
├──────────────┼─────────┼──────────┼──────┼──────┤
│  2026-03-25  │   101   │ JQVF1209 │145.0 │ 97.0 │  ← UPDATED EPI/PPI
│  2026-03-25  │   102   │ JQVF1209 │145.0 │ 97.0 │  ← UPDATED EPI/PPI
│  2026-03-25  │   103   │ JQVF1210 │121.0 │ 89.0 │  ← UPDATED EPI/PPI
└──────────────┴─────────┴──────────┴──────┴──────┘
                        ↑
                  Changed from 144.0→145.0, 96.0→97.0
```

---

## 🔍 Debug Flow: Why Isn't My Data Appearing?

### Check 1: Is External API Returning Data?

```mermaid
graph TD
    A[Test External API] --> B{Returns Data?}
    B -->|No| C[❌ Fix External API]
    B -->|Yes| D[✅ External API OK]
    
    style C fill:#ff6b6b,color:#fff
    style D fill:#51cf66,color:#fff
```

**Test:**
```bash
curl http://localhost:7089/api/Report/loomstatus-report
```

**Expected:**
```json
{
  "records": [
    {
      "sortNo": "JQVF1209",
      "allLooms": "101,102,103",
      "total": 450.5
    }
  ]
}
```

### Check 2: Does SortMaster Have Data?

```mermaid
graph TD
    A[Check SortMaster] --> B{Has Records?}
    B -->|No| C[❌ Run SortMaster Refresh First]
    B -->|Yes| D[✅ SortMaster OK]
    
    style C fill:#ff6b6b,color:#fff
    style D fill:#51cf66,color:#fff
```

**Test:**
```sql
SELECT COUNT(*) FROM SortMaster;
-- Expected: > 0
```

### Check 3: Did Sync Actually Create Records?

```mermaid
graph TD
    A[Run External Sync] --> B{Check addedCount?}
    B -->|addedCount = 0| C[❌ Check Skipped Records]
    B -->|addedCount > 0| D[✅ Records Created!]
    
    C --> E{Check skippedCount?}
    E -->|skippedCount > 0| F[❌ Missing SortMasters]
    E -->|skippedCount = 0| G[❌ External API Returned Empty]
    
    style C fill:#ffa94d,color:#000
    style D fill:#51cf66,color:#fff
    style F fill:#ff6b6b,color:#fff
    style G fill:#ff6b6b,color:#fff
```

**Check Response:**
```json
{
  "addedCount": 120,    // ← Should be > 0
  "updatedCount": 0,
  "skippedCount": 5,    // ← If > 0, some SortMasters missing
  "message": "..."
}
```

### Check 4: Are Records Visible in UI?

```mermaid
graph TD
    A[Records in Database?] --> B{Select Correct Date?}
    B -->|No| C[❌ Change Date Filter in UI]
    B -->|Yes| D{Records Appear?}
    D -->|No| E[❌ Check Browser Console]
    D -->|Yes| F[✅ SUCCESS!]
    
    style C fill:#ffd43b,color:#000
    style F fill:#51cf66,color:#fff
```

**Check:**
1. Look at date selector in UI
2. Make sure it matches sync date
3. Refresh page
4. Check browser console for errors

---

## 📋 Quick Reference Table

| Button | Creates Records? | Updates Records? | When to Use |
|--------|-----------------|------------------|-------------|
| **Sync from External API** | ✅ YES | ❌ NO | First time setup, daily data import |
| **Sync EPI/PPI** | ❌ NO | ✅ YES | After SortMaster values change |
| **Add Record** (manual) | ✅ YES (one at a time) | ✅ YES (if editing) | Manual entry for specific looms |

---

## 🎯 Typical Daily Workflow

```mermaid
graph TD
    A[Start of Day] --> B{Need Today's Data?}
    B -->|Yes| C[1. Click 'Sync from External API']
    B -->|No| D[Skip to step 3]
    
    C --> E{Records Created?}
    E -->|Yes| F[2. Verify in UI]
    E -->|No| G[Check Troubleshooting Guide]
    
    F --> H{SortMaster Updated Recently?}
    H -->|Yes| I[3. Done! ✓]
    H -->|No| J[Optional: Click 'Sync EPI/PPI']
    
    J --> K[4. EPI/PPI Updated!]
    K --> I
    
    style C fill:#228be6,color:#fff
    style F fill:#51cf66,color:#fff
    style J fill:#ffd43b,color:#000
    style I fill:#51cf66,color:#fff
```

---

## 💡 Pro Tips

1. **Always sync External API first** → Creates the records
2. **Then sync SortMaster** → Ensures latest EPI/PPI values
3. **Check backend console** → Shows detailed sync logs
4. **Use date filter** → Sync specific dates if needed
5. **Monitor skippedCount** → Indicates missing SortMasters

---

**Created:** March 25, 2026  
**Purpose:** Visual explanation of why data wasn't appearing and how to fix it
