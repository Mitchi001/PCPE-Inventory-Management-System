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
removed_by_table = {
    'replacement_rule_latest': {'downtime_score', 'downtime_hours_12m'},
    'asset': {'unit_of_measure'},
    'asset_batch': {'unit_of_measure'},
}
expected_schema['columns'] = [c for c in expected_schema['columns'] if c['COLUMN_NAME'] not in removed_by_table.get(c['TABLE_NAME'], set())]
ordinals = {}
for c in expected_schema['columns']:
    ordinals[c['TABLE_NAME']] = ordinals.get(c['TABLE_NAME'], 0) + 1
    c['ORDINAL_POSITION'] = ordinals[c['TABLE_NAME']]
for table, removed in removed_by_table.items():
    ddl = expected_schema['create_table_sql'][table]
    expected_schema['create_table_sql'][table] = '\n'.join(line for line in ddl.split('\n') if not any(line.startswith('  `'+name+'` ') for name in removed))
for ordinal, name in enumerate(['created_at', 'updated_at'], start=8):
    expected_schema['columns'].append({
        'TABLE_NAME': 'asset_transfer_logs', 'COLUMN_NAME': name,
        'ORDINAL_POSITION': ordinal, 'COLUMN_TYPE': 'timestamp',
        'IS_NULLABLE': 'YES', 'COLUMN_DEFAULT': 'NULL', 'EXTRA': '',
        'CHARACTER_SET_NAME': None, 'COLLATION_NAME': None,
        'COLUMN_COMMENT': '', 'GENERATION_EXPRESSION': None,
    })
expected_schema['columns'].append({
    'TABLE_NAME': 'disposal_type', 'COLUMN_NAME': 'description',
    'ORDINAL_POSITION': 3, 'COLUMN_TYPE': 'text',
    'IS_NULLABLE': 'YES', 'COLUMN_DEFAULT': 'NULL', 'EXTRA': '',
    'CHARACTER_SET_NAME': 'utf8mb4', 'COLLATION_NAME': 'utf8mb4_general_ci',
    'COLUMN_COMMENT': '', 'GENERATION_EXPRESSION': None,
})
table_order = {t['TABLE_NAME']: i for i, t in enumerate(expected_schema['tables'])}
expected_schema['columns'].sort(key=lambda c: (table_order[c['TABLE_NAME']], c['ORDINAL_POSITION']))
expected_schema['create_table_sql']['asset_transfer_logs'] = expected_schema['create_table_sql']['asset_transfer_logs'].replace(
    '  PRIMARY KEY (`asset_transfer_logs_id`),',
    '  `created_at` timestamp NULL DEFAULT NULL,\n  `updated_at` timestamp NULL DEFAULT NULL,\n  PRIMARY KEY (`asset_transfer_logs_id`),'
)
expected_schema['create_table_sql']['disposal_type'] = expected_schema['create_table_sql']['disposal_type'].replace(
    '  PRIMARY KEY (`disposal_type_id`)',
    '  `description` text DEFAULT NULL,\n  PRIMARY KEY (`disposal_type_id`)'
)
scope_contract = json.loads((package.parent.parent/'schema/inventory-session-scope-v2.json').read_text())
assert {t['TABLE_NAME'] for t in scope_contract['tables']} == {'inventory_count_session', 'inventory_session_office'}
for section in ['tables', 'columns', 'indexes', 'fks', 'checks']:
    expected_schema[section] = [r for r in expected_schema[section] if r['TABLE_NAME'] not in {'inventory_count_session', 'inventory_session_office'}] + scope_contract[section]
expected_schema['create_table_sql'].update(scope_contract['create_table_sql'])
for section in ['tables', 'columns', 'indexes', 'fks', 'checks']:
    expected_schema[section] = [r for r in expected_schema[section] if r['TABLE_NAME'] != 'inventory_session_clerk']
del expected_schema['create_table_sql']['inventory_session_clerk']
user_status = next(c for c in expected_schema['columns'] if c['TABLE_NAME'] == 'user' and c['COLUMN_NAME'] == 'status_id')
assert user_status['COLUMN_DEFAULT'] == '11'
user_status['COLUMN_DEFAULT'] = '16'
expected_schema['create_table_sql']['user'] = expected_schema['create_table_sql']['user'].replace(
    '  `status_id` int(11) DEFAULT 11,', '  `status_id` int(11) DEFAULT 16,'
)
removed_index = [r for r in expected_schema['indexes'] if r['TABLE_NAME'] == 'inventory_count' and r['INDEX_NAME'] == 'uq_session_asset']
assert [r['COLUMN_NAME'] for r in removed_index] == ['inventory_count_session_id', 'asset_id']
expected_schema['indexes'] = [r for r in expected_schema['indexes'] if not (r['TABLE_NAME'] == 'inventory_count' and r['INDEX_NAME'] == 'uq_session_asset')]
expected_schema['create_table_sql']['inventory_count'] = expected_schema['create_table_sql']['inventory_count'].replace(
    '  UNIQUE KEY `uq_session_asset` (`inventory_count_session_id`,`asset_id`),\n', ''
)
removed_registration_link = 'registration_inspection_assignment_id'
removed_registration_fk = 'fk_final_964c209a193b4eda800b'
removed_columns = [c for c in expected_schema['columns'] if c['TABLE_NAME'] == 'asset' and c['COLUMN_NAME'] == removed_registration_link]
assert len(removed_columns) == 1
expected_schema['columns'] = [c for c in expected_schema['columns'] if c not in removed_columns]
for ordinal, column in enumerate((c for c in expected_schema['columns'] if c['TABLE_NAME'] == 'asset'), start=1):
    column['ORDINAL_POSITION'] = ordinal
