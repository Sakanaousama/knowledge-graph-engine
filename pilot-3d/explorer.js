import {graphFor,pageOf,src} from './explorer-data.js';
import {createScene} from './scene.js';
import {tint} from './orbits.js';
import {Branches} from './branches.js';
import {appendLookups} from './lookups.js';

const $=id=>document.getElementById(id);
const labels={region:'地區',topic:'主題',dish:'菜式與體驗',item:'項目',cluster:'語意群組'};
const shortcuts={home:{},food:{topic:'美食'},sights:{topic:'觀賞'},tokyo:{region:'東京'}};
const query=$('query'),stage=$('space'),aside=$('details');
const scene=createScene(stage,chooseNode,clearSelection);
let scope,graph,shown,layout='rings',page=0,selected,relating=false;
let view='browse',branches;
function element(parent,tag,txt,cls){
  const el=document.createElement(tag);
  if(txt!==undefined)el.textContent=txt;
  if(cls)el.className=cls;
  parent.append(el);return el;
}
function button(parent,label,fn,cls){
  const b=element(parent,'button',label,cls);b.onclick=fn;return b;
}
function icon(parent,name){
  const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
  const use=document.createElementNS(svg.namespaceURI,'use');
  use.setAttribute('href','#'+name);svg.setAttribute('aria-hidden','true');
  svg.append(use);parent.append(svg);
}
function external(text,url){
  if(!url?.startsWith('https://'))return;
  const a=element(aside,'a',text+' ↗','ext');a.target='_blank';a.rel='noopener';a.href=url;
}

