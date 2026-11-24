"""Offline documentation generator; reads frozen schema metadata, never connects to SQL."""
import hashlib
import json
import re
from collections import defaultdict
from pathlib import Path
from schema_document_formats import export

ROOT = Path(__file__).resolve().parent
PACKAGE = ROOT.parent / 'backend-laravel/database/baseline/pcpe-phase1a-v1'
manifest = json.loads((PACKAGE / 'manifest.json').read_text())
assert hashlib.sha256((PACKAGE / 'manifest.json').read_bytes()).hexdigest() == '65e3d45e555732fec5ff882c476c13895e026910225e71d5a519f4d4690f3ddd'
for name, info in manifest['files'].items():
    assert hashlib.sha256((PACKAGE / name).read_bytes()).hexdigest() == info['sha256'], name
s = json.loads((ROOT / 'schema-after-lifecycle-assessment-simplification.json').read_text())
names = [t['TABLE_NAME'] for t in s['tables']]
purposes = json.loads((ROOT / 'database-table-purposes.json').read_text())
assert set(purposes) == set(names)
modules = {
    'a-organization': ('Organization / Users', 'user user_type department office location user_feature_permission user_type_feature_permission'),
    'b-assets': ('Asset Master Data', 'asset asset_batch asset_component classification article unit_of_measure condition_rate fund_source supplier status delivery'),
    'c-accountability': ('Accountability / Issuance / Transfer / Return', 'accountability_document issuance issuance_form_snapshots asset_transfer_request asset_transfer_logs asset_return return_receipts return_receipt_sequences'),
    'd-inventory': ('Inventory', 'inventory_count_session inventory_count inventory_rescan inventory_session_office inventory_session_helper inventory_user_session_join inventory_helper_invitation inventory_helper_scope_member inventory_helper_session_scope inventory_physical_verification inventory_report_snapshots inventory_year_count'),
    'e-inspection': ('Inspection / Maintenance', 'inspection_assignment inspection_record report_inspection_assignment asset_maintenance_log'),
    'f-disposal': ('Disposal / Unserviceable', 'disposal disposal_case disposal_type asset_disposal_plan unserviceable_reports unserviceable_report_versions'),
    'g-lifecycle': ('Lifecycle / Notifications', 'lifecycle_rule_version asset_lifecycle_assessment asset_lifecycle_review lifecycle_notification notification'),
    'h-system': ('System / Audit', 'audit_trail scanner_api_token system_settings transaction_type'),
}
owner = {n: k for k, (_, tables) in modules.items() for n in tables.split()}
assert set(owner) == set(names) and sum(len(t.split()) for _, t in modules.values()) == 57
columns = {n: [c for c in s['columns'] if c['TABLE_NAME'] == n] for n in names}
col = {(c['TABLE_NAME'], c['COLUMN_NAME']): c for c in s['columns']}
indexes, fks = defaultdict(dict), defaultdict(dict)
for rows, target, key in [(s['indexes'], indexes, 'INDEX_NAME'), (s['fks'], fks, 'CONSTRAINT_NAME')]:
    for row in rows:
        target[row['TABLE_NAME']].setdefault(row[key], []).append(row)
checks = {n: [c for c in s['checks'] if c['TABLE_NAME'] == n] for n in names}

def unique_sets(n):
    return [{r['COLUMN_NAME'] for r in rows} for rows in indexes[n].values() if rows[0]['NON_UNIQUE'] == 0]

def relation(n, key, rows):
    local = [r['COLUMN_NAME'] for r in rows]
    parent = rows[0]['REFERENCED_TABLE_NAME']
    referenced = [r['REFERENCED_COLUMN_NAME'] for r in rows]
    assert set(referenced) in unique_sets(parent), (n, key, 'nonunique parent requires manual treatment')
    required = all(col[n, c]['IS_NULLABLE'] == 'NO' for c in local)
    one_child = any(u <= set(local) for u in unique_sets(n))
    pk = {r['COLUMN_NAME'] for r in indexes[n]['PRIMARY']}
    return dict(child=n, constraint=key, child_columns=local, parent=parent, parent_columns=referenced,
                parents_per_child='1' if required else '0..1', children_per_parent='0..1' if one_child else '0..many',
                identifying=set(local) <= pk, on_update=rows[0]['UPDATE_RULE'], on_delete=rows[0]['DELETE_RULE'])

