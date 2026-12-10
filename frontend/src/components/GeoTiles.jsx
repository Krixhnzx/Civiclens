const tileSize=256;
export function project(lat,lng,z){
  const size=tileSize*2**z;
  const sin=Math.sin(Math.max(-85.05,Math.min(85.05,lat))*Math.PI/180);
  return [size*(lng+180)/360,size*(.5-Math.log((1+sin)/(1-sin))/(4*Math.PI))];
}
export function pixel(p,frame,width,height){
  const [x,y]=project(p.lat,p.lng,frame.z),[cx,cy]=project(frame.lat,frame.lng,frame.z);
  return {left:(x-cx+width/2)/width*100,top:(y-cy+height/2)/height*100};
}
export default function GeoTiles({frame,width=430,height=560}){
  const [cx,cy]=project(frame.lat,frame.lng,frame.z),x0=cx-width/2,y0=cy-height/2,n=2**frame.z;
  const images=[];
  for(let x=Math.floor(x0/256);x<Math.ceil((x0+width)/256);x++){
    for(let y=Math.floor(y0/256);y<Math.ceil((y0+height)/256);y++){
      if(y<0||y>=n)continue;
      images.push(<img alt="" key={x+':'+y} draggable="false" className="absolute max-w-none" style={{
        left:(x*256-x0)/width*100+'%',top:(y*256-y0)/height*100+'%',width:256/width*100+'%',height:256/height*100+'%',
      }} src={`https://tile.openstreetmap.org/${frame.z}/${(x%n+n)%n}/${y}.png`}/>);
    }
  }
  return <div aria-hidden="true" className="absolute inset-0 overflow-hidden bg-indigo-100 dark:bg-[#211d3a] pointer-events-none">{images}</div>;
}
export function Attribution(){
  return <a className="absolute bottom-1 right-1 z-10 bg-white/90 px-1.5 text-[10px] rounded text-indigo-900" href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">© OpenStreetMap contributors</a>;
}

export const CHENNAI_FRAME={lat:13.055,lng:80.22,z:10};
export const CHENNAI_AREA={lat:CHENNAI_FRAME.lat,lng:CHENNAI_FRAME.lng,radius:30};

export function unproject(x,y,z){
  const size=tileSize*2**z;
  const lat=Math.atan(Math.sinh(Math.PI*(1-2*Math.max(0,Math.min(size,y))/size)))*180/Math.PI;
  const lng=((x%size+size)%size)/size*360-180;
  return {lat,lng};
}
