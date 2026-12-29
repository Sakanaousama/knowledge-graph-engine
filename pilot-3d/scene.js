import * as THREE from 'three';
import {position,tint,branchRadius} from './orbits.js';
import {separate,captions} from './spacing.js';
import {GraphCamera,gestures} from './camera.js';

const svg=(type,attrs)=>{
  const el=document.createElementNS('http://www.w3.org/2000/svg',type);
  for(const [key,value] of Object.entries(attrs))el.setAttribute(key,value);
  return el;
};
const clampLength=(s,k)=>Array.from(s).length<=k?s:Array.from(s).slice(0,k-1).join('')+'…';
const vertexShader='varying vec3 v;void main(){v=normalMatrix*normal;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}';
const fragmentShader=[
  'uniform vec3 ink; varying vec3 v;',
  'void main(){',
  ' vec3 n=normalize(v);',
  ' float d=dot(n,normalize(vec3(-.52,.78,.36)));',
  ' float gloss=max(0.,dot(n,normalize(vec3(-.40,.56,.71))));',
  ' float rim=pow(1.-max(0.,n.z),2.);',
  ' vec3 c=ink*(.62+.52*d+.30*n.z)+vec3(.46,.62,.69)*(.25*rim+.29*pow(gloss,7.));',
  ' c+=vec3(.80,.95,1.)*(.54*pow(gloss,78.)+.09*pow(gloss,20.));',
  ' gl_FragColor=vec4(c,1.);',
  ' #include <colorspace_fragment>',
  '}'
].join('\n');

