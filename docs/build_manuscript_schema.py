"""Build manuscript documentation from the captured, read-only schema metadata."""
import json
import re
from pathlib import Path
from collections import defaultdict
from html import escape
from zipfile import ZipFile, ZIP_DEFLATED

ROOT = Path(__file__).resolve().parent
schema = json.loads((ROOT / 'manuscript-schema-metadata.json').read_text(encoding='utf-8'))
tables = schema['tables']
purposes = {
 'accountability_document': 'Stores PAR and ICS document references and the issuing and accountable users.',
 'article': 'Defines articles under property classifications.',
 'asset': 'Stores individual property records, identification, value, condition, location, and registration details.',
 'asset_batch': 'Groups assets with shared descriptive and delivery-reference information.',
 'asset_component': 'Records components belonging to individual assets.',
 'asset_maintenance_log': 'Records maintenance requests, repairs, technician details, costs, and downtime.',
 'asset_return': 'Tracks return approval, inspection linkage, and physical receipt of issued assets.',
 'asset_transfer_logs': 'Records asset accountability transfers.',
 'audit_trail': 'Records user actions and their timestamps.',
 'classification': 'Defines property classifications and standard useful lives.',
 'condition_rate': 'Defines asset condition ratings.',
 'delivery': 'Stores retained delivery and supplier references associated with asset batches.',
 'department': 'Defines organizational departments and their heads.',
 'disposal': 'Stores finalized asset disposal information.',
 'disposal_case': 'Tracks disposal recommendations, review, and finalization.',
 'disposal_type': 'Defines modes of disposal.',
 'fund_source': 'Defines funding codes and names.',
 'inspection_assignment': 'Tracks inspection assignment, progress, and clarification details.',
 'inspection_record': 'Stores inspection observations, verification results, and findings.',
 'inventory_count': 'Stores scan/count records and discrepancy review information.',
 'inventory_count_session': 'Defines inventory sessions, schedules, scopes, and responsible personnel.',
 'inventory_helper_invitation': 'Stores time-limited helper invitations and token hashes.',
 'inventory_helper_scope_member': 'Associates a helper with an invitation.',
 'inventory_helper_session_scope': 'Associates an invitation with an inventory scope session and encrypted QR information.',
 'inventory_report_snapshots': 'Preserves generated physical-count report data, filters, signatories, and count revision for historical retrieval.',
 'inventory_physical_verification': 'Preserves physical-verification decisions and observations separately from scan records.',
 'inventory_session_clerk': 'Associates assigned clerks with inventory sessions.',
 'inventory_session_helper': 'Stores helper devices and participation details for inventory sessions.',
 'inventory_user_session_join': 'Stores a user-to-session association; the user ID alone is the primary key.',
 'inventory_year_count': 'Maps an inventory year to its designated count session.',
 'issuance': 'Records asset issuance, return dates, conditions, and accountability-document linkage.',
 'issuance_form_snapshots': 'Preserves the stored payload for an accountability document.',
 'location': 'Defines rooms/buildings and their office associations.',
 'notification': 'Stores user notifications and read status.',
 'office': 'Defines offices, department associations, and office heads.',
 'replacement_rule_latest': 'Stores the latest persisted lifecycle scores, indicators, and replacement recommendations per asset.',
 'scanner_api_token': 'Stores hashed scanner authentication tokens and expiration times.',
 'status': 'Defines reusable status labels and descriptions.',
 'supplier': 'Stores supplier reference and contact information.',
 'system_settings': 'Stores application settings as key-value pairs.',
 'transaction_type': 'Defines asset transaction types.',
 'unit_of_measure': 'Defines units used to describe asset quantities.',
 'unserviceable_reports': 'Stores unserviceable-property report references and snapshots.',
 'user': 'Stores user accounts, role and organizational assignments, and profile information.',
 'user_feature_permission': 'Stores feature/page permissions for individual users.',
 'user_type': 'Defines user roles.',
 'user_type_feature_permission': 'Stores feature/page permissions for user roles.',
}
assert set(purposes) == set(tables)
blocks = []
def p(text): blocks.append(('p', text))
def h(level, text): blocks.append(('h'+str(level), text))
def tab(headers, rows): blocks.append(('table', [headers]+rows))
def keygroups(t):
    groups = defaultdict(list)
    for k in t['keys']:
        groups[(k['CONSTRAINT_TYPE'], k['CONSTRAINT_NAME'])].append(k)
    return groups

