/* ZamBright privacy-minimised, best-effort traffic counters. No identity or application data. */
(function(){
"use strict";
const cfg=window.ZAMBRIGHT_CONFIG||{};
if(!cfg.supabaseUrl||!cfg.supabasePublishableKey||window.top!==window.self||navigator.doNotTrack==="1"||navigator.globalPrivacyControl===true)return;
if(!window.crypto||!crypto.randomUUID||!window.supabase?.createClient||navigator.webdriver===true||/bot|crawler|spider|headlesschrome|facebookexternalhit|facebookcatalog/i.test(navigator.userAgent||""))return;
const transport=window.supabase.createClient(cfg.supabaseUrl,cfg.supabasePublishableKey,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false,storageKey:"zb-traffic-auth"},global:{fetch:(url,opts)=>fetch(url,{...opts,keepalive:true})}});
const routes=new Set(["home","services","library","packages","teacher-services","education-opportunities","academic-support","homework-support","loans","partners","articles","contact","privacy","practice","science","subject","subjects","teachers"]);
let session,source="direct",campaign="",human=false,seen=new Set();
const ownerKey="zb_owner_analytics_excluded_v1";
function excluded(){try{return localStorage.getItem(ownerKey)==="1";}catch(_){return false;}}
let eligibility=excluded()?"excluded":"pending",pending=[];
const params=new URLSearchParams(location.search);
try{
 const browserKey="zb_traffic_browser_v2";session=localStorage.getItem(browserKey)||crypto.randomUUID();
 if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(session))session=crypto.randomUUID();
 localStorage.setItem(browserKey,session);
 if(localStorage.getItem(browserKey)!==session)return;
}catch(_){return;}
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
function send(event){
 if(eligibility==="excluded"||excluded()||!human)return;
 const key=event.event_type+"|"+(event.event_type==="page_view"?event.page_key:event.event_type==="referral_click"?event.provider_id:event.event_type==="pdf_download"?event.target_key:"");
 if(seen.has(key))return;seen.add(key);
 try{transport.from("zambright_traffic_events").insert(event).then(({error})=>{if(error&&error.code!=="23505"){seen.delete(key);console.warn("ZamBright analytics:",error.code||"write unavailable");}}).catch(()=>seen.delete(key));}catch(_){seen.delete(key);}
}
function record(event_type,provider_id=null,target_key=""){
 if(eligibility==="excluded"||excluded()||!human)return;
 if(event_type==="pdf_download"&&!/^[0-9a-f-]{36}$/i.test(target_key))return;
 const event={event_id:crypto.randomUUID(),session_id:session,event_type,page_key:route(),source,campaign,provider_id,target_key,tracking_version:2};
 if(eligibility!=="visitor"){if(pending.length<50)pending.push(event);return;}
 send(event);
}
function view(){if(human)record("page_view");}
function setEligibility(isVisitor){
 eligibility=isVisitor&&!excluded()?"visitor":"excluded";
 const queued=pending;pending=[];
 if(eligibility==="visitor")queued.forEach(send);
}
function activate(e){
 if(!e.isTrusted||document.visibilityState!=="visible"||eligibility==="excluded"||excluded())return;
 human=true;view();
}
for(const type of ["pointerdown","touchstart","wheel","keydown","click"])document.addEventListener(type,activate,{capture:true,passive:true});
window.ZamBrightTraffic={record,view,setEligibility};
window.addEventListener("storage",e=>{if(e.key===ownerKey&&e.newValue==="1")setEligibility(false);});
function handleClick(e){if(!e.isTrusted||(e.type==="auxclick"&&e.button!==1))return;activate(e);const a=e.target.closest&&e.target.closest("a[href]");if(!a)return;if(a.dataset.zbPdf&&a.origin===location.origin&&a.pathname==="/research-proposals/sample-001-improvised-physics-apparatus.pdf"){record("pdf_download",null,a.dataset.zbPdf);return;}if(a.dataset.zbProvider){record("referral_click",a.dataset.zbProvider);return;}try{const u=new URL(a.href);if(u.protocol==="https:"&&u.hostname==="chat.whatsapp.com"&&u.pathname==="/Fn9UQ1FhJX14oe7x4KWYbm"&&a.dataset.zbWhatsappGroup==="academy")record("whatsapp_group_click");else if(u.hostname==="wa.me"||u.hostname==="api.whatsapp.com")record("whatsapp_click");}catch(_){} }
document.addEventListener("click",handleClick,true);document.addEventListener("auxclick",handleClick,true);
window.addEventListener("popstate",view);
view();
})();