relations = [relation(n, key, rows) for n in names for key, rows in fks[n].items()]

def marks(n, c):
    return [label for label, predicate in [
        ('PK', any(r['COLUMN_NAME'] == c for r in indexes[n]['PRIMARY'])),
        ('FK', any(c in r['child_columns'] for r in relations if r['child'] == n)),
        ('UK', any(c in {r['COLUMN_NAME'] for r in rows} for key, rows in indexes[n].items() if key != 'PRIMARY' and rows[0]['NON_UNIQUE'] == 0)),
    ] if predicate]

def diagram(local, overview=False):
    edges = [r for r in relations if r['child'] in local]
    shown = set(local) | {r['parent'] for r in edges}
    if overview:
        shown = set(local)
        edges = [r for r in edges if r['parent'] in shown]
    lines = ['erDiagram']
    for n in sorted(shown):
        lines.append('    ' + n + ' {')
        relevant = {c for r in edges if r['parent'] == n for c in r['parent_columns']}
        for c in columns[n]:
            cn = c['COLUMN_NAME']; flags = marks(n, cn)
            if not flags or (n not in local and cn not in relevant): continue
            datatype = re.match(r'\w+', c['COLUMN_TYPE'])[0]
            note = 'NULL allowed' if c['IS_NULLABLE'] == 'YES' else 'NOT NULL'
            if 'UK' in flags: note += '; unique-key member, see catalog'
            lines.append(f'        {datatype} {cn} {",".join(flags)} "{note}"')
        lines.append('    }')
    for r in edges:
        left = '||' if r['parents_per_child'] == '1' else '|o'
        right = 'o|' if r['children_per_parent'] == '0..1' else 'o{'
        connector = '--' if r['identifying'] else '..'
        lines.append(f'    {r["parent"]} {left}{connector}{right} {r["child"]} : "{r["constraint"]}"')
    return '\n'.join(lines) + '\n'

def table(headers, rows):
    def cell(x): return str(x).replace('|', '\\|').replace('\n', ' ')
    return '\n'.join('| ' + ' | '.join(map(cell, row)) + ' |' for row in [headers, ['---'] * len(headers), *rows]) + '\n'

def save(name, content):
    path = ROOT / name
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(content, encoding='utf-8')

legend = '''Only declared physical FKs are drawn. Parent is left; referencing child is right.
`||` at the parent means one required parent; `|o` means zero or one. `o{` at the child means zero or many children; `o|` means zero or one (a complete PK/unique key limits the FK).
Solid connectors identify FKs contained in the child PK. Dotted connectors are non-identifying, not speculative links.
Every parent may have zero children: an FK does not require a parent to be referenced. Nullability controls optional association; no mandatory workflow relationships are invented.
UK means membership in an additional unique index, including composite indexes; it does not imply individual uniqueness. See grouped indexes and exact FK endpoints/actions in the dictionary/catalog.
Diagram types are compact base types; the dictionary preserves exact MariaDB types, defaults, nullability, collations and generated expressions.
'''
save('manuscript-database-erd.mmd', diagram(names))
core = 'department office location user classification article asset_batch asset accountability_document issuance issuance_form_snapshots inventory_count_session inventory_count inventory_rescan asset_lifecycle_assessment'.split()
save('erd/overview.mmd', diagram(core, overview=True))
erd = '# Current database ERD — Phase 1B-7\n\nBaseline **pcpe-phase1a-v1**, baseline plus downtime cleanup, unit normalization, transfer log timestamps, disposal type descriptions, normalized inventory sessions, single-clerk assignments, the corrected account status default, duplicate inventory index cleanup, removal of the legacy asset registration-inspection link, the unified unserviceable-report workflow, registered inspection observation locations and lifecycle assessment simplification, live-verified October 18, 2026. **57 business tables / 526 columns / 148 FKs**. The migration registry is separate.\n\n'
erd += '[Verification and architecture](database-current.md) · [Concise dictionary](database-data-dictionary.md) · [Detailed dictionary](manuscript-database-schema.md) · [FK catalog](database-relationships-current.md) · [Old ERD differences](erd-comparison-2026-10-08.md)\n\n' + legend
erd += '\n## Logical overview\n\nSelected current entities and physical links only; intentionally omits other tables/links.\n\n```mermaid\n' + diagram(core, overview=True) + '```\n'
erd += '\n## Module diagrams\n\nEach edge belongs to its child table module. External parents repeat as context with referenced key fields only; they are not additional entities. These eight modules cover every business table and all 148 FKs.\n\n'
for key, (title, entities) in modules.items():
    local = entities.split(); save(f'erd/{key}.mmd', diagram(local))
    erd += f'### {title}\n\nOwned tables ({len(local)}): ' + ', '.join('`'+n+'`' for n in local) + f'.\n\n[Mermaid source](erd/{key}.mmd) · [Zoomable SVG](erd/rendered/{key}.svg)\n\n```mermaid\n' + diagram(local) + '```\n\n'
