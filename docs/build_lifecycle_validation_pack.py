"""Build the shareable lifecycle validation pack using only the Python standard library."""
from pathlib import Path
import base64
import csv
import hashlib
import html
import json
import xml.etree.ElementTree as ET

root = Path(__file__).resolve().parent
evidence = root / 'lifecycle-review-evidence'
suite = ET.parse(root / 'lifecycle-review-test-results.xml').getroot().find('testsuite')
if int(suite.attrib['errors']) or int(suite.attrib['failures']):
    raise SystemExit('Backend tests did not pass; do not generate a passing validation pack.')

cases = [
    ('LR-01', 'Warning: continue monitoring', 'Findings, remarks, reviewer and future review date are saved; risk and useful life stay unchanged.', 'Backend + browser passed', 'Pending'),
    ('LR-02', 'Inspection referral and findings', 'Assignment is created/linked; Inspector is notified; completed findings return to the Custodian review.', 'Backend handler integration + browser display passed', 'Pending'),
    ('LR-03', 'Replacement recommendation', 'Recommendation is saved without purchase/disposal approval or asset status changes.', 'Backend + browser passed', 'Pending'),
    ('LR-04', 'Due reminder and follow-up', 'Latest due review is visible; recording the next review clears its reminder and retains history.', 'Backend notification API + browser queue passed', 'Pending'),
]
with (root / 'lifecycle-review-acceptance-cases.csv').open('w', newline='', encoding='utf-8-sig') as file:
    writer = csv.writer(file)
    writer.writerow(['ID', 'Scenario', 'Expected result', 'Automated evidence', 'User acceptance', 'Actual observation', 'Tester', 'Date', 'Issue reference'])
    for row in cases:
        writer.writerow([*row, '', '', '', ''])

screens = [
    ('01-warning-monitoring.png', 'LR-01: Warning asset — Continue monitoring form.'),
    ('02-inspection-referral.png', 'LR-02: Inspection referral and Inspector selection.'),
    ('03-completed-inspection-history.png', 'LR-02: Completed inspection and findings displayed in review history. Browser completion is simulated; actual submission-handler integration is tested separately.'),
    ('04-replacement-recommendation.png', 'LR-03: Replacement assessment recommendation form.'),
    ('05-overdue-follow-ups.png', 'LR-04: Three synthetic reviews overdue on simulated October 2, 2026.'),
    ('06-follow-up-rescheduled.png', 'LR-04: Recording a follow-up clears one due status; the other two remain.'),
    ('review-mobile.png', 'Review form at a 390-pixel mobile viewport.'),
]

def box(x, y, width, height, lines, fill='#f2f6fc'):
    text = ''.join(f'<text x="{x+width/2}" y="{y+25+i*20}" text-anchor="middle">{html.escape(line)}</text>' for i, line in enumerate(lines))
    return f'<rect x="{x}" y="{y}" width="{width}" height="{height}" rx="10" fill="{fill}" stroke="#b5c7de"/>{text}'

svg = '''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1000 660" role="img" aria-labelledby="title desc">
<title id="title">Lifecycle review workflow</title><desc id="desc">Risk assessment leads to Custodian review, monitoring, inspection referral or replacement recommendation, followed by recorded history and reminders.</desc>
<style>text{font:15px Arial,sans-serif;fill:#17345b}path{fill:none;stroke:#7189a6;stroke-width:2}</style>
<defs><marker id="arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10 Z" style="fill:#7189a6;stroke:none"/></marker></defs>
<rect width="1000" height="660" fill="white"/>
'''
svg += box(300, 15, 400, 65, ['Rule-based lifecycle assessment', 'Warning / Critical / Overdue'])
svg += box(230, 112, 540, 65, ['Custodian records findings, remarks,', 'outcome and next-review date'])
svg += box(30, 220, 280, 80, ['Continue monitoring', 'Schedule follow-up'])
svg += box(360, 220, 280, 80, ['Refer for inspection', 'Create or link assignment'])
svg += box(690, 220, 280, 80, ['Recommend replacement', 'assessment'])
svg += box(360, 332, 280, 65, ['Inspector submits findings', 'Custodian reviews result'])
svg += box(230, 438, 540, 65, ['Preserved review history and audit records', 'Latest next-review date governs follow-up'])
svg += box(230, 540, 540, 65, ['Due follow-up queue and Custodian reminder', 'Record another review with a future date'], '#fff8e5')
for d in ['M500 80 V112', 'M500 177 V198 H170 V220', 'M500 177 V220', 'M500 177 V198 H830 V220', 'M500 300 V332', 'M170 300 V416 H380 V438', 'M500 397 V438', 'M830 300 V416 H620 V438', 'M500 503 V540']:
    svg += f'<path d="{d}" marker-end="url(#arrow)"/>'
