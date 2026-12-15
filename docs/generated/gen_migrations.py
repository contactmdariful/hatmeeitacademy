import json,re,hashlib,collections,sys
d=json.load(open('/tmp/work/schema.json'))
cols=collections.defaultdict(list)
for c in d['cols']: cols[c['table_name']].append(c)
tables=sorted(d['tables'])
def short(name):
    return name if len(name)<=60 else name[:50]+'_'+hashlib.sha1(name.encode()).hexdigest()[:8]
cons=collections.defaultdict(list)
for c in d['cons']: cons[c['tbl'].replace('public.','')].append(c)
def parse_cols(s): return [x.strip().strip('"') for x in s.split(',')]
notes=[]
# index parsing
simple_idx=[]  # (table,name,unique,cols,where)
conn_names={c['conname'] for c in d['cons']}
for i in d['idx']:
    if i['indexname'] in conn_names: continue
    m=re.match(r'CREATE (UNIQUE )?INDEX (\S+) ON public\.(\S+) USING (\w+) \((.*?)\)( WHERE (.*))?$',i['indexdef'])
    if not m: notes.append(('UNPARSED',i['indexdef'])); continue
    uniq,name,tbl,method,colspec,_,where=m.groups()
    cl=[x.strip() for x in colspec.split(',')]
    ok=all(re.fullmatch(r'"?[a-z_0-9]+"?( DESC| ASC)?',x) for x in cl)
    if method!='btree' or not ok:
        notes.append(('SKIPPED',i['indexdef'])); continue
    cl=[re.sub(r' (DESC|ASC)$','',x).strip('"') for x in cl]
    simple_idx.append((tbl,name,bool(uniq),cl,where))
pk={}
uniq_cons=collections.defaultdict(list)
for t,cl in cons.items():
    for c in cl:
        if c['contype']=='p': pk[t]=parse_cols(re.search(r'\((.*)\)',c['def']).group(1))
        if c['contype']=='u': uniq_cons[t].append((c['conname'],parse_cols(re.search(r'\((.*)\)',c['def']).group(1))))
# indexed columns -> string length
indexed=collections.defaultdict(lambda:0) # col -> max composite width
def mark(t,cl):
    for c in cl: indexed[(t,c)]=max(indexed[(t,c)], len(cl))
for t,cl in uniq_cons.items():
    for n,c in cl: mark(t,c)
for t,n,u,cl,w in simple_idx:
    mark(t,cl)
    if u and w and not re.fullmatch(r'\(\(?"?\w+"? IS NOT NULL\)?\)',w.strip()):
        # columns used inside generated-column conditions must be VARCHAR (MariaDB forbids TEXT there)
        for ident in re.findall(r"\b([a-z_]+)\b(?= (?:=|IS|<>|IN)|\s*=\s*ANY)",w):
            if ident not in ('and','or','not','null','any','array'): indexed[(t,ident)]=max(indexed[(t,ident)],1)
for t,cl in pk.items(): mark(t,cl)
fks=[]
for t,cl in cons.items():
    for c in cl:
        if c['contype']=='f':
            m=re.match(r'FOREIGN KEY \((.*?)\) REFERENCES ([\w.]+)\((.*?)\)(.*)$',c['def'])
            lc,rt,rc,rest=m.groups()
            rt=rt.replace('public.','').replace('auth.users','users')
            od=re.search(r'ON DELETE (CASCADE|SET NULL|RESTRICT|NO ACTION|SET DEFAULT)',rest); ou=re.search(r'ON UPDATE (CASCADE|SET NULL|RESTRICT|NO ACTION)',rest)
            fks.append((t,c['conname'],parse_cols(lc),rt,parse_cols(rc),od.group(1) if od else None,ou.group(1) if ou else None))
            mark(t,parse_cols(lc))
            for x in parse_cols(lc): pass