for section, key in [('indexes', 'INDEX_NAME'), ('fks', 'CONSTRAINT_NAME')]:
    removed = [r for r in expected_schema[section] if r['TABLE_NAME'] == 'asset' and r[key] == removed_registration_fk]
    assert len(removed) == 1 and removed[0]['COLUMN_NAME'] == removed_registration_link
    expected_schema[section] = [r for r in expected_schema[section] if r not in removed]
asset_ddl_lines = expected_schema['create_table_sql']['asset'].splitlines()
asset_ddl_lines = [line for line in asset_ddl_lines if not (
    line.startswith('  `'+removed_registration_link+'` ')
    or line.startswith('  KEY `'+removed_registration_fk+'` ')
    or line.startswith('  CONSTRAINT `'+removed_registration_fk+'` ')
)]
assert asset_ddl_lines[-1].startswith(') ENGINE=')
asset_ddl_lines[-2] = asset_ddl_lines[-2].removesuffix(',')
expected_schema['create_table_sql']['asset'] = '\n'.join(asset_ddl_lines)
# The empty standalone report table is retired. The established workflow and its
# version history keep their definitions and keys under the canonical names.
for section in ['tables', 'columns', 'indexes', 'fks', 'checks']:
    expected_schema[section] = [r for r in expected_schema[section] if r['TABLE_NAME'] != 'unserviceable_reports']
del expected_schema['create_table_sql']['unserviceable_reports']
report_renames = {
    'shared_unserviceable_reports': 'unserviceable_reports',
    'shared_unserviceable_report_versions': 'unserviceable_report_versions',
}
report_index_renames = {
    'shared_unserviceable_reports_report_number_unique': 'unserviceable_reports_report_number_unique',
    'shared_unserviceable_report_versions_report_id_version_unique': 'unserviceable_report_versions_report_id_version_unique',
}
for section in ['tables', 'columns', 'indexes', 'fks', 'checks']:
    for row in expected_schema[section]:
        row['TABLE_NAME'] = report_renames.get(row['TABLE_NAME'], row['TABLE_NAME'])
        if 'REFERENCED_TABLE_NAME' in row:
            row['REFERENCED_TABLE_NAME'] = report_renames.get(row['REFERENCED_TABLE_NAME'], row['REFERENCED_TABLE_NAME'])
        if 'INDEX_NAME' in row:
            row['INDEX_NAME'] = report_index_renames.get(row['INDEX_NAME'], row['INDEX_NAME'])
reviewed_ddl = {}
for name, ddl in expected_schema['create_table_sql'].items():
    for old, new in {**report_renames, **report_index_renames}.items():
        ddl = ddl.replace('`'+old+'`', '`'+new+'`')
    reviewed_ddl[report_renames.get(name, name)] = ddl
