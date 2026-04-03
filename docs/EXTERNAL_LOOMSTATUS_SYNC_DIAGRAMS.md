# External LoomStatus Sync - Architecture Diagram

## System Architecture Overview

```mermaid
graph TB
    subgraph "Frontend Layer"
        A[React Frontend<br/>localhost:8080]
    end
    
    subgraph "Local Backend Layer"
        B[LoomStatusController<br/>localhost:5178]
        C[AppDbContext]
        D[HttpClientFactory]
    end
    
    subgraph "External Backend Layer"
        E[External Reports API<br/>localhost:7089]
        F[External Database<br/>PeeVeeReports]
    end
    
    subgraph "Local Database Layer"
        G[(Local SQL Database<br/>PeeVee.API)]
    end
    
    A -->|HTTP POST /api/loomstatus/sync-from-external-api| B
    B -->|1. HTTP GET via HttpClient| D
    D -->|2. Forward request| E
    E -->|3. Query external DB| F
    F -->|4. Return raw data| E
    E -->|5. JSON response| D
    D -->|6. Deserialize DTO| B
    B -->|7. Query SortMaster| C
    C -->|8. Return SortMaster data| G
    G -->|9. SortMaster data| C
    C -->|10. SortMaster data| B
    B -->|11. Join & Process| B
    B -->|12. INSERT/UPDATE| C
    C -->|13. Persist data| G
    G -->|14. Success| C
    C -->|15. Return results| B
    B -->|16. JSON response| A
```

---

## Data Flow Sequence

```mermaid
sequenceDiagram
    participant UI as Frontend UI
    participant LC as LoomStatusController
    participant HC as HttpClient
    participant EA as External API
    participant DB as Local Database
    participant SM as SortMaster Table
    participant LS as LoomStatus Table
    
    UI->>LC: POST /sync-from-external-api
    activate LC
    
    LC->>HC: CreateClient("ExternalApi")
    HC->>EA: GET /api/Report/loomstatus-report
    EA-->>HC: JSON Response with records
    HC-->>LC: ExternalLoomStatusResponseDto
    
    LC->>DB: Query SortMaster table
    DB-->>LC: Dictionary<string, SortMaster>
    
    loop For each external record
        LC->>LC: Parse AllLooms string
        loop For each loom number
            LC->>SM: Lookup by SortNo
            SM-->>LC: SortMaster entity
            
            alt SortMaster found
                LC->>LS: Check if exists (Date + LoomNo)
                
                alt Record exists
                    LS-->>LC: Existing record
                    LC->>LC: Compare fields
                    opt Has changes
                        LC->>LS: UPDATE record
                    end
                else Record new
                    LC->>LS: INSERT new record
                end
                
                LC->>LS: Set EPI from SortMaster.EndsInch1
                LC->>LS: Set PPI from SortMaster.PicksInch1
                LC->>LS: Set Description from Quality
            else SortMaster not found
                LC->>LC: Skip record (log warning)
            end
        end
    end
    
    LC->>DB: SaveChangesAsync()
    DB-->>LC: Success
    
    LC->>LC: Log audit trail
    LC-->>UI: Return results JSON
    deactivate LC
```

---

## Component Interaction

```mermaid
componentDiagram
    [Frontend App] --> [LoomStatusController] : HTTP Request
    [LoomStatusController] --> [IHttpClientFactory] : Create Client
    [IHttpClientFactory] --> [External API] : HTTP GET
    [External API] --> [LoomStatusController] : JSON Response
    [LoomStatusController] --> [AppDbContext] : Query SortMaster
    [AppDbContext] --> [SortMaster Table] : SELECT
    [SortMaster Table] --> [AppDbContext] : Entities
    [AppDbContext] --> [LoomStatusController] : Dictionary
    [LoomStatusController] --> [AppDbContext] : INSERT/UPDATE LoomStatus
    [AppDbContext] --> [LoomStatus Table] : DML Operations
    [LoomStatus Table] --> [AppDbContext] : Success
    [AppDbContext] --> [LoomStatusController] : Rows Affected
    [LoomStatusController] --> [AuditService] : Log Action
    [LoomStatusController] --> [Frontend App] : JSON Response
```

---

## Entity Relationship

```mermaid
erDiagram
    LoomStatus {
        int LoomStatusId PK
        date ProductionDate
        int LoomNo FK
        string SortNo FK
        decimal EPI
        decimal PPI
        string Description
        datetime CreatedAt
        datetime UpdatedAt
    }
    
    SortMaster {
        int SortId PK
        string SortNo UK
        decimal EndsInch1
        decimal PicksInch1
        string Weave
        string HsnCode
    }
    
    LoomMaster {
        int LoomNo PK
        string WvgShed
        string LoomType
    }
    
    LoomStatus ||--o| SortMaster : "references (SortNo)"
    LoomStatus ||--o| LoomMaster : "references (LoomNo)"
    
    note for LoomStatus
        Unique constraint:
        (ProductionDate, LoomNo)
        
        Foreign keys:
        - SortNo → SortMaster.SortNo
        - LoomNo → LoomMaster.LoomNo
    end note
```