svg += '<text x="500" y="640" text-anchor="middle">Review alone does not change useful life or risk, or authorize procurement/disposal.</text></svg>'
(root / 'lifecycle-review-workflow.svg').write_text(svg, encoding='utf-8')

table = '<table><thead><tr>' + ''.join(f'<th>{label}</th>' for label in ['ID', 'Scenario', 'Expected result', 'Automated evidence', 'User acceptance']) + '</tr></thead><tbody>'
for row in cases:
    table += '<tr>' + ''.join(f'<td>{html.escape(value)}</td>' for value in row) + '</tr>'
table += '</tbody></table>'
figures = ''
manifest = {'date': '2026-09-27', 'backend': dict(suite.attrib), 'browser_data': 'Synthetic fixtures with mocked API; completion and date progression simulated', 'user_acceptance': 'Pending', 'screenshots': []}
for filename, caption in screens:
    data = (evidence / filename).read_bytes()
    figures += f'<figure><img alt="{html.escape(caption)}" src="data:image/png;base64,{base64.b64encode(data).decode()}"/><figcaption>{html.escape(caption)} <strong>Test fixture, not live university records.</strong></figcaption></figure>'
    manifest['screenshots'].append({'file': filename, 'caption': caption, 'sha256': hashlib.sha256(data).hexdigest()})
(evidence / 'manifest.json').write_text(json.dumps(manifest, indent=2), encoding='utf-8')