erd += '## Complete physical ERD\n\n[All 57 entities and 148 exact FK labels](manuscript-database-erd.mmd). Use module diagrams for reading/printing; the full source supports import/cross-checking. The migrations registry is not mixed into business diagrams.\n'
save('manuscript-database-erd.md', erd)
from html import escape
svg_links = [('overview', 'Logical overview'), *[(k, v[0]) for k, v in modules.items()], ('complete', 'Complete physical ERD')]
save('erd/index.html', '<!doctype html><html lang="en"><meta charset="utf-8"><title>BISU PCPE — Current ERD</title><style>body{font:16px system-ui;max-width:1200px;margin:3rem auto;padding:0 1rem;color:#17212b}a{color:#165a9c}img{display:block;width:100%;height:auto;max-height:850px;object-fit:contain;border:1px solid #ccd6e0}section{margin:3rem 0}p{line-height:1.6}nav a{margin-right:1rem;display:inline-block}code{background:#eef2f6}summary{cursor:pointer}</style><h1>BISU PCPE current database ERD</h1><p>57 business tables · 526 columns · 148 foreign keys. Baseline pcpe-phase1a-v1; verified October 18, 2026. The migrations registry is separate. Current schema only; no proposed redesign.</p><p>Parent is left, child is right. Circle = zero; bar = one; crow’s foot = many. PK/FK/UK denote membership; composite UK columns are not individually unique. External parents repeat only as context. Click a diagram to open its full vector image and zoom. The module views carry all relationships once by child ownership.</p><nav>'+''.join(f'<a href="#{k}">{escape(v)}</a>' for k,v in svg_links)+'</nav>'+''.join(f'<section id="{k}"><h2>{escape(v)}</h2><a href="rendered/{k}.svg">Open SVG at full size</a><a href="rendered/{k}.svg"><img src="rendered/{k}.svg" alt="{escape(v)} diagram" loading="lazy"></a></section>' for k,v in svg_links)+'<p>These are static documentation diagrams. They do not call the application or database. The generator produces Mermaid sources; rendered SVGs are validated separately and must be refreshed when those sources change.</p></html>')
save('database-relationships-current.json', json.dumps(relations, indent=2) + '\n')
save('database-relationships-current.md', '# Current physical relationship catalog\n\n148 declared foreign keys; exact names and direction (child → parent). Cardinalities describe constraints, not minimum workflow participation.\n\n'+table(['FK name','Child / referencing columns','Parent / referenced columns','Parents per child','Children per parent','ON UPDATE','ON DELETE'], [[r['constraint'], r['child']+'.('+', '.join(r['child_columns'])+')', r['parent']+'.('+', '.join(r['parent_columns'])+')', r['parents_per_child'], r['children_per_parent'], r['on_update'], r['on_delete']] for r in relations]))
summary_rows, blocks = [], []
def p(text): blocks.append(('p', text))
def h(level, text): blocks.append(('h'+str(level), text))
def tab(headers, rows): blocks.append(('table', [headers] + rows))
h(1, 'Current database schema and data dictionary — Phase 1B-7')
p('BISU PCPE Inventory Management System. Baseline pcpe-phase1a-v1; live verification October 18, 2026. 57 business tables, 526 columns, 57 primary keys, 28 additional unique indexes, 144 ordinary indexes, 148 foreign keys and three CHECK constraints. Metadata only: no business records, credentials or token values.')
p('Production: PCPEMariaDBClean, 127.0.0.1:33318, pcpe_phase1b2_clean_production_20261007. The adopted migrations registry is separate. See database-current.md for architecture, preservation evidence and future considerations.')
p('PK/FK/UK are membership labels. Composite uniqueness applies to the whole key. NULL (metadata) and SQL-literal default strings remain distinct; exact DDL is in manuscript-database-schema.sql. Diagram types are abbreviated; this dictionary preserves complete definitions. Application-only references are not promoted to FKs.')
for n in names:
    pk = ', '.join(r['COLUMN_NAME'] for r in indexes[n]['PRIMARY'])
    ft = '; '.join(', '.join(r['child_columns'])+' → '+r['parent']+'.('+', '.join(r['parent_columns'])+')' for r in relations if r['child'] == n) or 'None'
    ut = '; '.join(key+' ('+', '.join(r['COLUMN_NAME'] for r in rs)+')' for key, rs in indexes[n].items() if key != 'PRIMARY' and rs[0]['NON_UNIQUE'] == 0) or 'No additional unique index'
    ct = '; '.join(c['CONSTRAINT_NAME']+': '+c['CHECK_CLAUSE'] for c in checks[n])
    summary_rows.append([n, purposes[n], pk, ft, ut+('; CHECK '+ct if ct else ''), modules[owner[n]][0]])