h(1, 'Database Schema and Data Dictionary')
p('Physical Count of Property & Equipment Inventory Management System')
p('Schema verified against the configured local database on September 16, 2026. Database: '+schema['database']+'. This document describes the implemented physical schema, comprising 47 base tables. Only structural metadata was extracted; no application records are included.')
h(2, 'Manuscript narrative')
p('The system uses a relational database to organize property records and their associated inventory transactions. The asset table serves as the central property register and links to classification, article, location, office, supplier, batch, status, and condition information. Accountability documents and issuance records represent property accountability. Inventory sessions and count records support physical counting, while a separate physical-verification table preserves follow-up decisions and observations. Maintenance, return, inspection, and disposal tables record subsequent property activities. User, role, permission, notification, and audit tables support access control and administrative functions. Lifecycle assessment snapshots retain computed indicators and replacement recommendations.')
p('Primary keys identify individual records. Foreign-key constraints enforce selected relationships. Other workflow references are maintained by application logic and must be distinguished from database-enforced constraints. Composite keys and unique constraints are reported as groups of columns; membership in a composite unique constraint does not make an individual column unique.')
h(2, 'Scope and interpretation')
for note in [
 'The current schema is the source of truth for table and column names in this document. Earlier SQL backups and migration filenames may describe different database states.',
 'The live lifecycle snapshot table is replacement_rule_latest. Application controllers support this legacy name as well as asset_lifecycle_snapshot; the latter is absent from this captured database.',
 'Retained delivery, supplier, PO/invoice references, and acquisition-related columns describe stored structure. Their presence does not establish an active procurement or delivery-acceptance module.',
 'PK means primary-key column; FK means a database-enforced foreign-key column; UQ means membership in a unique constraint. A dash means none of these constraints applies. Null allowed refers to database nullability, not screen-level validation.',
 'A default shown as NULL / none reflects a null metadata value: either a NULL default or no explicit default. The companion SQL file preserves the server-reported DDL for exact interpretation. Integer display widths such as int(11) are preserved as reported; they are not digit limits.',
 'Field descriptions paraphrase names or use database comments; they do not establish additional validation rules. Physical FK diagrams omit application-only references. Tables without declared FKs may still participate in application workflows.',
]: p(note)
h(2, 'Table inventory')
tab(['No.', 'Table', 'Purpose'], [[str(i),n,purposes[n]] for i,n in enumerate(tables,1)])
h(2, 'Detailed data dictionary')
relationships = []
for i,(n,t) in enumerate(tables.items(),1):
    h(3, f'{i}. {n}')
    p(purposes[n])
    groups=keygroups(t)
    for (kind,name),ks in groups.items():
        cols=', '.join(k['COLUMN_NAME'] for k in ks)
        if kind=='FOREIGN KEY':
            target=ks[0]['REFERENCED_TABLE_NAME']
            refs=', '.join(k['REFERENCED_COLUMN_NAME'] for k in ks)
            p(f'FK: ({cols}) references {target} ({refs}).')
            relationships.append([n,cols,target,refs])
        else: p(f'{kind}: ({cols}).')
    rows=[]
    for c in t['columns']:
        cn=c['COLUMN_NAME']
        keys=[k for k in t['keys'] if k['COLUMN_NAME']==cn]
        marks=[v for k,v in [('PRIMARY KEY','PK'),('FOREIGN KEY','FK'),('UNIQUE','UQ')] if any(x['CONSTRAINT_TYPE']==k for x in keys)]
        desc=c['COLUMN_COMMENT'] or cn.replace('_',' ').capitalize()+'.'
        refs=[k for k in keys if k['REFERENCED_TABLE_NAME']]
        if refs: desc='References '+', '.join(k['REFERENCED_TABLE_NAME']+'.'+k['REFERENCED_COLUMN_NAME'] for k in refs)+'.'
        default='NULL / none' if c['COLUMN_DEFAULT'] is None else str(c['COLUMN_DEFAULT'])
        if c['EXTRA']: default+='; '+c['EXTRA']
        rows.append([cn,c['COLUMN_TYPE'],', '.join(marks) or '-', 'Yes' if c['IS_NULLABLE']=='YES' else 'No',default,desc])
    tab(['Field','Data type','Key','Null allowed','Default / extra','Description'],rows)