page = f'''<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Lifecycle review validation and acceptance pack</title>
<style>
body{{font:15px/1.55 Arial,sans-serif;color:#20334f;margin:0;background:#eef2f7}}main{{max-width:1050px;margin:30px auto;padding:32px;background:white;border-radius:12px}}h1{{font-size:28px;margin:0}}h2{{font-size:21px;margin-top:30px}}.notice{{padding:14px 18px;border-left:4px solid #a86a00;background:#fff8e6}}.pass{{color:#16624b;font-weight:bold}}table{{width:100%;border-collapse:collapse;font-size:13px}}th,td{{padding:10px;border:1px solid #cdd7e5;text-align:left;vertical-align:top}}th{{background:#edf2f8}}figure{{margin:28px 0;break-inside:avoid}}figure img{{max-width:100%;max-height:740px;display:block;margin:auto;border:1px solid #dbe2ea}}figcaption{{font-size:13px;padding-top:8px}}svg{{width:100%;height:auto}}li{{margin:8px 0}}.signoff{{border:1px solid #cdd7e5;padding:18px}}.blank{{display:inline-block;min-width:200px;border-bottom:1px solid #728398;height:24px}}button{{padding:10px 16px;cursor:pointer;background:#17345b;color:white;border:0;border-radius:7px}}@media(max-width:700px){{main{{margin:0;padding:16px}}.table-wrap{{overflow:auto}}}}@media print{{body{{background:white}}main{{max-width:none;margin:0;padding:0}}button{{display:none}}figure{{page-break-before:always}}th{{background:#edf2f8}}}}
</style></head><body><main>
<h1>Lifecycle review validation and acceptance pack</h1><p>PCPE Inventory Management System · September 27, 2026</p>
<button onclick="window.print()">Print / Save as PDF</button>
<p class="pass">Automated validation passed: {suite.attrib['tests']} backend tests, {suite.attrib['assertions']} assertions, and expanded desktop/mobile browser checks.</p>
<div class="notice"><strong>User acceptance is pending.</strong> Backend checks use SQLite in memory. Screenshots use the actual React components with synthetic assets and mocked API responses. They do not establish a complete authenticated browser-to-MariaDB run, a physical inspection, campus approval or SUS completion. No live business records were changed in this validation.</div>
<h2>Workflow</h2>{svg}
<h2>Functional test matrix</h2><div class="table-wrap">{table}</div>
<p>Additional backend checks cover authorization, invalid dates/fields, duplicate submissions, stale history, related-record ownership, Inspector eligibility, retired assets, reminder recipients and retained assessment facts. The inspection integration uses the real submission handler directly because its public entry point initializes MySQL-specific tables.</p>
<h2>Run with the Property Custodian</h2>
<p>Use an isolated acceptance-test deployment and synthetic assets. Record the deployment, build, test accounts, browser and date. Prepare one Warning asset with a recent verified count, one Critical/Overdue asset for inspection, and another for replacement assessment. Use a prepared due review in that test environment; do not alter the live server clock or real asset dates.</p>
<ol>
<li><strong>Monitoring:</strong> Asset Life Cycle → Service-Life Review → Record review. Choose Continue monitoring. Enter findings, remarks and a future review date. Save and reopen history. Confirm the values and unchanged risk/useful life.</li>
<li><strong>Inspection:</strong> Replacement Review → Record review → Refer for inspection. Select the test Inspector or link an active assignment. As Inspector, complete the existing assigned-inspection workflow. As Custodian, reopen the review and verify Completed status and the findings.</li>
<li><strong>Replacement:</strong> Record Recommend replacement assessment. Confirm the recommendation is stored without marking disposal complete or approving procurement. Continue through existing authorized processes where appropriate.</li>
<li><strong>Follow-up:</strong> Confirm a due review in the queue and responsible Custodian's notification feed. Record a new review with a future date. After refresh, verify that its reminder clears and earlier reviews remain.</li>
</ol>
<h2>Custodian acceptance checklist</h2>
<p>For each item, record an observation and any requested change. Leave acceptance pending until the responsible personnel actually perform the review.</p>
<ul><li>Outcomes match the actual campus process.</li><li>Findings, remarks and date labels are understandable and sufficient.</li><li>The responsible Custodian receives the right follow-up reminder.</li><li>Inspector assignment and return of findings match operational practice.</li><li>Replacement recommendations are clearly distinguished from procurement/disposal approval.</li><li>Desktop, mobile and keyboard interactions are usable.</li><li>Agreed review intervals are documented by authorized personnel.</li></ul>
<div class="signoff"><p>Reviewer / role: <span class="blank"></span> Date: <span class="blank"></span></p><p>Deployment / build: <span class="blank"></span></p><p>Decision: ☐ Accepted ☐ Accepted with changes ☐ Not accepted</p><p>Observations / requested changes:</p><p>________________________________________________________________________________</p><p>________________________________________________________________________________</p><p>Signature: <span class="blank"></span></p></div>
<h2>Suggested thesis description</h2>
<p>The lifecycle monitoring module supports documented review by the Property Custodian. Based on rule-based assessment results, the custodian records findings, supporting remarks, a review outcome and a next-review date. Outcomes include continued monitoring, referral to an Inspector and recommendation for replacement assessment. The system retains review history and audit records, links applicable inspection findings and provides in-app follow-up reminders. Recording a review does not independently revise useful life or calculated risk and does not authorize procurement or disposal.</p>
<p>This supports objectives 2e (lifecycle monitoring), 2c (post-acquisition inspection) and 2f (notifications and audit records). User acceptance and SUS evaluation require separate participant evidence.</p>
<h2>Screenshot evidence</h2><p>All images below are synthetic browser fixtures. Simulated time advances from September 27 to October 2, 2026 for the due-review case.</p>{figures}
</main></body></html>'''
(root / 'lifecycle-review-validation.html').write_text(page, encoding='utf-8')
print('Generated printable HTML, SVG workflow, acceptance CSV and screenshot manifest.')
