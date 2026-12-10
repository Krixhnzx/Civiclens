import { useState } from 'react';
import { Search, Crosshair, X } from 'lucide-react';
import { complaints, categoryMeta, settings } from '../storage/db';
import ComplaintDetail from '../components/ComplaintDetail';
import CityMap from '../components/CityMap';
import {CHENNAI_FRAME} from '../components/GeoTiles';

const PIN_COLORS = { pending: '#FF6584', 'in-progress': '#FFC107', resolved: '#43E0A2' };

export default function MapScreen({ currentUser, onToast, onChanged }) {
  const [filter, setFilter] = useState('all');
  const [searchText, setSearchText] = useState('');
  const [selectedPin, setSelectedPin] = useState(null);
  const [showDetail, setShowDetail] = useState(null);
  const [frame,setFrame]=useState(CHENNAI_FRAME);
  const [userPin,setUserPin]=useState(null);
  const search=searchText.trim().toLowerCase();
  const visiblePins=complaints.all().filter(p=>
    (filter==='all'||p.status===filter)&&(!search||p.title.toLowerCase().includes(search)||p.location.toLowerCase().includes(search))
  );

  function locateUser() {
    if (!navigator.geolocation || settings.get().locationSharing===false) {
      onToast('GPS unavailable or disabled in Profile.', '⚠️');
      return;
    }

    onToast('Getting your location...', '📍');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = pos.coords.latitude;
        const lng = pos.coords.longitude;
        setUserPin({lat,lng});
        setFrame({lat,lng,z:15});
        onToast(`Location found (${lat.toFixed(4)}, ${lng.toFixed(4)})`, '✅');
      },
      () => onToast('Could not fetch location permission denied/unavailable', '⚠️'),
      { enableHighAccuracy: true, timeout: 10000 }
    );
  }

  function resetView(){
    setSelectedPin(null);
    setFrame(CHENNAI_FRAME);
  }

  function openInMaps(pin) {
    if (!pin) return;
    const query = Number.isFinite(pin.lat) && Number.isFinite(pin.lng)
      ? `${pin.lat},${pin.lng}`
      : pin.location;
    window.open(`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`, '_blank', 'noopener,noreferrer');
    onToast('Opened in Google Maps', '🗺️');
  }

  return (
    <div className="flex flex-col h-full bg-[#F5F4FF] dark:bg-[#0F0E1A] relative overflow-hidden">
      {/* Map canvas */}
      <div className="relative flex-1 overflow-hidden" style={{ minHeight: 0 }}>
        <CityMap frame={frame} onFrame={setFrame} label="Chennai issues map" testId="chennai-issues-map" className="h-full">
          {position=><>
            {visiblePins.map(pin=>{
              const {left,top}=position(pin);
              if(left<0||left>100||top<0||top>100)return null;
              return <button key={pin.id} type="button" aria-label={'Open issue: '+pin.title}
                aria-pressed={selectedPin?.id===pin.id}
                className="absolute z-10 -translate-x-1/2 -translate-y-full rounded-2xl rounded-bl-sm shadow-md w-10 h-10 text-xl"
                style={{left:left+'%',top:top+'%',background:PIN_COLORS[pin.status]}}
                onClick={()=>setSelectedPin(selectedPin?.id===pin.id?null:pin)}>
                {categoryMeta(pin.category).emoji}
              </button>;
            })}
            {userPin&&(()=>{const {left,top}=position(userPin);return <div aria-label="My GPS location" className="pointer-events-none absolute z-10 w-5 h-5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-blue-500 border-2 border-white shadow-lg" style={{left:left+'%',top:top+'%'}}/>;})()}
          </>}
        </CityMap>

        {/* Search bar */}
        <div className="absolute top-14 left-3 right-3 z-30">
          <div className="flex items-center gap-2 bg-white/90 dark:bg-[#1E1D35]/90 backdrop-blur-xl border border-gray-200/60 dark:border-white/10 rounded-full px-4 py-3 shadow-xl">
            <Search className="w-4 h-4 text-gray-400 flex-shrink-0" />
            <input
              value={searchText}
              onChange={e => setSearchText(e.target.value)}
              aria-label="Search issues on map" placeholder="Search issues on map…"
              onKeyDown={(e) => {
                if (e.key === 'Enter' && visiblePins.length > 0) {
                  setSelectedPin(visiblePins[0]);
                  setFrame({lat:visiblePins[0].lat,lng:visiblePins[0].lng,z:15});
                  onToast(`Showing ${visiblePins[0].title}`, '📍');
                }
              }}
              className="flex-1 bg-transparent text-[14px] text-gray-900 dark:text-white placeholder-gray-400 outline-none"
            />
          </div>
        </div>

        {/* Filter chips */}
        <div className="absolute top-[104px] left-3 right-3 z-30 flex gap-2 overflow-x-auto">
          {[
            { key: 'all', label: 'All', color: 'bg-indigo-500' },
            { key: 'pending', label: '🔴 Open', color: 'bg-pink-500' },
            { key: 'in-progress', label: '🟡 In Progress', color: 'bg-yellow-500' },
            { key: 'resolved', label: '🟢 Resolved', color: 'bg-emerald-500' },
          ].map(f => (
            <button
              key={f.key}
              onClick={() => setFilter(f.key)}
              className={`flex-shrink-0 px-3.5 py-1.5 rounded-full font-syne font-bold text-[11px] transition-all active:scale-95
                ${filter === f.key
                  ? `${f.color} text-white shadow-md`
                  : 'bg-white/90 dark:bg-[#1E1D35]/90 backdrop-blur-sm text-gray-600 dark:text-gray-300 border border-gray-200/60 dark:border-white/10'
                }`}
            >
              {f.label}
            </button>
          ))}
        </div>

        {/* Legend */}
        <div className="absolute bottom-8 left-3 z-30 bg-white/90 dark:bg-[#1E1D35]/90 backdrop-blur-xl border border-gray-200/40 dark:border-white/10 rounded-2xl p-3 text-[11px] font-semibold font-syne shadow-lg">
          {Object.entries(PIN_COLORS).map(([status, color]) => (
            <div key={status} className="flex items-center gap-2 mb-1 last:mb-0 text-gray-600 dark:text-gray-300">
              <div className="w-2.5 h-2.5 rounded-sm" style={{ background: color }} />
              <span className="capitalize">{status.replace('-', ' ')}</span>
            </div>
          ))}
        </div>

        <div className="absolute top-[148px] right-3 z-30 flex flex-col items-end gap-2">
          <button type="button" aria-label="Find my location" onClick={locateUser} className="w-9 h-9 rounded-xl bg-white/90 dark:bg-[#1E1D35] shadow-lg grid place-items-center text-indigo-600">
            <Crosshair size={17}/>
          </button>
          <span className="bg-[#6C63FF] text-white text-xs font-bold font-syne px-2.5 py-1 rounded-full shadow">Chennai · {visiblePins.length} issues</span>
        </div>
      </div>

      {/* Bottom sheet for selected pin */}
      <div className={`z-40 flex-shrink-0 transition-all duration-400 ${selectedPin ? 'translate-y-0' : 'translate-y-full'} bg-white/95 dark:bg-[#17162A]/95 backdrop-blur-2xl border-t border-gray-200/50 dark:border-white/10 rounded-t-[28px] shadow-2xl`}
        style={{ position: 'absolute', bottom: 0, left: 0, right: 0 }}
      >
        {selectedPin && (
          <div className="p-5">
            <div className="flex items-center justify-between mb-4">
              <div className="w-10 h-1 bg-gray-300 dark:bg-white/20 rounded-full mx-auto" />
            </div>
            <div className="flex gap-4 items-start mb-4">
              <div className={`w-14 h-14 rounded-2xl flex items-center justify-center text-3xl flex-shrink-0 bg-gradient-to-br ${categoryMeta(selectedPin.category).color}`}>
                {categoryMeta(selectedPin.category).emoji}
              </div>
              <div className="flex-1 min-w-0">
                <h3 className="font-syne font-bold text-[15px] text-gray-900 dark:text-white line-clamp-1 mb-1">{selectedPin.title}</h3>
                <p className="text-[12px] text-gray-500 dark:text-gray-400 mb-2">📍 {selectedPin.location}</p>
                <div className="flex items-center gap-2">
                  <span className={`text-[10px] font-bold font-syne px-2 py-0.5 rounded-full
                    ${selectedPin.status === 'resolved' ? 'bg-emerald-400/15 text-[#43E0A2]' :
                      selectedPin.status === 'in-progress' ? 'bg-yellow-400/15 text-yellow-400' :
                      'bg-pink-500/15 text-[#FF6584]'}`}>
                    {selectedPin.status.replace('-',' ').toUpperCase()}
                  </span>
                  <span className="text-[12px] text-gray-400">· {selectedPin.votes} votes</span>
                </div>
              </div>
              <button onClick={() => setSelectedPin(null)} className="w-8 h-8 rounded-full bg-gray-100 dark:bg-white/10 flex items-center justify-center active:scale-90">
                <X className="w-4 h-4 text-gray-500 dark:text-gray-400" />
              </button>
            </div>
            <button
              onClick={() => { setShowDetail(selectedPin); setSelectedPin(null); }}
              className="w-full py-3.5 rounded-2xl bg-gradient-to-r from-[#6C63FF] to-[#8B5CF6] text-white font-syne font-bold text-[14px] active:scale-95 transition-transform shadow-lg shadow-indigo-500/30 mb-2"
            >
              View Full Report →
            </button>
            <div className="grid grid-cols-2 gap-2">
              <button
                onClick={() => openInMaps(selectedPin)}
                className="py-3 rounded-2xl bg-gray-100 dark:bg-white/[0.07] text-gray-700 dark:text-gray-200 font-syne font-bold text-[13px] active:scale-95 transition-transform border border-gray-200 dark:border-white/10"
              >
                Open in Maps
              </button>
              <button
                onClick={resetView}
                className="py-3 rounded-2xl bg-gray-100 dark:bg-white/[0.07] text-gray-700 dark:text-gray-200 font-syne font-bold text-[13px] active:scale-95 transition-transform border border-gray-200 dark:border-white/10"
              >
                Reset View
              </button>
            </div>
          </div>
        )}
        {!selectedPin && <div className="h-2" />}
      </div>

      {showDetail && (
        <ComplaintDetail complaint={complaints.get(showDetail.id)||showDetail} onChanged={onChanged} currentUser={currentUser} onClose={() => setShowDetail(null)} onToast={onToast} />
      )}
    </div>
  );
}
