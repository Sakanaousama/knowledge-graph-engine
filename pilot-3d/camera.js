import {PerspectiveCamera,Quaternion,Vector3} from 'three';

const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));

// Looking through the same camera for meshes, labels, paths and picking keeps
// an individual drag on its original plane even when the graph is tilted.
export class GraphCamera {
  camera=new PerspectiveCamera();
  point=new Vector3();
  axis=new Vector3(0,1,0);
  rotation=new Quaternion();
  resize(width,height){
    this.w=width;this.h=height;
    this.distance=Math.max(width,height)*1.85;
    const c=this.camera;
    c.near=1;c.far=this.distance*5;
    this.home();
  }
  home(){
    this.yaw=this.pitch=this.panX=this.panY=0;
    this.camera.zoom=this.fit=1;
    this.update();
  }
  update(){
    const c=this.camera;
    c.fov=Math.atan(this.h/(2*this.distance*this.fit))*360/Math.PI;
    c.setViewOffset(this.w,this.h,-this.panX,-this.panY,this.w,this.h);
    c.rotation.set(this.pitch,0,0);
    c.quaternion.premultiply(this.rotation.setFromAxisAngle(this.axis,this.yaw));
    c.position.set(0,0,this.distance).applyQuaternion(c.quaternion);
    c.updateMatrixWorld();
  }
  turn(dx,dy,nodes){
    this.yaw-=dx*.006;
    this.pitch=clamp(this.pitch-dy*.005,-1.32,1.32);
    this.update();
    // Fit the rotated bounds before applying the user's own magnification.
    // This keeps the back of the galaxy visible on portrait screens.
    this.fit=1;
    for(const n of nodes){
      const p=this.point.copy(n.world).applyMatrix4(this.camera.matrixWorldInverse);
      const scale=-this.distance/p.z;
      this.fit=Math.min(this.fit,(this.w/2-6)/((Math.abs(p.x)+n.size)*scale),
        (this.h/2-6)/((Math.abs(p.y)+n.size)*scale));
    }
    this.update();
  }
  scale(factor,x=this.w/2,y=this.h/2){
    const c=this.camera;
    const next=clamp(c.zoom*factor,.5,2.5),ratio=next/c.zoom;
    // Keep the point under the mouse or the pinch midpoint in place.
    const offset=(p,at,size)=>{
      const limit=Math.max(0,(next-1)*size/2);
      return clamp(p*ratio+(at-size/2)*(1-ratio),-limit,limit);
    };
    this.panX=offset(this.panX,x,this.w);
    this.panY=offset(this.panY,y,this.h);
    c.zoom=next;this.update();
  }
  // Interpolate the lens and its screen offset together. This is independent
  // of a user's wheel zoom, and also works for an already rotated scene.
  approach(node){
    const start=this.project(node.world),zoom=this.camera.zoom;
    const x=this.panX,y=this.panY;
    const amount=clamp(Math.min(this.w,this.h)*.22/node.radius-1,.45,1.25);
    return t=>{
      this.camera.zoom=zoom*(1+t*amount);
      this.panX=x*(1+t*amount)+(this.w/2-start.x)*(1+amount)*t;
      this.panY=y*(1+t*amount)+(this.h/2-start.y)*(1+amount)*t;
      this.update();
    };
  }
  // Preserve the readable starting layout while assigning physical depth.
  fromLayout(x,y,z){
    const s=1-z/this.distance;
    return new Vector3((x-this.w/2)*s,(this.h/2-y)*s,z);
  }
  project(world){
    const p=this.point.copy(world).applyMatrix4(this.camera.matrixWorldInverse);
    const scale=-this.fit*this.camera.zoom*this.distance/p.z;
    p.applyMatrix4(this.camera.projectionMatrix);
    return {x:(p.x+1)*this.w/2,y:(1-p.y)*this.h/2,depth:p.z,scale};
  }
  move(n,x,y){
    const xPad=Math.min(n.radius+5,this.w/2),yPad=Math.min(n.radius+5,this.h/2);
    this.unproject(n.world,clamp(x,xPad,this.w-xPad),clamp(y,yPad,this.h-yPad),n.depth);
  }
  unproject(target,x,y,depth){
    target.set(2*x/this.w-1,1-2*y/this.h,depth).unproject(this.camera);
  }
}

