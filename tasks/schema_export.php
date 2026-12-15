<?php
// Read-only export of the live Supabase (Postgres) structure. Writes JSON/SQL into out/. Never prints secrets.
$u = parse_url(getenv('SUPABASE_DB_URL'));
$dsn = sprintf('pgsql:host=%s;port=%d;dbname=%s;sslmode=require', $u['host'], $u['port'] ?? 5432, ltrim($u['path'] ?? '/postgres', '/'));
$pdo = new PDO($dsn, urldecode($u['user']), urldecode($u['pass']), [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION, PDO::ATTR_TIMEOUT => 20]);
$pdo->exec("set default_transaction_read_only = on");
$q = fn($sql) => $pdo->query($sql)->fetchAll(PDO::FETCH_ASSOC);
$out = __DIR__ . '/../out';
@mkdir($out, 0755, true);

$tables = array_column($q("select table_name from information_schema.tables where table_schema='public' and table_type='BASE TABLE' order by 1"), 'table_name');
$cols = $q("select table_name,column_name,ordinal_position,data_type,udt_name,is_nullable,column_default,character_maximum_length,numeric_precision,numeric_scale,is_generated,generation_expression from information_schema.columns where table_schema='public' order by table_name,ordinal_position");
$cons = $q("select c.conrelid::regclass::text as tbl, c.conname, c.contype, pg_get_constraintdef(c.oid) as def from pg_constraint c join pg_namespace n on n.oid=c.connamespace where n.nspname='public' order by 1,2");
$idx = $q("select tablename, indexname, indexdef from pg_indexes where schemaname='public' order by 1,2");
$pol = $q("select tablename, policyname, permissive, roles::text as roles, cmd, qual, with_check from pg_policies where schemaname='public' order by 1,2");
$trg = $q("select event_object_table as tbl, trigger_name, action_timing, event_manipulation, action_statement from information_schema.triggers where trigger_schema='public' order by 1,2");
$trgdef = $q("select c.relname as tbl, t.tgname, pg_get_triggerdef(t.oid) as def from pg_trigger t join pg_class c on c.oid=t.tgrelid join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and not t.tgisinternal order by 1,2");
$fn = $q("select p.proname, pg_get_function_identity_arguments(p.oid) as args, p.prosecdef, pg_get_functiondef(p.oid) as def from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.prokind='f' order by 1");
$counts = [];
foreach ($tables as $t) { $counts[$t] = (int)$pdo->query('select count(*) from public."' . $t . '"')->fetchColumn(); }
$authCols = $q("select column_name,data_type from information_schema.columns where table_schema='auth' and table_name='users' order by ordinal_position");
$authCount = (int)$pdo->query('select count(*) from auth.users')->fetchColumn();
$buckets = $q("select bucket_id, count(*) as objects, coalesce(sum((metadata->>'size')::bigint),0) as bytes from storage.objects group by 1");
$cron = [];
try { $cron = $q("select jobname, schedule from cron.job"); } catch (Throwable $e) {}

file_put_contents("$out/schema.json", json_encode(compact('tables','cols','cons','idx','counts','authCols','authCount','buckets','cron'), JSON_UNESCAPED_UNICODE));
file_put_contents("$out/policies.json", json_encode(compact('pol','trg','trgdef'), JSON_UNESCAPED_UNICODE));
$sql = '';
foreach ($fn as $f) { $sql .= "-- {$f['proname']}({$f['args']}) security_definer=" . ($f['prosecdef'] ? 'yes' : 'no') . "\n" . rtrim($f['def']) . ";\n\n"; }
file_put_contents("$out/functions.sql", $sql);
echo "tables=" . count($tables) . " columns=" . count($cols) . " constraints=" . count($cons) . " indexes=" . count($idx) . " policies=" . count($pol) . " triggers=" . count($trgdef) . " functions=" . count($fn) . "\n";
echo "auth.users=$authCount buckets=" . json_encode($buckets) . " cron=" . json_encode($cron) . "\n";
echo "row counts: " . json_encode($counts) . "\n";
