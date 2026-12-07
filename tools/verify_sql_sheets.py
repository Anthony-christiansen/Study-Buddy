"""Content verification for SQL and spreadsheet numeric items whose data is given in the stem.
SQL semantics checked with SQLite (standard NULL/aggregate/join behaviour shared with BigQuery
for these cases). Spreadsheet formulas re-computed in Python. Run: python3 tools/verify_sql_sheets.py"""
import sqlite3, sys
db = sqlite3.connect(":memory:"); q = lambda s: db.execute(s).fetchall()
checks = []
def chk(item, got, want): checks.append((item, got, want, abs(float(got) - float(want)) < 1e-9))
q("create table products(id int)"); q("insert into products values (1),(2),(3)")
q("create table sales(product_id int)"); q("insert into sales values (1),(1),(2),(2),(4)")
chk("d465.p.sqj.02", q("select count(*) from products inner join sales on products.id = sales.product_id")[0][0], 4)
q("create table c(coupon text)"); q("insert into c values ('A'),('B'),(NULL),('A'),(NULL),('C')")
chk("d465.p.sqa.02", q("select count(distinct coupon) from c")[0][0], 3)
chk("d465.p.sqa.03 (COUNT(*))", q("select count(*) from c")[0][0], 6)
chk("d465.p.sqa.03 (COUNT(col))", q("select count(coupon) from c")[0][0], 4)
q("create table a(amount int)"); q("insert into a values (5),(10),(NULL),(15),(20),(NULL)")
chk("d465.h.sqf.02", q("select count(*) from a where amount <> 10")[0][0], 3)
q("create table r(rating int)"); q("insert into r values (4),(NULL),(2),(NULL),(3)")
chk("d465.h.sqa.01", q("select avg(rating) from r")[0][0], 3)
q("create table o(region text)"); q("insert into o values " + ",".join(["('N')"]*4 + ["('S')"]*6))
chk("d465.h.sqa.03", len(q("select region, count(*) from o group by region")), 2)
q("create table e(dept int)"); q("insert into e values (10),(10),(20),(NULL)")
q("create table d(dept int)"); q("insert into d values (10),(30)")
chk("d465.h.sqj.01", q("select count(*) from e left join d on e.dept = d.dept")[0][0], 4)
chk("d465.p.ssq.03", (40 * 3) * (1 - 25 / 100), 90)
chk("d465.h.ssq.01 (BigQuery / is FLOAT64)", 7 / 2, 3.5)
# spreadsheets
chk("d465.p.ssf.03", sum([10, 20, 30, 40, 50]), 150)
chk("d465.p.stf.03", len("  Denver  ".strip()), 6)
chk("d465.p.sca.03", sum(a * b for a, b in zip([2, 5, 3], [10, 4, 6])), 58)
A = ["East", "West", "East", "West", "East"]; B = [10, 40, 20, 60, 30]
chk("d465.p.sca.04", sum(b for a, b in zip(A, B) if a == "East") / A.count("East"), 20)
A = ["Web", "Store", "Web", "Web", "Store"]; B = [30, 50, 10, 40, 20]
chk("d465.h.sca.01", sum(b for a, b in zip(A, B) if a == "Web") - A.count("Store"), 78)
chk("d465.h.slk.02", dict([("A", 12), ("B", 30), ("C", 18)])["C"] * 2, 36)
chk("d465.p.int.02", 45 / 900 * 100, 5)
# text items
txt = [("d465.p.stf.01", "WH-4471-B"[:2], "WH"), ("d465.p.stf.02", "WH-4471-B"[3:7], "4471"),
       ("d465.h.stf.01", "sku_00981_red"[10:13].upper(), "RED"), ("d465.p.scc.02", "INV-20261207"[4:8], "2026"),
       ("d465.h.scc.01", "  West ".strip() + "-" + str(7), "West-7")]
fails = 0
for item, got, want, ok in checks:
    print(("PASS" if ok else "FAIL"), item, "got", got, "want", want); fails += (not ok)
for item, got, want in txt:
    ok = got == want; print(("PASS" if ok else "FAIL"), item, "got", got, "want", want); fails += (not ok)
print(f"\nSQL/sheets verification: {len(checks) + len(txt) - fails} passed, {fails} failed")
sys.exit(1 if fails else 0)
