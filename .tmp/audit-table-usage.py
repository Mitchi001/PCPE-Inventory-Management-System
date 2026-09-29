import json, re, subprocess
from pathlib import Path

root = Path(__file__).resolve().parents[1]
data = json.loads(subprocess.check_output(['php', str(root / '.tmp/audit-table-usage.php')], cwd=root, text=True))
sources = list((root / 'backend-laravel/app').rglob('*.php')) + list((root / 'backend-laravel/routes').rglob('*.php'))
contents = [(p, p.read_text(encoding='utf-8-sig')) for p in sources]
for table, detail in data['tables'].items():
    pattern = re.compile(r'(?<![\w])' + re.escape(table) + r'(?![\w])')
    detail['references'] = [dict(file=p.relative_to(root).as_posix(), line=i, text=line.strip()) for p, content in contents for i, line in enumerate(content.splitlines(), 1) if pattern.search(line)]
    refs = detail['references']
    sample = next((r for r in refs if 'DB::table(' in r['text'] or 'join(' in r['text'].lower()), refs[0] if refs else None)
    print(f"{table}: rows={detail['rows']}, references={len(refs)}; {sample}")
(root / '.tmp/table-usage-metadata.json').write_text(json.dumps(data, indent=2), encoding='utf-8')
