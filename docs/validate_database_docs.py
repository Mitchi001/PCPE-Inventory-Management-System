"""Validate generated documentation against the immutable package; no SQL/HTTP access."""
import hashlib
import json
import re
from collections import Counter, defaultdict
from pathlib import Path
from zipfile import ZipFile
from xml.etree import ElementTree as ET

root = Path(__file__).resolve().parent
package = root.parent/'backend-laravel/database/baseline/pcpe-phase1a-v1'
baseline = json.loads((package/'schema.json').read_text(encoding='utf-8'))
manifest = json.loads((package/'manifest.json').read_text(encoding='utf-8'))
for name, item in manifest['files'].items():
    assert hashlib.sha256((package/name).read_bytes()).hexdigest() == item['sha256']
expected_schema = json.loads(json.dumps(baseline))
removed = {'downtime_score', 'downtime_hours_12m'}
expected_schema['columns'] = [c for c in expected_schema['columns'] if c['TABLE_NAME'] != 'replacement_rule_latest' or c['COLUMN_NAME'] not in removed]
ordinal = 0
for c in expected_schema['columns']:
    if c['TABLE_NAME'] == 'replacement_rule_latest':
        ordinal += 1
        c['ORDINAL_POSITION'] = ordinal
ddl = expected_schema['create_table_sql']['replacement_rule_latest']
expected_schema['create_table_sql']['replacement_rule_latest'] = '\n'.join(line for line in ddl.split('\n') if not any(line.startswith('  `'+name+'` ') for name in removed))
baseline = json.loads((root/'schema-after-lifecycle-downtime-cleanup.json').read_text())
assert {key: baseline[key] for key in expected_schema} == expected_schema, 'Unexpected delta from immutable baseline'
assert baseline['applied_migrations'] == ['2026_10_09_000001_remove_unused_lifecycle_downtime_columns']
assert json.loads((root/'manuscript-schema-metadata.json').read_text()) == baseline
expected_counts = dict(manifest['expected_counts'], columns=540)
tables = {r['TABLE_NAME'] for r in baseline['tables']}
cols = {(r['TABLE_NAME'], r['COLUMN_NAME']): r for r in baseline['columns']}
idx, fks = defaultdict(list), defaultdict(list)
for i in baseline['indexes']: idx[i['TABLE_NAME'], i['INDEX_NAME']].append(i)
for f in baseline['fks']: fks[f['TABLE_NAME'], f['CONSTRAINT_NAME']].append(f)
catalog = json.loads((root/'database-relationships-current.json').read_text())
assert len(catalog) == len(fks) == 148
assert len({(r['child'], r['constraint']) for r in catalog}) == 148
for r in catalog:
    fk = fks[r['child'], r['constraint']]
    assert r['child_columns'] == [f['COLUMN_NAME'] for f in fk]
    assert r['parent_columns'] == [f['REFERENCED_COLUMN_NAME'] for f in fk]
    assert r['parent'] == fk[0]['REFERENCED_TABLE_NAME']
    assert r['on_update'] == fk[0]['UPDATE_RULE'] and r['on_delete'] == fk[0]['DELETE_RULE']
    required = all(cols[r['child'], c]['IS_NULLABLE'] == 'NO' for c in r['child_columns'])
    unique = any({i['COLUMN_NAME'] for i in group} <= set(r['child_columns']) for (t, _), group in idx.items() if t == r['child'] and group[0]['NON_UNIQUE'] == 0)
    assert r['parents_per_child'] == ('1' if required else '0..1')
    assert r['children_per_parent'] == ('0..1' if unique else '0..many')
    assert r['identifying'] == (set(r['child_columns']) <= {i['COLUMN_NAME'] for i in idx[r['child'],'PRIMARY']})

diagram = (root/'manuscript-database-erd.mmd').read_text()
entities = re.findall(r'^    (\w+) \{\n(.*?)^    \}', diagram, re.M|re.S)
assert len(entities) == 58 and {n for n,_ in entities} == tables
for name, body in entities:
    attributes = re.findall(r'^        (\w+) (\w+) ([A-Z,]+) "([^"]+)"$', body, re.M)
    expected = {}
    for (t, cn), c in cols.items():
        if t != name: continue
        flags = []
        if any(i['COLUMN_NAME'] == cn for i in idx[t,'PRIMARY']): flags.append('PK')
        if any(cn == f['COLUMN_NAME'] for fs in fks.values() for f in fs if f['TABLE_NAME'] == t): flags.append('FK')
        if any(any(i['COLUMN_NAME'] == cn for i in group) for (it,key),group in idx.items() if it == t and key != 'PRIMARY' and group[0]['NON_UNIQUE'] == 0): flags.append('UK')
        if flags: expected[cn] = flags
    assert {cn: flags.split(',') for _,cn,flags,_ in attributes} == expected, name
    for dtype,cn,_,note in attributes:
        assert dtype == re.match(r'\w+',cols[name,cn]['COLUMN_TYPE'])[0]
        assert note.startswith('NULL allowed' if cols[name,cn]['IS_NULLABLE']=='YES' else 'NOT NULL')

