// Resolve occlusion after projection. Keep model coordinates intact so turning
// back and changing zoom never edit the graph or accumulate layout drift.
const clamp=(v,min,max)=>Math.max(min,Math.min(max,v));
export function separate(nodes,w,h,lock,fit,continuous){
  for(const a of nodes){
    a.ax=a.x;a.ay=a.y;
    a.pad=Math.max(18,a.radius*1.035)+3;
    if(continuous&&a!==lock){
      a.x+=.82*(a.offsetX||0);a.y+=.82*(a.offsetY||0);
    }
  }
  for(let pass=0;pass<60;pass++){
    let worst=0;
    for(let i=0;i<nodes.length;i++){
      const a=nodes[i];
      for(let j=i+1;j<nodes.length;j++){
        const b=nodes[j],sum=a.pad+b.pad;
        let dx=b.x-a.x,dy=b.y-a.y;
        if(Math.abs(dx)>=sum||Math.abs(dy)>=sum)continue;
        let d=Math.sqrt(dx*dx+dy*dy);
        if(d>=sum)continue;
        if(d<.001){dx=Math.cos(j);dy=Math.sin(j);d=1}
        const gap=sum-d;
        worst=Math.max(worst,gap);
        // Heavier hubs yield less, and a grabbed ball follows the pointer.
        const part=a===lock?0:b===lock?1:b.pad/sum;
        const shift=gap/d;
        a.x-=dx*shift*part;a.y-=dy*shift*part;
        b.x+=dx*shift*(1-part);b.y+=dy*shift*(1-part);
      }
    }
    if(fit)for(const a of nodes){
      if(a===lock)continue;
      const x=clamp(a.x,a.pad,w-a.pad),y=clamp(a.y,a.pad,h-a.pad);
      worst=Math.max(worst,Math.abs(x-a.x),Math.abs(y-a.y));
      a.x=x;a.y=y;
    }
    if(worst<.05)break;
  }
  for(const n of nodes){
    n.offsetX=n.x-n.ax;n.offsetY=n.y-n.ay;
  }
}

function measure(n){
  const inside=n.kind!=='item'&&((n.radius>=23&&n.label.length<=2&&(n.core||n.kind==='topic'))||
    (n.radius>=31&&n.label.length<=3)||(n.radius>=36&&n.label.length<=5));
  if(n.metrics?.inside===inside)return;
  const text=n.text;
  text.classList.toggle('inside',inside);
  text.style.fontSize=inside&&n.label.length>3?'12px':'';
  text.style.left=text.style.top='';
  n.metrics={inside,width:text.offsetWidth,height:text.offsetHeight};
}

// Try the previous side first to prevent jumping during a slow orbit. When
// all close positions are occupied, a fine leader line ties the label to its ball.
export function captions(nodes,w,h,priority){
  const balls=nodes.filter(n=>!n.button.classList.contains('offstage'));
  const reserved=[];
  for(const n of nodes){
    n.leader.setAttribute('visibility','hidden');
    n.text.style.visibility='';
  }
  for(const n of balls)measure(n);
  const outside=balls.filter(n=>!n.metrics.inside).sort((a,b)=>
    Number(b===priority)-Number(a===priority)||b.metrics.width-a.metrics.width);
  for(const n of outside){
    const {width,height}=n.metrics;
    const hw=width/2+3,hh=height/2+2;
    const side=n.x<w/2?-1:1,up=n.y<h*.37?-1:1;
    const rx=n.radius+hw+5,ry=n.radius+hh+5;
    let box=null;
    function trySpot(dx,dy,slot){
      const x=clamp(n.x+dx,hw+2,w-hw-2),y=clamp(n.y+dy,hh+2,h-hh-2);
      for(const b of reserved)if(Math.abs(x-b.x)<hw+b.hw&&Math.abs(y-b.y)<hh+b.hh)return;
      for(const a of balls){
        const u=Math.max(0,Math.abs(a.x-x)-hw),v=Math.max(0,Math.abs(a.y-y)-hh);
        if(u*u+v*v<(a.radius+3)**2)return;
      }
      box={x,y,hw,hh,slot};
    }
    const slots=[[0,-ry],[0,ry],[-rx,0],[rx,0],[-rx*.85,-ry*.88],[rx*.85,-ry*.88],
      [-rx*.85,ry*.88],[rx*.85,ry*.88]];
    const first=up<0?0:1,next=side<0?2:3;
    for(const i of [n.labelSlot,first,1-first,next,5-next,4,5,6,7]){
      if(i==null)continue;
      trySpot(...slots[i],i);
      if(box)break;
    }
    if(!box){
      // Search concentric rectangles, limited to the size of this viewport.
      for(let gap=9;gap<Math.max(w,h)&&!box;gap+=10){
        for(let x=0;x<=rx+gap&&!box;x+=12){
          for(const s of [up,-up]){
            trySpot(x*side,(ry+gap)*s);
            if(!box&&x)trySpot(-x*side,(ry+gap)*s);
            if(box)break;
          }
        }
        for(let y=0;y<=ry+gap&&!box;y+=10){
          for(const s of [side,-side]){
            trySpot((rx+gap)*s,y);
            if(!box&&y)trySpot((rx+gap)*s,-y);
            if(box)break;
          }
        }
      }
    }
    if(!box){n.text.style.visibility='hidden';continue}
    n.labelSlot=box.slot;
    const dx=box.x-n.x,dy=box.y-n.y;
    n.text.style.left='calc(50% + '+(dx-width/2)+'px)';
    n.text.style.top='calc(50% + '+(dy-height/2)+'px)';
    if(box.slot==null){
      const end=1-Math.min(hw/Math.abs(dx),hh/Math.abs(dy));
      n.leader.setAttribute('d','M'+n.x+' '+n.y+'L'+(n.x+dx*end)+' '+(n.y+dy*end));
      n.leader.setAttribute('visibility','visible');
    }
    reserved.push(box);
  }
}
