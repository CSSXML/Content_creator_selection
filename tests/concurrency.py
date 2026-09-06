"""Local PostgreSQL fixture only. Never reads .env or contacts Supabase."""
import subprocess
import concurrent.futures
import uuid

PSQL = r'C:\Program Files\PostgreSQL\16\bin\psql.exe'
ARGS = [PSQL, '-h', '127.0.0.1', '-p', '55439', '-U', 'postgres', '-d', 'counter_runtime_test_0905', '-v', 'ON_ERROR_STOP=1', '-Atc']
owner, sponsor, deal = (str(uuid.uuid4()) for _ in range(3))
def sql(query):
    return subprocess.run(ARGS + [query], capture_output=True, text=True)
setup = sql(f"""insert into auth.users(id,email) values('{owner}','concurrency@example.test');
insert into public.profiles(id) values('{owner}');
insert into public.sponsors(id,owner_id,name) values('{sponsor}','{owner}','Concurrency fixture');
insert into public.deals(id,owner_id,sponsor_id) values('{deal}','{owner}','{sponsor}');""")
assert setup.returncode == 0, setup.stderr
def reserve(_):
    return sql(f"select public.reserve_photo('{owner}','{deal}','{uuid.uuid4()}',100,'image/png')")
with concurrent.futures.ThreadPoolExecutor(max_workers=5) as pool:
    results = list(pool.map(reserve, range(5)))
assert sum(r.returncode == 0 for r in results) == 4
assert sum('PHOTO_LIMIT' in r.stderr for r in results) == 1
assert sql(f"select count(*) from public.deal_photos where deal_id='{deal}'").stdout.strip() == '4'
print('Concurrent photo reservations: 4 accepted, 1 rejected; no over-allocation.')