h(2, 'Table inventory'); tab(['Table','Purpose','Module'], [[n, purposes[n], modules[owner[n]][0]] for n in names])
h(2, 'Detailed physical dictionary')
for n in names:
    h(3, n); p(purposes[n]); p('Module: '+modules[owner[n]][0])
    t = next(t for t in s['tables'] if t['TABLE_NAME'] == n)
    p('Engine: '+t['ENGINE']+'; table collation: '+t['TABLE_COLLATION'])
    tab(['Column','Exact type','Key membership','Nullable','Default / extra','Collation / expression / comment'], [[c['COLUMN_NAME'], c['COLUMN_TYPE'], ', '.join(marks(n,c['COLUMN_NAME'])) or '—', c['IS_NULLABLE'], ('NULL (metadata)' if c['COLUMN_DEFAULT'] is None else c['COLUMN_DEFAULT']) + ('; '+c['EXTRA'] if c['EXTRA'] else ''), '; '.join(str(c[k]) for k in ['COLLATION_NAME','GENERATION_EXPRESSION','COLUMN_COMMENT'] if c[k]) or '—'] for c in columns[n]])
    tab(['Index name','Kind','Columns in order','Type'], [[key, 'PK' if key == 'PRIMARY' else 'UNIQUE' if rs[0]['NON_UNIQUE'] == 0 else 'ordinary', ', '.join(r['COLUMN_NAME']+(f' prefix({r["SUB_PART"]})' if r['SUB_PART'] else '') for r in rs), rs[0]['INDEX_TYPE']] for key, rs in indexes[n].items()])
    if fks[n]:
        tab(['FK name','Child columns → parent columns','Parents per child','Children per parent','UPDATE / DELETE'], [[r['constraint'], ', '.join(r['child_columns'])+' → '+r['parent']+'.('+', '.join(r['parent_columns'])+')', r['parents_per_child'], r['children_per_parent'], r['on_update']+' / '+r['on_delete']] for r in relations if r['child'] == n])
    else: p('No declared foreign keys.')
    for c in checks[n]: p('CHECK '+c['CONSTRAINT_NAME']+': '+c['CHECK_CLAUSE'])