def lit(s): return "'"+s.replace("\\","\\\\").replace("'","\\'")+"'"
def default_for(c,phptype):
    df=c['column_default']
    if df is None: return None
    if df.startswith('gen_random_uuid') or df.startswith('auth.uid'): return None
    if df=='now()': return '->useCurrent()'
    if df=='CURRENT_DATE': return "->default(DB::raw('(CURDATE())'))"
    m=re.match(r"^'(.*)'::(text|jsonb|text\[\]|character varying)$",df,re.S)
    if m:
        v=m.group(1).replace("''","'")
        if m.group(2)=='text[]': v='[]' if v=='{}' else json.dumps(v.strip('{}').split(','))
        if phptype in ('json','text'): return "->default(DB::raw("+lit("('"+v.replace("'","''").replace("\\","\\\\")+"')")+"))"
        return '->default('+lit(v)+')'
    if df in('true','false'): return '->default('+df+')'
    if re.fullmatch(r'-?\d+(\.\d+)?',df): return '->default('+df+')'
    m=re.match(r"^\(?(-?\d+(\.\d+)?)\)?(::\w+)?$",df)
    if m: return '->default('+m.group(1)+')'
    notes.append(('DEFAULT_UNHANDLED',f"{c['table_name']}.{c['column_name']} = {df}")); return None
out=[]
w=out.append
w("<?php\n\n// GENERATED from the live Supabase schema (public.*) — do not edit by hand.\n\nuse Illuminate\\Database\\Migrations\\Migration;\nuse Illuminate\\Database\\Schema\\Blueprint;\nuse Illuminate\\Support\\Facades\\DB;\nuse Illuminate\\Support\\Facades\\Schema;\n\nreturn new class extends Migration\n{\n    public function up(): void\n    {")
for t in tables:
    w(f"        Schema::create('{t}', function (Blueprint $t) {{")
    pkc=pk.get(t,[])
    for c in cols[t]:
        n=c['column_name']; dt=c['data_type']; nul=c['is_nullable']=='YES'
        single_pk = pkc==[n]
        if dt=='uuid': code=f"$t->uuid('{n}')"; php='uuid'
        elif dt=='text':
            if indexed.get((t,n)):
                ln=191 if indexed[(t,n)]>1 else 255
                code=f"$t->string('{n}', {ln})"; php='string'
            else: code=f"$t->text('{n}')"; php='text'
        elif dt=='timestamp with time zone': code=f"$t->dateTime('{n}', 6)"; php='dt'
        elif dt=='integer': code=f"$t->integer('{n}')"; php='int'
        elif dt=='smallint': code=f"$t->smallInteger('{n}')"; php='int'
        elif dt=='bigint': code=f"$t->bigInteger('{n}')"; php='int'
        elif dt=='boolean': code=f"$t->boolean('{n}')"; php='bool'
        elif dt=='jsonb' or dt=='ARRAY': code=f"$t->json('{n}')"; php='json'
        elif dt=='numeric':
            p=c['numeric_precision'] or 14; s=c['numeric_scale'] if c['numeric_precision'] else 2
            code=f"$t->decimal('{n}', {p}, {s})"; php='dec'
        elif dt=='date': code=f"$t->date('{n}')"; php='date'
        else: raise SystemExit('unknown type '+dt)
        if nul and not single_pk: code+='->nullable()'
        df=default_for(c,php)
        if df: code+=df
        if single_pk: code+='->primary()'
        w("            "+code+";")
    if len(pkc)>1: w("            $t->primary(["+", ".join(lit(x) for x in pkc)+"]);")
    for n,cl in uniq_cons.get(t,[]):
        w(f"            $t->unique([{', '.join(lit(x) for x in cl)}], {lit(short(t+'_'+'_'.join(cl)+'_unique'))});")
    w("        });\n")
# non-constraint indexes
special={}
w("        // ---- non-constraint indexes ----")
for t,name,u,cl,where in simple_idx:
    colsrc=", ".join(lit(x) for x in cl)
    nm=lit(short(t+'_'+'_'.join(cl)+('_unique' if u else '_index')))
    if not u:
        w(f"        Schema::table('{t}', fn (Blueprint $t) => $t->index([{colsrc}], {nm}));"); continue
    if where and re.fullmatch(r'\(\(?"?\w+"? IS NOT NULL\)?\)',where.strip()) :
        w(f"        Schema::table('{t}', fn (Blueprint $t) => $t->unique([{colsrc}], {nm}));  // partial index WHERE NOT NULL == plain unique in MySQL"); continue
    special[(t,name)]=(cl,where)
    notes.append(('PARTIAL_UNIQUE_SPECIAL',f"{t}.{name} cols={cl} where={where}"))