h(2,'Database-enforced relationships')
p('Each row below is a declared foreign-key relationship. A non-nullable foreign key requires one referenced parent; a nullable foreign key permits zero or one. A parent can have zero or many children unless the child reference is individually unique or is its entire primary key, in which case it can have at most one. Composite constraints must be interpreted as complete column groups.')
tab(['Child table','Child column(s)','Parent table','Parent column(s)'],relationships)
h(2,'Selected application references without FK constraints')
p('These examples clarify important workflow links omitted from the physical FK diagram. They do not represent an exhaustive logical relationship catalog and are not database-enforced foreign keys.')
tab(['Reference','Target','Application source'],[
 ['asset.unit_of_measure_id; asset_batch.unit_of_measure_id','unit_of_measure.unit_of_measure_id','AssetsController.php; DataManagementController.php'],
 ['asset_transfer_logs.transfer_from; transfer_to','user.user_id','IssuanceController.php; ReportsController.php'],
 ['inventory_helper_session_scope.invitation_id','inventory_helper_invitation.id','InventorySessionsController.php'],
 ['inventory_helper_session_scope.scope_session_id','inventory_count_session.inventory_count_session_id','InventorySessionsController.php'],
 ['inventory_helper_scope_member.invitation_id','inventory_helper_invitation.id','InventorySessionsController.php'],
 ['inventory_helper_scope_member.inventory_session_helper_id','inventory_session_helper.inventory_session_helper_id','InventorySessionsController.php'],
])
h(2,'Diagram and source files')
p('manuscript-database-erd.md contains a core property/accountability diagram and the complete declared-FK diagram, written in Mermaid. Every table is included in the complete diagram, including isolated tables with no declared FK. The diagrams display key columns for readability; the dictionary above contains every column.')
p('manuscript-schema-metadata.json preserves the captured columns, key constraints, and table definitions. manuscript-database-schema.sql contains CREATE TABLE definitions only, with no data or DROP statements. These are documentation artifacts. They reflect the final-workflow migration applied before this metadata capture; generating these files does not modify the database.')

md=[]
html=['<!doctype html><html lang="en"><meta charset="utf-8"><title>PCPE Database Schema</title><style>body{font:11pt Georgia,serif;max-width:1200px;margin:40px auto;color:#17212b}table{border-collapse:collapse;width:100%;margin:16px 0;font:9pt Arial,sans-serif;overflow-wrap:anywhere}td,th{border:1px solid #bbc5ce;padding:6px;text-align:left;vertical-align:top}th{background:#eaf0f5}h3{break-before:page}thead{display:table-header-group}@media print{body{margin:0}@page{size:A4 landscape;margin:15mm}tr{break-inside:avoid}}</style><body>']
ns='http://schemas.openxmlformats.org/wordprocessingml/2006/main'
def para(text,heading=None):
    props=('<w:pPr><w:pStyle w:val="Heading'+str(heading)+'"/></w:pPr>') if heading else ''
    return '<w:p>'+props+'<w:r><w:t xml:space="preserve">'+escape(text)+'</w:t></w:r></w:p>'
