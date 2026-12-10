import { useState, useEffect, useCallback, useRef } from 'react';
import { api, auth, refreshData } from './storage/db';
import { useTheme, useToast } from './hooks';
import BottomNav from './components/BottomNav';
import Toast from './components/Toast';
import AIFab from './components/AIFab';
import AuthScreen from './screens/AuthScreen';
import HomeScreen from './screens/HomeScreen';
import MapScreen from './screens/MapScreen';
import ReportScreen from './screens/ReportScreen';
import ActivityScreen from './screens/ActivityScreen';
import ProfileScreen from './screens/ProfileScreen';
import AuthorityScreen from './screens/AuthorityScreen';
import NotificationsScreen from './screens/NotificationsScreen';

export default function App() {
  const [epoch,setEpoch]=useState(0);
  const [tab,setTab]=useState('home');
  const [user,setUser]=useState(null);
  const [showAuth,setShowAuth]=useState(false);
  const [ready,setReady]=useState(false);
  const [notifications,setNotifications]=useState([]);
  const pending=useRef(0);
  const {toasts,show:toast}=useToast();
  useTheme();

  const refresh=useCallback(async()=>{
    const run=++pending.current;
    const current=await refreshData();
    const notes=current?await api('/notifications'):[];
    if(run===pending.current){setUser(current);setNotifications(notes);}
  },[]);
  useEffect(()=>{
    refresh().catch(e=>toast(e.message,'⚠️')).finally(()=>setReady(true));
  },[refresh,toast]);

  async function handleAuth(u){
    await refresh();setShowAuth(false);
    toast(`Welcome, ${u.name.split(' ')[0]}!`,'🎊');
  }
  async function handleLogout(){
    try{
      await auth.logout();setEpoch(e=>e+1);setTab('home');setUser(null);setNotifications([]);await refresh();toast('Signed out','👋');
    }catch(e){toast(e.message,'⚠️');}
  }
  function handleNavigate(page){
    if(page==='auth'){setShowAuth(true);return;}
    setTab(page);
    if(page==='home'||page==='activity'||page==='notifications')refresh().catch(e=>toast(e.message,'⚠️'));
  }
  const screenProps={currentUser:user,onToast:toast,onNavigate:handleNavigate,onChanged:refresh,
    unread:notifications.filter(n=>!n.read).length};
  return (
    <div className={`relative w-full ${user?.role==='authority'?'max-w-6xl':'max-w-[430px]'} mx-auto h-dvh min-h-dvh overflow-hidden bg-[#F5F4FF] dark:bg-[#0F0E1A] flex flex-col`} style={{boxShadow:'0 0 80px rgba(0,0,0,0.25)'}}>
      {!ready?<p role="status" className="p-6 text-[#6C63FF]">Connecting to CivicLens…</p>:user?.role==='authority'?
        <AuthorityScreen {...screenProps} onLogout={handleLogout}/>:<>
        {showAuth&&!user&&<div className="absolute inset-0 z-[4000] overflow-y-auto">
          <AuthScreen onAuth={handleAuth}/>
          <button aria-label="Close sign in" onClick={()=>setShowAuth(false)} className="absolute top-4 right-4 z-[4001] w-9 h-9 rounded-full bg-black/30 text-white text-xl">×</button>
        </div>}
        <div className="flex-1 relative overflow-hidden pb-safe" style={{paddingBottom:'calc(72px + env(safe-area-inset-bottom, 0px))'}}>
          <div key={epoch} className={`absolute inset-0 ${tab==='home'||tab==='map'?'bottom-[150px]':'bottom-[72px]'}`}>
            <PageSlot active={tab==='home'}><HomeScreen {...screenProps}/></PageSlot>
            <PageSlot active={tab==='map'}><MapScreen {...screenProps}/></PageSlot>
            <PageSlot active={tab==='report'}><ReportScreen {...screenProps}/></PageSlot>
            <PageSlot active={tab==='activity'}><ActivityScreen {...screenProps}/></PageSlot>
            <PageSlot active={tab==='profile'}><ProfileScreen {...screenProps} onLogout={handleLogout}/></PageSlot>
            <PageSlot active={tab==='notifications'}><NotificationsScreen items={notifications} {...screenProps}/></PageSlot>
          </div>
        </div>
        <BottomNav active={tab} onChange={handleNavigate}/>
        {(tab==='home'||tab==='map')&&<AIFab/>}
        </>}
      <Toast toasts={toasts}/>
    </div>
  );
}

function PageSlot({active,children}){
  return <div className={`absolute inset-0 flex flex-col transition-all duration-300 ${active?'opacity-100 translate-y-0':'invisible opacity-0 pointer-events-none translate-y-4'}`} aria-hidden={!active}>{children}</div>;
}
