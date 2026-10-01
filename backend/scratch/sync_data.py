import psycopg2
import pyodbc
from datetime import datetime, timezone
import time

def sync_all_latest():
    start_time = time.time()
    print("--- Starting Full Sync: PostgreSQL (PeeVee_PPC) -> SQL Server (PeeVeeReports) ---")

    # 1. PostgreSQL Connection
    pg = psycopg2.connect(
        host='192.168.10.12',
        port=5432,
        dbname='PeeVee_PPC',
        user='postgres',
        password='system'
    )
    pg_cur = pg.cursor()

    # 2. SQL Server Connection
    ms = pyodbc.connect(
        'Driver={ODBC Driver 17 for SQL Server};'
        'Server=localhost;'
        'Database=PeeVeeReports;'
        'Trusted_Connection=yes;'
    )
    ms_cur = ms.cursor()

    # 3. Load SortMaster lookup for EPI / PPI
    ms_cur.execute("SELECT SortNo, EndsInch1, PicksInch1 FROM SortMaster WHERE EndsInch1 IS NOT NULL OR PicksInch1 IS NOT NULL")
    sort_lookup = {}
    for row in ms_cur.fetchall():
        sno = (row[0] or '').strip()
        sort_lookup[sno] = (float(row[1] or 0), float(row[2] or 0))
    print(f"Loaded {len(sort_lookup)} sort specs from SortMaster.")

    # 4. Fetch all records from 2026-05-26 onwards
    print("Fetching LoomProduction records from PostgreSQL (2026-05-26 to latest)...")
    pg_cur.execute("""
        SELECT productiondate::date, sort, loom, beam, rpm, efficiency, productionmtr
        FROM "LoomProduction"
        WHERE productiondate::date >= '2026-05-26'
        ORDER BY productiondate ASC
    """)
    records = pg_cur.fetchall()
    print(f"Fetched {len(records)} records from PostgreSQL.")

    if not records:
        print("No records found to sync.")
        return

    # 5. Clean existing rows in DailyProduction >= 2026-05-26 to avoid any duplicates
    print("Clearing any existing data in DailyProduction from 2026-05-26 onwards...")
    ms_cur.execute("DELETE FROM DailyProduction WHERE ProductionDate >= '2026-05-26'")
    ms.commit()

    # 6. Batch Insert into SQL Server
    insert_sql = """
        INSERT INTO DailyProduction 
        (ProductionDate, ShiftName, LoomNo, SortNo, BeamNo, RPM, Efficiency, RunMinutes, StopMinutes, ProductionPick, ProductionMeters, EPI, PPI, CreatedAt)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    """

    now = datetime.now(timezone.utc)
    batch_size = 5000
    batch = []
    total_inserted = 0

    ms_cur.fast_executemany = True

    print(f"Inserting into DailyProduction in batches of {batch_size}...")
    for pdate, sort, loom, beam, rpm, eff, prodmtr in records:
        s_sort = (sort or '').strip()
        s_beam = (beam or '').strip()
        s_loom = (loom or '').strip()
        try:
            s_loom = str(int(s_loom))
        except:
            pass

        r_rpm = int(round(rpm)) if rpm is not None else 0
        r_eff = round(float(eff), 2) if eff is not None else 0.0
        r_mtr = round(float(prodmtr), 2) if prodmtr is not None else 0.0

        run_min = round(480.0 * (r_eff / 100.0), 2)
        stop_min = max(0.0, round(480.0 - run_min, 2))

        epi, ppi = sort_lookup.get(s_sort, (None, None))
        picks = round((r_mtr * 100.0 * (ppi if ppi else 60.0)) / 2.54, 1)

        batch.append((
            pdate,
            'A',
            s_loom,
            s_sort,
            s_beam,
            r_rpm,
            r_eff,
            run_min,
            stop_min,
            picks,
            r_mtr,
            epi,
            ppi,
            now
        ))

        if len(batch) >= batch_size:
            ms_cur.executemany(insert_sql, batch)
            ms.commit()
            total_inserted += len(batch)
            print(f"  Inserted {total_inserted}/{len(records)} records...")
            batch = []

    if batch:
        ms_cur.executemany(insert_sql, batch)
        ms.commit()
        total_inserted += len(batch)
        print(f"  Inserted {total_inserted}/{len(records)} records...")

    pg.close()
    ms.close()
    elapsed = round(time.time() - start_time, 2)
    print(f"--- SUCCESS: Synced {total_inserted} records in {elapsed} seconds! ---")

if __name__ == "__main__":
    sync_all_latest()