w("        $this->specialUniques();\n    }\n")
w("    private function specialUniques(): void\n    {")
for (t,name),(cl,where) in special.items():
    # generated virtual column holds the key only when condition is true
    cond=where
    cond=re.sub(r"\(status = ANY \(ARRAY\[(.*?)\]\)\)",lambda m:"status IN ("+re.sub(r"::text","",m.group(1))+")",cond)
    cond=cond.replace("::text","")
    assert len(cl)==1, (t,name,cl)
    col=cl[0]; gcol='uq_'+short(name)[:40]
    w(f"        // {name}: unique {col} WHERE {where}  ->  flag column (1 when condition holds, else NULL) + UNIQUE({col}, flag); NULL flags never collide")
    w(f"        DB::statement({lit(f'ALTER TABLE `{t}` ADD COLUMN `{gcol}` TINYINT AS (CASE WHEN {cond} THEN 1 ELSE NULL END) STORED')});")
    w(f"        DB::statement({lit(f'ALTER TABLE `{t}` ADD UNIQUE INDEX `{gcol}_unique` (`{col}`, `{gcol}`)')});")
w("    }\n\n    public function down(): void\n    {")
for t in reversed(tables): w(f"        Schema::dropIfExists('{t}');")
w("    }\n};")
open('/tmp/work/m1_tables.php','w').write("\n".join(out)+"\n")
# FKs
o=["<?php\n\n// GENERATED from live Supabase foreign keys.\n\nuse Illuminate\\Database\\Migrations\\Migration;\nuse Illuminate\\Database\\Schema\\Blueprint;\nuse Illuminate\\Support\\Facades\\Schema;\n\nreturn new class extends Migration\n{\n    public function up(): void\n    {"]
for t,nm,lc,rt,rc,od,ou in fks:
    s=f"        Schema::table('{t}', function (Blueprint $t) {{ $t->foreign([{', '.join(lit(x) for x in lc)}], {lit(short(t+'_'+'_'.join(lc)+'_fk'))})->references([{', '.join(lit(x) for x in rc)}])->on('{rt}')"
    if od: s+= {"CASCADE":"->cascadeOnDelete()","SET NULL":"->nullOnDelete()","RESTRICT":"->restrictOnDelete()","NO ACTION":"->noActionOnDelete()","SET DEFAULT":"->nullOnDelete()"}[od]
    if ou=="CASCADE": s+="->cascadeOnUpdate()"
    o.append(s+"; });")
o.append("    }\n\n    public function down(): void\n    {\n        // foreign keys are dropped together with their tables\n    }\n};\n")
open('/tmp/work/m2_fks.php','w').write("\n".join(o))
# CHECKs
def conv(e,table):
    e=re.sub(r"= ANY \(ARRAY\[(.*?)\]\)",lambda m:"IN ("+m.group(1)+")",e)
    e=re.sub(r"\(0\)::numeric","0",e); e=re.sub(r"::(text|numeric|character varying)","",e)
    e=re.sub(r"jsonb_typeof\((\w+)\) = '(\w+)'",lambda m:f"JSON_TYPE({m.group(1)}) = '{m.group(2).upper()}'",e)
    e=re.sub(r"(\w+) ~ '(.*?)'",lambda m:f"{m.group(1)} REGEXP '{m.group(2)}'",e)
    e=e.replace('length(btrim(','char_length(trim(')
    e=re.sub(r"\bchar_length\(",'char_length(',e)
    return e
o=["<?php\n\n// GENERATED from live CHECK constraints (translated to MySQL/MariaDB syntax).\n\nuse Illuminate\\Database\\Migrations\\Migration;\nuse Illuminate\\Support\\Facades\\DB;\n\nreturn new class extends Migration\n{\n    public function up(): void\n    {"]
seen=set()
for t,cl in sorted(cons.items()):
    for c in cl:
        if c['contype']!='c': continue
        k=(t,c['conname'])
        if k in seen: continue
        seen.add(k)
        e=re.match(r'CHECK \((.*)\)(?: NOT VALID)?$',c['def'],re.S).group(1)
        e=conv(e,t)
        o.append(f"        DB::statement({lit(f'ALTER TABLE `{t}` ADD CONSTRAINT `{short(c['conname'])}` CHECK ({e})')});")
o.append("    }\n\n    public function down(): void\n    {\n    }\n};\n")
open('/tmp/work/m3_checks.php','w').write("\n".join(o))
json.dump(notes,open('/tmp/work/notes.json','w'),indent=1)
print(len(tables),'tables',len(fks),'fks',len(seen),'checks'); print(json.dumps(notes,indent=1)[:2500])
