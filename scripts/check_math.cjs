#!/usr/bin/env node
/* Optional offline syntax and pairing check: Node.js 18+, no npm install. */
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const katex = require('../vendor/katex.min.js');
const {pairs, explanation} = require('../style/codec.js');
const html = fs.readFileSync(path.join(__dirname, '../docs/index.html'), 'utf8');
const {items, lemmas} = JSON.parse(html.match(/<script id="book-data" type="application\/json">([\s\S]*?)<\/script>/)[1]);
let count = 0, units = 0, children = 0;

function check(ref, lines) {
  for (const line of lines) {
    if (line.startsWith('?')) assert(explanation(line).every(x => x.length > 0), ref+' 补充说明格式');
    const displayMode = line.startsWith('=');
    const expressions = displayMode ? [line.slice(1).trim()] : line.split('$').filter((_, i) => i % 2);
    for (const expr of expressions) {
      try {
        assert(expr.trim());
        katex.renderToString(expr, {displayMode, throwOnError: true, strict: 'error', trust: false});
        count++;
      } catch (e) { throw Error(ref+' '+expr+': '+e.message); }
    }
  }
}

for (const x of items) {
  const {tabs, common} = pairs(x);
  assert(tabs.length || common.length, x.id+' 缺少整题解析');
  units += tabs.length || 1;
  for (const tab of tabs) {
    assert(tab.s.length);
    for (const child of tab.nested?.children || []) {
      assert(child.s.some(line => line.replace(/^:?[①-⑳]/, '').trim()), x.id + ' 子问缺少推导');
      children++;
    }
  }
  check(x.id, [x.title, x.hint, ...x.s]);
}
for (const a of lemmas) check(a.id, [a.title, ...a.body, ...Object.values(a.applications)]);
console.log('解析单元 '+units+' · 嵌套子问 '+children+' · 公式 '+count+' · KaTeX '+katex.version+' 语法通过（非数学证明）');
