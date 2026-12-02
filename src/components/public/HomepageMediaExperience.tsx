"use client";
import {useCallback,useEffect,useMemo,useRef,useState} from "react";
type MediaItem={_id?:string;url:string;kind:"image"|"video";alt?:string;durationSeconds?:number;videoCutoffSeconds?:number;repeatCount?:number;focalX?:number;focalY?:number};
type Collection={items:MediaItem[];enabled:boolean;name:string};
type Props={settings:{enabled?:boolean;countdownEnabled?:boolean;countdownVisible?:boolean;launchDate?:string|Date|null;title?:string;description?:string;countdownLabel?:string;countdownStatusLabel?:string;countdownYearsLabel?:string;countdownMonthsLabel?:string;countdownDaysLabel?:string;countdownHoursLabel?:string;countdownMinutesLabel?:string;countdownSecondsLabel?:string;videoUrl?:string;flyerUrl?:string;afterLaunchVideoUrl?:string;afterLaunchFlyerUrl?:string;flyerSeconds?:number;flyerDurationMinutes?:number;flyerDurationSeconds?:number;videoAudioEnabled?:boolean;videoDurationHours?:number;videoDurationMinutes?:number;videoDurationSeconds?:number;useVideoDurationOverride?:boolean}};
function cloudinaryTransform(url:string,resourceType:"image"|"video",transforms:string[]){
 const marker=`/${resourceType}/upload/`;
 if(!url.includes("res.cloudinary.com")||!url.includes(marker))return url;
 const at=url.indexOf(marker),before=url.slice(0,at+marker.length),after=url.slice(at+marker.length);
 const first=after.split("/")[0];
 const isTransform=/^(?:f_|q_|ac_|vc_|c_|w_|h_|dpr_|e_|fl_)/.test(first);
 const existing=isTransform?first.split(","):[];
 const rest=isTransform?after.slice(first.length+1):after;
 return before+[...new Set([...existing,...transforms])].join(",")+"/"+rest;
}
function optimizedImageUrl(url:string){return cloudinaryTransform(url,"image",["w_1600","h_1000","c_limit","f_auto","q_auto"])}
function silentVideoUrl(url:string){return cloudinaryTransform(url,"video",["f_auto","q_auto","ac_none"])}
const mediaPreloadCache=new Map<string,Promise<boolean>>();
function preloadMedia(item:MediaItem):Promise<boolean>{
 const cached=mediaPreloadCache.get(item.url);if(cached)return cached;
 const promise=new Promise<boolean>(resolve=>{
  let settled=false;const finish=(ok:boolean)=>{if(settled)return;settled=true;window.clearTimeout(timeout);resolve(ok)};
  const timeout=window.setTimeout(()=>finish(false),20000);
  if(item.kind==="image"){
   const image=new Image();image.decoding="async";image.onload=()=>{const decoded=image.decode?.();if(decoded)void decoded.then(()=>finish(true)).catch(()=>finish(false));else finish(true)};image.onerror=()=>finish(false);image.src=optimizedImageUrl(item.url);
  }else{
   const video=document.createElement("video");video.muted=true;video.playsInline=true;video.preload="auto";video.onloadeddata=()=>finish(true);video.onerror=()=>finish(false);video.src=silentVideoUrl(item.url);video.load();
  }
 });
 mediaPreloadCache.set(item.url,promise);
 promise.then(ok=>{if(!ok)mediaPreloadCache.delete(item.url)});
 return promise;
}
function suppressMediaSession(){if(!("mediaSession" in navigator))return;const ms=navigator.mediaSession;try{ms.metadata=null;ms.playbackState="none";for(const action of ["play","pause","seekbackward","seekforward","previoustrack","nexttrack","stop","seekto"] as MediaSessionAction[]){try{ms.setActionHandler(action,null)}catch{}}}catch{}}
function addMonths(date:Date,months:number){const next=new Date(date),day=next.getUTCDate();next.setUTCDate(1);next.setUTCMonth(next.getUTCMonth()+months);const last=new Date(Date.UTC(next.getUTCFullYear(),next.getUTCMonth()+1,0)).getUTCDate();next.setUTCDate(Math.min(day,last));return next}
function remainingTime(target:number,now:number){let cursor=new Date(now),years=0;while(years<100){const n=new Date(Date.UTC(cursor.getUTCFullYear()+1,cursor.getUTCMonth(),cursor.getUTCDate(),cursor.getUTCHours(),cursor.getUTCMinutes(),cursor.getUTCSeconds()));if(n.getTime()>target)break;cursor=n;years++}let months=0;while(months<12){const n=addMonths(cursor,1);if(n.getTime()>target)break;cursor=n;months++}let total=Math.max(0,Math.floor((target-cursor.getTime())/1000));const days=Math.floor(total/86400);total%=86400;const hours=Math.floor(total/3600);total%=3600;const minutes=Math.floor(total/60);total%=60;return{years,months,days,hours,minutes,seconds:total}}
export default function HomepageMediaExperience({settings}:Props){
 const [now,setNow]=useState<number|null>(null),[launch,setLaunch]=useState<Collection|null>(null),[permanent,setPermanent]=useState<Collection|null>(null),[index,setIndex]=useState(0);
 const videoRef=useRef<HTMLVideoElement>(null),sectionRef=useRef<HTMLElement|null>(null),videoFinished=useRef(false);
 const target=useMemo(()=>settings.launchDate?new Date(settings.launchDate).getTime():0,[settings.launchDate]),hasTarget=Boolean(target&&Number.isFinite(target)),countdownEnabled=settings.countdownEnabled!==false;
 const afterTarget=hasTarget&&now!==null&&now>=target;
 useEffect(()=>{let active=true;Promise.all(["launch","permanent"].map(key=>fetch("/api/media/collections?key="+key,{cache:"no-store"}).then(r=>r.json()).catch(()=>({collections:[]})))).then(([a,b])=>{if(active){setLaunch(a.collections?.[0]||(a.hasCollection?{enabled:false,items:[],name:"Launch Media"}:null));setPermanent(b.collections?.[0]||(b.hasCollection?{enabled:false,items:[],name:"Permanent Media"}:null))}});return()=>{active=false}},[]);
 useEffect(()=>{if(!hasTarget)return;const sync=()=>setNow(Date.now());const frame=window.requestAnimationFrame(sync);const id=window.setInterval(sync,1000);return()=>{window.cancelAnimationFrame(frame);clearInterval(id)}},[settings.enabled,countdownEnabled,hasTarget,target]);
 useEffect(()=>{suppressMediaSession();return()=>suppressMediaSession()},[]);
 const fallback=useMemo<MediaItem[]>(()=>{const rows:MediaItem[]=[];if(settings.videoUrl)rows.push({kind:"video",url:settings.videoUrl,videoCutoffSeconds:settings.useVideoDurationOverride?((settings.videoDurationHours||0)*3600+(settings.videoDurationMinutes||0)*60+(settings.videoDurationSeconds||0)):0});if(settings.flyerUrl)rows.push({kind:"image",url:settings.flyerUrl,durationSeconds:(settings.flyerDurationMinutes||0)*60+(settings.flyerDurationSeconds??settings.flyerSeconds??8)});return rows},[settings]);
 const afterFallback=useMemo<MediaItem[]>(()=>{const rows:MediaItem[]=[];if(settings.afterLaunchVideoUrl)rows.push({kind:"video",url:settings.afterLaunchVideoUrl});if(settings.afterLaunchFlyerUrl)rows.push({kind:"image",url:settings.afterLaunchFlyerUrl,durationSeconds:8});return rows},[settings]);
 const items=afterTarget?(permanent?(permanent.enabled?permanent.items:[]):afterFallback):(launch?(launch.enabled?launch.items:[]):fallback);
 const current=items.length?items[index%items.length]:null;
 const mediaKey=`${afterTarget?"permanent":"launch"}:${current?.url||"empty"}:${index}`;
 const [repeatState,setRepeatState]=useState<{key:string;value:number}>({key:mediaKey,value:0});
 const repeat=repeatState.key===mediaKey?repeatState.value:0;
 const setRepeat=useCallback((next:number|((value:number)=>number))=>setRepeatState((currentState)=>({key:mediaKey,value:typeof next==="function"?next(currentState.key===mediaKey?currentState.value:0):next})),[mediaKey]);
 const [readyState,setReadyState]=useState<{key:string;ready:boolean}>({key:"",ready:false});
 const [mediaUnavailable,setMediaUnavailable]=useState(false);
 const currentReady=readyState.key===mediaKey&&readyState.ready;
 const advance=useCallback(async()=>{
  if(!items.length){setMediaUnavailable(true);return}
  const start=(index+1)%items.length;
  for(let offset=0;offset<items.length;offset++){
   const nextIndex=(start+offset)%items.length;
   const next=items[nextIndex];
   if(await preloadMedia(next)){
    setReadyState({key:`${afterTarget?"permanent":"launch"}:${next.url}:${nextIndex}`,ready:true});
    setMediaUnavailable(false);setIndex(nextIndex);return;
   }
  }
  setMediaUnavailable(true);
 },[index,items,afterTarget]);
 useEffect(()=>{if(!current)return;let active=true;void preloadMedia(current).then(ok=>{if(!active)return;setReadyState({key:mediaKey,ready:ok});if(ok)setMediaUnavailable(false);else void advance()});return()=>{active=false}},[mediaKey,current?.url,current?.kind,advance]);
 useEffect(()=>{if(items.length<2)return;const next=items[(index+1)%items.length];if(next)void preloadMedia(next)},[items,index]);
 useEffect(()=>{if(!current||current.kind!=="video"||!sectionRef.current)return;const video=videoRef.current;if(!video)return;const observer=new IntersectionObserver(entries=>{if(entries[0]?.intersectionRatio>=0.25){void video.play().catch(()=>{})}else video.pause()},{threshold:[0,0.25]});observer.observe(sectionRef.current);return()=>{observer.disconnect();video.pause()}},[current]);
 useEffect(()=>{videoFinished.current=false},[current?.url,index,repeat]);
 const finishVideo=useCallback((video?:HTMLVideoElement)=>{if(videoFinished.current)return;videoFinished.current=true;const max=Math.max(1,current?.repeatCount||1);if(repeat+1<max){setRepeat(v=>v+1);if(video){video.currentTime=0;void video.play().catch(advance)}}else advance()},[current,repeat,advance]);

 useEffect(()=>{if(!current||current.kind!=="image"||!currentReady)return;const t=window.setTimeout(()=>{if(repeat+1<Math.max(1,current.repeatCount||1))setRepeat(v=>v+1);else advance()},Math.max(1,current.durationSeconds||8)*1000);return()=>clearTimeout(t)},[current,advance,repeat,currentReady]);
 const countdown=settings.enabled&&countdownEnabled&&hasTarget&&now!==null&&!afterTarget?remainingTime(target,now):null;
 if(!settings.enabled&&!permanent?.enabled&&!launch?.enabled)return null;
 const units=countdown?[[settings.countdownYearsLabel||"YEARS",countdown.years],[settings.countdownMonthsLabel||"MONTHS",countdown.months],[settings.countdownDaysLabel||"DAYS",countdown.days],[settings.countdownHoursLabel||"HOURS",countdown.hours],[settings.countdownMinutesLabel||"MINUTES",countdown.minutes],[settings.countdownSecondsLabel||"SECONDS",countdown.seconds]] as const:[];
 if(!current&&!countdown)return null;
 return <section ref={sectionRef} className="homepage-launch relative overflow-hidden border-y border-white/10 px-4 py-12 sm:px-8 sm:py-16" aria-label={afterTarget?"TGO permanent media":"TGO launch media"}><div className="homepage-launch-glow" aria-hidden="true"/><div className="relative mx-auto max-w-6xl">
 {(settings.title||settings.description)&&<div className="mx-auto max-w-3xl text-center"><span className="eyebrow-label">{afterTarget?"TGO DEVSTUDIO":"A TGO moment"}</span>{settings.title&&<h2 className="heading-premium mt-4 text-3xl font-bold brand-gradient-text sm:text-5xl">{settings.title}</h2>}{settings.description&&<p className="mx-auto mt-4 max-w-2xl text-sm leading-7 text-neutral-300 sm:text-base">{settings.description}</p>}</div>}
 {current&&<div className="homepage-media-frame mx-auto mt-9 overflow-hidden"><div className="homepage-media-topline"><span>{afterTarget?"PERMANENT MEDIA":"LAUNCH MEDIA"}</span><span><i/> TGO DEVSTUDIO</span></div><div className="relative aspect-video w-full overflow-hidden bg-[#0A102A]">{!currentReady?(mediaUnavailable?<div className="flex h-full min-h-48 items-center justify-center bg-gradient-to-br from-[#17143A] via-[#101A37] to-[#0A102A]"><div className="max-w-md px-5 text-center"><p className="text-xs font-bold tracking-[.18em] text-cyan-200">MEDIA TEMPORARILY UNAVAILABLE</p><p className="mt-2 text-sm text-slate-400">We could not load the next item. The rest of the page remains available.</p></div></div>:<div className="flex h-full min-h-48 items-center justify-center bg-gradient-to-br from-[#17143A] via-[#101A37] to-[#0A102A]"><div className="text-center"><span className="mx-auto block h-7 w-7 animate-spin rounded-full border-2 border-cyan-300/30 border-t-cyan-300"/><p className="mt-3 text-xs tracking-widest text-cyan-200/80">PREPARING MEDIA</p></div></div>):current.kind==="video"?<video ref={videoRef} key={`${current.url}:${index}:${repeat}`} src={silentVideoUrl(current.url)} muted playsInline preload="auto" controls={false} controlsList="nodownload noplaybackrate noremoteplayback" disablePictureInPicture disableRemotePlayback onContextMenu={e=>e.preventDefault()} onVolumeChange={e=>{if(!e.currentTarget.muted)e.currentTarget.muted=true}} onPause={()=>suppressMediaSession()} onPlay={()=>suppressMediaSession()} onTimeUpdate={e=>{const cutoff=Number(current.videoCutoffSeconds||0);if(cutoff>0&&e.currentTarget.currentTime>=cutoff){finishVideo(e.currentTarget)}}} onEnded={e=>finishVideo(e.currentTarget)} onError={()=>void advance()} className="block h-full w-full object-contain" style={{objectPosition:`${current.focalX??50}% ${current.focalY??50}%`}}/>:<img src={optimizedImageUrl(current.url)} alt={current.alt||settings.title||"TGO DevStudio media"} loading="eager" decoding="async" fetchPriority="high" onError={()=>void advance()} className="block h-full w-full object-contain" style={{objectPosition:`${current.focalX??50}% ${current.focalY??50}%`}}/>}</div></div>}
 {countdown&&settings.countdownVisible!==false&&<div className="homepage-countdown mx-auto mt-8 max-w-5xl"><div className="homepage-countdown-heading"><span>{settings.countdownLabel||"COUNTDOWN"}</span><span>{settings.countdownStatusLabel||"LIVE TIMER"}</span></div><div className="homepage-countdown-grid">{units.map(([label,value])=><div key={label} className="homepage-countdown-unit"><strong>{String(value).padStart(2,"0")}</strong><span>{label}</span></div>)}</div></div>}
 </div></section>
}
