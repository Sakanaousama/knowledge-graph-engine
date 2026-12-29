// Step 1. A scene contains objects. A camera chooses a view. A renderer draws it.
import * as THREE from 'three';
import data from './graph-data.json';
import {layout} from './layout.js';
import {addLights,drawLink,fitCamera,flatView} from './visuals.js';
import {updateGuide} from './guide.js';

const stage=document.querySelector('#stage');
const canvas=stage.querySelector('canvas');
const gl=canvas.getContext('webgl2',{alpha:true,antialias:true});
const renderer=gl && new THREE.WebGLRenderer({canvas,context:gl,alpha:true,antialias:true});
const camera=new THREE.OrthographicCamera(-400,400,250,-250,1,2000);
camera.position.z=800;
const sphere=new THREE.SphereGeometry(1,48,32);
let scene,graph;

function show(key){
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

    // The Tokyo view has a translucent outer layer around each solid core.
    if(key==='tokyo'){
      const glass=new THREE.Mesh(sphere,new THREE.MeshPhongMaterial({
        color:node.color,transparent:true,opacity:.19,depthWrite:false,shininess:18
      }));
      glass.position.copy(ball.position);
      glass.scale.setScalar(node.radius+32);
      scene.add(glass);
    }
  }
  // Each link now has two objects as endpoints, thanks to forceLink.
  for(const edge of graph.links)drawLink(scene,edge,key);
  updateGuide(key,graph,!!renderer);
  draw();
}

function draw(){
  const {clientWidth:w,clientHeight:h}=stage;
  if(!w||!h)return;
  const box=fitCamera(camera,graph.nodes,w,h);
  if(!renderer)return flatView(stage,graph,box);
  renderer.setPixelRatio(Math.min(devicePixelRatio,2));
  renderer.setSize(w,h,false);
  renderer.render(scene,camera);
}

for(const tab of document.querySelectorAll('[data-scene]')){
  tab.onclick=()=>show(tab.dataset.scene);
}
show('tokyo');
new ResizeObserver(draw).observe(stage);
