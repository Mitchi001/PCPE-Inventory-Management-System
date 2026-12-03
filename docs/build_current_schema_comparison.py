"""Offline comparison with the retained September 16 metadata and Mermaid ERD."""
import json
import re
from pathlib import Path
ROOT = Path(__file__).resolve().parent
s = json.loads((ROOT.parent/'backend-laravel/database/baseline/pcpe-phase1a-v1/schema.json').read_text())
old = json.loads((ROOT/'database-history/2026-09-16/manuscript-schema-metadata.json').read_text())
relations = json.loads((ROOT/'database-relationships-current.json').read_text())
names = {t['TABLE_NAME'] for t in s['tables']}
old_names = set(old['tables'])
columns = {(c['TABLE_NAME'], c['COLUMN_NAME']):c for c in s['columns']}
old_columns = {(n,c['COLUMN_NAME']):c for n,t in old['tables'].items() for c in t['columns']}
def fk_signature(r): return (r['TABLE_NAME'], r['COLUMN_NAME'], r['REFERENCED_TABLE_NAME'], r['REFERENCED_COLUMN_NAME'])
old_fks = {fk_signature(dict(k,TABLE_NAME=n)) for n,t in old['tables'].items() for k in t['keys'] if k['CONSTRAINT_TYPE']=='FOREIGN KEY'}
new_fks = {fk_signature(r) for r in s['fks']}
changes=[]
for key in sorted(columns.keys() & old_columns.keys()):
    for field in ['COLUMN_TYPE','IS_NULLABLE','COLUMN_DEFAULT','EXTRA']:
        if columns[key][field] != old_columns[key][field]:
            changes.append({'table':key[0],'column':key[1],'property':field,'old':old_columns[key][field],'current':columns[key][field]})
png = set('article classification office department asset asset_batch inventory_count inventory_count_session inventory_user_session_join issuance accountability_document user user_type notification chat_message asset_transfer_logs maintenance_log audit_trail transaction_type status delivery supplier location condition_rate unit_of_measure'.split())
matched_png = (png-{'maintenance_log','chat_message'})|{'asset_maintenance_log'}
cardinality_changes=[]
text=(ROOT/'database-history/2026-09-16/manuscript-database-erd.mmd').read_text()
for parent,left,right,child,label in re.findall(r'^\s+(\w+) (\|\||\|o)\.\.(o\{|o\|) (\w+) : "([^"]+)"',text,re.M):
    current=next(r for r in relations if r['parent']==parent and r['child']==child and r['child_columns']==label.split(', '))
    nowleft='||' if current['parents_per_child']=='1' else '|o'; nowright='o|' if current['children_per_parent']=='0..1' else 'o{'
    if (left,right)!=(nowleft,nowright):cardinality_changes.append([child+'.'+label,parent,left+'..'+right,nowleft+'..'+nowright])
result={'old_table_count':len(old_names),'current_table_count':len(names),'old_column_count':len(old_columns),'current_column_count':len(columns),
        'tables_added':sorted(names-old_names),'tables_removed':sorted(old_names-names),'fk_endpoints_added':sorted(new_fks-old_fks),'fk_endpoints_removed':sorted(old_fks-new_fks),
        'columns_added':sorted(columns.keys()-old_columns.keys()),'columns_removed':sorted(old_columns.keys()-columns.keys()),'column_properties_changed':changes,
        'existing_edge_cardinality_corrections':cardinality_changes,'png_entities':sorted(png),'png_current_additions':sorted(names-matched_png)}
(ROOT/'erd-comparison-2026-10-08.json').write_text(json.dumps(result,indent=2)+'\n')
def tab(headers,rows):
    def c(v):return str(v).replace('|','\\|')
    return '\n'.join('| '+' | '.join(map(c,row))+' |' for row in [headers,['---']*len(headers),*rows])+'\n'
