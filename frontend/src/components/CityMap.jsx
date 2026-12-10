import {useEffect,useRef,useState} from 'react';
import {Minus,Plus,RotateCcw} from 'lucide-react';
import GeoTiles,{Attribution,CHENNAI_FRAME,pixel,project,unproject} from './GeoTiles';

export function useMapSize(ref){
  const [size,setSize]=useState({width:0,height:0});
  useEffect(()=>{
    const observer=new ResizeObserver(([entry])=>{
      const {width,height}=entry.contentRect;
      setSize({width,height});
    });
    if(ref.current)observer.observe(ref.current);
    return ()=>observer.disconnect();
  },[ref]);
  return size;
}
const controls='w-9 h-9 rounded-xl bg-white/95 dark:bg-[#1E1D35] text-indigo-600 dark:text-indigo-300 shadow border border-indigo-200/70 dark:border-white/10 grid place-items-center';
export default function CityMap({frame,onFrame,children,onPick,label,className='',testId}){
  const surface=useRef(null), drag=useRef(null);
  const {width,height}=useMapSize(surface);
  const zoom=delta=>onFrame({...frame,z:Math.min(19,Math.max(3,frame.z+delta))});
  function move(dx,dy,origin=frame){
    const [x,y]=project(origin.lat,origin.lng,origin.z);
    onFrame({...unproject(x+dx,y+dy,origin.z),z:origin.z});
  }
  function press(event){
    if(event.button!==0||event.target.closest('button,a'))return;
    drag.current={x:event.clientX,y:event.clientY,id:event.pointerId,frame,moved:false};
    event.currentTarget.setPointerCapture(event.pointerId);
  }
  function pan(event){
    const start=drag.current;
    if(!start||start.id!==event.pointerId)return;
    const dx=start.x-event.clientX,dy=start.y-event.clientY;
    if(start.moved||Math.hypot(dx,dy)>5){start.moved=true;move(dx,dy,start.frame);}
  }
  function release(event){
    const start=drag.current;
    if(!start||start.id!==event.pointerId)return;
    drag.current=null;
    if(start.moved||!onPick)return;
    const rect=surface.current.getBoundingClientRect();
    const [x,y]=project(frame.lat,frame.lng,frame.z);
    onPick(unproject(x+event.clientX-rect.left-width/2,y+event.clientY-rect.top-height/2,frame.z));
  }
  function keyboard(event){
    if(event.target!==event.currentTarget)return;
    const shifts={ArrowLeft:[-64,0],ArrowRight:[64,0],ArrowUp:[0,-64],ArrowDown:[0,64]};
    if(shifts[event.key]){event.preventDefault();move(...shifts[event.key]);}
    if(event.key==='+'||event.key==='='){event.preventDefault();zoom(1);}
    if(event.key==='-'){event.preventDefault();zoom(-1);}
    if(event.key==='Enter'&&onPick){event.preventDefault();onPick({lat:frame.lat,lng:frame.lng});}
  }
  return <div className={'relative isolate overflow-hidden bg-indigo-100 dark:bg-[#211d3a] '+className}>
    <div ref={surface} data-testid={testId} role="region" aria-label={label} tabIndex={0}
      className={'absolute inset-0 touch-none select-none '+(onPick?'cursor-crosshair':'cursor-grab')}
      onPointerDown={press} onPointerMove={pan} onPointerUp={release} onPointerCancel={()=>{drag.current=null;}} onKeyDown={keyboard}>
      {width>0&&height>0&&<>
        <GeoTiles frame={frame} width={width} height={height}/>
        {children?.(point=>pixel(point,frame,width,height))}
      </>}
    </div>
    <div className="absolute bottom-7 right-3 z-20 grid gap-1.5">
      <button type="button" title="Zoom in" aria-label="Zoom in" className={controls} onClick={()=>zoom(1)}><Plus size={17}/></button>
      <button type="button" title="Zoom out" aria-label="Zoom out" className={controls} onClick={()=>zoom(-1)}><Minus size={17}/></button>
      <button type="button" title="Reset to Chennai" aria-label="Reset to Chennai" className={controls} onClick={()=>onFrame(CHENNAI_FRAME)}><RotateCcw size={16}/></button>
    </div>
    <Attribution/>
  </div>;
}
