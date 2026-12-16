/* Public solutions: preserve source lettering, including exercises whose first marked part is (b). */
(function(root){
  'use strict';
  function parsePart(l) {return /^\s*\(([a-z])\)\s*/.exec(l)}
  function blocks(lines){
    const introduction=[],groups=[],seen=new Set(); let current=introduction;
    for (const line of lines) {
      const match=parsePart(line);
      if (!match) {current.push(line);continue}
      if(seen.has(match[1]))throw Error('分问重号：'+match[1]);
      seen.add(match[1]); current=[]; groups.push({letter:match[1],lines:current});
      const first=line.slice(match[0].length).trimStart(); if(first)current.push(first);
    }
    return {introduction,groups};
  }
  function explanation(s){
    let inside=false;
    for(let i=1;i<s.length;i++){
      if(s[i]==='$')inside=!inside;
      if(s[i]==='|'&&!inside)return [s.slice(1,i).trim(),s.slice(i+1).trim()];
    }
    throw Error('补充说明需要在公式外用 | 分隔：'+s);
  }
  const circled='①②③④⑤⑥⑦⑧⑨⑩⑪⑫⑬⑭⑮⑯⑰⑱⑲⑳';
  function circledBlocks(lines){
    const stem=[],segments=[];let current=stem;
    for(const source of lines){
      let pos=0,inFormula=false;
      if(!/^[=@?]/.test(source))for(let i=0;i<source.length;i++){
        if(source[i]==='$')inFormula=!inFormula;
        if(inFormula||source[i]!==circled[segments.length])continue;
        const lead=source.slice(pos,i).trim();
        if(lead&&lead!==':')current.push(lead);
        current=[];segments.push({marker:source[i],lines:current});
        pos=lead===':'?i-1:i;
      }
      const remainder=source.slice(pos).trim();if(remainder)current.push(remainder);
    }
    return {stem,segments};
  }
  function nested(t,count){
    if(!count)return null;
    const split=circledBlocks(t.s);
    if(split.segments.length!==count)throw Error('子问编号与解析不一致：'+t.letter);
    return {common:split.stem,children:split.segments.map((v,i)=>({number:i+1,marker:v.marker,s:v.lines}))};
  }
  function pairs(x){
    const s=blocks(x.s);
    if(s.groups.map(v=>v.letter).join('')!==x.parts)throw Error(x.id+' 的分问编号与解析不一致');
    const tabs=s.groups.map(v=>({letter:v.letter,s:v.lines}));
    if(tabs.some(t=>!t.s.length))throw Error(x.id+' 有空解析');
    const tail=[];
    if(tabs.length){
      const last=tabs.at(-1).s;
      while(last.length>1&&last.at(-1).startsWith('?'))tail.unshift(last.pop());
    }
    for(const t of tabs)t.nested=nested(t,x.nestedCounts?.[t.letter]||0);
    return {common:s.introduction,tabs,tail};
  }
  const codec={parsePart,blocks,explanation,pairs,nested};
  if(typeof module==='object'&&module.exports)module.exports=codec; else root.SIcodec=codec;
})(globalThis);
