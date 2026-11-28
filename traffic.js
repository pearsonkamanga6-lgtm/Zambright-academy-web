/* ZamBright privacy-minimised, best-effort traffic counters. No identity or application data. */
(function(){
"use strict";
const cfg=window.ZAMBRIGHT_CONFIG||{};
if(!cfg.supabaseUrl||!cfg.supabasePublishableKey||window.top!==window.self||navigator.doNotTrack==="1"||navigator.globalPrivacyControl===true)return;
if(!window.crypto||!crypto.randomUUID||!window.supabase?.createClient)return;
const transport=window.supabase.createClient(cfg.supabaseUrl,cfg.supabasePublishableKey,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false,storageKey:"zb-traffic-auth"},global:{fetch:(url,opts)=>fetch(url,{...opts,keepalive:true})}});
const routes=new Set(["home","services","library","packages","teacher-services","education-opportunities","academic-support","homework-support","loans","partners","articles","contact","privacy","practice","science","subject","subjects","teachers"]);
let session,source="direct",campaign="",lastUrl="",lastHit=new Map();
const ownerKey="zb_owner_analytics_excluded_v1";
function excluded(){try{return localStorage.getItem(ownerKey)==="1";}catch(_){return false;}}
let eligibility=excluded()?"excluded":"pending",pending=[];
const params=new URLSearchParams(location.search);
try{
 session=sessionStorage.getItem("zb_traffic_session_v1")||crypto.randomUUID();
 sessionStorage.setItem("zb_traffic_session_v1",session);
}catch(_){session=crypto.randomUUID();}
function knownSource(s){s=String(s||"").toLowerCase();return /^(facebook|fb|facebook\.com)$/.test(s)?"facebook":/^(whatsapp|wa)$/.test(s)?"whatsapp":/^(google|google\.com)$/.test(s)?"google":/^(instagram|ig)$/.test(s)?"instagram":s?"other":"direct";}
let incoming=params.get("utm_source"), ref="";
try{ref=new URL(document.referrer).hostname.toLowerCase()}catch(_){}
const own=ref===location.hostname;
if(incoming)source=knownSource(incoming);
else if(!own&&ref)source=/(^|\.)facebook\.com$|(^|\.)fb\.com$/.test(ref)?"facebook":/(^|\.)whatsapp\.com$/.test(ref)?"whatsapp":/(^|\.)google\.[a-z.]+$/.test(ref)?"google":/(^|\.)instagram\.com$/.test(ref)?"instagram":"other";
const tag=params.get("utm_campaign")||"";
if(/^[A-Za-z0-9_-]{1,80}$/.test(tag))campaign=tag;
try{if(!incoming&&(own||!ref)){source=sessionStorage.getItem("zb_traffic_source_v1")||source;campaign=sessionStorage.getItem("zb_traffic_campaign_v1")||campaign;}sessionStorage.setItem("zb_traffic_source_v1",source);sessionStorage.setItem("zb_traffic_campaign_v1",campaign);}catch(_){}
if(!["facebook","whatsapp","google","instagram","other","direct"].includes(source))source="direct";
if(!/^[A-Za-z0-9_-]{0,80}$/.test(campaign))campaign="";
function route(){const p=new URLSearchParams(location.search),v=p.get("view")||p.get("service")||"home";return routes.has(v)?v:"home";}
function record(event_type,provider_id=null){
 if(eligibility==="excluded"||excluded())return;
 if(eligibility!=="visitor"){if(pending.length<50)pending.push([event_type,provider_id]);return;}

 const key=event_type+"|"+route()+"|"+(provider_id||"");
 const now=Date.now();if(event_type!=="page_view"&&now-(lastHit.get(key)||0)<800)return;
 lastHit.set(key,now);
 const event={event_id:crypto.randomUUID(),session_id:session,event_type,page_key:route(),source,campaign,provider_id};
 try{transport.from("zambright_traffic_events").insert(event).then(({error})=>{if(error)console.warn("ZamBright analytics:",error.code||"write unavailable");}).catch(()=>{});}catch(_){}
}
function view(){if(lastUrl===location.pathname+location.search)return;lastUrl=location.pathname+location.search;record("page_view");}
function setEligibility(isVisitor){
 eligibility=isVisitor&&!excluded()?"visitor":"excluded";
 const queued=pending;pending=[];
 if(eligibility==="visitor")queued.forEach(args=>record(...args));
}
window.ZamBrightTraffic={record,view,setEligibility};
window.addEventListener("storage",e=>{if(e.key===ownerKey&&e.newValue==="1")setEligibility(false);});
function handleClick(e){if(!e.isTrusted||(e.type==="auxclick"&&e.button!==1))return;const a=e.target.closest&&e.target.closest("a[href]");if(!a)return;if(a.dataset.zbProvider){record("referral_click",a.dataset.zbProvider);return;}try{const u=new URL(a.href);if(u.protocol==="https:"&&u.hostname==="chat.whatsapp.com"&&u.pathname==="/Fn9UQ1FhJX14oe7x4KWYbm"&&a.dataset.zbWhatsappGroup==="academy")record("whatsapp_group_click");else if(u.hostname==="wa.me"||u.hostname==="api.whatsapp.com")record("whatsapp_click");}catch(_){} }
document.addEventListener("click",handleClick,true);document.addEventListener("auxclick",handleClick,true);
window.addEventListener("popstate",view);
view();
})();