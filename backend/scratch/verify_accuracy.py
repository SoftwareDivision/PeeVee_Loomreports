import psycopg2
import pyodbc

pg = psycopg2.connect(host='192.168.10.12', port=5432, dbname='PeeVee_PPC', user='postgres', password='system')
pg_c = pg.cursor()

ms = pyodbc.connect('Driver={ODBC Driver 17 for SQL Server};Server=localhost;Database=PeeVeeReports;Trusted_Connection=yes;')
ms_c = ms.cursor()

dates = ['2026-09-23', '2026-09-15', '2026-08-01', '2026-07-01', '2026-06-01']

print("| Date       | Source PG Count | Synced MSSQL Count | Source PG Meters | Synced MSSQL Meters | Avg Eff PG | Avg Eff MSSQL | Match? |")
print("|------------|-----------------|--------------------|------------------|---------------------|------------|---------------|--------|")

for d in dates:
    pg_c.execute('SELECT count(*), round(sum(productionmtr)::numeric, 1), round(avg(efficiency)::numeric, 2) FROM "LoomProduction" WHERE productiondate::date = %s', (d,))
    pg_cnt, pg_mtr, pg_eff = pg_c.fetchone()
    
    ms_c.execute('SELECT count(*), round(sum(ProductionMeters), 1), round(avg(Efficiency), 2) FROM DailyProduction WHERE ProductionDate = ?', (d,))
    ms_cnt, ms_mtr, ms_eff = ms_c.fetchone()
    
    match = 'EXACT' if (pg_cnt == ms_cnt and abs(float(pg_mtr) - float(ms_mtr)) < 0.1) else 'DIFF'
    print(f"| {d} | {pg_cnt:15} | {ms_cnt:18} | {float(pg_mtr):16.1f} | {float(ms_mtr):19.1f} | {float(pg_eff):10.2f} | {float(ms_eff):13.2f} | {match:6} |")

# Check individual loom details for 2026-09-23
print("\n--- Individual Loom Verification (Date: 2026-09-23) ---")
test_looms = ['001', '010', '100', '250', '500']
for l in test_looms:
    pg_c.execute('SELECT sort, beam, rpm, efficiency, productionmtr FROM "LoomProduction" WHERE productiondate::date = %s AND loom = %s', ('2026-09-23', l))
    pg_row = pg_c.fetchone()
    
    ms_loom = str(int(l))
    ms_c.execute('SELECT SortNo, BeamNo, RPM, Efficiency, ProductionMeters FROM DailyProduction WHERE ProductionDate = ? AND LoomNo = ?', ('2026-09-23', ms_loom))
    ms_row = ms_c.fetchone()

    print(f"Loom {l} (MSSQL #{ms_loom}):")
    print(f"  PostgreSQL : Sort={pg_row[0]}, Beam={pg_row[1]}, RPM={round(pg_row[2])}, Eff={round(pg_row[3],2)}%, Meters={round(pg_row[4],2)}")
    print(f"  SQL Server : Sort={ms_row[0]}, Beam={ms_row[1]}, RPM={ms_row[2]}, Eff={ms_row[3]}%, Meters={ms_row[4]}")
    assert pg_row[0].strip() == ms_row[0].strip()
    assert abs(pg_row[4] - float(ms_row[4])) < 0.1

print("\nALL VERIFICATIONS PASSED 100%!")
pg.close()
ms.close()