def code(items):return ', '.join('`'+x+'`' for x in items) or 'None'
md='# ERD discrepancies against the final deployed schema — 2026-10-08\n\nDocumentation corrections only. No database tables, columns or constraints were added, removed or renamed by this phase.\n\n'
md+='## Sources and limits\n\nThe original [Copy of ERD.png](reference/Copy%20of%20ERD.png) was visually inspected. It contains 25 entity boxes, 24 current counterparts after the maintenance alias correction, and one absent entity. Dense unlabeled image connectors cannot establish exact constraint names; the final physical graph is derived from verified metadata. The September 16 Mermaid source and 47-table metadata are retained under [database-history/2026-09-16](database-history/2026-09-16/). Current authority is the live-verified frozen baseline, not either older diagram.\n\n'
md+='## Compared with the 47-table Mermaid/dictionary\n\n'+tab(['Measure','September 16','Current'],[['Business tables',47,58],['Columns',426,542],['Declared FKs',42,148]])+'\n'
md+='Add these 11 entity boxes: '+code(result['tables_added'])+'. No old entity is removed; all 42 old FK endpoints remain and **106 enforced relationships must be added**. The FK catalog provides every exact name and child → parent endpoint. No old endpoint is reversed in the retained Mermaid; the issue is incomplete enforcement coverage with optionality rechecked. Solid identifying connectors now distinguish FK columns in the child PK.\n\n'
md+=('Existing-edge cardinality corrections:\n\n'+tab(['Child column','Parent','Old Mermaid endpoints','Current endpoints'],cardinality_changes)+'\n') if cardinality_changes else 'All 42 retained Mermaid edge endpoint cardinalities already agree with the current constraints. No reversal or cardinality change is claimed for those retained edges. The 106 added edges receive constraint-derived cardinalities.\n\n'
md+='PK/FK/UK labels must be rebuilt from current constraints. The old Mermaid omitted all additional unique identifiers and lacked FK labels for the 106 missing edges. Composite UK membership is not individual uniqueness. Old statements that session/helper/return/inspection/disposal structures have no FKs, or that unit IDs/transfer actors are application-only links, are superseded where current FK definitions exist.\n\n'
md+='## Compared with the original image\n\nRename only the diagram entity `maintenance_log` to `asset_maintenance_log`; correct its PK `maintenance_logs_id` to `maintenance_log_id`. Omit diagram-only `chat_message` and its connectors because it is absent from the current schema. This is not a database deletion or a claim that the deployed table was renamed in this phase.\n\n'
md+='Add the following **34 current entities** missing from the image: '+code(result['png_current_additions'])+'.\n\n'
md+='Correct image field labels:\n\n'+tab(['Entity','Diagram correction'],[
['classification','standard_useful_life_year → standard_useful_life_years'],['asset','Remove absent asset_name; include current unit, registration, image and location_assignment_type fields in the detailed dictionary'],['asset_batch','Include current unit/image metadata'],['inventory_count','scanned_by → scanned_by_user_id; scanned_location → scanned_location_text; retain scanned_location_id separately; include helper and version fields'],['inventory_count_session','assigned_clerk_id → assigned_clerk_user_id; include inspector/schedule/parent/revision/reopened fields'],['asset_maintenance_log','technician alias → technician_user_id; work_down → work_done; include completion/evidence/resulting condition fields'],['transaction_type','transaction_name → type_name'],['condition_rate','condition → condition_label'],['user / user_type','Remove absent created_at/updated_at labels; add user.technician_specialization'],['notification','Include updated_at'],['audit_trail','Include existing details; do not describe this table as lacking a detail column'],['issuance','Include inspection actor/time/remarks'],['inventory_user_session_join','user_id is the sole PK and FK; session is a separate FK, not part of a composite PK']])+'\n'
md+='Use parent-left/child-right notation consistently: department ← office.department_id; office ← location.office_id; classification ← article.classification_id; asset_batch ← asset.asset_batch_id; session ← inventory_count.inventory_count_session_id; asset ← asset_maintenance_log.asset_id. Do not infer direction from old connector verbs such as “have” or “appear”. Optional organization, asset and actor links remain optional.\n\n'
md+='## Exact attribute delta against September 16 metadata\n\nThe full current dictionary includes all fields; diagrams intentionally show only keys/important unique identifiers. New-table fields are included in this delta.\n\n'
md+=tab(['Table','New columns'],[[n,', '.join(c for t,c in result['columns_added'] if t==n)] for n in sorted({t for t,c in result['columns_added']})])+'\nRemoved columns: '+code([t+'.'+c for t,c in result['columns_removed']])+'.\n\n'
md+='Changed existing column definitions:\n\n'+tab(['Table.column','Property','Old','Current'],[[x['table']+'.'+x['column'],x['property'],x['old'],x['current']] for x in changes])+'\n'
md+='## Important constraint/cardinality corrections\n\n- `issuance_form_snapshots.accountability_document_id` is PK/FK: each saved snapshot requires one document; each document has zero or one snapshot. IDs 2–18 remain the approved no-snapshot exceptions.\n- `replacement_rule_latest.asset_id` is PK/FK: one latest assessment per asset at most, not unlimited history.\n- `inventory_user_session_join.user_id` is the sole PK: at most one current join row per user. `inventory_session_clerk` uses the full (session,user) PK and represents many-to-many clerk assignments.\n- `inventory_helper_session_scope.invitation_id` is the sole PK/FK: at most one scope row per invitation; do not draw unrestricted many-to-many invitation scopes. `inventory_helper_scope_member.inventory_session_helper_id` similarly permits at most one membership row per helper.\n- `inventory_count.asset_id` is nullable. Both current (session,asset) unique indexes are retained. NULL asset values do not establish a mandatory registered-asset link.\n- `inventory_rescan.inventory_count_id` allows multiple historical proposals per count; its separate nullable unique `open_inventory_count_id` has zero-or-one cardinality and is also an FK. No check is invented to make those two IDs equal.\n- `asset.fund_source` and `asset_batch.fund_source` reference unique `fund_source.fund_code`, not the numeric PK. Both allow NULL and have UPDATE CASCADE / DELETE RESTRICT.\n- Required/optional FK distinctions, complete composite unique groups and DELETE/UPDATE actions are fully listed in the current catalog.\n'
(ROOT/'erd-comparison-2026-10-08.md').write_text(md,encoding='utf-8')
print(json.dumps({k:result[k] for k in ['tables_added','tables_removed','columns_removed','existing_edge_cardinality_corrections']}))
