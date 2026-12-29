import * as THREE from 'three';
import {position,confine,captions,tint} from './orbits.js';
import {movable} from './move.js';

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

export function createScene(stage,onOpen){
  const canvas=stage.querySelector('canvas'),curves=stage.querySelector('svg'),buttons=stage.querySelector('#buttons');
  const gl=canvas.getContext('webgl2',{alpha:true,antialias:true});
  const renderer=gl&&new THREE.WebGLRenderer({canvas,context:gl,alpha:true,antialias:true});
  stage.classList.toggle('fallback',!renderer);
  document.getElementById('mode').textContent=renderer?'3D · WebGL':'2D · 相容模式';
  const camera=new THREE.OrthographicCamera(0,1,1,0,1,2000);
  camera.position.z=800;
  const scene=new THREE.Scene(),unit=new THREE.SphereGeometry(1,48,32);
  const materials=new Map();
  let graph,w,h,held,selected,hovered;
  const nodeOf=e=>e.target.closest('.node')?.node;
  function paint(){
    for(const n of graph.nodes){
      n.button.style.left=n.x+'px';
      n.button.style.top=n.y+'px';
      // Use one world unit per CSS pixel. Screen Y increases downwards.
      n.ball?.position.set(n.x,h-n.y,held===n?220:n.z);
    }
    for(const edge of graph.links){
      const {source:a,target:b}=edge;
      const cx=(a.x+b.x)/2+(b.y-a.y)*.12,cy=(a.y+b.y)/2+(a.x-b.x)*.12;
      edge.path.setAttribute('d','M'+a.x+' '+a.y+' Q'+cx+' '+cy+' '+b.x+' '+b.y);
    }
    captions(graph.nodes,w,h);
    renderer?.render(scene,camera);
  }
  function highlight(){
    const current=held||hovered||selected;
    const adjacent=new Set([current]);
    const item=current?.kind==='item'&&!graph.nodes.includes(current)?current.rows[0]:null;
    for(const e of graph.links){
      const hot=e.source===current||e.target===current||(item&&e.rows.includes(item));
      if(hot){adjacent.add(e.source);adjacent.add(e.target)}
      e.path.classList.toggle('hot',hot);
      e.path.classList.toggle('dim',!!current&&!hot);
    }
    for(const n of graph.nodes){
      const active=n===current||!!(item&&n.rows.includes(item));
      n.button.classList.toggle('active',active);
      n.button.classList.toggle('dim',!!current&&!active&&!adjacent.has(n));
      n.button.classList.toggle('dragged',held===n);
    }
  }
  function show(g,layout){
    // Removing a focused button fires blur synchronously against the old scene.
    buttons.replaceChildren();
    graph=g;held=selected=hovered=null;
    stage.classList.remove('moving');
    w=stage.clientWidth;h=stage.clientHeight;
    const orbits=position(g,w,h,layout);
    camera.right=w;camera.top=h;camera.updateProjectionMatrix();
    if(renderer){
      renderer.setPixelRatio(Math.min(devicePixelRatio,2));
      renderer.setSize(w,h,false);
    }
    scene.clear();curves.replaceChildren();
    for(const ring of orbits)curves.append(svg('ellipse',{class:'orbit',cx:w/2,cy:h/2,...ring}));
    for(const e of g.links){
      e.path=svg('path',{class:'edge','stroke-width':1.55*Math.sqrt(e.weight)});
      curves.append(e.path);
    }
    for(const n of g.nodes){
      if(renderer){
        if(!materials.has(tint(n)))materials.set(tint(n),new THREE.ShaderMaterial({
          vertexShader,fragmentShader,uniforms:{ink:{value:new THREE.Color(tint(n))}}
        }));
        n.ball=new THREE.Mesh(unit,materials.get(tint(n)));
        n.ball.scale.setScalar(n.radius);
        scene.add(n.ball);
      }
      const b=n.button=document.createElement('button');
      b.className='node';b.node=n;b.dataset.id=n.id;
      b.style.setProperty('--diam',n.radius*2+'px');
      b.style.setProperty('--color',tint(n));
      b.style.width=b.style.height='var(--diam)';
      b.title=n.label;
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
      b.onpointerenter=e=>{if(e.pointerType==='mouse'&&!held){hovered=n;highlight()}};
      b.onpointerleave=()=>{hovered=null;highlight()};
      b.onfocus=()=>{if(b.matches(':focus-visible')){hovered=n;highlight()}};
      b.onblur=()=>{hovered=null;highlight()};
      b.onkeydown=e=>{
        const dir={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[e.key];
        if(!dir)return;
        e.preventDefault();
        const step=e.shiftKey?24:6;
        confine(n,n.x+step*dir[0],n.y+step*dir[1],w,h);paint();
      };
      buttons.append(b);
    }
    if(!g.nodes.length){
      const empty=document.createElement('div');empty.className='empty';
      empty.textContent='搵唔到相符嘅項目';buttons.append(empty);
    }
    paint();
  }
  movable(buttons,{
    locate(e){
      const n=nodeOf(e);
      return n&&{n,x:n.x,y:n.y};
    },
    move({n,x,y},dx,dy){
      if(n.button.parentElement!==buttons)return;
      if(!held){held=n;stage.classList.add('moving');highlight()}
      confine(n,x+dx,y+dy,w,h);paint();
    },
    finish({n,x,y},cancelled){
      if(cancelled)confine(n,x,y,w,h);
      held=hovered=null;stage.classList.remove('moving');highlight();paint();
    }
  });
  return {show,select(n){selected=n;highlight()}};
}
