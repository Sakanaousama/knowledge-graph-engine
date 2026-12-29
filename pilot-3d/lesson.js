// Step 1. A scene contains objects. A camera chooses a view. A renderer draws it.
import * as THREE from 'three';
import data from './graph-data.json';
import {layout} from './layout.js';
import {addLights,drawLink,moveLink,fitCamera,flatView} from './visuals.js';
import {movable} from './move.js';
import {updateGuide} from './guide.js';

const stage=document.querySelector('#stage');
const canvas=stage.querySelector('canvas');
const gl=canvas.getContext('webgl2',{alpha:true,antialias:true});
const renderer=gl && new THREE.WebGLRenderer({canvas,context:gl,alpha:true,antialias:true});
const camera=new THREE.OrthographicCamera(-400,400,250,-250,1,2000);
camera.position.z=800;
const sphere=new THREE.SphereGeometry(1,48,32);
let scene,graph,box,units;

function show(key){
  stage.querySelectorAll('button').forEach(b=>b.remove());
  if(scene)scene.traverse(obj=>{
    if(obj.geometry && obj.geometry!==sphere)obj.geometry.dispose();
    obj.material?.dispose();
  });
  graph=layout(key,data[key]);
  scene=new THREE.Scene();
  addLights(scene);

  // One visible sphere for each node.
  for(const node of graph.nodes){
    const material=new THREE.MeshPhongMaterial({
      color:node.color,shininess:34,specular:0x959595
    });
    const ball=new THREE.Mesh(sphere,material);
    ball.position.set(node.x,node.y,node.z);
    ball.scale.setScalar(node.radius);
    scene.add(ball);
    node.meshes=[ball];
    const handle=node.handle=document.createElement('button');
    handle.node=node;
    handle.title=node.label;
    handle.setAttribute('aria-label','移動'+node.label);
    handle.onkeydown=e=>{
      const delta={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[e.key];
      if(!delta)return;
      e.preventDefault();
      move({node,x:node.x,y:node.y},delta[0]*8,delta[1]*8);
    };
    stage.append(handle);

    // The Tokyo view has a translucent outer layer around each solid core.
    if(key==='tokyo'){
      const glass=new THREE.Mesh(sphere,new THREE.MeshPhongMaterial({
        color:node.color,transparent:true,opacity:.19,depthWrite:false,shininess:18
      }));
      glass.position.copy(ball.position);
      glass.scale.setScalar(node.radius+32);
      scene.add(glass);
      node.meshes.push(glass);
    }
  }
  // Each link now has two objects as endpoints, thanks to forceLink.
  for(const edge of graph.links)edge.mesh=drawLink(scene,edge,key);
  updateGuide(key,graph,!!renderer);
  draw();
}

function draw(){
  const {clientWidth:w,clientHeight:h}=stage;
  if(!w||!h)return;
  box=fitCamera(camera,graph.nodes,w,h);
  units=(camera.right-camera.left)/w;
  renderer?.setPixelRatio(Math.min(devicePixelRatio,2));
  renderer?.setSize(w,h,false);
  paint();
}

function paint(){
  for(const n of graph.nodes){
    const style=n.handle.style;
    style.width=style.height=Math.max(25,2*n.radius/units)+'px';
    style.left=(n.x-camera.left)/units+'px';
    style.top=(camera.top-n.y)/units+'px';
  }
  if(renderer)renderer.render(scene,camera);
  else flatView(stage,graph,box);
}

// Keep the camera still while dragging. Only adjacent tubes need new geometry.
function move({node:n,x,y},dx,dy){
  n.x=Math.max(camera.left+n.radius,Math.min(camera.right-n.radius,x+dx*units));
  n.y=Math.max(camera.bottom+n.radius,Math.min(camera.top-n.radius,y-dy*units));
  for(const mesh of n.meshes)mesh.position.set(n.x,n.y,n.z);
  for(const e of graph.links)if(e.source===n||e.target===n)moveLink(e.mesh,e);
  paint();
}
movable(stage,{locate(e){
  const node=e.target.node;
  return node&&{node,x:node.x,y:node.y};
},move,finish(start,cancelled){if(cancelled)move(start,0,0)}});
document.getElementById('reset').onclick=()=>show(document.querySelector('[data-scene][aria-pressed=true]').dataset.scene);

for(const tab of document.querySelectorAll('[data-scene]')){
  tab.onclick=()=>show(tab.dataset.scene);
}
show('tokyo');
new ResizeObserver(draw).observe(stage);
