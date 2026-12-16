#!/usr/bin/env python3
"""Build the self-contained public reader with Python 3.10+; no network or third-party modules."""
import argparse
import base64
import hashlib
import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DATA = ROOT / 'content'
WEB = ROOT / 'docs' / 'index.html'
PART = re.compile(r'^\s*\(([a-z])\)\s*')
LABEL = re.compile(r'^[a-zA-Z0-9][a-zA-Z0-9._-]*$')
FIELDS = {'id', 'c', 'n', 'title', 'hint', 's', 'parts', 'topic', 'lemmaIDs'}
LEMMA_FIELDS = {'id', 'title', 'category', 'body', 'appliesTo', 'applications'}


def expect(ok, reason):
    if not ok:
        raise ValueError(reason)


def get(path):
    expect(not path.is_symlink() and path.resolve().is_relative_to(ROOT), '文件不在仓库内')
    return path.read_text(encoding='utf-8')


def load(name):
    return json.loads(get(DATA / name))


def check_lines(values, ref):
    expect(isinstance(values, list) and values, f'{ref} 缺少内容')
    for line in values:
        expect(isinstance(line, str) and line.strip(), f'{ref} 有空行')
        expect(not line.startswith('@') and not re.search(r'(?:https?|file)://', line, re.I),
               f'{ref} 含外部链接或资源')
        expect(line.count('$') % 2 == 0 and not (line.startswith('=') and '$' in line),
               f'{ref} 公式分隔符不配对')


def collect():
    sections, lemmas = load('sections.json'), load('lemmas.json')
    expect(len(sections) == 12, '请检查章节目录')
    items = []
    targets = {}
    for chapter, (c, name, count, topics) in enumerate(sections, 1):
        expect(c == chapter and topics and topics[0][0] == 1, f'章节目录错误：{chapter}')
        starts = [t[0] for t in topics]
        expect(starts == sorted(set(starts)) and starts[-1] <= count, f'分组题号错误：{chapter}')
        check_lines([name] + [t[1] for t in topics], f'第 {c} 章')
        group = load(f'chapters/ch{c:02}.json')
        expect(len(group) == count, f'第 {c} 章题数与目录不符')
        for n, row in enumerate(group, 1):
            ref = f'{c}.{n}'
            expect(set(row) in (FIELDS, FIELDS | {'nestedCounts'}), f'{ref} 字段不符，仅接受公开解析字段')
            expect((row['c'], row['n'], row['id']) == (c, n, ref), f'题号对应错误：{ref}')
            expect(row['topic'] == next(title for start, title in reversed(topics) if start <= n),
                   f'{ref} 主题与目录不符')
            check_lines([row['title'], row['hint']], ref)
            check_lines(row['s'], ref)
            letters = ''.join(m[1] for line in row['s'] if (m := PART.match(line)))
            expect(letters == row['parts'] and len(set(letters)) == len(letters), f'{ref} 分问未对齐')
            nested = row.get('nestedCounts', {})
            expect(all(k in letters and type(num) is int and 2 <= num <= 9 for k, num in nested.items()),
                   f'{ref} 子问不符合约定')
            links = row['lemmaIDs']
            expect(isinstance(links, list) and len(links) == len(set(links)), f'{ref} 引理引用重复')
            targets[ref] = set(links)
            items.append(row)
    expect(len(items) == 624, '全书题数不符')
    seen = set()
    for lemma in lemmas:
        expect(set(lemma) == LEMMA_FIELDS, '引理字段不符')
        key = lemma['id']
        expect(LABEL.fullmatch(key) and key not in seen, f'引理编号重复或无效：{key}')
        seen.add(key)
        check_lines([lemma['title'], lemma['category']], key)
        check_lines(lemma['body'], key)
        linked, apps = lemma['appliesTo'], lemma['applications']
        expect(set(linked) == set(apps) and len(linked) == len(apps), f'引理关联不完整：{key}')
        check_lines(list(apps.values()), key)
        for ref in linked:
            expect(key in targets.get(ref, set()), f'反向关联不一致：{key} → {ref}')
            targets[ref].remove(key)
    expect(not any(targets.values()), '存在无法解析的引理关联')
    return {'book': 'casella-berger-statistical-inference-2e',
            'chapters': sections, 'items': items, 'lemmas': lemmas}


def render(data):
    style, vendor = ROOT / 'style', ROOT / 'vendor'
    template = get(style / 'index.template.html')
    pieces = {
        'DATA': json.dumps(data, ensure_ascii=False, separators=(',', ':')).replace('<', r'\u003c')
                .replace('\u2028', r'\u2028').replace('\u2029', r'\u2029'),
        'LICENSE': get(vendor / 'LICENSE-katex.txt'),
        'FONTLICENSE': get(vendor / 'LICENSE-katex-fonts.txt'),
        'KATEXCSS': get(vendor / 'katex.inline.css'),
        'STYLE': get(style / 'book.css'),
        'KATEXJS': get(vendor / 'katex.min.js'),
        'CODEC': get(style / 'codec.js'),
        'APP': get(style / 'app.js'),
    }
    hashes = []
    for key in ('KATEXJS', 'CODEC', 'APP'):
        expect('</script' not in pieces[key].lower(), f'{key} 含结束标记')
        digest = hashlib.sha256(pieces[key].encode()).digest()
        hashes.append("'sha256-" + base64.b64encode(digest).decode('ascii') + "'")
    pieces['SCRIPTS'] = ' '.join(hashes)
    expect(not re.search(r'url\((?!data:)', pieces['KATEXCSS'] + pieces['STYLE'], re.I),
           '样式不能依赖外部资源')
    for key in pieces:
        expect(template.count(f'/*{key}*/') == 1, f'模板缺失或重复：{key}')
    html = re.sub(r'/\*([A-Z]+)\*/', lambda m: pieces[m[1]], template)
    expect(not re.search(r'<(?:script|link)\b[^>]*\s(?:src|href)=', html, re.I), '存在外部脚本或样式')
    return html.encode('utf-8')


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--check', action='store_true', help='只核对已生成的网页是否与源码一致')
    options = parser.parse_args()
    data = collect()
    out = render(data)
    if options.check:
        expect(WEB.is_file() and WEB.read_bytes() == out, '请先重新生成 docs/index.html')
    else:
        WEB.parent.mkdir(exist_ok=True)
        temp = WEB.with_suffix('.html.tmp')
        temp.write_bytes(out)
        temp.replace(WEB)
    print(f"docs/index.html · {len(data['items'])} 题 · {len(data['lemmas'])} 条引理 · "
          f"sha256 {hashlib.sha256(out).hexdigest()}")


if __name__ == '__main__':
    main()
