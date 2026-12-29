import {graphFor,pageOf,src} from './explorer-data.js';
import {createScene} from './scene.js';
import {tint} from './orbits.js';

const $=id=>document.getElementById(id);
const labels={region:'地區',topic:'主題',dish:'菜式與體驗',item:'項目'};
const shortcuts={home:{},food:{topic:'美食'},sights:{topic:'觀賞'},tokyo:{region:'東京'}};
const query=$('query'),stage=$('space'),aside=$('details');
const scene=createScene(stage,chooseNode,clearSelection);
let scope,graph,shown,layout='rings',page=0,selected,relating=false;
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
  if(!relating){openNode(n);return}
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
  if(n.kind==='item'){
    if(graph.outer.includes(n)&&!shown.outer.includes(n)){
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
  const b=button(aside,'',()=>openNode(n),'entry');
  const dot=element(b,'i','','dot');dot.style.setProperty('--color',tint(n));
  const text=element(b,'span');
  element(text,'b',n.label);
  if(n.kind==='item'){
    element(text,'small',[n.rows[0].region,...(n.rows[0].facets?.map(f=>f.label)||n.rows[0].topics)].join(' · '));
  }else element(b,'span',n.rows.length,'count');
  icon(b,'arrow');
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
  if(graph.rows.length>1)back();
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
  for(const id of x.refs){
    element(aside,'h3','來源摘要 · '+id);
    element(aside,'p',src[id].summary);
  }
  for(const c of x.connections||[])element(aside,'p',c.reason);
}
function panel(autoSelect=true){
  const {topic,region,dish}=scope;
  if(!graph.rows.length){
    head('搜尋','未有結果');
    button(aside,'清除篩選',()=>go({topic}),'back');return;
  }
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
function draw(animate=false,fromRoute=false){
  // A resize or layout click during departure must use the latest URL.
  if(!fromRoute&&stage.classList.contains('departing'))return render();
  shown=pageOf(graph,stage.clientWidth,page);
  page=shown.page;
  scene.show(shown,layout,animate);
  if(selected)scene.select(selected);
  for(const b of document.querySelectorAll('[data-layout]'))b.setAttribute('aria-pressed',b.dataset.layout===layout);
  $('pages').replaceChildren();
  if(shown.pages>1){
    const turn=offset=>{page+=offset;selected=null;draw();panel()};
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
    const total=graph.nodes.filter(x=>x.kind===kind).length;
    element(line,'span',label+' '+(visible===total?total:visible+' / '+total));
  }
}
function render(arrival=false){
  const {topic,region,dish}=scope;
  graph=graphFor({...scope,query:query.value});selected=null;page=0;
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
for(const b of document.querySelectorAll('[data-layout]'))b.onclick=()=>{
  if(layout!==b.dataset.layout){layout=b.dataset.layout;draw(true)}
};
query.oninput=()=>render();
window.addEventListener('hashchange',readRoute);
readRoute();
let size=[stage.clientWidth,stage.clientHeight].join();
new ResizeObserver(()=>{
  const next=[stage.clientWidth,stage.clientHeight].join();
  if(size!==next){size=next;draw()}
}).observe(stage);
