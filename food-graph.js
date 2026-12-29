// A local projection of the selected items. Never join restaurants by post ID.
function foodGraph(subset,dish=''){
 const map=el('map'),path=el('path');
 const visible=subset.filter(x=>!dish||x.facets.some(f=>f.label===dish));
 const tags=x=>x.facets.map(f=>f.label);
 const unique=a=>[...new Set(a)];
 const groups=(kind,values,match)=>unique(values).map(name=>({
   kind,name,rows:visible.filter(x=>match(x,name))
 })).sort((a,b)=>b.rows.length-a.rows.length);
 const regions=groups('region',visible.map(x=>x.region),(x,n)=>x.region===n);
 const dishes=groups('dish',visible.flatMap(tags),(x,n)=>tags(x).includes(n));
 const byItem=!!(region||dish);
 const left=region?dishes.filter(d=>!dish||d.name===dish):regions;
 const right=byItem?visible.map(x=>({kind:'item',name:x.name,rows:[x]})):dishes;
 const matches=(a,b)=>a.rows.filter(x=>b.rows.includes(x));
 const center=b=>left.reduce((s,a,i)=>s+i*matches(a,b).length,0)/b.rows.length;
 right.sort((a,b)=>center(a)-center(b));
 function drill(r,t){
   region=r;
   if(!r&&!t)el('query').value='';
   const q=el('query').value.trim().toLowerCase();
   foodGraph(items.filter(x=>x.topics.includes('美食')&&(!r||x.region===r)&&
     [x.name,x.region,x.dish,x.extra,x.address,...x.refs,...x.facets.map(f=>f.label)].join(' ').toLowerCase().includes(q)),t);
   scrollTo(0,0);
 }
 path.replaceChildren();
 button(path,'全部群組',()=>go());
 button(path,'› 美食',()=>drill('',''));
 if(region)button(path,'› '+region,()=>go(region));
 if(dish)button(path,'› '+dish,()=>drill('',dish));
 if(region||dish)button(path,'清除篩選',()=>drill('',''));
 el('title').textContent=[region,'美食',dish].filter(Boolean).join(' · ');
 el('stats').textContent=visible.length+' 個項目 · '+unique(visible.flatMap(x=>x.refs)).length+
   ' 份來源　'+(byItem?'連線表示項目所屬嘅地區或菜式。':'線越粗，地區同菜式之間共用嘅項目越多。');
 map.className='food';
 map.innerHTML='<section class="plot"><svg aria-hidden="true"></svg></section><aside aria-live="polite"></aside>';
 const plot=map.querySelector('.plot'),panel=map.querySelector('aside'),svg=plot.querySelector('svg');
 const links=[];
 function show(x){
   panel.innerHTML=card(x);
   const article=panel.querySelector('article');
   for(const f of x.facets){
     const b=button(article,f.label+' ↗',()=>drill(region,f.label));
     b.title=f.evidence.map(pair=>pair.join(' · ')).join('\n');
   }
   const detail=document.createElement('details');
   detail.innerHTML='<summary>分類依據</summary>'+x.facets.map(f=>'<p><b>'+esc(f.label)+'</b><br>'+
     f.evidence.map(([kind,text])=>esc(kind+' · '+text)).join('<br>')+'</p>').join('');
   article.append(detail);
   if(x.dish===undefined){
     const s=src[x.refs[0]];
     const p=document.createElement('p');p.textContent=s.summary;
     article.querySelector('h3').after(p);
     const address=s.note.split('\n').find(l=>/^- (?:\*\*)?(?:實際地址|地址／範圍|地址)(?:\*\*)?[：:]/.test(l));
     if(address){const a=document.createElement('small');a.textContent=address.replace(/\*\*|^- /g,'');p.after(a)}
   }
   panel.scrollTop=0;
 }
 let selected=null;
 function highlight(n){
   const active=new Set([n]);
   for(const {a,b,line} of links){
     const on=n===a||n===b;
     if(on){active.add(a);active.add(b)}
     line.style.opacity=!n?'.58':on?'1':'.08';
     line.style.stroke=on?'#b96b23':'#749d94';
   }
   for(const v of [...left,...right]){
     v.btn.classList.toggle('muted',!!n&&!active.has(v));
     v.btn.setAttribute('aria-pressed',String(v===selected));
   }
 }
 function choose(n){
   if(n.kind==='region')return drill(n.name,dish);
   if(n.kind==='dish'&&!dish)return drill(region,n.name);
   if(n.kind==='dish')return drill(region,'');
   selected=n;highlight(n);show(n.rows[0]);
   if(innerWidth<=780)panel.scrollIntoView({block:'start'});
 }
 const height=Math.max(420,48+Math.max(left.length,right.length)*(byItem?58:42));
 plot.style.height=height+'px';
 for(const [col,nodes] of [left,right].entries()){
   const label=document.createElement('label');
   label.textContent=({region:'地區',dish:'菜式與體驗',item:'餐廳與項目'})[nodes[0].kind];
   const start=col?(byItem?51:60):3,width=col?(byItem?46:37):34;
   Object.assign(label.style,{left:start+'%',width:width+'%'});plot.append(label);
   nodes.forEach((n,i)=>{
     n.y=36+(height-44)*(i+.5)/nodes.length;
     const b=n.btn=button(plot,n.name+(n.kind==='item'?'':' · '+n.rows.length),()=>choose(n));
     b.dataset.kind=n.kind;
     Object.assign(b.style,{left:start+'%',width:width+'%',top:n.y+'px',transform:'translateY(-50%)',
       height:n.kind==='item'?'48px':byItem?'40px':'34px'});
     b.onmouseenter=b.onfocus=()=>highlight(n);
     b.onmouseleave=b.onblur=()=>highlight(selected);
   });
 }
 svg.setAttribute('viewBox','0 0 1000 '+height);
 svg.setAttribute('preserveAspectRatio','none');
 for(const a of left)for(const b of right){
   const shared=matches(a,b);if(!shared.length)continue;
   const line=document.createElementNS('http://www.w3.org/2000/svg','path');
   const end=byItem?510:600,mid=(370+end)/2;
   line.setAttribute('d','M369 '+a.y+' C'+mid+' '+a.y+' '+mid+' '+b.y+' '+(end+1)+' '+b.y);
   line.setAttribute('fill','none');line.setAttribute('vector-effect','non-scaling-stroke');
   line.setAttribute('stroke-width',1+Math.sqrt(shared.length)*1.35);
   svg.append(line);links.push({a,b,line});
 }
 highlight(null);
 if(byItem){
   panel.innerHTML='<small>項目詳情</small><h3>揀一個餐廳或項目</h3><p>撳圖中嘅名稱，睇菜式、地址同原帖。</p>';
   if(right.length===1){selected=right[0];highlight(selected);show(selected.rows[0])}
 }else{
   panel.innerHTML='<small>探索美食</small><h3>由地區或菜式開始</h3><p>揀東京睇當地美食，或者揀拉麵比較唔同地區。每個項目可以屬於多個群組。</p>';
   for(const d of dishes.slice(0,5))button(panel,d.name+' · '+d.rows.length+' 項',()=>drill('',d.name));
 }
}
