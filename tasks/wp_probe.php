<?php
// READ-ONLY structure probe (no personal data printed, only counts and field names).
$src = file_get_contents(getenv('HOME').'/hatmeeitacademy.com/wp-config.php');
$get = fn($k) => preg_match("/define\(\s*['\"]".$k."['\"]\s*,\s*['\"]([^'\"]*)['\"]/", $src, $m) ? $m[1] : null;
preg_match('/\$table_prefix\s*=\s*[\'"]([^\'"]+)[\'"]/', $src, $pm); $p = $pm[1];
$pdo = new PDO('mysql:host='.($get('DB_HOST') ?: 'localhost').';dbname='.$get('DB_NAME').';charset=utf8mb4', $get('DB_USER'), $get('DB_PASSWORD'), [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION]);
$q = function($sql, $a = []) use ($pdo) { $s = $pdo->prepare($sql); $s->execute($a); return $s->fetchAll(PDO::FETCH_ASSOC); };
$C = 3332;
echo "course meta keys:\n"; foreach ($q("select meta_key k, left(meta_value,80) v from {$p}postmeta where post_id=? and meta_key not like '\\_elementor%' and meta_key not like 'rank\\_math%' order by meta_key", [$C]) as $r) echo "  {$r['k']} = {$r['v']}\n";
$c = $q("select post_status, char_length(post_content) len, char_length(post_excerpt) ex from {$p}posts where ID=?", [$C])[0]; echo "course status/content len/excerpt len: ", json_encode($c), "\n";
$topics = $q("select ID, post_title, menu_order from {$p}posts where post_type='topics' and post_parent=? and post_status='publish' order by menu_order, ID", [$C]);
echo "topics: ", count($topics), "\n";
$tot = 0; $types = [];
foreach ($topics as $t) {
  $ls = $q("select ID, post_title, post_type, post_status, menu_order, char_length(post_content) len from {$p}posts where post_parent=? and post_type in ('lesson','tutor_quiz','tutor_assignments','tutor_zoom_meeting') order by menu_order, ID", [$t['ID']]);
  echo "  [{$t['menu_order']}] {$t['post_title']}  (", count($ls), " items)\n";
  foreach ($ls as $l) { $tot++; $types[$l['post_type'].'/'.$l['post_status']] = ($types[$l['post_type'].'/'.$l['post_status']] ?? 0) + 1; }
}
echo "total items: $tot ", json_encode($types), "\n";
echo "lesson video meta (video source types across course lessons):\n";
$vids = $q("select pm.meta_value v from {$p}postmeta pm join {$p}posts l on l.ID=pm.post_id join {$p}posts t on t.ID=l.post_parent where t.post_parent=? and l.post_type='lesson' and pm.meta_key='_video'", [$C]);
$src_count = []; $shape = null;
foreach ($vids as $v) { $a = @unserialize($v['v']); if (!is_array($a)) { $src_count['(unparsed)'] = ($src_count['(unparsed)'] ?? 0) + 1; continue; } $k = $a['source'] ?? '(none)'; $src_count[$k] = ($src_count[$k] ?? 0) + 1; if (!$shape && $k !== '(none)') $shape = array_keys(array_filter($a, fn($x) => $x !== '' && $x !== [] && $x !== null)); }
echo "  ", json_encode($src_count), "\n  non-empty fields example: ", json_encode($shape), "\n";
echo "sample lesson video (host only):\n";
foreach (array_slice($vids, 0, 400) as $i => $v) { $a = @unserialize($v['v']); if (!is_array($a)) continue; foreach (['source_youtube','source_vimeo','source_external_url','source_embedded','source_html5','source_shortcode'] as $f) { if (!empty($a[$f]) && empty($seen[$f])) { $seen[$f] = 1; $u = (string) $a[$f]; echo "  $f -> ", preg_replace('~(https?://[^/]+/).*~s', '$1…', $u), " (len ", strlen($u), ")\n"; } } }
$lm = $q("select pm.meta_key k, count(*) c from {$p}postmeta pm join {$p}posts l on l.ID=pm.post_id join {$p}posts t on t.ID=l.post_parent where t.post_parent=? and l.post_type='lesson' group by 1 order by 2 desc limit 25", [$C]);
echo "lesson meta keys: ", json_encode($lm), "\n";
echo "enrollments for course (status: count):\n"; foreach ($q("select post_status s, count(*) c, count(distinct post_author) u from {$p}posts where post_type='tutor_enrolled' and post_parent=? group by 1", [$C]) as $r) echo "  {$r['s']}: {$r['c']} rows, {$r['u']} distinct users\n";
echo "other courses with enrollments: "; echo json_encode($q("select post_parent c, count(*) n from {$p}posts where post_type='tutor_enrolled' and post_status='completed' group by 1 order by 2 desc limit 10")), "\n";
$uids = "select distinct post_author from {$p}posts where post_type='tutor_enrolled' and post_parent=$C and post_status='completed'";
echo "enrolled completed users: ", $q("select count(*) c from {$p}users where ID in ($uids)")[0]['c'], "\n";
echo "  with email: ", $q("select count(*) c from {$p}users where ID in ($uids) and user_email<>''")[0]['c'], "\n";
echo "usermeta keys that look like phone (count among enrolled):\n";
foreach ($q("select meta_key k, count(*) c, sum(meta_value<>'') nz from {$p}usermeta where user_id in ($uids) and (meta_key like '%phone%' or meta_key like '%mobile%') group by 1 order by 2 desc") as $r) echo "  {$r['k']}: {$r['c']} rows, {$r['nz']} non-empty\n";
echo "email domains sample (top 5): ", json_encode($q("select substring_index(user_email,'@',-1) d, count(*) c from {$p}users where ID in ($uids) group by 1 order by 2 desc limit 5")), "\n";
echo "users also staff/admin among enrolled: ", $q("select count(*) c from {$p}usermeta where user_id in ($uids) and meta_key='{$p}capabilities' and meta_value like '%administrator%'")[0]['c'], "\n";
echo "phone format samples (masked): "; foreach ($q("select meta_value v from {$p}usermeta where user_id in ($uids) and meta_key like '%phone%' and meta_value<>'' limit 6") as $r) echo preg_replace('/\d/', '9', $r['v']), " | "; echo "\n";
echo "duplicate emails among enrolled: ", $q("select count(*) c from (select user_email from {$p}users where ID in ($uids) group by user_email having count(*)>1) x")[0]['c'], "\n";
echo "student progress rows (tutor lesson completion in usermeta): ", $q("select count(*) c from {$p}usermeta where meta_key like '_tutor_completed_lesson_id_%'")[0]['c'], "\n";
