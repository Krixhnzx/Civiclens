import IssueLocationPicker from '../components/IssueLocationPicker';
import { useState, useRef, useEffect } from 'react';
import { Camera, MapPin, Mic, ChevronRight, ChevronLeft, CheckCircle, Zap, AlertCircle } from 'lucide-react';
import { complaints, categoryMeta, encode, settings } from '../storage/db';

const CATEGORIES=['road','lighting','waste','water','flood','drainage','sewage','electric','tree','air','noise','safety','traffic','other'].map(id=>({id,...categoryMeta(id)}));
const labels={en:['Issue Title','Description','Location'],ta:['தலைப்பு','விளக்கம்','இடம்'],hi:['शीर्षक','विवरण','स्थान'],other:['Issue Title','Description','Location']};
const field='w-full bg-white dark:bg-white/[0.07] border border-gray-200 dark:border-white/10 rounded-2xl px-4 py-3 text-sm text-gray-900 dark:text-white';
export default function ReportScreen({ currentUser, onToast, onNavigate, onChanged }) {
  const [step, setStep] = useState(1); // 1 2 3 success
  const [category, setCategory] = useState('');
  const [title, setTitle] = useState('');
  const [desc, setDesc] = useState('');
  const [location, setLocation] = useState('');
  const [coords,setCoords]=useState({lat:'',lng:''});
  const [language,setLanguage]=useState('en');
  const [share,setShare]=useState(false);
  const [audio,setAudio]=useState(null);
  const [transcript,setTranscript]=useState('');
  const [busy,setBusy]=useState(false);
  const [starting,setStarting]=useState(false);
  const recorder=useRef(null);
  const mounted=useRef(true);

  const [imageDataUrl, setImageDataUrl] = useState(null);
  const [recording, setRecording] = useState(false);
  const fileRef = useRef();
  const timerRef = useRef();

  useEffect(()=>{
    mounted.current=true;
    return ()=>{
      mounted.current=false;
      clearTimeout(timerRef.current);
      if(recorder.current?.state==='recording')recorder.current.stop();
    };
  },[]);
  async function handleImage(e){
    try{setImageDataUrl(await encode(e.target.files[0]));onToast('Photo added!','📸');}
    catch(err){onToast(err.message,'⚠️');}
  }
  async function handleVoice(){
    if(recorder.current?.state==='recording'){recorder.current.stop();return;}
    if(starting||recording)return;
    if(!navigator.mediaDevices?.getUserMedia||!window.MediaRecorder){onToast('Microphone unavailable. You can upload an audio file.','⚠️');return;}
    setStarting(true);
    let stream;
    try{
      stream=await navigator.mediaDevices.getUserMedia({audio:true});
      if(!mounted.current){stream.getTracks().forEach(track=>track.stop());return;}
      const instance=new MediaRecorder(stream);
      const chunks=[];
      instance.ondataavailable=e=>chunks.push(e.data);
      instance.onstop=()=>{
        clearTimeout(timerRef.current);
        stream.getTracks().forEach(track=>track.stop());
        if(mounted.current){setAudio(new Blob(chunks,{type:instance.mimeType}));setRecording(false);}
      };
      instance.onerror=()=>{
        clearTimeout(timerRef.current);stream.getTracks().forEach(track=>track.stop());
        if(mounted.current){setRecording(false);onToast('Recording failed. Try uploading audio.','⚠️');}
      };
      instance.start();
      recorder.current=instance;
      setRecording(true);
      timerRef.current=setTimeout(()=>{if(instance.state==='recording')instance.stop();},60000);
    }catch(e){stream?.getTracks().forEach(track=>track.stop());onToast('Microphone access failed: '+e.message,'⚠️');}
    finally{if(mounted.current)setStarting(false);}
  }
  function next(){
    if(recording||starting){onToast('Finish recording to continue.','⚠️');return;}
    if(step===1&&title.trim().length<3){onToast('Enter a title with at least 3 characters.','⚠️');return;}
    if(step===2){
      if(location.trim().length<2){onToast('Enter a location label.','⚠️');return;}
      if(!coords.lat||!coords.lng||!Number.isFinite(Number(coords.lat))||!Number.isFinite(Number(coords.lng))||Math.abs(Number(coords.lat))>90||Math.abs(Number(coords.lng))>180){onToast('Choose the issue on the map, use GPS, or enter valid coordinates.','⚠️');return;}
      if(!desc.trim()&&!audio&&!imageDataUrl&&!transcript.trim()){onToast('Add a description, photo, or voice recording.','⚠️');return;}
    }
    if(step===3){submit();return;}
    setStep(s=>s+1);
  }
  async function submit(){
    if(!currentUser){onNavigate('auth');return;}
    if(busy)return;
    setBusy(true);
    try{
      await complaints.add({title,description:desc,category,location,lat:Number(coords.lat),lng:Number(coords.lng),photo:imageDataUrl,audio:await encode(audio),transcript,language,share});
      setStep('success');onToast('Report submitted! +100 XP','🎉');await onChanged();
    }catch(e){onToast(e.message,'⚠️');}
    finally{setBusy(false);}
  }
  function reset(){
    setStep(1);setCategory('');setTitle('');setDesc('');setLocation('');setCoords({lat:'',lng:''});
    setImageDataUrl(null);setAudio(null);setTranscript('');setShare(false);
  }
  function useCurrentLocation(){
    if(!navigator.geolocation||settings.get().locationSharing===false){onToast('GPS unavailable or disabled in Profile.','⚠️');return;}
    navigator.geolocation.getCurrentPosition(p=>{
      const lat=p.coords.latitude.toFixed(6),lng=p.coords.longitude.toFixed(6);
      setCoords({lat,lng});setLocation(value=>value||`Lat ${lat}, Lng ${lng}`);onToast('Current location added','✅');
    },()=>onToast('Location unavailable. Enter coordinates manually.','⚠️'),{enableHighAccuracy:true,timeout:10000});
  }
  const meta = category ? categoryMeta(category) : null;

  if (step === 'success') {
    return (
      <div className="flex flex-col items-center justify-center h-full bg-[#F5F4FF] dark:bg-[#0F0E1A] px-6 text-center">
        <div className="animate-success-pop w-24 h-24 rounded-full bg-gradient-to-br from-[#43E0A2] to-[#22c55e] flex items-center justify-center text-5xl mb-6 shadow-2xl shadow-emerald-500/30">
          ✅
        </div>
        <h2 className="font-syne font-extrabold text-[26px] text-gray-900 dark:text-white mb-3 animate-fade-up" style={{ animationDelay: '0.3s' }}>
          Report Submitted!
        </h2>
        <p className="text-[15px] text-gray-500 dark:text-gray-400 leading-relaxed mb-8 animate-fade-up" style={{ animationDelay: '0.4s' }}>
          Your complaint has been sent to the city authorities. You earned <strong className="text-[#6C63FF]">+100 XP</strong>!
        </p>
        <div className="w-full animate-fade-up" style={{ animationDelay: '0.5s' }}>
          <button onClick={reset} className="w-full py-4 rounded-2xl bg-gradient-to-r from-[#6C63FF] to-[#8B5CF6] text-white font-syne font-bold text-[16px] active:scale-95 transition-transform shadow-lg shadow-indigo-500/30 mb-3">
            Submit Another Report
          </button>
          <button onClick={() => onNavigate('home')} className="w-full py-4 rounded-2xl bg-gray-100 dark:bg-white/[0.07] text-gray-700 dark:text-gray-300 font-syne font-bold text-[16px] active:scale-95 transition-transform border border-gray-200 dark:border-white/10">
            View All Reports
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col h-full bg-[#F5F4FF] dark:bg-[#0F0E1A] overflow-y-auto">
      {/* Header */}
      <div className="sticky top-0 z-50 bg-[#F5F4FF]/90 dark:bg-[#0F0E1A]/90 backdrop-blur-xl pt-12 pb-4 px-5 border-b border-gray-100 dark:border-white/[0.06]">
        <div className="flex items-center gap-3 mb-4">
          {step > 1 && (
            <button onClick={() => setStep(s => s - 1)} className="w-9 h-9 rounded-2xl bg-gray-100 dark:bg-white/10 flex items-center justify-center active:scale-90">
              <ChevronLeft className="w-5 h-5 text-gray-700 dark:text-gray-200" />
            </button>
          )}
          <h1 className="font-syne font-extrabold text-[20px] text-gray-900 dark:text-white flex-1">
            {step === 1 ? 'What happened?' : step === 2 ? 'Where & Details' : 'Review & Submit'}
          </h1>
          <span className="text-[13px] font-bold text-[#6C63FF] font-syne">{step}/3</span>
        </div>
        {/* Step dots */}
        <div className="flex items-center gap-2">
          {[1,2,3].map(s => (
            <div key={s} className={`transition-all duration-300 rounded-full ${
              s < step ? 'flex-1 h-1.5 bg-[#43E0A2]' :
              s === step ? 'flex-1 h-1.5 bg-[#6C63FF]' :
              'flex-1 h-1.5 bg-gray-200 dark:bg-white/10'
            }`} />
          ))}
        </div>
      </div>

      <div className="flex-1 px-5 py-5 flex flex-col gap-5">
        {/* ── STEP 1 ── */}
        {step === 1 && (
          <div className="animate-fade-up flex flex-col gap-5">
            {/* Category */}
            <div>
              <label className="block text-[11px] font-bold text-gray-400 uppercase tracking-widest font-syne mb-3">Select Category</label>
              <div className="grid grid-cols-4 gap-2">
                {[{id:'',emoji:'✨',label:'Suggest'},...CATEGORIES].map(c => (
                  <button
                    key={c.id}
                    onClick={() => setCategory(c.id)}
                    className={`flex flex-col items-center gap-1.5 py-3 rounded-2xl border transition-all active:scale-95
                      ${category === c.id
                        ? 'bg-indigo-500/10 border-indigo-400/40 shadow-lg shadow-indigo-500/15'
                        : 'bg-white dark:bg-white/[0.05] border-gray-200 dark:border-white/10'
                      }`}
                  >
                    <span className="text-2xl">{c.emoji}</span>
                    <span className={`text-[10px] font-bold font-syne ${category === c.id ? 'text-[#6C63FF]' : 'text-gray-500 dark:text-gray-400'}`}>{c.label}</span>
                  </button>
                ))}
              </div>
            </div>

            <label className="text-sm text-gray-600 dark:text-gray-300">Report language
              <select className={field} value={language} onChange={e=>setLanguage(e.target.value)}>
                <option value="en">English</option><option value="ta">தமிழ்</option><option value="hi">हिन्दी</option><option value="other">Other</option>
              </select>
            </label>
            {/* Title */}
            <div>
              <label className="block text-[11px] font-bold text-gray-400 uppercase tracking-widest font-syne mb-2">{labels[language][0]} *</label>
              <input
                aria-label={labels[language][0]} maxLength={150} value={title}
                onChange={e => setTitle(e.target.value)}
                placeholder="e.g. Large pothole on Main Street"
                className="w-full bg-white dark:bg-white/[0.07] border border-gray-200 dark:border-white/10 rounded-2xl px-4 py-3.5 text-[14px] text-gray-900 dark:text-white placeholder-gray-400 outline-none focus:border-[#6C63FF] transition-colors"
              />
            </div>

            {/* Description */}
            <div>
              <label className="block text-[11px] font-bold text-gray-400 uppercase tracking-widest font-syne mb-2">{labels[language][1]}</label>
              <textarea
                aria-label={labels[language][1]} maxLength={4000} value={desc}
                onChange={e => setDesc(e.target.value)}
                placeholder="Describe the issue in detail..."
                rows={3}
                className="w-full bg-white dark:bg-white/[0.07] border border-gray-200 dark:border-white/10 rounded-2xl px-4 py-3.5 text-[14px] text-gray-900 dark:text-white placeholder-gray-400 outline-none focus:border-[#6C63FF] transition-colors resize-none"
              />
              {/* Voice btn */}
              <button
                onClick={handleVoice} disabled={starting}
                className={`mt-2 w-full flex items-center justify-center gap-2 py-3.5 rounded-2xl border transition-all active:scale-95
                  ${recording
                    ? 'bg-red-500/10 border-red-400/40 text-red-500'
                    : 'bg-indigo-500/8 border-indigo-400/20 text-[#6C63FF]'
                  }`}
              >
                <div className={`relative ${recording ? 'animate-pulse-ring' : ''}`}>
                  <Mic className="w-5 h-5" />
                </div>
                <span className="font-syne font-bold text-[14px]">
                  {recording ? '🔴 Listening... Tap to stop' : '🎙️ Voice Description'}
                </span>
              </button>
              <label className="block mt-3 text-sm text-gray-500">Upload voice recording
                <input type="file" accept="audio/*,.webm,.m4a" className={field} onChange={e=>setAudio(e.target.files[0]||null)}/>
              </label>
              {audio&&<p className="text-sm text-indigo-500 mt-2">Voice evidence attached. <button className="underline" onClick={()=>setAudio(null)}>Remove</button></p>}
              <label className="block mt-3 text-sm text-gray-500">Voice transcript (optional)
                <textarea className={field} maxLength={4000} value={transcript} onChange={e=>setTranscript(e.target.value)}/>
              </label>
            </div>
          </div>
        )}

        {/* ── STEP 2 ── */}
        {step === 2 && (
          <div className="animate-fade-up flex flex-col gap-5">
            {/* Location */}
            <div>
              <label className="block text-[11px] font-bold text-gray-400 uppercase tracking-widest font-syne mb-2">{labels[language][2]} *</label>
              <div className="relative">
                <MapPin className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
                <input
                  aria-label={labels[language][2]} maxLength={200} value={location}
                  onChange={e => setLocation(e.target.value)}
                  placeholder="e.g. 123 Main St, near the park"
                  className="w-full pl-11 pr-4 bg-white dark:bg-white/[0.07] border border-gray-200 dark:border-white/10 rounded-2xl py-3.5 text-[14px] text-gray-900 dark:text-white placeholder-gray-400 outline-none focus:border-[#6C63FF] transition-colors"
                />
              </div>
              <button
                onClick={useCurrentLocation}
                className="mt-2 w-full flex items-center justify-center gap-2 py-3 rounded-2xl bg-gray-100 dark:bg-white/[0.07] border border-gray-200 dark:border-white/10 text-[13px] font-semibold text-gray-600 dark:text-gray-300 active:scale-95 transition-transform"
              >
                <MapPin className="w-4 h-4 text-[#6C63FF]" />
                Use Current Location (GPS)
              </button>
            </div>

            <IssueLocationPicker coords={coords} onPick={point=>setCoords({lat:point.lat.toFixed(6),lng:point.lng.toFixed(6)})}/>
            <div className="grid grid-cols-2 gap-2">
              {['lat','lng'].map((key,i)=><label key={key} className="text-xs text-gray-500">{i?'Longitude':'Latitude'}
                <input className={field} type="number" step="any" value={coords[key]} onChange={e=>setCoords({...coords,[key]:e.target.value})}/>
              </label>)}
            </div>
            <label className="flex gap-2 items-start text-sm text-gray-700 dark:text-gray-300">
              <input type="checkbox" checked={share} onChange={e=>setShare(e.target.checked)}/>
              Share with the community, including my display name, report location and photos
            </label>
            {/* Photo */}
            <div>
              <label className="block text-[11px] font-bold text-gray-400 uppercase tracking-widest font-syne mb-2">Add Photo</label>
              <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={handleImage} />
              {imageDataUrl ? (
                <div className="relative rounded-2xl overflow-hidden h-40">
                  <img src={imageDataUrl} alt="preview" className="w-full h-full object-cover" />
                  <div className="absolute top-2 right-2 flex gap-2">
                    <button
                      onClick={() => fileRef.current?.click()}
                      className="h-7 px-2 rounded-full bg-black/60 text-white text-[11px] font-bold font-syne"
                    >
                      Change
                    </button>
                    <button
                      onClick={() => setImageDataUrl(null)}
                      className="w-7 h-7 rounded-full bg-black/60 flex items-center justify-center text-white text-lg leading-none"
                    >×</button>
                  </div>
                </div>
              ) : (
                <button
                  onClick={() => fileRef.current.click()}
                  className="w-full flex flex-col items-center gap-2 py-8 rounded-2xl border-2 border-dashed border-indigo-300/40 dark:border-indigo-500/30 bg-indigo-500/5 active:scale-[0.98] transition-transform"
                >
                  <div className="w-12 h-12 rounded-2xl bg-indigo-500/10 flex items-center justify-center">
                    <Camera className="w-6 h-6 text-[#6C63FF]" />
                  </div>
                  <span className="font-syne font-bold text-[14px] text-[#6C63FF]">Add Photo</span>
                  <span className="text-[12px] text-gray-400">Tap to upload · Optional</span>
                </button>
              )}
            </div>
          </div>
        )}

        {/* ── STEP 3 ── */}
        {step === 3 && (
          <div className="animate-fade-up flex flex-col gap-4">
            <p className="text-[14px] text-gray-500 dark:text-gray-400">Review your report before submitting:</p>

            {/* Preview card */}
            <div className="bg-white dark:bg-white/[0.06] border border-gray-200 dark:border-white/10 rounded-3xl overflow-hidden shadow-sm">
              {imageDataUrl ? (
                <img src={imageDataUrl} className="w-full h-44 object-cover" alt="" />
              ) : (
                <div className={`h-44 bg-gradient-to-br ${meta?.color || 'from-gray-800 to-gray-700'} flex items-center justify-center`}>
                  <span className="text-6xl">{meta?.emoji || '📍'}</span>
                </div>
              )}
              <div className="p-4">
                <div className="flex items-center gap-2 mb-2">
                  <span className="text-[11px] font-bold text-gray-400 font-syne uppercase tracking-wider bg-gray-100 dark:bg-white/10 px-2.5 py-1 rounded-full">{meta?.label||"Auto category"}</span>
                  <span className="text-[11px] text-[#6C63FF] font-bold">Severity assessed on submission</span>
                </div>
                <h3 className="font-syne font-bold text-[15px] text-gray-900 dark:text-white mb-1">{title}</h3>
                {desc && <p className="text-[13px] text-gray-500 dark:text-gray-400 mb-2 line-clamp-2">{desc}</p>}
                <div className="flex items-center gap-1 text-[12px] text-gray-400">
                  <MapPin className="w-3.5 h-3.5" />
                  <span>{location}</span>
                </div>
              </div>
            </div>

            {/* Confirmation notice */}
            <div className="flex gap-3 p-4 bg-emerald-500/8 border border-emerald-400/20 rounded-2xl">
              <CheckCircle className="w-5 h-5 text-[#43E0A2] flex-shrink-0 mt-0.5" />
              <div>
                <div className="font-syne font-bold text-[13px] text-[#43E0A2] mb-1">Ready to Submit</div>
                <div className="text-[12px] text-gray-500 dark:text-gray-400 leading-relaxed">
                  Your report will be reviewed and forwarded to the relevant city department. You'll earn <strong className="text-[#6C63FF]">+100 XP</strong>.
                </div>
              </div>
            </div>

            {!currentUser && (
              <div className="flex gap-3 p-4 bg-yellow-400/8 border border-yellow-400/20 rounded-2xl">
                <AlertCircle className="w-5 h-5 text-yellow-400 flex-shrink-0 mt-0.5" />
                <div className="text-[13px] text-yellow-600 dark:text-yellow-400 font-medium">Please log in to submit your report.</div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* CTA */}
      <div className="sticky bottom-0 px-5 pt-3 pb-6 bg-[#F5F4FF]/95 dark:bg-[#0F0E1A]/95 backdrop-blur-xl border-t border-gray-100 dark:border-white/[0.06]">
        <button
          onClick={next} disabled={busy}
          className="w-full flex items-center justify-center gap-2 py-4 rounded-2xl font-syne font-bold text-[16px] text-white active:scale-95 transition-all duration-200 shadow-xl shadow-indigo-500/30"
          style={{ background: 'linear-gradient(135deg, #6C63FF, #8B5CF6)' }}
        >
          {step === 3 ? (
            <><CheckCircle className="w-5 h-5" /> {busy?"Submitting…":"Submit Report"}</>
          ) : (
            <>Continue <ChevronRight className="w-5 h-5" /></>
          )}
        </button>
      </div>
    </div>
  );
}