export function createScene(stage,onOpen,onClear){
  const canvas=stage.querySelector('canvas'),curves=stage.querySelector('svg'),buttons=stage.querySelector('#buttons');
  const gl=canvas.getContext('webgl2',{alpha:true,antialias:true});
  const renderer=gl&&new THREE.WebGLRenderer({canvas,context:gl,alpha:true,antialias:true});
  stage.classList.toggle('fallback',!renderer);
  document.getElementById('mode').textContent=renderer?'3D · WebGL':'2D · 相容模式';
  const view=new GraphCamera(),scene=new THREE.Scene(),unit=new THREE.SphereGeometry(1,48,32);
  const materials=new Map(),calm=matchMedia('(prefers-reduced-motion: reduce)');
  const spin=document.getElementById('spin'),zoomText=document.getElementById('zoom');
  const less=document.getElementById('less'),more=document.getElementById('more');
  let graph,w,h,held,selected,hovered,orbits,stars,pinned;
  let autoplay=false,spinChoice=null,transition=null,flight=null,frame=0,last=0;

  function material(n,dim){
    const key=tint(n)+(dim?'D':'');
    if(!materials.has(key)){
      const ink=new THREE.Color(tint(n));
      if(dim)ink.lerp(new THREE.Color('#fbfff8'),.68);
      materials.set(key,new THREE.ShaderMaterial({vertexShader,fragmentShader,uniforms:{ink:{value:ink}}}));
    }
    return materials.get(key);
  }
  function paint(continuous=false){
    for(const star of stars){
      const p=view.project(star.world);
      star.dot.setAttribute('cx',p.x);star.dot.setAttribute('cy',p.y);
    }
    for(const ring of orbits){
      const points=ring.points.map(world=>{
        const p=view.project(world);return p.x.toFixed(1)+' '+p.y.toFixed(1);
      });
      ring.path.setAttribute('d','M'+points.join('L')+'Z');
      ring.path.style.opacity=transition?'0':'.65';
    }
    for(const n of graph.nodes){
      const p=view.project(n.world);
      n.x=p.x;n.y=p.y;n.depth=p.depth;n.radius=n.size*p.scale;n.scale=p.scale;
    }
    if(flight){
      const {node,dx,dy,k}=flight;
      node.x+=dx*(1-k);node.y+=dy*(1-k);
    }
    separate(graph.nodes,w,h,held||pinned,view.camera.zoom<=1,continuous);
    for(const n of graph.nodes){
      const b=n.button;
      b.style.left=n.x+'px';b.style.top=n.y+'px';
      b.style.setProperty('--diam',2*n.radius+'px');
      b.style.zIndex=held===n?10000:Math.round(1000*n.scale);
      const off=n.x<0||n.x>w||n.y<0||n.y>h;
      b.classList.toggle('offstage',off);
      if(n.ball){
        view.unproject(n.ball.position,n.x,n.y,n.depth);
        n.ball.scale.setScalar(n.size);
      }
    }
    for(const edge of graph.links){
      const {source:a,target:b}=edge;
      const cx=(a.x+b.x)/2+(b.y-a.y)*.12,cy=(a.y+b.y)/2+(a.x-b.x)*.12;
      const arc='M'+a.x+' '+a.y+' Q'+cx+' '+cy+' '+b.x+' '+b.y;
      edge.path.setAttribute('d',arc);
      edge.flow.setAttribute('d',arc);
    }
    captions(graph.nodes,w,h,held||selected);
    renderer?.render(scene,view.camera);
  }
  function highlight(){
    const current=held||selected||hovered;
    const adjacent=new Set([current]);
    const item=current?.kind==='item'&&!graph.nodes.includes(current)?current.rows[0]:null;
    for(const e of graph.links){
      const hot=e.source===current||e.target===current||(item&&e.rows.includes(item));
      if(hot){adjacent.add(e.source);adjacent.add(e.target)}
      e.path.classList.toggle('hot',!!hot);
      e.path.classList.toggle('dim',!!current&&!hot);
    }
    for(const n of graph.nodes){
      const active=n===current||!!(item&&n.rows.includes(item));
      const dim=!!current&&!active&&!adjacent.has(n);
      n.button.classList.toggle('active',active);
      n.button.classList.toggle('dim',dim);
      n.button.classList.toggle('dragged',held===n);
      if(n.ball)n.ball.material=material(n,dim);
    }
    renderer?.render(scene,view.camera);
    schedule();
  }
  function controls(){
    const z=view.camera.zoom;
    zoomText.textContent=Math.round(z*100)+'%';
    less.disabled=z<=.5;more.disabled=z>=2.5;
    spin.setAttribute('aria-pressed',autoplay);
    spin.firstElementChild.textContent=autoplay?'Ⅱ':'▶';
    spin.title=autoplay?'暫停自動旋轉':'開始自動旋轉';
    spin.setAttribute('aria-label',spin.title);
  }
  function schedule(){
    if(!frame&&(flight||transition||(autoplay&&!selected&&!hovered&&!held))&&!document.hidden)
      frame=requestAnimationFrame(tick);
  }
  function navigate(node,commit){
    if(calm.matches||flight||!graph?.nodes.length||document.hidden){commit(false);return}
    const shared=()=>new Map(graph.nodes.map(n=>[n.id,{x:n.x,y:n.y,r:n.radius}]));
    if(!node||node.button.classList.contains('offstage')){commit({shared:shared()});return}
    input.reset();transition=null;selected=pinned=node;hovered=null;
    stage.classList.remove('arriving','changing');
    stage.classList.add('departing');
    stage.inert=true;
    flight={node,commit,start:performance.now(),approach:view.approach(node),shared,
      k:0,dx:node.offsetX,dy:node.offsetY};
    highlight();
  }
  function travel(t){
    const f=flight,u=Math.max(0,Math.min(1,(t-f.start)/350));
    const k=f.k=u*u*(3-2*u);
    f.approach(k);
    stage.style.setProperty('--leave',1-k);
    stage.style.opacity=1-.92*k**4;
    paint(true);
    if(u===1){
      const shared=f.shared();
      flight=null;
      f.commit({shared,focus:f.node.id});
    }else schedule();
  }
  function tick(t){
    frame=0;
    const dt=Math.min(50,Math.max(0,t-last));
    if(flight){travel(t);return}
    if(transition){
      const u=Math.min(1,Math.max(0,(t-transition.start)/transition.duration));
      const k=u*u*(3-2*u);
      if(transition.arriving)stage.style.setProperty('--enter',.08+.92*Math.min(1,u*2.3));
      for(const {n,from,to,r0,r1} of transition.frames){
        n.world.lerpVectors(from,to,k);n.size=r0+(r1-r0)*k;
      }
      if(u>=1){transition=null;stage.classList.remove('changing','arriving')}
      paint(!!transition);
    }else if(autoplay&&!selected&&!hovered&&!held&&!input.busy()&&t>=last+30){
      pinned=null;view.turn(dt*.018,0,graph.nodes);paint(true);
    }else{schedule();return}
    last=t;schedule();
  }
  function stopSpin(){
    autoplay=false;spinChoice=false;controls();
  }
  function rotate(dx,dy){
    stopSpin();pinned=null;view.turn(dx,dy,graph.nodes);paint(true);
  }
  function zoom(factor,x,y){
    stopSpin();pinned=null;view.scale(factor,x,y);controls();paint();
  }
  function home(){
    stopSpin();pinned=null;view.home();controls();paint();
  }
  spin.onclick=()=>{
    spinChoice=autoplay=!autoplay;
    if(autoplay){hovered=null;if(selected)onClear()}
    last=performance.now();controls();schedule();
  };
  less.onclick=()=>zoom(1/1.2);more.onclick=()=>zoom(1.2);zoomText.onclick=home;
  function finishMotion(){
    if(flight)flight.commit(false);
    if(transition){transition.start=-1000;schedule()}
  }
  calm.addEventListener('change',()=>{if(calm.matches){stopSpin();finishMotion()}});
  document.addEventListener('visibilitychange',()=>document.hidden?finishMotion():schedule());

  function makeButton(n){
    const b=n.button=document.createElement('button');
    b.className='node';b.node=n;b.dataset.id=n.id;
    b.style.setProperty('--color',tint(n));
    b.style.width=b.style.height='var(--diam)';
    b.title=n.label;
    if(n.children?.length)b.setAttribute('aria-expanded',n.expanded);
    b.setAttribute('aria-label',n.label+(n.kind==='item'?'':'，'+n.rows.length+' 項'));
    const text=n.text=document.createElement('span');
    n.metrics=null;
    text.className='caption';
    text.textContent=n.kind==='item'?clampLength(n.label,w<530?7:w<800?10:14):n.label;
    if(n.kind!=='item'){
      const count=document.createElement('em');count.textContent=n.rows.length;text.append(count);
    }
    b.append(text);
    b.onclick=()=>onOpen(n);
    b.onpointerenter=e=>{if(e.pointerType==='mouse'&&!held&&!input.busy()){hovered=n;highlight()}};
    b.onpointerleave=()=>{hovered=null;highlight()};
    b.onfocus=()=>{
      if(b.matches(':focus-visible')){
        if(b.classList.contains('offstage'))home();
        hovered=n;highlight();
      }
    };
    b.onblur=()=>{hovered=null;highlight()};
    b.onkeydown=e=>{
      const dir={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[e.key];
      if(!dir)return;
      e.preventDefault();
      const step=e.shiftKey?24:6;
      stopSpin();pinned=n;view.move(n,n.x+step*dir[0],n.y+step*dir[1]);paint();
    };
    buttons.append(b);
  }

  function addLinks(links){
    for(const e of links){
      e.path=svg('path',{class:'edge'+(e.bridge?' bridge':e.similar?' similar':''),'stroke-width':1.55*Math.sqrt(e.weight)});
      e.flow=svg('path',{class:'flow',pathLength:100});
      curves.append(e.path,e.flow);
    }
  }
  function attach(n){
    if(renderer){
      n.ball=new THREE.Mesh(unit,material(n,false));
      scene.add(n.ball);
    }
    makeButton(n);
    n.labelSlot=null;
    n.leader=svg('path',{class:'leader',stroke:'#86a298',fill:'none','stroke-dasharray':'2 2'});
    curves.append(n.leader);
  }

  // Keep the camera, meshes, user-moved positions and keyboard focus of the
  // existing subgraph. Only newly visible neighbours need a destination.
  function expand(g,parent){
    input.reset();
    if(transition)for(const f of transition.frames){f.n.world.copy(f.to);f.n.size=f.r1}
    transition=null;held=hovered=selected=pinned=null;
    stage.classList.remove('changing','arriving');
    for(const e of graph.links){e.path.remove();e.flow.remove()}
    const keep=new Set(graph.nodes.filter(n=>g.nodes.includes(n)));
    for(const n of graph.nodes){
      if(keep.has(n)){
        if(n.children?.length)n.button.setAttribute('aria-expanded',n.expanded);
      }else{
        if(n.ball)scene.remove(n.ball);
        n.button.remove();n.leader.remove();
      }
    }
    graph=g;addLinks(g.links);
    const anchor=keep.has(parent)?parent:null;
    const ox=anchor?.x??w/2,oy=anchor?.y??h/2;
    const occupied=[...keep].map(n=>({x:n.x,y:n.y,r:n.radius}));
    const frames=[];
    for(const n of g.nodes){
      if(keep.has(n))continue;
      const r=branchRadius(n,w);
      // Search increasingly wide arcs near the parent for a free screen spot.
      let best=-Infinity,x=w/2,y=h/2;
      for(let i=0;i<320;i++){
        const angle=i*2.399963,dist=56+Math.sqrt(i/320)*Math.hypot(w,h);
        const px=ox+Math.cos(angle)*dist,py=oy+Math.sin(angle)*dist;
        if(px<r+16||px>w-r-16||py<r+24||py>h-r-24)continue;
        let gap=120;
        for(const b of occupied)gap=Math.min(gap,Math.hypot(px-b.x,py-b.y)-b.r-r);
        const score=Math.min(48,gap)-dist*.075;
        if(score>best){best=score;x=px;y=py}
      }
      occupied.push({x,y,r});
      const plane=view.project(new THREE.Vector3(0,0,Math.sin(occupied.length*2.4)*Math.min(w,h)*.14));
      const to=new THREE.Vector3(),r1=r/plane.scale;
      view.unproject(to,x,y,plane.depth);
      n.world=to.clone();n.size=r1;n.offsetX=n.offsetY=0;
      if(!calm.matches){
        view.unproject(n.world,ox+(x-ox)*.17,oy+(y-oy)*.17,plane.depth);
        n.size=r1*.36;
        frames.push({n,from:n.world.clone(),to,r0:n.size,r1});
      }
      attach(n);
    }
    if(frames.length){
      transition={frames,start:performance.now(),duration:370};
      stage.classList.add('changing');
    }
    paint();highlight();
  }

  function show(g,layout,animate=false){
    input.reset();
    flight=null;stage.inert=false;stage.style.opacity='';
    const previous=graph;
    buttons.replaceChildren();
    graph=g;held=selected=hovered=pinned=null;
    stage.classList.remove('moving','changing','departing','arriving');
    w=Math.max(1,stage.clientWidth);h=Math.max(1,stage.clientHeight);
    const arriving=!!animate?.shared&&!calm.matches&&g.nodes.length>0;
    const tween=arriving||(animate&&!calm.matches&&g.nodes.length&&g.nodes.every(n=>previous?.nodes.includes(n)));
    // Start in the user's current projection, even after orbiting or zooming.
    const start=tween&&g.nodes.map(n=>arriving?animate.shared.get(n.id):{x:n.x,y:n.y,r:n.radius});
    const rings=position(g,w,h,layout);
    // Spin the layered rings about their shared tilted axis. A horizontal
    // drag then circles the rings without turning them edge-on halfway through.
    const slope=.74;
    if(layout==='rings')view.axis.set(0,slope,-1).normalize();
    else view.axis.set(0,1,0);
    view.resize(w,h);
    autoplay=spinChoice??(layout==='galaxy'&&!calm.matches);
    controls();
    if(renderer){
      renderer.setPixelRatio(Math.min(devicePixelRatio,2));
      renderer.setSize(w,h,false);
    }
    scene.clear();curves.replaceChildren();
    const extent=Math.min(w,h);
    stars=Array.from({length:60},(_,i)=>{
      const dot=svg('circle',{class:'star',r:.65+i%4*.23,fill:'#69998c',opacity:.24});
      curves.append(dot);
      return {dot,world:new THREE.Vector3(
        w*(i*0.618034%1-.5),h*(i*.414214%1-.5),extent*Math.sin(i*2.36)*.58)};
    });
    const layer=(y,core)=>(core?.13:-.10)*extent+(h/2-y)*slope;
    orbits=rings.map(({rx,ry,core})=>{
      const path=svg('path',{class:'orbit'});curves.append(path);
      const points=Array.from({length:80},(_,i)=>{
        const a=i*Math.PI/40,y=h/2+ry*Math.sin(a);
        return view.fromLayout(w/2+rx*Math.cos(a),y,layer(y,core));
      });
      return {path,points};
    });
    addLinks(g.links);
    const frames=[];
    for(const [i,n] of g.nodes.entries()){
      const z=layout==='rings'?layer(n.y,n.core):extent*.32*Math.sin((i+1)*2.4)+n.z;
      const to=view.fromLayout(n.x,n.y,z),r1=n.radius*(1-z/view.distance);
      if(tween){
        // Shared concepts continue from their previous positions. New
        // neighbours fan out from the focus, keeping their destination order.
        const amount=animate.focus ? .16 : .58;
        const origin=start[i]||{x:w/2+(n.x-w/2)*amount,y:h/2+(n.y-h/2)*amount,r:Math.min(14,r1*.48)};
        n.world=view.fromLayout(origin.x,origin.y,0);n.size=origin.r;
        frames.push({n,from:n.world.clone(),to,r0:n.size,r1});
      }
      else{n.world=to;n.size=r1}
      attach(n);
    }
    if(!g.nodes.length){
      const empty=document.createElement('div');empty.className='empty';
      empty.textContent='搵唔到相符嘅項目';buttons.append(empty);
    }
    transition=tween?{frames,start:performance.now(),arriving,duration:arriving?390:480}:null;
    stage.classList.toggle('changing',!!transition);
    if(arriving){stage.classList.add('arriving');stage.style.setProperty('--enter',.08)}
    last=performance.now();
    paint();schedule();
  }
  const input=gestures(stage,{
    rotate,zoom,home,clear:onClear,
    grab(n){
      stopSpin();held=n;
      if(transition)transition.frames=transition.frames.filter(f=>f.n!==n);
      stage.classList.add('moving');highlight();
    },
    drag(n,x,y){view.move(n,x,y);paint(true)},
    release({node,from},cancelled){
      if(cancelled)node.world.copy(from);
      pinned=cancelled?null:node;
      held=hovered=null;stage.classList.remove('moving');highlight();paint();
    }
  });
  return {show,expand,navigate,select(n){selected=n;highlight()}};
}