edges = re.findall(r'^    (\w+) (\|\||\|o)(--|\.\.)(o\{|o\|) (\w+) : "([^"]+)"$', diagram, re.M)
assert len(edges) == 148
for parent,left,connector,right,child,label in edges:
    r = next(r for r in catalog if r['child']==child and r['constraint']==label)
    assert parent == r['parent']
    assert left == ('||' if r['parents_per_child']=='1' else '|o')
    assert right == ('o|' if r['children_per_parent']=='0..1' else 'o{')
    assert connector == ('--' if r['identifying'] else '..')
coverage = json.loads((root/'erd/coverage.json').read_text())
assert coverage['counts'] == expected_counts
assert Counter(t for m in coverage['modules'].values() for t in m['owned_tables']) == Counter(tables)
assert Counter(f for m in coverage['modules'].values() for f in m['foreign_keys']) == Counter(r['constraint'] for r in catalog)
svg_checks=[]
for name in ['overview', *coverage['modules'], 'complete']:
    source = root/('manuscript-database-erd.mmd' if name=='complete' else 'erd/'+name+'.mmd')
    text = source.read_text()
    svg = root/('erd/rendered/'+name+'.svg')
    tree = ET.parse(svg)
    svg_text = ' '.join(tree.getroot().itertext())
    enames = re.findall(r'^    (\w+) \{',text,re.M)
    labels = re.findall(r'^    \w+ [|o.{}-]+ \w+ : "([^"]+)"$',text,re.M)
    for label in [*enames,*labels]: assert label in svg_text, (name,label)
    assert tree.getroot().tag.endswith('svg') and tree.getroot().get('viewBox')
    if name in coverage['modules']:
        assert Counter(labels) == Counter(coverage['modules'][name]['foreign_keys'])
    svg_checks.append({'name':name,'entities_including_context':len(enames),'relationships':len(labels),'source_sha256':hashlib.sha256(source.read_bytes()).hexdigest(),'svg_sha256':hashlib.sha256(svg.read_bytes()).hexdigest()})
sql=(root/'manuscript-database-schema.sql').read_text(encoding='utf-8')
for ddl in baseline['create_table_sql'].values(): assert ddl+';' in sql
assert len(re.findall(r'^CREATE TABLE ',sql,re.M))==58
assert not re.search(r'^(INSERT|UPDATE|DELETE|DROP|ALTER|GRANT|REVOKE)\b',sql,re.M|re.I)
md=(root/'manuscript-database-schema.md').read_text(encoding='utf-8')
assert set(re.findall(r'^### (\w+)$',md,re.M))==tables
html=(root/'manuscript-database-schema.html').read_text(encoding='utf-8')
assert set(re.findall(r'<h3>(\w+)</h3>',html))==tables
with ZipFile(root/'manuscript-database-schema.docx') as z:
    doc=ET.fromstring(z.read('word/document.xml'))
    for part in z.namelist():
        if part.endswith('.xml') or part.endswith('.rels'): ET.fromstring(z.read(part))
    wordtext=' '.join(doc.itertext())
    for t,c in cols: assert c in wordtext and c in md and c in html, (t,c)
delta=json.loads((root/'erd-comparison-2026-10-08.json').read_text())
assert len(delta['tables_added'])==11 and not delta['tables_removed']
assert len(delta['fk_endpoints_added'])==106 and not delta['fk_endpoints_removed']
assert len(delta['png_current_additions'])==34 and not delta['existing_edge_cardinality_corrections']
result={'result':'PASS','counts':expected_counts,'module_owned_tables_exact':True,'fk_endpoints_actions_cardinalities_exact':True,'key_labels_exact':True,'all_columns_exported_to_md_html_docx':True,'schema_only_sql_matches':True,'rendered_diagrams':svg_checks,'old_metadata_delta_validated':True}
(root/'erd/documentation-validation.json').write_text(json.dumps(result,indent=2)+'\n',encoding='utf-8')
print('PASS: 58 tables, 540 columns, 148 FK directions/cardinalities, complete key labels, 8-module coverage, 10 SVGs, MD/HTML/DOCX/SQL.')