word=[]
for typ,data in blocks:
    if typ=='table':
        md.extend(['| '+' | '.join(str(c).replace('|','\\|').replace('\n',' ') for c in row)+' |' for row in [data[0],['---']*len(data[0]),*data[1:]]]+[''])
        html.append('<table><thead><tr>'+''.join('<th>'+escape(c)+'</th>' for c in data[0])+'</tr></thead><tbody>'+''.join('<tr>'+''.join('<td>'+escape(c)+'</td>' for c in row)+'</tr>' for row in data[1:])+'</tbody></table>')
        widths=([2300,2100,700,850,2400,5600] if len(data[0])==6 else [13950//len(data[0])]*len(data[0]))
        w='<w:tbl><w:tblPr><w:tblW w:w="13950" w:type="dxa"/><w:tblBorders>'+''.join('<w:'+edge+' w:val="single" w:sz="4" w:color="BBC5CE"/>' for edge in ['top','left','bottom','right','insideH','insideV'])+'</w:tblBorders></w:tblPr><w:tblGrid>'+''.join(f'<w:gridCol w:w="{v}"/>' for v in widths)+'</w:tblGrid>'
        for idx,row in enumerate(data):
            w+='<w:tr><w:trPr><w:cantSplit/>'+('<w:tblHeader/>' if idx==0 else '')+'</w:trPr>'
            for width,c in zip(widths,row):
                w+=f'<w:tc><w:tcPr><w:tcW w:w="{width}" w:type="dxa"/>'+('<w:shd w:fill="EAF0F5"/>' if idx==0 else '')+'</w:tcPr>'+para(c)+'</w:tc>'
            w+='</w:tr>'
        word.append(w+'</w:tbl>'+para(''))
    else:
        md.extend([('#'*int(typ[1])+' ' if typ.startswith('h') else '')+data,''])
        html.append(f'<{typ}>'+escape(data)+f'</{typ}>')
        word.append(para(data,int(typ[1]) if typ.startswith('h') else None))
(ROOT/'manuscript-database-schema.md').write_text('\n'.join(md),encoding='utf-8')
(ROOT/'manuscript-database-schema.html').write_text('\n'.join(html)+ '</body></html>',encoding='utf-8')
with ZipFile(ROOT/'manuscript-database-schema.docx','w',ZIP_DEFLATED) as z:
    z.writestr('[Content_Types].xml','<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/></Types>')
    z.writestr('_rels/.rels','<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>')
    z.writestr('word/_rels/document.xml.rels','<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>')
    styles=f'<w:styles xmlns:w="{ns}"><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri"/><w:sz w:val="20"/></w:rPr></w:rPrDefault></w:docDefaults>'
    for i,size in [(1,36),(2,28),(3,24)]:
        styles+=f'<w:style w:type="paragraph" w:styleId="Heading{i}"><w:name w:val="heading {i}"/><w:pPr><w:keepNext/><w:spacing w:before="240" w:after="120"/><w:outlineLvl w:val="{i-1}"/>'+('<w:pageBreakBefore/>' if i==3 else '')+f'</w:pPr><w:rPr><w:b/><w:sz w:val="{size}"/></w:rPr></w:style>'
    z.writestr('word/styles.xml',styles+'</w:styles>')
    z.writestr('word/document.xml',f'<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document xmlns:w="{ns}"><w:body>'+''.join(word)+'<w:sectPr><w:pgSz w:w="16838" w:h="11906" w:orient="landscape"/><w:pgMar w:top="720" w:right="720" w:bottom="720" w:left="720"/></w:sectPr></w:body></w:document>')

def diagram(names):
    lines=['erDiagram']
    for n in names:
        t=tables[n]
        lines.append('    '+n+' {')
        for c in t['columns']:
            ks=[k for k in t['keys'] if k['COLUMN_NAME']==c['COLUMN_NAME']]
            flags=[v for kind,v in [('PRIMARY KEY','PK'),('FOREIGN KEY','FK')] if any(k['CONSTRAINT_TYPE']==kind for k in ks)]
            if flags: lines.append('        '+re.match(r'\w+',c['COLUMN_TYPE'])[0]+' '+c['COLUMN_NAME']+' '+','.join(flags))
        lines.append('    }')
    for n in names:
        t=tables[n]
        groups=keygroups(t)
        for (kind,_),ks in groups.items():
            if kind!='FOREIGN KEY' or ks[0]['REFERENCED_TABLE_NAME'] not in names: continue
            cols={k['COLUMN_NAME'] for k in ks}
            required=all(c['IS_NULLABLE']=='NO' for c in t['columns'] if c['COLUMN_NAME'] in cols)
            unique=any({k['COLUMN_NAME'] for k in g}<=cols for (kt,_),g in groups.items() if kt in ['PRIMARY KEY','UNIQUE'])
            lines.append('    '+ks[0]['REFERENCED_TABLE_NAME']+(' ||' if required else ' |o')+'..'+('o|' if unique else 'o{')+' '+n+' : "'+', '.join(k['COLUMN_NAME'] for k in ks)+'"')
    return '\n'.join(lines)
core=['asset','classification','article','asset_batch','location','office','supplier','condition_rate','status','accountability_document','issuance','user','inventory_count','inventory_count_session']
erd='# Database Entity–Relationship Diagrams\n\nVerified September 16, 2026. These diagrams show declared database foreign keys only. Dashed connectors denote non-identifying relationships in Mermaid; they do not denote inferred links. Crow’s-foot means many, circle means optional, and bar means one. Key attributes are shown; consult the data dictionary for all fields.\n\n## Core property, accountability, and counting\n\nThis figure selects central entities. Relationships to entities outside this selection appear in the complete diagram.\n\n```mermaid\n'+diagram(core)+'\n```\n\n## Complete physical FK diagram\n\nAll 47 tables are included. Isolated tables have no declared FK connection in this schema; this does not mean the application does not use them.\n\n```mermaid\n'+diagram(list(tables))+'\n```\n'
(ROOT/'manuscript-database-erd.md').write_text(erd,encoding='utf-8')
(ROOT/'manuscript-database-erd.mmd').write_text(diagram(list(tables))+'\n',encoding='utf-8')
ddl='-- Documentation snapshot: September 16, 2026. Schema only; no application records.\n-- Table ordering is alphabetical; this file is not a migration or deployment script.\n\n'
ddl+='\n\n'.join(re.sub(r' AUTO_INCREMENT=\d+', '', t['ddl'])+';' for t in tables.values())+'\n'
(ROOT/'manuscript-database-schema.sql').write_text(ddl,encoding='utf-8')
print(f'Generated dictionary: {len(tables)} tables, {sum(len(t["columns"]) for t in tables.values())} fields, {len(relationships)} declared foreign keys.')