expected_schema['create_table_sql'] = reviewed_ddl
# Record a registered observation location without rewriting the original label
# snapshots or inferring references for historical free-text observations.
expected_schema['columns'].append({
    'TABLE_NAME': 'inspection_record', 'COLUMN_NAME': 'observed_location_id',
    'ORDINAL_POSITION': 18, 'COLUMN_TYPE': 'int(11)', 'IS_NULLABLE': 'YES',
    'COLUMN_DEFAULT': 'NULL', 'EXTRA': '', 'CHARACTER_SET_NAME': None,
    'COLLATION_NAME': None, 'COLUMN_COMMENT': '', 'GENERATION_EXPRESSION': None,
})
expected_schema['indexes'].append({
    'TABLE_NAME': 'inspection_record', 'INDEX_NAME': 'idx_inspection_record_observed_location',
    'NON_UNIQUE': 1, 'SEQ_IN_INDEX': 1, 'COLUMN_NAME': 'observed_location_id',
    'COLLATION': 'A', 'SUB_PART': None, 'NULLABLE': 'YES', 'INDEX_TYPE': 'BTREE',
    'INDEX_COMMENT': '',
})
expected_schema['fks'].append({
    'TABLE_NAME': 'inspection_record', 'CONSTRAINT_NAME': 'fk_inspection_record_observed_location',
    'ORDINAL_POSITION': 1, 'COLUMN_NAME': 'observed_location_id',
    'REFERENCED_TABLE_NAME': 'location', 'REFERENCED_COLUMN_NAME': 'location_id',
    'UPDATE_RULE': 'CASCADE', 'DELETE_RULE': 'SET NULL',
})
inspection_ddl = expected_schema['create_table_sql']['inspection_record']
inspection_ddl = inspection_ddl.replace(
    '  PRIMARY KEY (`inspection_id`),',
    '  `observed_location_id` int(11) DEFAULT NULL,\n  PRIMARY KEY (`inspection_id`),'
)
inspection_ddl = inspection_ddl.replace(
    '  CONSTRAINT `fk_final_14ffc56e245a806adddf`',
    '  KEY `idx_inspection_record_observed_location` (`observed_location_id`),\n  CONSTRAINT `fk_final_14ffc56e245a806adddf`'
)
inspection_ddl = inspection_ddl.replace(
    '\n) ENGINE=',
    ',\n  CONSTRAINT `fk_inspection_record_observed_location` FOREIGN KEY (`observed_location_id`) REFERENCES `location` (`location_id`) ON DELETE SET NULL ON UPDATE CASCADE\n) ENGINE='
)
expected_schema['create_table_sql']['inspection_record'] = inspection_ddl
# The latest derived lifecycle assessment uses a clear entity name and reads
# current asset identifiers from the asset master instead of storing copies.
old_assessment = 'replacement_rule_latest'
new_assessment = 'asset_lifecycle_assessment'
removed_identity_copies = {'property_number', 'asset_name'}
assert len([c for c in expected_schema['columns'] if c['TABLE_NAME'] == old_assessment and c['COLUMN_NAME'] in removed_identity_copies]) == 2
expected_schema['columns'] = [c for c in expected_schema['columns'] if not (c['TABLE_NAME'] == old_assessment and c['COLUMN_NAME'] in removed_identity_copies)]
for ordinal, column in enumerate((c for c in expected_schema['columns'] if c['TABLE_NAME'] == old_assessment), start=1):
    column['ORDINAL_POSITION'] = ordinal
for section in ['tables', 'columns', 'indexes', 'fks', 'checks']:
    for row in expected_schema[section]:
        if row['TABLE_NAME'] == old_assessment:
            row['TABLE_NAME'] = new_assessment
        if row.get('REFERENCED_TABLE_NAME') == old_assessment:
            row['REFERENCED_TABLE_NAME'] = new_assessment
assessment_ddl = expected_schema['create_table_sql'].pop(old_assessment)
assessment_ddl = '\n'.join(line for line in assessment_ddl.splitlines() if not any(line.startswith('  `'+name+'` ') for name in removed_identity_copies))
expected_schema['create_table_sql'][new_assessment] = assessment_ddl.replace('`'+old_assessment+'`', '`'+new_assessment+'`')
baseline = json.loads((root/'schema-after-lifecycle-assessment-simplification.json').read_text())
def canonical(value):
    return sorted(value, key=lambda row: json.dumps(row, sort_keys=True)) if isinstance(value, list) else value
assert {k: canonical(baseline[k]) for k in expected_schema} == {k: canonical(v) for k, v in expected_schema.items()}, 'Unexpected delta from immutable baseline and reviewed inventory contract'
assert baseline['applied_migrations'] == ['2026_10_09_000001_remove_unused_lifecycle_downtime_columns', '2026_10_14_000001_normalize_asset_units_of_measure', '2026_10_15_000001_add_timestamps_to_asset_transfer_logs', '2026_10_15_000002_add_description_to_disposal_type', '2026_10_15_000003_normalize_inventory_session_scope', '2026_10_15_000004_use_single_clerk_per_inventory_session', '2026_10_16_000001_correct_user_status_default_and_inventory_count_index', '2026_10_16_000002_remove_asset_registration_inspection_link', '2026_10_18_000001_unify_unserviceable_report_workflow', '2026_10_18_000002_add_inspection_observed_location', '2026_10_18_000003_simplify_asset_lifecycle_assessment']
assert json.loads((root/'manuscript-schema-metadata.json').read_text()) == baseline
expected_counts = dict(manifest['expected_counts'], tables=57, columns=526, primary_keys=57, unique_indexes=28, ordinary_indexes=144, foreign_keys=148, check_constraints=3)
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
assert len(entities) == 57 and {n for n,_ in entities} == tables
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
assert len(re.findall(r'^CREATE TABLE ',sql,re.M))==57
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
print('PASS: 57 tables, 526 columns, 148 FK directions/cardinalities, complete key labels, 8-module coverage, 10 SVGs, MD/HTML/DOCX/SQL.')
