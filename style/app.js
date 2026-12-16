/* Statistical Inference · a self-contained solutions reader. No telemetry, remote calls, or remote fonts. */
(()=>{
 'use strict';
 const $=id=>document.getElementById(id),qa=(q,root=document)=>Array.from(root.querySelectorAll(q));
 const {items,chapters,lemmas,book}=JSON.parse($('book-data').textContent);
 const {pairs,explanation}=SIcodec;
 const byID=new Map(items.map((x,i)=>[x.id,i])),byLemma=new Map(lemmas.map(x=>[x.id,x]));
 // The public edition never automatically reads or overwrites an offline edition's records.
 const key='si.solutions.v1:'+location.pathname.replace(/index\.html$/i,''),defaultRec=()=>({s:0,n:''});
 const esc=v=>String(v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
 const mark=(name,extra='')=>'<svg aria-hidden="true" class="i '+extra+'"><use href="#i-'+name+'"/></svg>';
 const math=(s,d=false)=>katex.renderToString(s,{displayMode:d,throwOnError:true,strict:'error',trust:false});
 const rich=s=>s.split('$').map((v,i)=>i%2?math(v):esc(v)).join('');
 const plain=v=>v.replace(/\$/g,'').replaceAll('\\times','×');
 const fold=v=>String(v).normalize('NFKC').toLowerCase().replace(/\s+/g,' ').trim(),short=v=>fold(v).replace(/\s+/g,'');
 const mobile=()=>window.matchMedia?window.matchMedia('(max-width: 880px)').matches:window.innerWidth<=880;
 function show(el,visible){el.hidden=!visible}
 const status=v=>{$('status').textContent=v};
 function notice(v){$('notice').textContent=v;show($('notice'),!!v)}
 function safe(raw){
   const out=Object.create(null);
   if(!raw||typeof raw!=='object'||Array.isArray(raw))return out;
   for(const [id,v] of Object.entries(raw)){
     if(!byID.has(id)||!v||typeof v!=='object'||Array.isArray(v))continue;
     if(!('s' in v)&&!('n' in v))continue;
     if('s' in v&&![0,1,2].includes(v.s))continue;
     if('n' in v&&typeof v.n!=='string')continue;
     if(v.s||v.n)out[id]={s:v.s||0,n:v.n||''};
   }
   return out;
 }
 let rec=Object.create(null),size=17,idx=0,scope='all',visible=[],activeFilter=false,canStore=true,corrupt=false,pending=null,dialog=null,priorFocus=null,matchPart='',matchChild=0,childFilter=new Map();
 let reading=null,shown=new Set(),overlayFocus=null,measureFrame=0;
 const item=()=>items[idx],current=()=>rec[item().id]||defaultRec();
 function readInitial(){
  try{
    const raw=localStorage.getItem(key);
    if(raw){
      let v;try{v=JSON.parse(raw)}catch{corrupt=true;throw Error('invalid')}
      if(!v||v.book!==book||!v.rec||typeof v.rec!=='object'||Array.isArray(v.rec)){corrupt=true;throw Error('invalid')}
      rec=safe(v.rec);
      if(byID.has(v.position))idx=byID.get(v.position);
      if(Number.isInteger(v.size))size=Math.min(24,Math.max(15,v.size));
      if(v.scope==='chapter')scope='chapter';
    }
  }catch{canStore=false}
 }
 function snapshot(){return {schema:'si.practice.v3',book,position:item().id,size,scope,rec}}
 function save(silent=false){
   try{
    if(corrupt)throw Error('corrupt');
    localStorage.setItem(key,JSON.stringify(snapshot()));
    if(!canStore)notice('');canStore=true;
    if(!silent)status('已保存到本机');
   }catch{
    canStore=false;status('请导出备份');notice(corrupt?'原进度文件无法识别，已停止写入。离开前请导出本次记录。':'浏览器未允许本地保存，关闭前请在「学习记录」导出备份。');
   }
 }
 function zoom(d){
   size=Math.min(24,Math.max(15,size+d));
   document.documentElement.style.setProperty('--size',size+'px');
   for(const id of ['minus','smaller'])$(id).disabled=size<=15;
   for(const id of ['plus','bigger'])$(id).disabled=size>=24;
   $('font-size').textContent=size+' px';if(d)save(true);measure();
 }
 function format(line){
   const rest=line.slice(1).trim();
   if(line[0]==='=')return '<div class="formula" tabindex="0" aria-label="独立公式，可横向滚动">'+math(rest,true)+'</div>';
   if(line[0]===':')return '<h4 class="step">'+rich(rest)+'</h4>';
   if(line[0]==='?'){const [a,b]=explanation(line);return '<details class="what"><summary>'+rich(a)+'</summary><p>'+rich(b)+'</p></details>'}
   return '<p>'+rich(line)+'</p>';
 }
 const lines=ls=>ls.map(format).join('');
 function measure(){
   if(!window.requestAnimationFrame||measureFrame)return;
   measureFrame=requestAnimationFrame(()=>{
     measureFrame=0;
     for(const el of qa('.prose p .katex,.prose h4 .katex,.prose summary .katex')){
      if(el.clientWidth>0&&el.scrollWidth>el.clientWidth+3){el.tabIndex=0;el.title='长公式，可左右滑动或用左右键滚动'}
      else{el.removeAttribute('tabindex');el.removeAttribute('title')}
     }
   });
 }
 function parseSelection(t){
   const v=short(t).replace(/^习题|^题号/,'').replace(/^第/,'').replace(/章第?/g,'.').replace(/题/g,'');
   const m=/^(\d{1,2})[.．。\-:](\d{1,3})(?:[.(]?([a-z])\)?(?:\.?([1-9]))?)?$/.exec(v);
   if(!m)return null;
   const id=Number(m[1])+'.'+Number(m[2]);return {id,letter:m[3]||'',child:Number(m[4]||0)};
 }
 // A source category can belong to two study topics. Keep the author category visible.
 const taxonomy=[['实变函数',/实变|凸性|反函数|积分/],['测度论',/测度|条件期望/],['近似与渐近',/近似|渐近|极限|收敛/],['线性代数',/线性代数|矩阵|投影/],['概率与分布',/概率|分布|随机|条件期望/],['统计推断',/统计|估计|检验|似然|置信|模拟/]];
 const studyTags=a=>{const own=a.category||'',found=taxonomy.filter(([,rx])=>rx.test(own)).map(v=>v[0]);return found.length?found:[own||'其他结论']};
 const tagIndex=new Map(lemmas.map(a=>[a.id,studyTags(a)]));
 function searchTarget(term){
   const exact=parseSelection(term);
   if(exact||scope!=='chapter')return exact;
   const m=/^(?:第)?(\d{1,3})(?:题)?(?:\(?([a-z])\)?)?$/.exec(short(term));
   return m?{id:item().c+'.'+Number(m[1]),letter:m[2]||''}:null;
 }
 const titleCache=items.map(x=>rich(x.title));
 const hay=items.map(x=>short([x.id,x.title,x.topic,chapters[x.c-1][1],x.hint,...x.s,...x.lemmaIDs.flatMap(k=>{const a=byLemma.get(k);return [a.title,a.category||'',...tagIndex.get(a.id),...a.body,a.applications?.[x.id]||'']})].join(' ')));
 function matches(x,i,term,exact,f){
   const r=rec[x.id]||defaultRec();
   if(scope==='chapter'&&x.c!==item().c)return false;
   if(f==='3'?!r.n.trim():f==='5'?!x.lemmaIDs.length:f!==''&&r.s!==Number(f))return false;
   if(exact)return x.id===exact.id&&(!exact.letter||x.parts.includes(exact.letter))&&(!exact.child||x.nestedCounts?.[exact.letter]>=exact.child);
   return !term||term.split(' ').every(token=>hay[i].includes(token)||short(r.n).includes(token));
 }
 function stats(){
   let done=0,review=0,notes=0;const seen=Array(13).fill(0);
   for(const [id,r] of Object.entries(rec)){
    if(r.s===2){done++;seen[items[byID.get(id)].c]++}else if(r.s===1)review++;
    if(r.n.trim())notes++;
   }
   return {done,review,notes,seen};
 }
 function renderChapters(){
   const st=stats(),c=item().c;
   $('chapters').innerHTML=chapters.map(([j,title,count])=>'<button data-chapter="'+j+'" '+(j===c?'aria-current="page"':'')+' title="第 '+j+' 章 · 已掌握 '+st.seen[j]+' / '+count+'"><b>'+String(j).padStart(2,'0')+'</b><span>'+esc(title)+'</span>'+(st.seen[j]===count?'<i title="本章已掌握"></i>':'')+'</button>').join('');
   $('chapter').value=String(c);
   $('progress').textContent=st.done+' / '+items.length;
   $('bar').style.width=100*st.done/items.length+'%';
   $('review-count').textContent=st.review;$('note-count').textContent=st.notes;
   $('chapter-count').textContent='已掌握 '+st.seen[c]+' / '+chapters[c-1][2];
   const sec=chapters[c-1][3];
   $('section').innerHTML='<option value="">按主题跳转</option>'+sec.map(([n,name],j)=>'<option value="'+n+'">'+n+'–'+((sec[j+1]?.[0]||chapters[c-1][2]+1)-1)+'　'+esc(name)+'</option>').join('');
   $('section').value='';
 }
 function adj(direction){
   if(!activeFilter)return idx+direction>=0&&idx+direction<items.length?idx+direction:-1;
   if(!visible.length)return -1;
   return direction>0?(visible.find(i=>i>idx)??-1):([...visible].reverse().find(i=>i<idx)??-1);
 }
 function updateArrows(){
   const x=item(),n=visible.indexOf(idx);
   $('position').textContent=activeFilter?(n<0?'—':n+1)+' / '+visible.length:x.n+' / '+chapters[x.c-1][2];
   $('position').title=activeFilter?'在筛选结果中的位置':'本章题目序号';
   for(const [direction,id,id2,label] of [[-1,'prev','back','上一题'],[1,'next','forward','下一题']]){
    const i=adj(direction),v=items[i],target=v?label+' '+v.id+' '+plain(v.title):activeFilter?'已到匹配结果边界':direction>0?'已到全书末题':'已到全书首题';
    $(id).disabled=$(id2).disabled=!v;$(id).title=$(id2).title=target;
    $(id2).innerHTML=(direction<0?mark('left'):'')+'<b>'+label+(v?' '+v.id:'')+'</b>'+(v?'<span>'+esc(plain(v.title))+'</span>':'')+(direction>0?mark('right'):'');
   }
 }
 function renderNav(scroll=false){
   const c=item().c,term=fold($('search').value),exact=searchTarget(term),f=$('filter').value;
   matchPart=exact?.letter||'';matchChild=exact?.child||0;activeFilter=!!term||!!f;visible=[];
   let html='',last='';
   for(let i=0;i<items.length;i++){
    const x=items[i];
    if(!activeFilter?x.c!==c:!matches(x,i,term,exact,f))continue;
    visible.push(i);
    const group=activeFilter&&scope==='all'?'第 '+x.c+' 章 · '+chapters[x.c-1][1]:x.topic;
    if(last!==group)html+='<h3>'+esc(group)+'</h3>';last=group;
    const r=rec[x.id]||defaultRec(),s=r.s,note=!!r.n.trim(),badge=(s===1?'☆':s===2?'✓':'')+(note?' •':'');
    const a=x.id+' '+plain(x.title)+(s===1?'，待复习':s===2?'，已掌握':'')+(note?'，有笔记':'');
    html+='<button data-index="'+i+'" data-id="'+x.id+'" data-s="'+s+'" aria-label="'+esc(a)+'" '+(idx===i?'aria-current="true"':'')+'><span class="nav-number">'+x.id+'</span><span class="nav-name">'+titleCache[i]+'</span>'+(badge?'<span aria-hidden="true" class="entry-status">'+badge+'</span>':'')+'</button>';
   }
   $('nav').innerHTML=html||'<p class="empty">没有符合条件的题目。<br>可切换到全书或清空筛选。</p>';
   $('side-title').textContent=activeFilter?(scope==='all'?'全书查找':'本章查找'):'本章习题';
   $('result-count').textContent=(scope==='all'?'全书':'本章')+'找到 '+visible.length+' 题';
   $('search').placeholder=scope==='all'?'全书搜题号、关键词或笔记':'本章搜题号、关键词或笔记';
   show($('topics'),!activeFilter);show($('found'),activeFilter);
   $('all').setAttribute('aria-pressed',String(scope==='all'));$('local').setAttribute('aria-pressed',String(scope==='chapter'));
   $('random').disabled=!visible.length;updateArrows();
   if(scroll)locateCurrent();else $('nav').scrollTop=0;
 }
 function locateCurrent(){
   $('nav').querySelector('[aria-current]')?.scrollIntoView?.({block:'nearest'});
   $('chapters').querySelector('[aria-current]')?.scrollIntoView?.({block:'nearest'});
 }
 function clearFilter(){$('search').value='';$('filter').value=''}
 function chooseResult(i){
   const letter=matchPart,child=matchChild;
   if(searchTarget($('search').value)&&!$('filter').value)clearFilter();
   go(i,true,letter,true,child);
 }
 function chapterGo(c,n=1){
   const at=byID.get(+c+'.'+(+n));if(at===undefined)return;
   clearFilter();go(at);
 }
 function drawer(open,focus=true){
   if(open&&!mobile()){locateCurrent();if(focus)$('search').focus();return}
   document.body.classList.toggle('open',open);show($('mask'),open);
   $('drawer').setAttribute('aria-expanded',String(open));
   for(const id of ['reader','header','rail'])$(id).inert=open;
   if(open){overlayFocus=$('drawer');$('side').setAttribute('role','dialog');$('side').setAttribute('aria-modal','true');locateCurrent();if(focus)$('search').focus();else $('close').focus()}
   else{$('side').removeAttribute('role');$('side').removeAttribute('aria-modal');if(focus&&overlayFocus?.isConnected)overlayFocus.focus();overlayFocus=null}
 }
 function flags(){
   const r=current();
   $('review').setAttribute('aria-pressed',r.s===1?'true':'false');
   $('done').setAttribute('aria-pressed',r.s===2?'true':'false');
   $('note-title').textContent=r.n.trim()?'我的笔记 · 已记录':'我的笔记';
 }
 function updateRecord(s,n){
   const id=item().id,r=current(),wasNote=!!r.n.trim();
   if(s!==undefined)r.s=r.s===s?0:s;if(n!==undefined)r.n=n;
   if(!r.n&&!r.s)delete rec[id];else rec[id]=r;
   save();flags();
   if(s!==undefined||wasNote!==!!r.n.trim()||activeFilter){renderChapters();renderNav(true)}
 }
 function crossLinks(x){
   const refs=new Map();
   for(const raw of [...x.s,x.hint]){
     const line=raw.split('$').filter((_,i)=>!(i%2)).join(' ');
     for(const m of line.matchAll(/(?:^|[^.\d])(\d{1,2}\.\d{1,2})\(([a-z])\)/g)){
       const [id,k]=[m[1],m[2]],t=items[byID.get(id)];
       if(t&&id!==x.id&&t.parts.includes(k))refs.set(id+'.'+k,id+'('+k+')');
     }
     if(x.n>1&&/(?:上一题|前一题|上题)/.test(line))refs.set(items[idx-1].id,items[idx-1].id);
   }
   return refs.size?'<div class="jump-list refs"><span>关联习题</span>'+[...refs].map(([id,text])=>'<button data-ref="'+id+'">'+text+'</button>').join('')+'</div>':'';
 }
 function promptHTML(t){
   const label=t.letter;
   const toggle='<button class="toggle-answer" data-open="'+label+'" aria-label="展开第 '+label+' 问解析" aria-expanded="false" aria-controls="answer-'+label+'"><b class="letter">('+label+')</b><span>看解析</span>'+mark('down','chevron')+'</button>';
   if(!t.nested)return toggle;
   return toggle+'<div class="sub-prompt" role="group" aria-label="单独查看子问">'+t.nested.children.map(a=>{
    const key=t.letter+a.number;
    return '<button class="sub-choice" data-child-open="'+key+'" data-marker="'+a.marker+'" aria-controls="subanswer-'+key+'" aria-label="单看 ('+t.letter+') '+a.marker+' 的解析" aria-expanded="false">单看'+a.marker+'</button>';
   }).join('')+'</div>';
 }
 function answerHTML(t,part,nested=null){
   const body=!nested?lines(t):lines(nested.common)+nested.children.map(a=>'<section class="sub-answer" data-child-answer="'+part+a.number+'" id="subanswer-'+part+a.number+'" aria-label="第 '+part+' 问 '+a.marker+' 的解析">'+lines(a.s)+'</section>').join('');
   const link=part&&reading.common.length?'<button class="shared-link" data-shared>回看共同推导 ↑</button>':'';
   return '<div class="prose answer" data-answer="'+part+'" id="answer-'+(part||'whole')+'" hidden><h3>'+(part?'（'+part+'）解析':'逐步解析')+'</h3>'+link+body+'</div>';
 }
 function buildAnswers(){
   const {common,tabs,tail}=reading;
   const multi=tabs.length>0;
   $('answers').classList.toggle('single',!multi);
   if(!multi)$('answers').innerHTML=answerHTML(common,'');
   else $('answers').innerHTML=(common.length?'<div class="common prose" id="shared" hidden><h3>共同推导</h3>'+lines(common)+'</div>':'')+
    tabs.map(t=>'<section class="part" data-part="'+t.letter+'" aria-label="第 '+t.letter+' 问"><div class="prompt">'+promptHTML(t)+'</div>'+answerHTML(t.s,t.letter,t.nested)+'</section>').join('');
   $('post').innerHTML=lines(tail);
   shown=new Set();childFilter.clear();syncAnswers();
 }
 function syncAnswers(){
   const total=reading.tabs.length||1,all=shown.size===total&&!childFilter.size;
   for(const el of qa('[data-answer]',$('answers')))show(el,shown.has(el.dataset.answer));
   for(const b of qa('[data-open]',$('answers'))){
    const letter=b.dataset.open,open=shown.has(letter)&&!childFilter.has(letter);
    b.querySelector('span').textContent=open?'收起解析':item().nestedCounts?.[letter]?'本问全解':'展开解析';
    b.setAttribute('aria-expanded',String(open));b.setAttribute('aria-label',(open?'收起':'展开')+'第 '+b.dataset.open+' 问解析');
   }
   for(const b of qa('[data-child-open]',$('answers'))){
    const key=b.dataset.childOpen,letter=key[0],selected=childFilter.get(letter),partial=selected===key;
    const visible=shown.has(letter)&&(!selected||partial),answer=$('subanswer-'+key);
    show(answer,visible);
    b.setAttribute('aria-expanded',String(visible));
    b.textContent=(partial?'收起':'单看')+b.dataset.marker;
    b.setAttribute('aria-label',(partial?'收起':'单看')+' ('+letter+') '+b.dataset.marker+' 的解析');
   }
   if($('shared'))show($('shared'),shown.size>0);
   show($('post'),shown.size>0&&!!$('post').innerHTML);
   $('show').querySelector('span').textContent=all?(total>1?'收起全部':'收起解析'):(total>1?'全部解析':'展开解析');
   $('show').setAttribute('aria-expanded',String(all));
   const has=shown.size>0;$('hide-all').hidden=!has;
   measure();
 }
 function showAll(open){childFilter.clear();shown=open?new Set(reading.tabs.length?reading.tabs.map(t=>t.letter):['']):new Set();syncAnswers()}
 function hint(open){
   show($('why'),open);$('help').setAttribute('aria-expanded',String(open));
   $('help').querySelector('span').textContent=open?'收起思路':'解题思路';measure();
 }
 function go(i,remember=true,letter='',focus=true,child=0){
   if(!Number.isInteger(i)||i<0||i>=items.length)return;
   idx=i;const x=item(),id=x.id,c=x.c;reading=pairs(x);
   drawer(false,false);
   $('number').textContent=id;$('title').innerHTML=titleCache[i];
   $('count').textContent=x.parts.length?'共 '+x.parts.length+' 问':'';
   $('here').textContent='第 '+c+' 章　'+chapters[c-1][1];$('topic').textContent=x.topic;
   $('why').innerHTML='<h3>'+mark('bulb')+'解题思路</h3>'+lines([x.hint]);hint(true);
   $('source').innerHTML='<span>'+('教材习题 '+x.id)+'</span><button id="hide-all" hidden>收起解析 ↑</button>';
   $('hide-all').onclick=()=>{showAll(false);$('show').focus();$('show').scrollIntoView?.({block:'center'})};
   $('edit-notes').innerHTML=crossLinks(x);
   show($('edit-notes'),!!$('edit-notes').innerHTML);
   $('see-lemmas').querySelector('span').textContent='引理 '+x.lemmaIDs.length;
   show($('see-lemmas'),!!x.lemmaIDs.length);
   $('related').innerHTML='';show($('related'),false);$('see-lemmas').setAttribute('aria-expanded','false');
   buildAnswers();
   $('notes').open=false;$('note').value=current().n;status(canStore?'':'请导出备份');
   document.title=id+' '+plain(x.title)+' · 统计推断';
   flags();renderChapters();renderNav(true);
   if(remember){save(true);const target='#'+id+(letter?'.'+letter:'')+(child?'.'+child:'');if(location.hash!==target){try{history.pushState(null,'',target)}catch{location.hash=target}}}
   if(!canStore)notice(corrupt?'原记录无法识别，为避免覆盖已暂停写入。请在「学习记录」导出本次进度。':'浏览器未允许本地保存，请在关闭前导出进度。');
   if(focus)$('title').focus({preventScroll:true});window.scrollTo(0,0);
   if(letter&&x.parts.includes(letter)){
    const b=(child?$('answers').querySelector('[data-child-open="'+letter+child+'"]'):null)||$('answers').querySelector('[data-open="'+letter+'"]');
    shown.add(letter);
    if(child&&b?.dataset.childOpen)childFilter.set(letter,b.dataset.childOpen);
    syncAnswers();
    b?.focus({preventScroll:true});b?.closest('.part')?.scrollIntoView?.({block:'start'});
   }
   measure();
 }
 function showDialog(el,toFocus){
   if(dialog)closeDialog(false);
   if(document.body.classList.contains('open'))drawer(false,false);
   priorFocus=document.activeElement;dialog=el;
   if(typeof el.showModal==='function')el.showModal();else el.setAttribute('open','');
   document.body.classList.add('modal');$('layout').inert=true;$('header').inert=true;
   el.querySelector('.dialog-body').scrollTop=0;
   (toFocus||el.querySelector('[data-close]')).focus({preventScroll:true});
 }
 function closeDialog(restore=true){
   if(!dialog)return;const d=dialog;dialog=null;
   if(typeof d.close==='function')d.close();else d.removeAttribute('open');
   document.body.classList.remove('modal');$('layout').inert=false;$('header').inert=false;
   if(restore&&priorFocus?.isConnected)priorFocus.focus({preventScroll:true});priorFocus=null;
   if(d.id==='records'){pending=null;show($('import-preview'),false)}
 }
 function lemmaRow(a,local=false){
   const id=item().id,app=a.applications?.[id];
   const refs=a.appliesTo.filter(k=>!local||k!==id),application=app?'<div class="apply"><p><b>用在 '+id+'</b>'+rich(app)+'</p></div>':'';
   const links=refs.length?'<div class="jump-list"><span>'+(local?'也见':'关联题目')+'</span>'+refs.map(k=>'<button data-jump="'+k+'" data-link-lemma="'+esc(a.id)+'" title="'+esc(plain(items[byID.get(k)].title))+'">'+k+'</button>').join('')+'</div>':'';
   return '<details class="lemma" data-lemma="'+esc(a.id)+'"><summary>'+(a.category?'<span class="tag">'+esc(a.category)+'</span>':'')+rich(a.title)+'</summary><div>'+lines(a.body)+application+links+'</div></details>';
 }
 function related(open,expandedID=''){
   const ids=item().lemmaIDs;
   if(open&&!$('related').innerHTML)$('related').innerHTML=ids.map(k=>lemmaRow(byLemma.get(k),true)).join('');
   show($('related'),open);$('see-lemmas').setAttribute('aria-expanded',String(open));
   if(open){
    const arr=qa('details.lemma',$('related')),el=expandedID?arr.find(e=>e.dataset.lemma===expandedID):arr.length===1?arr[0]:null;
    if(el)el.open=true;
   }
   measure();
 }
 function renderIndex(){
   const term=fold($('lemma-search').value),exact=parseSelection(term),cat=$('category').value;
   const found=lemmas.filter(a=>(!cat||tagIndex.get(a.id).includes(cat))&&(exact?a.appliesTo.includes(exact.id):
    (!term||term.split(' ').every(t=>short([a.title,a.category||'',...tagIndex.get(a.id),...a.body,...a.appliesTo,...Object.values(a.applications||{})].join(' ')).includes(t)))));
   $('reference-head').textContent='引理索引 · '+found.length;
   $('lemma-list').innerHTML=found.length?found.map(a=>'<details class="lemma" data-lemma="'+esc(a.id)+'"><summary>'+(a.category?'<span class="tag">'+esc(a.category)+'</span>':'')+rich(a.title)+'</summary></details>').join(''):'<p class="empty">没有匹配的结论，试试其他关键词或分类。</p>';
   for(const el of qa('details.lemma',$('lemma-list'))){
    const fill=()=>{if(el.children.length<2){const tmp=document.createElement('div');tmp.innerHTML=lemmaRow(byLemma.get(el.dataset.lemma));el.append(tmp.firstElementChild.lastElementChild);measure()}};
    el.firstElementChild.addEventListener('click',fill,{once:true});
    el.addEventListener('toggle',()=>{if(el.open)fill()});
   }
   $('lemma-list').scrollTop=0;
 }
 function recordSummary(){
   const {done,review,notes}=stats();
   $('record-summary').innerHTML=[[2,'已掌握',done],[1,'待复习',review],[3,'有笔记',notes],[0,'未标记',items.length-review-done]].map(([s,t,n])=>'<button data-stat="'+s+'"><b>'+n+'</b>'+t+'</button>').join('');
 }
 function openRecords(){
   recordSummary();$('transfer').textContent=canStore?'':'本地保存不可用，请在关闭前导出。';show($('import-preview'),false);pending=null;showDialog($('records'));
 }
 function stageImport(raw){
   pending=null;show($('import-preview'),false);
   if(!raw||typeof raw!=='object'||Array.isArray(raw)||(raw.book&&raw.book!==book))throw Error('invalid');
   const valid=safe(raw.rec||raw),ids=Object.keys(valid);
   if(!ids.length)throw Error('invalid');
   let conflicts=0;
   for(const id of ids)if(rec[id]&&((rec[id].n&&valid[id].n&&rec[id].n!==valid[id].n)||(rec[id].s&&valid[id].s&&rec[id].s!==valid[id].s)))conflicts++;
   pending=valid;$('transfer').textContent='';
   $('import-text').textContent='识别到 '+ids.length+' 条有效记录。'+(conflicts?'其中 '+conflicts+' 条有冲突。':'')+'已有标记优先；不同的笔记将追加在原笔记后面。';
   show($('import-preview'),true);$('merge').focus();
 }
 function commitImport(){
   if(!pending)return;
   const entries=Object.entries(pending);
   for(const [id,v] of entries){
    const old=rec[id]||defaultRec(),both=old.n&&v.n&&old.n!==v.n;
    const merged=both&&!old.n.endsWith('\n\n〔导入笔记〕\n'+v.n)?old.n+'\n\n〔导入笔记〕\n'+v.n:old.n||v.n;
    rec[id]={s:old.s||v.s,n:merged};
   }
   pending=null;show($('import-preview'),false);notice('');
   $('note').value=current().n;save();flags();renderChapters();renderNav(true);recordSummary();
   $('transfer').textContent='已合并 '+entries.length+' 条记录。'+(canStore?'原文件未改动。':'请在关闭前导出。');
 }
 function exportFile(){
   try{
    const href=URL.createObjectURL(new Blob([JSON.stringify(snapshot(),null,2)],{type:'application/json;charset=utf-8'}));
    const a=document.createElement('a');a.href=href;a.download='统计推断-学习记录-'+new Date().toISOString().slice(0,10)+'.json';(dialog||document.body).append(a);a.click();a.remove();
    setTimeout(()=>URL.revokeObjectURL(href),4000);
    $('transfer').textContent='已生成备份文件，请确认浏览器已完成下载。';
   }catch{$('transfer').textContent='当前浏览器无法导出文件。请允许本地下载后重试。'}
 }
 function focusFilter(f){
   closeDialog(false);clearFilter();scope='all';$('filter').value=f;renderNav();
   if(mobile())drawer(true,false);else $('filter').focus();
 }
 function hashTarget(){
   let s=location.hash.slice(1);try{s=decodeURIComponent(s)}catch{return null}
   const v=parseSelection(s);return v&&byID.has(v.id)?v:null;
 }
 $('chapter').innerHTML=chapters.map(([c,t,n])=>'<option value="'+c+'">第 '+c+' 章　'+esc(t)+'（'+n+' 题）</option>').join('');
 $('category').innerHTML='<option value="">全部分类</option>'+[...new Set([...tagIndex.values()].flat())].map(t=>'<option value="'+esc(t)+'">'+esc(t)+'（'+lemmas.filter(a=>tagIndex.get(a.id).includes(t)).length+'）</option>').join('');
 $('open-lemmas').disabled=!lemmas.length;
 $('chapters').onclick=e=>{const b=e.target.closest('button[data-chapter]');if(b)chapterGo(+b.dataset.chapter)};
 $('chapter').onchange=()=>{
   const wasOpen=document.body.classList.contains('open');
   chapterGo(+$('chapter').value);
   if(wasOpen&&mobile()){drawer(true,false);$('section').focus()}
 };
 $('section').onchange=()=>{if($('section').value)chapterGo(item().c,+$('section').value)};
 $('nav').onclick=e=>{const b=e.target.closest('button[data-index]');if(b)chooseResult(+b.dataset.index)};
 $('search').oninput=$('filter').onchange=()=>renderNav();
 $('search').onkeydown=e=>{
   if(e.isComposing)return;
   if(e.key==='Enter'&&visible.length){e.preventDefault();chooseResult(visible[0])}
   if(e.key==='ArrowDown'){e.preventDefault();$('nav').querySelector('button')?.focus()}
 };
 $('all').onclick=$('local').onclick=e=>{scope=e.currentTarget.id==='all'?'all':'chapter';renderNav();save(true)};
 $('clear').onclick=()=>{clearFilter();renderNav(true);$('search').focus()};
 $('locate').onclick=()=>{clearFilter();renderNav(true);$('nav').querySelector('[aria-current]')?.focus()};
 $('here').onclick=()=>{clearFilter();renderNav(true);drawer(true,false);$('nav').querySelector('[aria-current]')?.focus()};
 $('random').onclick=()=>{const a=visible.length>1?visible.filter(i=>i!==idx):visible;if(a.length)chooseResult(a[Math.floor(Math.random()*a.length)])};
 $('drawer').onclick=()=>drawer(true,false);$('close').onclick=$('mask').onclick=()=>drawer(false);
 $('review').onclick=()=>updateRecord(1);$('done').onclick=()=>updateRecord(2);
 $('book-review').onclick=()=>focusFilter('1');$('book-note').onclick=()=>focusFilter('3');
 $('note').oninput=()=>updateRecord(undefined,$('note').value);
 $('minus').onclick=$('smaller').onclick=()=>zoom(-1);$('plus').onclick=$('bigger').onclick=()=>zoom(1);
 $('prev').onclick=$('back').onclick=()=>go(adj(-1));$('next').onclick=$('forward').onclick=()=>go(adj(1));
 $('to-top').onclick=()=>{$('title').focus({preventScroll:true});window.scrollTo(0,0)};
 $('help').onclick=()=>hint($('why').hidden);
 $('show').onclick=()=>showAll(!!childFilter.size||shown.size!==(reading.tabs.length||1));
 $('see-lemmas').onclick=()=>related($('related').hidden);
 $('open-lemmas').onclick=()=>{$('lemma-search').value='';$('category').value='';renderIndex();showDialog($('reference'),$('lemma-search'))};
 $('lemma-search').oninput=$('category').onchange=renderIndex;
 $('open-record').onclick=$('instructions').onclick=openRecords;
 $('import').onclick=()=>$('file').click();
 $('file').onchange=async e=>{
   const f=e.target.files?.[0];if(!f)return;
   try{
    if(f.size>32*1024*1024)throw Error('too large');
    const value=JSON.parse((await f.text()).replace(/^\ufeff/,''));
    if(dialog===$('records'))stageImport(value);
   }catch{
    pending=null;show($('import-preview'),false);
    $('transfer').textContent='未识别到有效的进度文件，原记录未改动。';
   }finally{e.target.value=''}
 };
 $('merge').onclick=commitImport;$('abort').onclick=()=>{show($('import-preview'),false);pending=null;$('transfer').textContent='已取消，原记录未改动。'};
 $('export').onclick=exportFile;
 for(const d of qa('dialog')){d.oncancel=e=>{e.preventDefault();closeDialog()};d.onclick=e=>{if(e.target===d){const r=d.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)closeDialog()}}}
 document.addEventListener('click',e=>{
   const b=e.target.closest?.('button');if(!b)return;
   if(b.hasAttribute('data-close'))closeDialog();
   if(b.hasAttribute('data-shared'))$('shared')?.scrollIntoView?.({block:'start'});
   if(b.dataset.stat)focusFilter(b.dataset.stat);
   if(b.dataset.childOpen){
    const key=b.dataset.childOpen,k=key[0];
    if(childFilter.get(k)===key){childFilter.delete(k);shown.delete(k)}
    else {childFilter.set(k,key);shown.add(k)}
    syncAnswers();
    if(shown.has(k))$('subanswer-'+key).scrollIntoView?.({block:'start'});
    else b.scrollIntoView?.({block:'nearest'});
   }
   if(b.dataset.open){
    const k=b.dataset.open,y=b.getBoundingClientRect().top;
    if(shown.has(k)&&!childFilter.has(k))shown.delete(k);else shown.add(k);childFilter.delete(k);syncAnswers();
    const diff=b.getBoundingClientRect().top-y;
    if(diff&&window.scrollBy)window.scrollBy(0,diff);
   }
   if(b.dataset.ref){
    const r=parseSelection(b.dataset.ref);
    if(r&&byID.has(r.id)){clearFilter();go(byID.get(r.id),true,r.letter)}
   }
   if(b.dataset.jump&&byID.has(b.dataset.jump)){
    closeDialog(false);clearFilter();go(byID.get(b.dataset.jump));related(true,b.dataset.linkLemma);
   }
 });
 document.addEventListener('toggle',measure,true);
 window.addEventListener('keydown',e=>{
   if(e.isComposing||e.altKey||e.metaKey||e.ctrlKey)return;
   const open=document.body.classList.contains('open');
   if(e.key==='Escape'){
     if(dialog){e.preventDefault();closeDialog();return}
     if(e.target===$('search')&&$('search').value){e.preventDefault();$('search').value='';renderNav();return}
     if(open)drawer(false);return;
   }
   if(e.key==='Tab'&&(open||dialog)){
     const zone=dialog||$('side'),focusable=qa('button:not([disabled]),input,select,summary,[tabindex="0"]',zone).filter(v=>!v.closest('[hidden]')&&v.getClientRects().length);
     if(!focusable.length)return;
     if(e.shiftKey&&document.activeElement===focusable[0]){e.preventDefault();focusable.at(-1).focus()}
     else if(!e.shiftKey&&document.activeElement===focusable.at(-1)){e.preventDefault();focusable[0].focus()}
     return;
   }
   if(dialog||/^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)||e.target.isContentEditable||e.target.closest?.('.formula,.katex'))return;
   if(e.key==='/'){e.preventDefault();drawer(true);$('search').focus();$('search').select();return}
   if(open)return;
   if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();go(adj(e.key==='ArrowRight'?1:-1));return}
   if((e.code==='Space'||e.key===' ')&&!e.target.closest?.('button,summary,a')){e.preventDefault();$('show').click()}
 });
 window.addEventListener('resize',()=>{if(!mobile()&&document.body.classList.contains('open'))drawer(false,false);measure()});
 window.addEventListener('hashchange',()=>{const x=hashTarget();if(x){clearFilter();go(byID.get(x.id),false,x.letter,true,x.child);save(true)}});
 let beforePrint=null;
 window.addEventListener('beforeprint',()=>{
   beforePrint={shown:new Set(shown),childFilter:new Map(childFilter),hint:!$('why').hidden,related:!$('related').hidden,opened:qa('details[open]',$('paper'))};
   showAll(true);hint(true);if(item().lemmaIDs.length)related(true);
   for(const el of qa('details',$('paper')))el.open=true;
 });
 window.addEventListener('afterprint',()=>{
   if(!beforePrint)return;shown=beforePrint.shown;childFilter=beforePrint.childFilter;syncAnswers();hint(beforePrint.hint);related(beforePrint.related);
   for(const el of qa('details',$('paper')))el.open=beforePrint.opened.includes(el);
   beforePrint=null;
 });
 // A downloaded standalone file does not necessarily have the companion PDF next to it.
 if(/^https?:$/.test(location.protocol))for(const a of qa('[data-pdf]'))show(a,true);
 readInitial();zoom(0);
 const at=hashTarget();go(at?byID.get(at.id):idx,false,at?.letter||'',false,at?.child||0);
 if(at)save(true);
 if(!location.hash){try{history.replaceState(null,'','#'+item().id)}catch{}}
 if(document.fonts?.ready)document.fonts.ready.then(measure);
})();