function go(params){
  const hash=new URLSearchParams(Object.entries(params).filter(([,v])=>v)).toString()||'home';
  if(location.hash==='#'+hash)readRoute();
  else location.hash=hash;
}
function readRoute(){
  const hash=location.hash.slice(1)||DEFAULT_VIEW;
  const p=Object.hasOwn(shortcuts,hash)?shortcuts[hash]:Object.fromEntries(new URLSearchParams(hash));
  const next={topic:p.topic||'',region:p.region||'',dish:p.dish||''};
  const target=shown?.nodes.find(n=>next[n.kind]===n.label&&scope[n.kind]!==n.label);
  const previous=scope;
  scope=next;
  query.value='';
  const commit=arrival=>{render(arrival);window.scrollTo(0,0)};
  if(previous&&Object.keys(next).some(k=>next[k]!==previous[k]))scene.navigate(target,commit);
  else commit();
}
for(const a of document.querySelectorAll('#nav a,.brand')){
  a.onclick=()=>{if(location.hash===a.hash)readRoute()};
}
function clearSelection(){
  if(!selected)return;
  selected=null;scene.select(null);panel(false);
}
function chooseNode(n){
  if(branches||!relating){openNode(n);return}
  if(n===selected){clearSelection();return}
  if(!shown.nodes.includes(n)){
    for(let i=0;i<shown.pages;i++){
      if(pageOf(graph,stage.clientWidth,i).nodes.includes(n)){page=i;draw();break}
    }
  }
  selected=n;scene.select(n);
  const edges=graph.links.filter(e=>e.source===n||e.target===n);
  head('直接相連 · '+edges.length+' 個節點',n.label);
  button(aside,n.kind==='item'?'查看項目詳情 →':'深入探索 · '+n.rows.length+' 項 →',()=>openNode(n),'back');
  element(aside,'p','揀另一粒球追蹤關係，撳圖中空白位置取消。');
  for(const e of edges){
    const other=e.source===n?e.target:e.source;
    const b=button(aside,other.label,()=>chooseNode(other),'entry');
    element(b,'span',e.weight,'count');icon(b,'arrow');
  }
}
$('relate').onclick=()=>{
  relating=!relating;
  $('relate').setAttribute('aria-pressed',relating);
  clearSelection();
  $('help').lastChild.textContent=relating?'揀球睇直接連線 · 撳空白位置取消':'拖背景旋轉 · 拖球移位 · 滾輪或雙指縮放';
};
function openNode(n){
  if(branches){
    const hidden=!shown.nodes.includes(n);
    if(hidden)branches.reveal(n,stage.clientWidth);
    if(n.kind!=='item'){
      branches.toggle(n);
      refreshBranch();
      if(matchMedia('(max-width:940px)').matches&&stage.getBoundingClientRect().top<0)
        stage.scrollIntoView({block:'center'});
      return;
    }
    if(hidden){selected=null;draw(false,false,true)}
  }
  if(n.kind==='item'){
    if(!branches&&graph.outer.includes(n)&&!shown.outer.includes(n)){
      for(let i=0;i<shown.pages;i++){
        if(pageOf(graph,stage.clientWidth,i).outer.includes(n)){page=i;draw();break}
      }
    }
    selected=n;scene.select(n);itemPanel(n);
    if(matchMedia('(max-width:940px)').matches){
      aside.focus({preventScroll:true});aside.scrollIntoView({block:'start'});
    }
    return;
  }
  if(scope[n.kind]===n.label){
    scene.select(n);selected=n;listPanel(n.label,n.rows);return;
  }
  const next={...scope,[n.kind]:n.label};
  if(next.topic!=='美食')next.dish='';
  go(next);
}
function head(meta,title){
  aside.replaceChildren();aside.scrollTop=0;
  const m=element(aside,'div',undefined,'meta');
  icon(m,'pin');element(m,'span',meta);element(aside,'h2',title);
}
function back(){
  button(aside,'← 返回圖譜',()=>{
    const previous=selected;selected=null;scene.select(null);panel();
    if(previous?.button?.isConnected)previous.button.focus({preventScroll:true});
    if(matchMedia('(max-width:940px)').matches)stage.scrollIntoView({block:'center'});
  },'back');
}
function entry(n){
  const b=button(aside,'',()=>openNode(n),branches?'entry branch':'entry');
  const dot=element(b,'i','','dot');dot.style.setProperty('--color',tint(n));
  const text=element(b,'span');
  element(text,'b',n.label);
  if(n.kind==='item'){
    element(text,'small',[n.rows[0].region,...(n.rows[0].facets?.map(f=>f.label)||n.rows[0].topics)].join(' · '));
  }else element(b,'span',n.rows.length,'count');
  if(n.children?.length)element(b,'span','＋','action').setAttribute('aria-hidden','true');
  else icon(b,'arrow');
}
function tags(groups){
  const line=element(aside,'div','','line');
  for(const n of groups)button(line,n.label+' '+n.rows.length,()=>openNode(n),'tag');
}
function listPanel(title,rows){
  head('共用項目 · '+rows.length+' 項',title);back();
  for(const x of rows)entry(graph.places.find(n=>n.rows[0]===x));
}
function itemPanel(n){
  const x=n.rows[0];
  head(x.region+'　/　'+x.topics.join('、'),x.name);
  if(branches||graph.rows.length>1)back();
  else button(aside,'← 返回'+(scope.topic||'全部群組'),()=>go({topic:scope.topic}),'back');
  const parts=[...new Set([x.dish,x.extra].filter(Boolean))];
  if(parts.length)element(aside,'p',parts.join('、'));
  const line=element(aside,'div','','line');
  for(const t of x.topics)button(line,t,()=>go({region:x.region,topic:t}),'tag');
  for(const f of x.facets||[])button(line,f.label,()=>go({region:x.region,topic:'美食',dish:f.label}),'tag');
  if(x.address){
    element(aside,'h3','地址');element(aside,'p',x.address);
    if(!x.name.includes('候選')&&!x.address.includes('待確認'))
      external('地圖','https://www.google.com/maps/search/?api=1&query='+encodeURIComponent(x.name+' '+x.address));
  }
  external('餐廳資料',x.link);
  if(x.warning)element(aside,'p',x.warning,'warning');
  appendLookups(aside,x,x.refs.map(id=>src[id].summary));
  if(branches?.semantic&&branches.current?.children.includes(n)){
    const why=element(aside,'div','','why');
    element(why,'b','同群項目 · 共用概念');
    for(const e of branches.current.internal){
      if(e.a!==n&&e.b!==n)continue;
      const other=e.a===n?e.b:e.a;
      const line=element(why,'div');
      button(line,other.label,()=>openNode(other));
      element(line,'span',e.evidence.map(t=>t.label).join('、'));
    }
  }
  for(const id of x.refs){
    element(aside,'h3','來源摘要 · '+id);
    element(aside,'p',src[id].summary);
  }
  for(const c of x.connections||[])element(aside,'p',c.reason);
}
function refreshBranch(){
  selected=null;
  draw(false,false,true);
  panel();
}
function branchPath(){
  const bar=$('branchPath');bar.replaceChildren();
  if(!branches||!graph.rows.length)return;
  if(!branches.path.length){
    const r=branches.result;
    element(bar,'span',r?r.groups.length+' 個群組 · '+r.singles.length+' 個獨立項目':'揀一粒有 ＋ 嘅球展開');
    return;
  }
  element(bar,'span',branches.path.map(n=>n.label).join(' › '));
  button(bar,'收合一層',()=>{branches.collapse();refreshBranch()});
  if(branches.path.length>1)button(bar,'全部收合',()=>{branches.collapse(true);refreshBranch()});
}
function branchPanel(){
  const {current,roots,result}=branches;
  if(current){
    head((result?'語意群組':'逐層展開')+' · '+current.rows.length+' 項',current.label);
    if(result){
      const why=element(aside,'div','','why');
      element(why,'b','分群依據');
      element(why,'p',current.terms.map(t=>t.label+' '+t.items.size+' 項').join(' · '));
      const details=element(why,'details');
      element(details,'summary','查看 '+current.internal.length+' 對關係');
      for(const e of current.internal){
        const row=element(details,'p');
        element(row,'b',e.evidence.map(t=>t.label).join('、'));
        element(row,'div',e.a.label+' ↔ '+e.b.label);
      }
    }
    for(const n of current.children)entry(n);
    if(result){
      const links=result.bridges.filter(e=>e.source===current||e.target===current);
      if(links.length)element(aside,'h3','跨群關係');
      for(const e of links){
        const other=e.source===current?e.target:e.source;
        const names=new Set(e.evidence.flatMap(p=>p.evidence.map(t=>t.label)));
        const b=button(aside,'',()=>openNode(other),'entry');
        const text=element(b,'span');
        element(text,'b',other.label);
        element(text,'small',[...names].join('、')+' · '+e.weight+' 對');
        icon(b,'arrow');
      }
    }
  }else if(result){
    head('語意分群 · '+result.groups.length+' 組','從共用概念探索');
    element(aside,'p',result.groups.length
      ?'按共用菜式同主題推算，較少見嘅概念權重較高。撳紫色球睇分群依據，虛線連住有共同概念嘅群組。'
      :'目前範圍未有足夠嘅共同概念。可以查看獨立項目，或者放寬篩選。');
    for(const n of result.groups)entry(n);
    if(result.singles.length)element(aside,'h3','獨立項目');
    for(const n of result.singles)entry(n);
  }else{
    head('逐層展開','揀個主題開始');
    element(aside,'p','撳 ＋ 展開分支，撳 − 收合。上層球體會留喺原位，方便轉去另一個主題。');
    for(const n of roots)entry(n);
  }
}
function panel(autoSelect=true){
  const {topic,region,dish}=scope;
  if(!graph.rows.length){
    head('搜尋','未有結果');
    button(aside,'清除篩選',()=>go({topic}),'back');return;
  }
  if(branches)return branchPanel();
  if(graph.related&&region){
    head('主題交集',region+'嘅共同點');
    element(aside,'p','揀一組主題，睇吓邊啲項目同時屬於兩邊。');
    for(const e of graph.links){
      const title=e.source.label+' × '+e.target.label;
      const b=button(aside,title,()=>listPanel(title,e.rows),'entry');
      element(b,'span',e.rows.length,'count');icon(b,'arrow');
    }
    if(graph.links.length)return;
  }
  if(graph.related){
    head('探索群組','由興趣出發');
    element(aside,'p','球體越大，項目越多。揀一個主題或地區，逐層探索。');
    for(const n of graph.topics)entry(n);
    element(aside,'h3','所有地區');tags(graph.regions);return;
  }
  if(autoSelect&&graph.rows.length===1){
    selected=graph.places[0];scene.select(selected);itemPanel(selected);return;
  }
  if(!region&&!dish&&topic&&!query.value){
    const food=topic==='美食';
    head('探索'+topic,'從地區開始');
    element(aside,'p',food?'揀內圈地區睇餐廳，或揀外圈菜式比較各區。連線越粗，共用項目越多。':'揀內圈地區收窄範圍，或直接揀外圈項目睇詳情。');
    for(const n of graph.regions)entry(n);
    if(food){element(aside,'h3','所有菜式');tags(graph.dishes)}
    return;
  }
  head('篩選結果',graph.rows.length+' 個項目');
  if(!region&&graph.regions.length){element(aside,'h3','地區');tags(graph.regions)}
  if(!dish&&topic==='美食'){element(aside,'h3','菜式與體驗');tags(graph.dishes)}
  element(aside,'h3','項目詳情');
  for(const n of graph.places)entry(n);
}
function draw(animate=false,fromRoute=false,incremental=false){
  // A resize or layout click during departure must use the latest URL.
  if(!fromRoute&&stage.classList.contains('departing'))return render();
  if(branches&&selected)branches.reveal(selected,stage.clientWidth);
  shown=branches?branches.frame(stage.clientWidth):pageOf(graph,stage.clientWidth,page);
  page=shown.page;
  if(incremental)scene.expand(shown,branches.current);
  else scene.show(shown,layout,animate);
  if(selected)scene.select(selected);
  branchPath();
  for(const b of document.querySelectorAll('[data-layout]'))b.setAttribute('aria-pressed',b.dataset.layout===layout);
  $('pages').replaceChildren();
  if(shown.pages>1){
    const turn=offset=>{
      if(branches){
        branches.pages[branches.path.length]=page+offset;
        return refreshBranch();
      }
      page+=offset;selected=null;draw();panel();
    };
    button($('pages'),'上一組',()=>turn(-1)).disabled=!page;
    element($('pages'),'span',(page+1)+' / '+shown.pages);
    button($('pages'),'下一組',()=>turn(1)).disabled=page+1===shown.pages;
  }
  $('legend').replaceChildren();
  for(const kind of new Set(shown.nodes.map(n=>n.kind))){
    const n=shown.nodes.find(x=>x.kind===kind);
    const line=element($('legend'),'span');
    if(kind!=='topic'){
      const dot=element(line,'i');dot.style.setProperty('--color',tint(n));
    }
    const label=kind==='item'&&scope.topic==='觀賞'?'景點與活動':labels[kind];
    const visible=shown.nodes.filter(x=>x.kind===kind).length;
    const total=(branches?branches.levels.flat():graph.nodes).filter(x=>x.kind===kind).length;
    element(line,'span',label+' '+(visible===total?total:visible+' / '+total));
  }
}
function render(arrival=false){
  const {topic,region,dish}=scope;
  graph=graphFor({...scope,query:query.value});selected=null;page=0;
  branches=view==='browse'?null:new Branches(graph,scope,view==='clusters');
  $('relate').style.display=branches?'none':'';
  for(const b of document.querySelectorAll('[data-view]'))b.setAttribute('aria-pressed',b.dataset.view===view);
  document.querySelector('h1').textContent=[region,topic,dish].filter(Boolean).join(' · ')||
    (query.value?'搜尋結果':'日本旅行圖譜');
  $('stats').textContent=graph.rows.length+' 個項目　·　'+new Set(graph.rows.flatMap(x=>x.refs)).size+' 份來源';
  const current=topic==='觀賞'?'sights':topic==='美食'?'food':region==='東京'?'tokyo':'home';
  for(const a of document.querySelectorAll('#nav a')){
    if(a.hash==='#'+current)a.setAttribute('aria-current','page');else a.removeAttribute('aria-current');
  }
  const crumbs=$('crumbs');crumbs.replaceChildren();
  if(region||dish||query.value){
    button(crumbs,'全部群組',()=>go({}));
    if(topic)button(crumbs,'› '+topic,()=>go({topic}));
    if(region)button(crumbs,'› '+region,()=>go({region}));
    if(dish)button(crumbs,'› '+dish,()=>go({topic,dish}));
    if(region||dish)button(crumbs,'清除篩選',()=>go({topic}));
    if(query.value)button(crumbs,'清除搜尋',()=>{query.value='';render()});
  }
  draw(arrival,true);panel();
}

$('restore').onclick=()=>draw();
for(const b of document.querySelectorAll('[data-view]'))b.onclick=()=>{
  if(view===b.dataset.view)return;
  if(relating)$('relate').click();
  view=b.dataset.view;
  render();
};
for(const b of document.querySelectorAll('[data-layout]'))b.onclick=()=>{
  if(layout!==b.dataset.layout){layout=b.dataset.layout;draw(true)}
};
query.oninput=()=>render();
window.addEventListener('hashchange',readRoute);
readRoute();
let size=[stage.clientWidth,stage.clientHeight].join();
new ResizeObserver(()=>{
  // Hidden tabs and full-page capture can temporarily report a zero viewport.
  // Retain the current view until the stage has a usable projection again.
  if(!stage.clientWidth||!stage.clientHeight)return;
  const next=[stage.clientWidth,stage.clientHeight].join();
  if(size!==next){size=next;draw()}
}).observe(stage);