export function gestures(stage,{rotate,zoom,grab,release,drag,clear,home}){
  const pointers=new Map();
  let start=null,blocked=false,pinching=false;
  const distance=()=>{
    const [a,b]=pointers.values();
    return Math.max(1,Math.hypot(a.x-b.x,a.y-b.y));
  };
  function zoomAt(factor,x,y){
    const rect=stage.getBoundingClientRect();
    zoom(factor,x-rect.left,y-rect.top);
  }
  function endDrag(cancelled){
    if(start?.moving&&start.node)release(start,cancelled);
    start=null;stage.classList.remove('turning');
  }
  stage.addEventListener('pointerdown',e=>{
    if(e.button!==0)return;
    const button=e.target.closest('.node');
    (button||stage).setPointerCapture(e.pointerId);
    const p={x:e.clientX,y:e.clientY};
    pointers.set(e.pointerId,p);
    if(pointers.size>1){
      pinching=blocked=true;
      endDrag(true);
      return;
    }
    blocked=pinching=false;
    const node=button?.node;
    start={...p,node,from:node?.world.clone(),sx:node?.x,sy:node?.y};
  });
  stage.addEventListener('pointermove',e=>{
    const prev=pointers.get(e.pointerId);
    if(!prev)return;
    const gap=pointers.size===2?distance():0;
    const p={x:e.clientX,y:e.clientY};
    pointers.set(e.pointerId,p);
    if(pinching){
      if(gap){
        const [a,b]=pointers.values();
        zoomAt(distance()/gap,(a.x+b.x)/2,(a.y+b.y)/2);
      }
      return;
    }
    if(!start)return;
    const dx=p.x-start.x,dy=p.y-start.y;
    if(!start.moving){
      if(Math.hypot(dx,dy)<5)return;
      blocked=start.moving=true;
      if(start.node)grab(start.node);
      else stage.classList.add('turning');
    }
    if(start.node)drag(start.node,start.sx+dx,start.sy+dy);
    else rotate(p.x-prev.x,p.y-prev.y);
  });
  function end(e){
    if(!pointers.delete(e.pointerId))return;
    if(!pointers.size)endDrag(e.type==='pointercancel');
  }
  for(const type of ['pointerup','pointercancel','lostpointercapture'])stage.addEventListener(type,end);
  stage.addEventListener('click',e=>{
    if(blocked&&e.detail){
      e.preventDefault();e.stopImmediatePropagation();return;
    }
    if(!e.target.closest('.node'))clear();
  },true);
  stage.addEventListener('wheel',e=>{
    if(pointers.size)return;
    e.preventDefault();
    const delta=e.deltaY*(e.deltaMode===1?16:e.deltaMode===2?stage.clientHeight:1);
    zoomAt(Math.exp(-delta*.0014),e.clientX,e.clientY);
  },{passive:false});
  stage.addEventListener('keydown',e=>{
    if(e.key==='Escape'){clear();return}
    if(e.target!==stage)return;
    const dir={ArrowLeft:[-20,0],ArrowRight:[20,0],ArrowUp:[0,-20],ArrowDown:[0,20]}[e.key];
    if(dir)rotate(...dir);
    else if(e.key==='+'||e.key==='=')zoom(1.2);
    else if(e.key==='-')zoom(1/1.2);
    else if(e.key==='Home')home();
    else return;
    e.preventDefault();
  });
  return {
    busy:()=>pointers.size>0,
    reset(){pointers.clear();endDrag(false);blocked=pinching=false}
  };
}
