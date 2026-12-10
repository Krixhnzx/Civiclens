import {useEffect,useRef,useState} from 'react';
import {MapPin} from 'lucide-react';
import CityMap from './CityMap';
import {CHENNAI_FRAME} from './GeoTiles';

export default function IssueLocationPicker({coords,onPick}){
  const [frame,setFrame]=useState(CHENNAI_FRAME);
  const valid=coords.lat!==''&&coords.lng!==''&&Number.isFinite(Number(coords.lat))&&Number.isFinite(Number(coords.lng))&&Math.abs(Number(coords.lat))<=90&&Math.abs(Number(coords.lng))<=180;
  const point=valid?{lat:Number(coords.lat),lng:Number(coords.lng)}:null;
  const lat=point?.lat,lng=point?.lng;
  const picked=useRef(null);
  function choose(point){
    picked.current={lat:Number(point.lat.toFixed(6)),lng:Number(point.lng.toFixed(6))};
    onPick(point);
  }
  useEffect(()=>{
    if(lat===undefined)return;
    if(picked.current?.lat===lat&&picked.current?.lng===lng)return;
    picked.current=null;
    setFrame({lat,lng,z:15});
  },[lat,lng]);
  return <div className="space-y-2">
    <h2 className="font-syne text-sm font-bold text-gray-800 dark:text-gray-200">Choose the issue location</h2>
    <p className="text-xs text-gray-500 dark:text-gray-400">Drag or zoom to the street, then tap it to place the pin. With a keyboard, move with the arrow keys and press Enter to pin the centre.</p>
    <CityMap frame={frame} onFrame={setFrame} onPick={choose} label="Chennai issue location picker" testId="issue-location-map" className="h-64 rounded-2xl border border-indigo-300/40">
      {position=>{
        if(!point)return null;
        const marker=position(point);
        return <MapPin aria-label="Selected issue location" className="pointer-events-none absolute z-10 -translate-x-1/2 -translate-y-full text-rose-600 drop-shadow-lg" size={32} fill="white" style={{left:marker.left+'%',top:marker.top+'%'}}/>;
      }}
    </CityMap>
  </div>;
}