h(2, 'Separate technical migration registry')
p('migrations is an operational Laravel registry, not a business entity: id int(10) unsigned PK AUTO_INCREMENT; migration varchar(255) NOT NULL; batch int(11) NOT NULL. Adopted batch-1 marker: 2026_10_01_000000_pcpe_phase1a_v1, followed by reviewed incremental migrations through batch 12 (October 18 lifecycle assessment simplification). InnoDB, utf8mb4_unicode_ci; no FKs or additional indexes. It adds one table, three columns and one PK to server totals. Never replay the 51 archived migrations.')
export(ROOT, blocks)
save('database-data-dictionary.md', '# Concise current data dictionary\n\nAll 57 business tables by module. See the [detailed dictionary](manuscript-database-schema.md) for all 526 columns and indexes, and [FK catalog](database-relationships-current.md) for cardinalities/actions. FK entries are child → parent. Composite UNIQUE members are not individually unique.\n\n'+table(['Table','Purpose','Primary key','Foreign keys','Notable constraints','Module'], sorted(summary_rows,key=lambda row:(row[-1],row[0]))))
save('manuscript-schema-metadata.json', json.dumps(s, indent=2) + '\n')
save('manuscript-database-schema.sql', '-- DOCUMENTATION ONLY — Phase 1B-7 / pcpe-phase1a-v1, verified 2026-10-18.\n-- 57 business CREATE definitions; no business data, registry or next AUTO_INCREMENT counters.\n-- Alphabetical order includes cycles: NOT a deployment/repair/migration script.\n-- Installation requires the immutable baseline and a separately authorized operator procedure.\n\n'+'\n\n'.join(s['create_table_sql'][n]+';' for n in names)+'\n')
save('lucid-erd-update-prompt.txt', 'Documentation/diagram edits only. Authority: pcpe-phase1a-v1, verified 2026-10-18.\nUse manuscript-database-erd.mmd (57 entities, 148 FKs), erd/*.mmd for module views, manuscript-schema-metadata.json (526 columns), and database-relationships-current.json for exact endpoints/cardinalities/actions.\nShow PK/FK and UK members; preserve composite key groups. Parent optionality follows FK nullability. No parent must have children. Do not invent relationships from names. migrations is separate technical infrastructure.\nCopy of ERD.png is historical: maintenance_log maps to asset_maintenance_log; chat_message is absent. See erd-comparison-2026-10-08.md for additions and attribute corrections. Keep asset_lifecycle_assessment, exclude asset_lifecycle_snapshot, include inventory_rescan.\nDo not apply future-normalization proposals to current diagrams. No SQL execution or application/schema/data/privilege changes are authorized by this diagram specification.\n')
counts = dict(tables=len(names), columns=len(s['columns']), primary_keys=sum('PRIMARY' in v for v in indexes.values()), unique_indexes=sum(1 for v in indexes.values() for k, rs in v.items() if k != 'PRIMARY' and rs[0]['NON_UNIQUE'] == 0), ordinary_indexes=sum(1 for v in indexes.values() for rs in v.values() if rs[0]['NON_UNIQUE'] == 1), foreign_keys=len(relations), check_constraints=len(s['checks']))
expected_counts = dict(manifest['expected_counts'], tables=57, columns=526, primary_keys=57, unique_indexes=28, ordinary_indexes=144, foreign_keys=148, check_constraints=3)
assert counts == expected_counts, counts
save('erd/coverage.json', json.dumps({'baseline':s['baseline_id'],'counts':counts,'modules':{k:{'title':v[0],'owned_tables':v[1].split(),'foreign_keys': [r['constraint'] for r in relations if owner[r['child']] == k]} for k,v in modules.items()}},indent=2)+'\n')
print(json.dumps(counts))
