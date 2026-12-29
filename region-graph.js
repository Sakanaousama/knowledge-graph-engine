// Sets are based on item identity. The same post can describe unrelated items.
const themeInk={
 '美食':['#087864','#50ceae','#00473e','M3 11h18a9 9 0 0 1-18 0ZM8 21h8M7 8l13-6M9 8l13-2'],
 '文化':['#b95329','#ffb679','#8c301c','M2 9 12 3l10 6H2Zm3 3v6m5-6v6m4-6v6m5-6v6M3 21h18'],
 '觀賞':['#375cb5','#93caff','#1c3777','M2 19 9 8l7 11H2Zm13-2 3-5 4 7h-6M18 5a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0'],
 '購物':['#865396','#e1acec','#58296d','M5 8h14l2 13H3L5 8Zm3 2V6a4 4 0 0 1 8 0v4'],
 '體驗':['#96611b','#f7c25c','#693c0e','M12 2l3 7 7 3-7 3-3 7-3-7-7-3 7-3 3-7Z'],
 '住宿':['#247483','#7cd2e5','#104254','M2 5v16m0-8h20v8m-20-4h20M6 9h2v4H6zM12 13V8h7l3 2v3'],
 '交通':['#70644c','#d7c59c','#473f32','M5 16V5q0-3 7-3t7 3v11q0 2-2 2H7q-2 0-2-2Zm0-6h14M8 14h1m6 0h1m-7 4-4 4m10-4 4 4']
};

function sharedRows(a,b){return a.rows.filter(x=>b.rows.includes(x))}

// Place connected themes at a controlled penetration depth. Unconnected
// themes repel. Rotate the whole arrangement for narrow displays.
function packThemes(hubs,width,height){
 const portrait=width<height;
 const aspect=portrait?height/width:width/height;
 const todo=hubs.slice(),placed=[];
 function bounds(nodes){
   const lo=k=>Math.min(...nodes.map(n=>n[k]-n.r)),hi=k=>Math.max(...nodes.map(n=>n[k]+n.r));
   return {x:lo('x'),y:lo('y'),w:hi('x')-lo('x'),h:hi('y')-lo('y')};
 }
 const strength=n=>placed.reduce((s,p)=>s+sharedRows(n,p).length,0);
 while(todo.length){
   todo.sort((a,b)=>strength(b)-strength(a)||b.rows.length-a.rows.length);
   const n=todo.shift();
   n.r=47+32*Math.sqrt(n.rows.length);
   if(!placed.length){n.x=n.y=0;placed.push(n);continue}
   const constraints=placed.map(p=>{
     const k=sharedRows(n,p).length;
     // Leave the centre of three pairwise intersections open so that they
     // don't suggest a third membership that isn't in the data.
     const depth=Math.min(n.r,p.r)*(.15+.055*Math.min(k,3));
     return {p,k,target:p.r+n.r+(k?-depth:17)};
   });
   let best=Infinity;
   for(const {p,k,target} of constraints){
     if(!k&&strength(n))continue;
     for(let i=0;i<360;i+=2){
       const angle=i*Math.PI/180;
       const x=p.x+Math.cos(angle)*target,y=p.y+Math.sin(angle)*target;
       const b=bounds([...placed,{x,y,r:n.r}]);
       let cost=Math.max(b.w/aspect,b.h)+b.w*.08+Math.abs(y)*.03;
       for(const c of constraints){
         const delta=Math.hypot(x-c.p.x,y-c.p.y)-c.target;
         cost+=c.k?Math.abs(delta)*15:Math.max(0,-delta)*50;
       }
       if(cost<best){best=cost;n.x=x;n.y=y}
     }
   }
   placed.push(n);
 }
 const b=bounds(placed);
 const scale=Math.min((width-28)/(portrait?b.h:b.w),(height-32)/(portrait?b.w:b.h),210/placed[0].r);
 for(const n of hubs){
   const dx=n.x-b.x-b.w/2,dy=n.y-b.y-b.h/2;
   n.x=width/2+(portrait?dy:dx)*scale;
   n.y=height/2+(portrait?dx:dy)*scale;
   n.r*=scale;
 }
}

