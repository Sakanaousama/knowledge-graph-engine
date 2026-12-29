// Pointer capture keeps a drag alive even if the pointer outruns the moving ball.
export function movable(element,{locate,move,finish=()=>{}}){
  let drag=null,ignoreClick=false;
  element.addEventListener('pointerdown',e=>{
    if(drag||!e.isPrimary||e.button!==0)return;
    ignoreClick=false;
    const point=locate(e);
    if(!point)return;
    const target=e.target.closest('button')||element;
    target.setPointerCapture(e.pointerId);
    drag={point,x:e.clientX,y:e.clientY,id:e.pointerId,target};
  });
  element.addEventListener('pointermove',e=>{
    if(e.pointerId!==drag?.id)return;
    const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
    if(!drag.moved&&Math.hypot(dx,dy)<5)return;
    drag.moved=true;
    move(drag.point,dx,dy);
  });
  function end(e){
    if(e.pointerId!==drag?.id)return;
    const previous=drag;
    drag=null;
    ignoreClick=!!previous.moved;
    if(previous.moved)finish(previous.point,e.type==='pointercancel');
  }
  for(const event of ['pointerup','pointercancel','lostpointercapture'])element.addEventListener(event,end);
  element.addEventListener('click',e=>{
    if(ignoreClick&&e.detail!==0){
      e.preventDefault();
      e.stopImmediatePropagation();
    }
    ignoreClick=false;
  },true);
}