---

## State Transition

```mermaid
stateDiagram-v2
    [*] --> NotSynced : Initial state
    
    NotSynced --> Syncing : Start sync
    Syncing --> FetchingData : Call external API
    FetchingData --> ProcessingRecords : Data received
    ProcessingRecords --> LookingUpSortMaster : Parse records
    LookingUpSortMaster --> InsertingRecords : SortMaster found
    LookingUpSortMaster --> SkippingRecords : SortMaster not found
    InsertingRecords --> SavingToDatabase : Process all
    SkippingRecords --> SavingToDatabase : Process all
    SavingToDatabase --> Synced : Success
    Syncing --> SyncFailed : Error occurred
    FetchingData --> SyncFailed : API unavailable
    ProcessingRecords --> SyncFailed : Invalid data format
    SavingToDatabase --> SyncFailed : Database error
    Synced --> [*] : Complete
    SyncFailed --> [*] : Error returned
```

---

## Activity Flow

```mermaid
activityDiagram
    start
    :Receive HTTP POST request;
    :Create HttpClient;
    :Call external API endpoint;
    
    if (External API available?) then (yes)
        :Deserialize JSON response;
        :Load SortMaster into dictionary;
        
        fork
            :Parse AllLooms field;
        forkagain
            :Extract individual loom numbers;
        endfork
        
        :For each loom number;
        
        if (SortMaster exists?) then (yes)
            if (Record exists in DB?) then (yes)
                :Check for changes;
                if (Has changes?) then (yes)
                    :UPDATE existing record;
                else (no changes)
                    :Skip (no update needed);
                endif
            else (new record)
                :INSERT new record;
            endif
        else (SortMaster not found)
            :Log warning and skip;
        endif
        
        :Save all changes to database;
        :Log audit trail;
        :Return success response;
    else (API unavailable)
        :Return 503 error;
    endif
    stop
```

---

## Deployment Architecture

```mermaid
graph LR
    subgraph "Client Machine"
        A[Browser<br/>React App]
    end
    
    subgraph "Development Server"
        B[ASP.NET Core<br/>PeeVee.API<br/>Port 5178]
        C[(Local DB<br/>PeeVee.API)]
    end
    
    subgraph "External Server"
        D[ASP.NET Core<br/>External API<br/>Port 7089]
        E[(External DB<br/>PeeVeeReports)]
    end
    
    A -->|HTTPS| B
    B -->|HTTP| D
    D -->|SQL| E
    B -->|SQL| C
```

---

## Permission Flow

```mermaid
flowchart TD
    A[User Request] --> B{Authenticated?}
    B -->|No JWT| C[401 Unauthorized]
    B -->|Valid JWT| D{Has Permission?}
    D -->|No 'Loom Status'| E[403 Forbidden]
    D -->|Has 'Loom Status'| F{Can Edit?}
    F -->|No| G[403 Forbidden]
    F -->|Yes| H[Execute Sync]
    H --> I[Return Results]
    
    style C fill:#ff6b6b
    style E fill:#ff6b6b
    style G fill:#ff6b6b
    style H fill:#51cf66
    style I fill:#51cf66
```

---

## Error Handling Flow

```mermaid
flowchart TD
    A[Start Sync] --> B{External API Available?}
    B -->|No| C[Return 503<br/>Service Unavailable]
    B -->|Yes| D{Valid JSON Response?}
    D -->|No| E[Return 500<br/>Parse Error]
    D -->|Yes| F{SortMaster Exists?}
    F -->|No for some| G[Skip those records<br/>Continue processing]
    F -->|Yes for all| H[Process normally]
    G --> I{Database Error?}
    H --> I
    I -->|Yes| J[Return 500<br/>Database Error<br/>Rollback transaction]
    I -->|No| K[Return 200<br/>Success with counts]
    
    style C fill:#ff6b6b,color:#fff
    style E fill:#ff6b6b,color:#fff
    style J fill:#ff6b6b,color:#fff
    style K fill:#51cf66,color:#fff
    style G fill:#ffd43b,color:#000
```

---

## Performance Optimization Strategy

```mermaid
mindmap
  root((Performance))
    Batch Operations
      AddRange for inserts
      UpdateRange for updates
      Single SaveChanges
    Efficient Lookups
      Dictionary O(1) lookup
      Load SortMaster once
      Avoid N+1 queries
    Async I/O
      Non-blocking HTTP
      Async database calls
      Parallel where possible
    Change Detection
      Only update changed
      Skip unchanged records
      Reduce DB writes
    Memory Management
      Stream large responses
      Dispose HttpClient
      Use AsNoTracking
```

---

**Diagrams Created:** March 25, 2026  
**Purpose:** Visual documentation for External LoomStatus Sync implementation
