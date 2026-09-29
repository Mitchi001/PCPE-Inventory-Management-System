import json, re
from pathlib import Path

root = Path(__file__).resolve().parents[1]
data = json.loads((root / '.tmp/table-usage-metadata.json').read_text())
old = json.loads((root / 'docs/manuscript-schema-metadata.json').read_text(encoding='utf-8-sig'))
tables = data['tables']
empty = [name for name, t in tables.items() if t['rows'] == 0]
added = sorted(set(tables) - set(old['tables']))
removed = sorted(set(old['tables']) - set(tables))
lines = [
    '# Database table usage review', '',
    f"Checked: {data['checked_at']}. Database: `{data['database']}`.", '',
    f"No unused table was identified among the {len(tables)} live base tables. Each has a current application query reference, a dynamically selected table reference, or an enforced database dependency. {len(empty)} tables currently have zero rows; their implemented features still use them.", '',
    '## Method and limits', '',
    'Read-only queries inspected live table names, exact row counts, foreign keys, views, triggers, stored routines, and events. Current Laravel application code and API routes were compared against the live inventory. Archived PHP, backups, migrations, and tests were not treated as evidence of current feature usage. The frontend API configuration points to the Laravel backend. No database records or schema were changed.', '',
    'This establishes implementation dependencies, not how frequently each feature is used. No production query history was collected and workflows were not executed. No views, triggers, stored routines, or database events were present in the inspected schema. Session and cache storage are configured as files; queue execution is synchronous.', '',
    '## Tables that could look unused', '',
    '- `transaction_type` has no direct lookup query in current application code, but `issuance.transaction_type_id` has an enforced foreign key to it. Issuance creation writes ID 1 and transfers write ID 4 (`IssuanceController.php`, lines 368, 448, and 561). It is a required lookup dependency. Dashboard references to a similarly named column are not evidence of querying this table.',
    '- `delivery` remains queried and written by asset registration; `asset_batch.delivery_id` also references it. Retirement of the procurement module does not make this table unused.',
    '- `replacement_rule_latest` is selected dynamically by `LifecycleAssessment::table()` and read/written during lifecycle refresh. The alternative name `asset_lifecycle_snapshot` is absent from this database.',
    '- `inventory_physical_verification` is also queried through `PhysicalVerification::TABLE`, so literal-name searches alone undercount its usage.',
    '- Empty tables support components, transfers, physical counts, verification, report snapshots, return receipts, disposal plans, helper membership, and permission overrides. Their zero row counts are not removal evidence.', '',
    '## Thesis documentation difference', '',
    f"The September 16 schema metadata lists {len(old['tables'])} tables; the live database now has {len(tables)}. The following {len(added)} tables are absent from that older inventory:", '',
    *[f'- `{t}`' for t in added], '',
    f"Tables in the older inventory now absent: {', '.join(removed) if removed else 'none'}.", '',
    'For the thesis, a diagram labeled Core Database Schema can show a selected set of main entities, while a complete physical schema/data dictionary should include the current supporting tables. Diagram simplification does not require deleting database tables.', '',
    '## Table-by-table evidence', '',
    'Source links below show representative implementation references, not a count of executions. Row counts reflect the audit time.', '',
    '| Table | Rows | Dependency evidence |',
    '| --- | ---: | --- |'
]
query = re.compile(r"(?:DB::table\(\s*['\"]|(?:leftJoin|join|from)\(\s*['\"]|\b(?:FROM|JOIN)\s+`?)([a-z_]+)", re.I)
for name, detail in tables.items():
    if name == 'transaction_type':
        evidence = 'Foreign key from `issuance.transaction_type_id`; IDs written in [IssuanceController.php:368](../backend-laravel/app/Http/Controllers/Api/IssuanceController.php#L368).'
    else:
        candidates = [r for r in detail['references'] if name in query.findall(r['text'])]
        if not candidates:
            candidates = detail['references']
        r = candidates[0]
        label = Path(r['file']).name + ':' + str(r['line'])
        evidence = f"[{label}](../{r['file']}#L{r['line']})"
        if name == 'replacement_rule_latest':
            evidence += '; selected dynamically for lifecycle reads/writes'
    lines.append(f"| `{name}` | {detail['rows']} | {evidence} |")
lines += ['', '## Issuance lookup dependency in existing records', '', '| Transaction type ID | Issuance rows |', '| --- | ---: |']
for row in data['issuance_transaction_type_usage']:
    lines.append(f"| {row['transaction_type_id']} | {row['issuance_count']} |")
lines += ['', 'Recommendation: retain all current tables based on this review. No table meets the evidence threshold for being unused.', '']
(root / 'docs/database-table-usage-review-2026-09-27.md').write_text('\n'.join(lines), encoding='utf-8')
print(json.dumps({'tables':len(tables), 'empty_tables':len(empty), 'added_since_documentation':added, 'issuance_type_usage':data['issuance_transaction_type_usage']}, indent=2))