function regionGraph(rows,focus){
 const map=el('map'),hubs=[...new Set(rows.flatMap(x=>x.topics))].map(name=>({
   name,rows:rows.filter(x=>x.topics.includes(name)),ink:themeInk[name]
 })).sort((a,b)=>b.rows.length-a.rows.length);
 const diversity=p=>new Set(p.rows.map(x=>x.topic)).size;
 const pairs=hubs.flatMap((a,i)=>hubs.slice(i+1).map(b=>({a,b,rows:sharedRows(a,b)})))
   .filter(p=>p.rows.length).sort((a,b)=>b.rows.length-a.rows.length||diversity(b)-diversity(a));
 const count=rows.filter(x=>x.topics.length>1).length;
 el('title').textContent=region;
 el('stats').textContent=rows.length+' 個項目　·　'+new Set(rows.flatMap(x=>x.refs)).size+' 份來源　·　'+count+' 個跨主題項目';
 map.className='atlas';
 map.innerHTML='<section class="sky"><div class="orbits" role="group" aria-label="主題交集圖"></div><p></p></section><aside aria-live="polite"></aside>';
 const plot=map.querySelector('.orbits'),panel=map.querySelector('aside');
 map.querySelector('.sky p').textContent=pairs.length?'撳圓球探索主題，撳交界數字睇共用項目。':'撳圓球探索主題。呢區暫時未有跨主題項目。';
 const related=p=>p.a.name+' × '+p.b.name;
 let current;
 function select(group,move=false){
   current=group;
   const isPair=!!group.a;
   for(const h of hubs)h.btn.setAttribute('aria-pressed',String(h===group||h===group.a||h===group.b));
   for(const p of pairs)p.btn.setAttribute('aria-pressed',String(p===group));
   panel.innerHTML='<small>'+(isPair?'主題交集':'主題項目')+'　/　'+group.rows.length+' 項</small><h2>'+
     esc(isPair?related(group):group.name)+'</h2>';
   if(isPair){
     panel.style.setProperty('--start',group.a.ink[0]);panel.style.setProperty('--end',group.b.ink[0]);
   }else{
     panel.style.setProperty('--start',group.ink[0]);panel.style.setProperty('--end',group.ink[1]);
   }
   if(!isPair&&group.name==='美食')button(panel,'打開菜式圖譜 →',()=>go(region,'美食')).className='openFood';
   const wrap=document.createElement('section');panel.append(wrap);
   for(const x of group.rows){
     const entry=document.createElement('details');wrap.append(entry);
     const c=x.connections.find(c=>isPair?[group.a.name,group.b.name].includes(c.topic):c.topic===group.name)||x.connections[0];
     const reason=c?c.reason:x.dish||x.extra||'查看來源';
     entry.innerHTML='<summary><b>'+esc(x.name)+'</b><small>'+esc(reason)+'</small></summary>';
     entry.ontoggle=()=>{
       if(!entry.open||entry.children.length>1)return;
       if(c)entry.insertAdjacentHTML('beforeend','<blockquote>「'+esc(c.quote)+'」<br><small>摘要 #'+esc(c.ref)+' · 主題屬語意推斷</small></blockquote>');
       entry.insertAdjacentHTML('beforeend',card(x));
       if(x.facets)button(entry,'睇區內美食圖譜 →',()=>go(region,'美食')).className='openFood';
     };
   }
   if(pairs.length){
     const more=document.createElement('section');panel.append(more);
     more.innerHTML='<h3>區內交集</h3>';
     for(const p of pairs){
       const link=button(more,related(p)+'　'+p.rows.length,()=>select(p));
       link.className='pairChoice';link.setAttribute('aria-pressed',String(p===current));
       link.style.setProperty('--a',p.a.ink[0]);link.style.setProperty('--b',p.b.ink[0]);
     }
   }
   panel.scrollTop=0;
   if(move&&innerWidth<=780)panel.scrollIntoView({block:'start'});
 }
 for(const h of hubs){
   const btn=h.btn=button(plot,'',()=>h.name==='美食'?go(region,h.name):select(h,true));
   btn.className='orb';btn.dataset.topic=h.name;
   btn.style.cssText='--mid:'+h.ink[0]+';--light:'+h.ink[1]+';--deep:'+h.ink[2];
   btn.append(document.createTextNode(h.name));
   btn.insertAdjacentHTML('beforeend','<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linejoin="round" stroke-linecap="round" stroke-width="1.6"><path d="'+h.ink[3]+'"/></svg><span>'+h.rows.length+' 項</span>');
 }
 for(const p of pairs){
   const b=p.btn=button(plot,String(p.rows.length),()=>select(p,true));
   b.className='lens';b.title=related(p)+' · '+p.rows.length+' 個共用項目';
   b.setAttribute('aria-label',b.title);
   b.style.cssText='--a:'+p.a.ink[0]+';--b:'+p.b.ink[0];
 }
 function layout(){
   packThemes(hubs,plot.clientWidth,plot.clientHeight);
   for(const h of hubs){
     Object.assign(h.btn.style,{left:h.x+'px',top:h.y+'px',width:2*h.r+'px',height:2*h.r+'px',
       fontSize:Math.min(32,Math.max(13,h.r*.235))+'px'});
     h.btn.classList.toggle('tiny',h.r<55);
   }
   for(const {a,b,btn} of pairs){
     const d=Math.hypot(b.x-a.x,b.y-a.y);
     const t=(d+a.r-b.r)/(2*d);
     btn.style.left=a.x+(b.x-a.x)*t+'px';btn.style.top=a.y+(b.y-a.y)*t+'px';
   }
 }
 layout();
 const observer=new ResizeObserver(layout);observer.observe(plot);
 map.disconnectLayout=()=>observer.disconnect();
 select(hubs.find(h=>h.name===focus)||pairs[0]||hubs[0]);
}
