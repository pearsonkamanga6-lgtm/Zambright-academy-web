/* ZamBright Academy secure owner dashboard. Permissions are enforced in Supabase RLS. */
(function () {
 "use strict";
 const config = window.ZAMBRIGHT_CONFIG || {};
 const $ = (id) => document.getElementById(id);
 const setup = $("setup"), loginPanel = $("login-panel"), dashboard = $("dashboard"), signOut = $("sign-out");
 const message = $("message");
 let client = null;
 let cache = {materials:[],posts:[],links:[]};
 const filesBucket = "zambright-materials";

 // Read the first page of a text-based exam PDF. If the year is ambiguous, ask for a manual check.
 async function detectExamYear(file){
   function findYears(text){
     return [...new Set([...String(text).matchAll(/\b(?:19[89]\d|20[0-3]\d)\b/g)]
       .map(match=>Number(match[0])).filter(year=>year<=new Date().getFullYear()+1))];
   }
   const fileYears=findYears(file.name.replace(/[_-]/g," "));
   if(!window.pdfjsLib){
     return fileYears.length===1 ? {year:fileYears[0],source:"filename"} : {year:null,reason:"Automatic PDF reading is unavailable. Enter the examination year manually."};
   }
   try {
     window.pdfjsLib.GlobalWorkerOptions.workerSrc="https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js";
     const task=window.pdfjsLib.getDocument({data:new Uint8Array(await file.arrayBuffer())});
     let pdf;
     try{
       pdf=await task.promise;
       const page=await pdf.getPage(1);
       const text=await page.getTextContent();
       const coverYears=findYears(text.items.map(item=>item.str||"").join(" "));
       if(coverYears.length>1)return {year:null,pageCount:pdf.numPages,reason:"Several years appear on the cover. Enter the actual examination year yourself."};
       if(coverYears.length===1)return {year:coverYears[0],source:"PDF cover",pageCount:pdf.numPages};
       if(fileYears.length===1)return {year:fileYears[0],source:"filename",pageCount:pdf.numPages};
       return {year:null,pageCount:pdf.numPages,reason:"No readable year found on the PDF cover. Scanned papers may need manual entry."};
     }finally{
       if(pdf)await pdf.destroy().catch(()=>{});
       else await task.destroy().catch(()=>{});
     }
   }catch(error){
     console.warn("Could not read PDF examination year",error);
     return fileYears.length===1?{year:fileYears[0],source:"filename"}:{year:null,reason:"Could not read the PDF year. Enter the examination year manually."};
   }
 }
 function yearFeedback(message,warning){
   const node=$("year-detection");if(!node)return;
   node.textContent=message;node.classList.toggle("warning",Boolean(warning));
 }


 function notify(text, type) {
   message.textContent = text;
   message.className = "status" + (type === "error" ? " error" : type === "ok" ? " ok" : "");
 }
 function sayError(error){notify(error && error.message ? error.message : String(error),"error");}
 function publishMessage(message,kind,scroll){
   const box=$("publish-feedback");if(!box)return;
   box.replaceChildren();
   if(!message){box.hidden=true;return;}
   box.hidden=false;box.className="publish-feedback"+(kind?" "+kind:"");
   box.textContent=message;
   if(scroll)box.scrollIntoView({behavior:"smooth",block:"center"});
 }
 function safe(s){return s == null ? "" : String(s);}
 function field(form, name){return form.elements.namedItem(name);}
 function val(form,name){return safe(field(form,name).value).trim();}
 function clean(form){form.reset();if(form.id==="post-form"&&$("zb-facebook-source")){$("zb-facebook-source").hidden=true;$("zb-facebook-source").replaceChildren();}if(field(form,"id"))field(form,"id").value="";if(field(form,"storage_path"))field(form,"storage_path").value="";if(form.id==="material-form" && $("chosen-pdf")){$("chosen-pdf").textContent="No PDF selected";yearFeedback("Choose a PDF to look for its examination year, or enter the year manually.",false);}}
 function renderTag(name,content,cls){const e=document.createElement(name);if(content!==undefined)e.textContent=safe(content);if(cls)e.className=cls;return e;}
 function setBusy(form,busy){const b=form.querySelector('[type="submit"]');b.disabled=busy;b.textContent=busy?"Saving…":b.dataset.originalLabel||"Save";}
 function setBusyName(form){const b=form.querySelector('[type="submit"]');b.dataset.originalLabel=b.textContent;}
 function showTab(tab){
   document.querySelectorAll("[data-tab]").forEach((b)=>b.setAttribute("aria-selected",String(b.dataset.tab===tab)));
   document.querySelectorAll(".tab-page").forEach((p)=>p.classList.toggle("hidden",p.id!=="tab-"+tab));
   if(tab==="analytics")loadAnalytics();
   if(tab==="payments")loadPayments();
 }

 let currentRole={isPrimary:false,isCoOwner:false,email:""};

 async function loadDownloads(){
   const elCount=$("zb-pay-downloads"),summary=$("zb-downloads-summary");
   if(!client)return;
   try{
     const res=await client.from("zambright_download_events")
       .select("paper_title,action,user_email,reference,created_at")
       .order("created_at",{ascending:false})
       .limit(500);
    if(res.error)throw res.error;
    const owners=new Set((Array.isArray(window.ZAMBRIGHT_OWNERS)?window.ZAMBRIGHT_OWNERS:[]).map(e=>String(e||"").trim().toLowerCase()).filter(Boolean));
    const rows=(Array.isArray(res.data)?res.data:[]).filter(r=>{
      const em=String(r.user_email||"").trim().toLowerCase();
      return !em||(!owners.has(em)&&em!=="tionekamanga28@gmail.com");
    });
    if(elCount)elCount.textContent=String(rows.length);
     if(summary){
       summary.replaceChildren();
       if(!rows.length){
         summary.textContent="No pamphlet opens or downloads recorded yet.";
         return;
       }
       const byTitle={};
       rows.forEach(r=>{
         const t=r.paper_title||"Pamphlet";
         byTitle[t]=(byTitle[t]||0)+1;
       });
       const items=Object.entries(byTitle).sort((a,b)=>b[1]-a[1]).slice(0,8);
      const label=document.createElement("strong");
      label.textContent="Recent downloads: ";
      summary.append(label);
      summary.append(document.createTextNode(items.map(([t,c])=>t+" ("+c+")").join(" · ")));
      const list=document.createElement("div");
      list.style.cssText="margin-top:8px;max-height:220px;overflow-y:auto;border:1px solid #e2e8f0;border-radius:8px;background:#f8fafc;padding:6px 10px";
      rows.slice(0,20).forEach((r,idx)=>{
        const row=document.createElement("div");
        row.style.cssText="padding:5px 0;font-size:12px;line-height:1.4;color:#334155"+(idx>0?";border-top:1px solid #e2e8f0":"");
        const who=String(r.user_email||"").trim()||"Guest / not signed in";
        const ref=String(r.reference||"").trim();
        const act=r.action==="open"?"Opened":"Downloaded";
        const when=r.created_at?new Date(r.created_at).toLocaleString():"";
        const strong=document.createElement("strong");
        strong.textContent=(r.paper_title||"Pamphlet");
        row.append(strong);
        row.append(document.createTextNode(" · "+act+" · "+who+(ref?" · Ref: "+ref:"")+(when?" · "+when:"")));
        list.append(row);
      });
      summary.append(list);
     }
   }catch(e){
     if(elCount)elCount.textContent="0";
   }
 }

 async function loadTeam(){
   const status=$("zb-team-status"),host=$("zb-team-list");
   if(!host||!client||!currentRole.isPrimary)return;
   host.replaceChildren();
   try{
     const res=await client.from("zambright_team_members")
       .select("*")
       .order("created_at",{ascending:false});
     if(res.error)throw res.error;
     const rows=Array.isArray(res.data)?res.data:[];
     if(status)status.textContent=rows.length?rows.length+" team member"+(rows.length===1?"":"s")+".":"No co-owners invited yet.";
     rows.forEach(m=>{
       const card=document.createElement("div");
       card.className="entry";
       const h=document.createElement("h3");
       h.textContent=m.email;
       const badge=document.createElement("span");
       badge.className="badge";
       badge.textContent=(m.status||"active").toUpperCase();
       h.append(badge);
       const p=document.createElement("p");
       p.className="meta";
       p.textContent=(m.note?m.note+" · ":"")+"Invited "+new Date(m.created_at).toLocaleDateString();
       const btns=document.createElement("div");
       btns.className="buttons";
       const inviteUrl=window.location.origin+"/admin.html";
       const mail=document.createElement("a");
       mail.className="button secondary";
       mail.style.textDecoration="none";
       mail.textContent="Send invite email";
       const subj=encodeURIComponent("Invitation: ZamBright Academy Payment Approver");
       const body=encodeURIComponent("You have been invited as a co-owner (payment approver) for ZamBright Academy.\n\nOpen: "+inviteUrl+"\n\nSign in using this email address: "+m.email+"\n\nIf you don't have a password yet, sign up first on ZamBright Academy with this exact email, then open the link above.");
       mail.href="mailto:"+encodeURIComponent(m.email)+"?subject="+subj+"&body="+body;
       const copyBtn=document.createElement("button");
       copyBtn.type="button";
       copyBtn.className="button secondary";
       copyBtn.textContent="Copy link";
       copyBtn.addEventListener("click",async()=>{
         try{await navigator.clipboard.writeText(inviteUrl);notify("Invite link copied: "+inviteUrl,"ok");}
         catch(_){notify("Invite link: "+inviteUrl,"ok");}
       });
       const toggle=document.createElement("button");
       toggle.type="button";
       toggle.className=m.status==="active"?"button danger":"button gold";
       toggle.textContent=m.status==="active"?"Revoke access":"Re-activate";
       toggle.addEventListener("click",async()=>{
         toggle.disabled=true;
         const next=m.status==="active"?"revoked":"active";
         const u=await client.from("zambright_team_members").update({status:next}).eq("id",m.id);
         if(u.error){notify(u.error.message||"Could not update access.","error");toggle.disabled=false;return;}
         notify(m.email+" marked "+next+".","ok");
         loadTeam();
       });
       btns.append(mail,copyBtn,toggle);
       card.append(h,p,btns);
       host.append(card);
     });
   }catch(e){
     if(status)status.textContent="Could not load team members: "+(e.message||e);
   }
 }

 async function loadAuditLog(){
   const host=$("zb-audit-list");
   if(!host||!client||!currentRole.isPrimary)return;
   host.replaceChildren();
   try{
     const res=await client.from("zambright_payment_audit_log")
       .select("*")
       .order("changed_at",{ascending:false})
       .limit(100);
     if(res.error)throw res.error;
     const rows=Array.isArray(res.data)?res.data:[];
     if(!rows.length){
       const p=document.createElement("p");
       p.className="hint";
       p.textContent="No status changes recorded yet. Every future approval or rejection will appear here permanently.";
       host.append(p);
       return;
     }
     reportTable(host,"Recent status changes",["Time","Ref","Amount","Change","By"],rows.map(r=>[
       new Date(r.changed_at).toLocaleString(),
       r.reference||"—",
       "K"+Number(r.amount_zmw||0).toFixed(2),
       (r.old_status||"—")+" → "+(r.new_status||"—"),
       r.changed_by||"unknown"
     ]));
   }catch(e){}
 }

 async function loadRequests(){
   const status=$("zb-requests-status"),host=$("zb-requests-list"),openBadge=$("zb-req-open-badge");
   if(!host||!client)return;
   host.replaceChildren();
   try{
     const res=await client.from("zambright_requests")
       .select("*")
       .order("created_at",{ascending:false})
       .limit(100);
     if(res.error)throw res.error;
     const rows=Array.isArray(res.data)?res.data:[];
     const openCount=rows.filter(r=>r.status==="open").length;
     if(openBadge)openBadge.textContent=openCount+" open";
     if(status)status.textContent=rows.length?rows.length+" message"+(rows.length===1?"":"s")+" ("+openCount+" open).":"No learner requests or messages yet.";
     rows.forEach(r=>{
       const card=document.createElement("div");
       card.className="entry";
       const h=document.createElement("h3");
       const kindLabel=r.kind==="payment_help"?"PAYMENT HELP":(r.kind==="comment"?"COMMENT":"REQUEST");
       h.textContent=(r.subject||kindLabel);
       const b1=document.createElement("span");
       b1.className="badge";
       b1.textContent=kindLabel;
       const b2=document.createElement("span");
       b2.className="badge";
       b2.textContent=String(r.status||"open").replace("_"," ").toUpperCase();
       h.append(b1,b2);
       const msgP=document.createElement("p");
       msgP.textContent=r.message||"";
       const meta=document.createElement("p");
       meta.className="meta";
       const parts=[];
       if(r.contact_name)parts.push(r.contact_name);
       if(r.contact_email)parts.push(r.contact_email);
       if(r.contact_phone)parts.push(r.contact_phone);
       if(r.payment_ref)parts.push("Ref: "+r.payment_ref);
       parts.push(new Date(r.created_at).toLocaleString());
       meta.textContent=parts.join(" · ");
       const btns=document.createElement("div");
       btns.className="buttons";
       if(r.contact_phone){
         const digits=String(r.contact_phone).replace(/[^0-9]/g,"");
         const waNum=digits.startsWith("0")?"260"+digits.slice(1):digits;
         if(waNum.length>=9){
           const wa=document.createElement("a");
           wa.className="button secondary";
           wa.style.textDecoration="none";
           wa.target="_blank";
           wa.rel="noopener noreferrer";
           wa.href="https://wa.me/"+waNum+"?text="+encodeURIComponent("Hello from ZamBright Academy regarding your message: "+(r.subject||""));
           wa.textContent="Reply on WhatsApp";
           btns.append(wa);
           const sms=document.createElement("a");
           sms.className="button secondary";
           sms.style.textDecoration="none";
           sms.href="sms:+"+waNum+"?body="+encodeURIComponent("Hello from ZamBright Academy regarding your request: "+(r.subject||""));
           sms.textContent="Reply by SMS";
           btns.append(sms);
         }
       }
       if(r.contact_email){
         const ml=document.createElement("a");
         ml.className="button secondary";
         ml.style.textDecoration="none";
         ml.href="mailto:"+encodeURIComponent(r.contact_email)+"?subject="+encodeURIComponent("Re: ZamBright Academy — "+(r.subject||"Your request"));
         ml.textContent="Reply by email";
         btns.append(ml);
       }
       const replyBtn=document.createElement("button");
       replyBtn.type="button";
       replyBtn.className="button secondary";
       replyBtn.textContent="Reply in app";
       const replyWrap=document.createElement("div");
       replyWrap.style.cssText="display:none;margin-top:8px;gap:8px;align-items:flex-end;flex-wrap:wrap";
       const replyInp=document.createElement("textarea");
       replyInp.rows=2;
       replyInp.placeholder="Type your note / reply for this request…";
       replyInp.value=r.admin_reply||"";
       replyInp.style.cssText="flex:1;min-width:220px;min-height:60px";
       const saveReply=document.createElement("button");
       saveReply.type="button";
       saveReply.className="button gold";
       saveReply.textContent="Save reply";
       saveReply.addEventListener("click",async()=>{
         const txt=(replyInp.value||"").trim();
         if(!txt)return;
         saveReply.disabled=true;
         const u=await client.from("zambright_requests").update({admin_reply:txt,status:r.status==="done"?"done":"in_progress"}).eq("id",r.id);
         if(u.error){notify(u.error.message||"Could not save reply.","error");saveReply.disabled=false;return;}
         notify("Reply saved.","ok");
         loadRequests();
       });
       replyWrap.append(replyInp,saveReply);
       replyBtn.addEventListener("click",()=>{
         replyWrap.style.display=replyWrap.style.display==="none"?"flex":"none";
       });
       btns.append(replyBtn);
       if(r.status!=="in_progress"&&r.status!=="done"){
         const ip=document.createElement("button");
         ip.type="button";
         ip.className="button gold";
         ip.textContent="In progress";
         ip.addEventListener("click",async()=>{
           ip.disabled=true;
           const u=await client.from("zambright_requests").update({status:"in_progress"}).eq("id",r.id);
           if(u.error){notify(u.error.message||"Could not update.","error");ip.disabled=false;return;}
           loadRequests();
         });
         btns.append(ip);
       }
       if(r.status!=="done"){
         const dn=document.createElement("button");
         dn.type="button";
         dn.className="button secondary";
         dn.textContent="Mark done";
         dn.addEventListener("click",async()=>{
           dn.disabled=true;
           const u=await client.from("zambright_requests").update({status:"done"}).eq("id",r.id);
           if(u.error){notify(u.error.message||"Could not update.","error");dn.disabled=false;return;}
           loadRequests();
         });
         btns.append(dn);
       }
       if(currentRole.isPrimary){
         const del=document.createElement("button");
         del.type="button";
         del.className="button danger";
         del.textContent="Delete";
         del.addEventListener("click",async()=>{
           if(!confirm("Delete this request message?"))return;
           del.disabled=true;
           const d=await client.rpc("owner_delete_request",{p_id:r.id});
           if(d.error){notify(d.error.message||"Could not delete.","error");del.disabled=false;return;}
           notify("Request deleted.","ok");
           loadRequests();
         });
         btns.append(del);
       }
       card.append(h,msgP);
       if(r.admin_reply){
         const rep=document.createElement("p");
         rep.style.cssText="background:#E8F8EE;color:#0E6B38;padding:8px 10px;border-radius:8px;font-size:12.5px;margin:6px 0";
         rep.textContent="Saved reply: "+r.admin_reply;
         card.append(rep);
       }
       card.append(meta,btns,replyWrap);
       host.append(card);
     });
   }catch(e){
     if(status)status.textContent="Could not load requests yet.";
   }
 }

 async function loadPayments(){
   loadDownloads();
   loadRequests();
   if(currentRole.isPrimary){loadTeam();loadAuditLog();}
   const status=$("zb-payments-status"),host=$("zb-payments-list");
   if(!status||!host||!client)return;
   status.textContent="Loading payment proofs…";
   host.replaceChildren();
   try{
     const res=await client.from("zambright_payment_submissions")
       .select("*")
       .order("created_at",{ascending:false})
       .limit(100);
     if(res.error)throw res.error;
     const rows=Array.isArray(res.data)?res.data:[];
     const pendingRows=rows.filter(r=>r.status==="pending");
     const approvedRows=rows.filter(r=>r.status==="approved");
     const totalEarned=approvedRows.reduce((sum,r)=>sum+Number(r.amount_zmw||0),0);
     const elPend=$("zb-pay-pending"),elApp=$("zb-pay-approved"),elTot=$("zb-pay-total");
     if(elPend)elPend.textContent=String(pendingRows.length);
     if(elApp)elApp.textContent=String(approvedRows.length);
     if(elTot)elTot.textContent="K"+totalEarned.toFixed(0);
     if(!rows.length){
       status.textContent="No payment submissions yet.";
       return;
     }
     status.textContent=rows.length+" submission"+(rows.length===1?"":"s")+" ("+pendingRows.length+" pending).";
     const txCounts={};
     rows.forEach(r=>{
       const norm=String(r.tx_reference||"").replace(/\s+/g,"").toUpperCase();
       if(norm)txCounts[norm]=(txCounts[norm]||0)+1;
     });
     rows.forEach(r=>{
       const norm=String(r.tx_reference||"").replace(/\s+/g,"").toUpperCase();
       const isDup=norm && txCounts[norm]>1;
       const card=document.createElement("div");
       card.className="entry";
       const h=document.createElement("h3");
       h.textContent=(r.full_name||"Student")+" — K"+Number(r.amount_zmw||0).toFixed(2);
       const badge=document.createElement("span");
       badge.className="badge";
       badge.textContent=(r.status||"pending").toUpperCase();
       h.append(badge);
       if(isDup){
         const dup=document.createElement("span");
         dup.className="badge";
         dup.style.background="#fff0f0";
         dup.style.borderColor="#e3a0a0";
         dup.style.color="#8c1c22";
         dup.textContent="⚠ DUPLICATE SMS REF ("+txCounts[norm]+"x)";
         h.append(dup);
       }
       const p1=document.createElement("p");
       p1.textContent=(r.package||"Pamphlet")+" · "+(r.network||"Mobile Money")+" · Ref: "+(r.reference||"—")+" · SMS Tx: "+(r.tx_reference||"—");
       const p2=document.createElement("p");
       p2.className="meta";
       p2.textContent=(r.email||"")+" · Paid date: "+(r.payment_date||"—");
       const btns=document.createElement("div");
       btns.className="buttons";
       if(r.screenshot_path){
         const shotBtn=document.createElement("button");
         shotBtn.type="button";
         shotBtn.className="button secondary";
         shotBtn.textContent="View Screenshot";
         shotBtn.addEventListener("click",async()=>{
           const s=await client.storage.from("payment-proofs").createSignedUrl(r.screenshot_path,120);
           if(s.data&&s.data.signedUrl)window.open(s.data.signedUrl,"_blank","noopener,noreferrer");
           else notify("Could not open screenshot.","error");
         });
         btns.append(shotBtn);
       }
       const canModify=currentRole.isPrimary||r.status==="pending";
       if(canModify&&r.status!=="approved"){
         const ok=document.createElement("button");
         ok.type="button";
         ok.className="button gold";
         ok.textContent="Approve";
         ok.addEventListener("click",async()=>{
           ok.disabled=true;
           const u=await client.from("zambright_payment_submissions").update({status:"approved"}).eq("id",r.id);
           if(u.error){notify(u.error.message||"Could not approve.","error");ok.disabled=false;return;}
           notify("Payment "+r.reference+" approved.","ok");
           loadPayments();
         });
         btns.append(ok);
       }
       if(canModify&&r.status!=="rejected"){
         const no=document.createElement("button");
         no.type="button";
         no.className="button danger";
         no.textContent="Reject";
         no.addEventListener("click",async()=>{
           no.disabled=true;
           const u=await client.from("zambright_payment_submissions").update({status:"rejected"}).eq("id",r.id);
           if(u.error){notify(u.error.message||"Could not reject.","error");no.disabled=false;return;}
           notify("Payment "+r.reference+" marked rejected.","ok");
           loadPayments();
         });
         btns.append(no);
       }
       if(r.status==="approved" && r.email){
         const ty=document.createElement("a");
         ty.className="button secondary";
         ty.style.textDecoration="none";
         ty.textContent="Send thank-you email";
         const subj=encodeURIComponent("Thank you from ZamBright Academy — Your pamphlet is unlocked!");
         const body=encodeURIComponent("Hello "+(r.full_name||"learner")+",\n\nThank you so much for trusting ZamBright Academy materials! Your payment for "+(r.package||"your pamphlet")+" (Order ID: "+(r.reference||"")+") has been approved and your pamphlet is now unlocked here:\n"+window.location.origin+"/app.html\n\nFeel free to come back anytime — more materials will be uploaded soon!\n\nWarm regards,\nZamBright Academy");
         ty.href="mailto:"+encodeURIComponent(r.email)+"?subject="+subj+"&body="+body;
         btns.append(ty);
       }
       if(currentRole.isPrimary){
         const del=document.createElement("button");
         del.type="button";
         del.className="button danger";
         del.textContent="Delete";
         del.addEventListener("click",async()=>{
           if(!confirm("Delete payment "+r.reference+" (K"+Number(r.amount_zmw||0).toFixed(2)+")?"))return;
           del.disabled=true;
           const d=await client.rpc("owner_delete_payment",{p_id:r.id});
           if(d.error){notify(d.error.message||"Could not delete (run setup_owner_reset_rpc.sql in Supabase first).","error");del.disabled=false;return;}
           notify("Deleted "+r.reference+".","ok");
           loadPayments();
         });
         btns.append(del);
       }
       card.append(h,p1,p2,btns);
       host.append(card);
     });
   }catch(err){
     status.textContent="Supabase table zambright_payment_submissions is not set up yet (or access denied). Run the SQL setup in Supabase Dashboard to enable this tab.";
   }
 }


 function reportTable(root,title,headers,rows){
   const section=renderTag("div",undefined,"zb-report-scroll");section.append(renderTag("h3",title));
   if(!rows.length){section.append(renderTag("p","No recorded activity for this period.","hint"));root.append(section);return;}
   const table=renderTag("table",undefined,"zb-report-table"),thead=renderTag("thead"),head=renderTag("tr"),body=renderTag("tbody");
   headers.forEach(h=>{const cell=renderTag("th",h);cell.scope="col";head.append(cell);});thead.append(head);table.append(thead);
   rows.forEach(row=>{const tr=renderTag("tr");row.forEach(value=>tr.append(renderTag("td",value)));body.append(tr);});table.append(body);section.append(table);root.append(section);
 }
 async function loadAdStats(){
  const status=$("zb-ad-stats-status");
  if(!status||!client||dashboard.classList.contains("hidden"))return;
  status.textContent="Updating Facebook ad & website visits…";
  try{
    const [r1,r7]=await Promise.all([
      client.rpc("zambright_traffic_report",{p_days:1}),
      client.rpc("zambright_traffic_report",{p_days:7})
    ]);
    if(r1.error)throw r1.error;
    if(r7.error)throw r7.error;
    const d1=r1.data||{},d7=r7.data||{};
    const set=(id,val)=>{const el=$(id);if(el)el.textContent=val==null?"—":Number(val).toLocaleString("en-ZM");};
    set("zb-ad-fb-today",d1.facebook_sessions);
    set("zb-ad-fb-7d",d7.facebook_sessions);
    set("zb-ad-all-today",d1.sessions);
    set("zb-ad-all-7d",d7.sessions);
    status.textContent="Updated "+new Date().toLocaleString("en-ZM",{timeZone:"Africa/Lusaka"})+" CAT (owner visits excluded).";
  }catch(err){
    status.textContent="Unable to load visit counts: "+(err.message||"Please refresh.");
  }
}
let todayRequest=0;
 function clearToday(){todayRequest++;for(const key of ["sessions","views","facebook","referral_clicks","whatsapp_group_clicks","whatsapp_clicks","pdf_downloads"]){const node=$("zb-today-"+key);if(node)node.textContent="—";}const status=$("zb-today-status");if(status)status.textContent="Sign in to load today's counts.";}
 async function loadToday(){
   const status=$("zb-today-status");if(!status||!client||dashboard.classList.contains("hidden"))return;
   const request=++todayRequest;status.textContent="Updating today's counts…";
   try{const r=await client.rpc("zambright_traffic_report",{p_days:1});if(request!==todayRequest)return;if(r.error)throw r.error;const d=r.data||{};const values={sessions:d.sessions,views:d.views,facebook:d.facebook_sessions,referral_clicks:d.referral_clicks,whatsapp_group_clicks:d.whatsapp_group_clicks,whatsapp_clicks:d.whatsapp_clicks,pdf_downloads:d.pdf_downloads};
   for(const [key,value] of Object.entries(values)){const el=$("zb-today-"+key);if(el)el.textContent=value==null?"—":Number(value).toLocaleString("en-ZM");}
   status.textContent="Updated "+new Date().toLocaleString("en-ZM",{timeZone:"Africa/Lusaka"})+" CAT.";
   }catch(err){if(request===todayRequest){clearToday();status.textContent="Unable to load today's counts: "+(err.message||"Please refresh.");}}
 }
 let analyticsRequest=0;
 async function loadAnalytics(){
   const root=$("zb-analytics-results"),status=$("zb-analytics-status");if(!root||!client)return;
   const request=++analyticsRequest;root.replaceChildren();status.textContent="Loading actual activity…";
   try{
     const r=await client.rpc("zambright_traffic_report",{p_days:Number($("zb-analytics-period").value)});
     if(request!==analyticsRequest)return;if(r.error)throw r.error;
     const d=r.data||{},n=v=>Number(v||0).toLocaleString(),grid=renderTag("div",undefined,"zb-stats-grid");
     [["Distinct browser–page visits",d.views],["New unique browsers",d.sessions],["New unique browsers — all time",d.lifetime_visitors],["Distinct loan page visits",d.loan_views],["Browsers visiting loans",d.loan_sessions],["Unique provider link clicks",d.referral_clicks],["Clicks from loan page",d.loan_page_clicks],["WhatsApp enquiry clicks",d.whatsapp_clicks],["WhatsApp group invite clicks",d.whatsapp_group_clicks],["Unique group invite browsers",d.whatsapp_group_sessions],["PDF download starts",d.pdf_downloads]].forEach(([name,value])=>{const card=renderTag("div",undefined,"zb-stat");card.append(renderTag("small",name),renderTag("strong",n(value)));grid.append(card);});root.append(grid);root.append(renderTag("p","Group invite clicks count visits to the WhatsApp invitation; group membership is not confirmed. Each browser is counted once per destination since the reset. Browsers are not verified individual people.","hint"));
     reportTable(root,"Provider link clicks",["Provider","Category","Clicks"],(d.providers||[]).map(p=>[p.name,p.category,n(p.clicks)]));
     reportTable(root,"Traffic sources",["Source","Distinct page visits","Unique referral clicks"],(d.sources||[]).map(p=>[p.source,n(p.views),n(p.clicks)]));
     reportTable(root,"Campaigns",["Campaign code","Distinct page visits","Unique referral clicks"],(d.campaigns||[]).map(p=>[p.campaign,n(p.views),n(p.clicks)]));
     reportTable(root,"Page activity",["Service","Views"],(d.pages||[]).map(p=>[p.page_key,n(p.views)]));
     reportTable(root,"Daily activity — Zambia time",["Date","Distinct page visits","Unique referral clicks"],(d.daily||[]).map(p=>[p.day,n(p.views),n(p.clicks)]));
     const c=d.catalogue||{};root.append(renderTag("h3","Document catalogue capacity"),renderTag("p",n(c.total)+" total catalogue records • "+n(c.published)+" published • "+(Number(c.bytes||0)/1e6).toFixed(1)+" MB recorded PDF sizes. Actual storage usage and bandwidth may differ."));
     status.textContent="Updated "+new Date().toLocaleString("en-ZM",{timeZone:"Africa/Lusaka"})+" CAT.";
   }catch(err){if(request===analyticsRequest)status.textContent="Analytics unavailable: "+(err.message||"Try again.");}
 }
 function paperNumber(text){
   const v=String(text||"").trim().toLowerCase();
   const m=v.match(/^(?:paper[\s:-]*)?(0?[1234]|one|two|three|four)$/);
   return m?({"1":1,"01":1,one:1,"2":2,"02":2,two:2,"3":3,"03":3,three:3,"4":4,"04":4,four:4}[m[1]]||null):null;
 }
 // Retained name to preserve existing science selector logic.
 function sciencePaperNum(text){const n=paperNumber(text);return n===1||n===2?n:null;}
 function publicResourceUrl(resource){
   const subject=String(resource.subject||"");
   if(!subject)return "index.html#library";
   const base=subject==="Science"?"index.html?view=science":
     "index.html?view=subject&subject="+encodeURIComponent(subject);
   if(subject==="Science"&&resource.content_type==="Answer booklet"&&paperNumber(resource.paper_number)===1)return base+"&material=answers";
   const n=resource.content_type==="Past paper"?paperNumber(resource.paper_number):null;
   return base+(n?"&paper="+n:"&material=other");
 }
 function metadataIssues(resource){
   if(resource.content_type!=="Past paper")return [];
   const issues=[];
   const paper=paperNumber(resource.paper_number);
   // Unnumbered yearly collections are allowed.
   // Missing year is allowed when the document is a compilation.
   const title=String(resource.title||"");
   const subjects=["Agricultural Science","Principles of Accounts","Mathematics","Science","Physics","Biology","Chemistry","Civic Education","Religious Education","English","Literature"];
   const foundSubject=subjects.find(name=>new RegExp("\\b"+name.replace(/\s+/g,"\\s+")+"\\s+paper\\s*\\d\\b","i").test(title));
   if(foundSubject&&foundSubject!==resource.subject)issues.push("Title indicates "+foundSubject+" but the selected subject is "+resource.subject+".");
   const titlePaper=title.match(/\bpaper[\s:-]*(0?[1234])\b/i);
   if(titlePaper&&paper&&Number(titlePaper[1])!==paper)issues.push("Title says Paper "+Number(titlePaper[1])+" but the paper-number field says Paper "+paper+".");
   const titleYears=[...new Set([...title.matchAll(/\b(?:19[89]\d|20[0-3]\d)\b/g)].map(x=>Number(x[0])))];
   if(titleYears.length===1&&resource.exam_year&&titleYears[0]!==Number(resource.exam_year)){
     issues.push("Title says "+titleYears[0]+" but examination-year field says "+resource.exam_year+".");
   }
   return issues;
 }
 function syncScienceSelector(){
   const form=$("material-form"),panel=$("science-paper-selector-wrap"),select=$("science-paper-selector");
   if(!form||!panel||!select)return;
   const isScience=val(form,"subject")==="Science"&&val(form,"content_type")==="Past paper";
   panel.hidden=!isScience;
   select.required=false;
   select.value=isScience?(sciencePaperNum(val(form,"paper_number"))?"Paper "+sciencePaperNum(val(form,"paper_number")):""):"";
 }
  function validateUrl(s) {
   try {const u=new URL(s);return u.protocol==="https:" ? u.href : null;} catch(_) {return null;}
 }
 function configReady(){
   if(!window.supabase || !window.supabase.createClient || !config.supabaseUrl || !config.supabasePublishableKey) return false;
   return Boolean(validateUrl(config.supabaseUrl));
 }
 async function checkAdmin(){
   const u=await client.auth.getUser();
   if(u.error || !u.data.user) return false;
   const email=String(u.data.user.email||"").trim().toLowerCase();
   currentRole={isPrimary:false,isCoOwner:false,email};
   if(email==="pearsonkamanga6@gmail.com"){
     currentRole.isPrimary=true;
   } else {
     try{
       const res=await client.from("zambright_admins").select("user_id").eq("user_id",u.data.user.id).maybeSingle();
       if(res.data) currentRole.isPrimary=true;
     }catch(_){}
   }
   if(!currentRole.isPrimary){
     try{
       const tm=await client.from("zambright_team_members").select("status").ilike("email",email).maybeSingle();
       if(tm.data && tm.data.status==="active") currentRole.isCoOwner=true;
     }catch(_){}
   }
   if(!currentRole.isPrimary && !currentRole.isCoOwner) return false;
   try{localStorage.setItem("zb_owner_analytics_excluded_v1","1");}catch(_){}
   $("admin-email").textContent = (u.data.user.email || "Owner") + (currentRole.isCoOwner?" (Co-owner · Payment approver)":"");
   const teamPanel=$("owner-team-panel"),auditPanel=$("owner-audit-panel"),uploadsPanel=$("owner-uploads-panel"),resetBtn=$("zb-payments-reset");
   if(teamPanel)teamPanel.classList.toggle("hidden",!currentRole.isPrimary);
   if(auditPanel)auditPanel.classList.toggle("hidden",!currentRole.isPrimary);
   if(uploadsPanel)uploadsPanel.classList.toggle("hidden",!currentRole.isPrimary);
   if(resetBtn){
     resetBtn.classList.toggle("hidden",!currentRole.isPrimary);
     if(currentRole.isPrimary && !resetBtn.dataset.bound){
       resetBtn.dataset.bound="yes";
       resetBtn.addEventListener("click",async()=>{
         if(!confirm("Reset ALL payment records back to 0? Only do this to clear test payments."))return;
         if(!confirm("Final check: permanently clear all current payment rows?"))return;
         resetBtn.disabled=true;
         const res=await client.rpc("owner_reset_test_payments");
         resetBtn.disabled=false;
         if(res.error){notify(res.error.message||"Could not reset.","error");return;}
         notify("Reset complete ("+(res.data||0)+" rows cleared).","ok");
         loadPayments();
       });
     }
   }
   return true;
 }
 async function showAuthenticated(){
   if(await checkAdmin()){
     loginPanel.classList.add("hidden");
     dashboard.classList.remove("hidden");
     signOut.classList.remove("hidden");
     showTab(window.location.hash==="#upload"?"materials":"analytics");
      loadToday();
      loadAdStats();
      loadPayments();
     const teamForm=$("zb-team-form");
     if(teamForm && !teamForm.dataset.bound){
       teamForm.dataset.bound="yes";
       teamForm.addEventListener("submit",async(ev)=>{
         ev.preventDefault();
         const em=($("zb-team-email").value||"").trim().toLowerCase();
         const note=($("zb-team-note").value||"").trim();
         const btn=$("zb-team-invite-btn");
         if(!em)return;
         btn.disabled=true;
         const ins=await client.from("zambright_team_members").upsert([{
           email:em,role:"approver",status:"active",invited_by:currentRole.email,note
         }],{onConflict:"email"});
         btn.disabled=false;
         if(ins.error){notify(ins.error.message||"Could not invite.","error");return;}
         $("zb-team-email").value="";
         $("zb-team-note").value="";
         notify("Invited "+em+". Tap 'Send invite email' or 'Copy link' below.","ok");
         loadTeam();
       });
     }
     notify(currentRole.isPrimary?"Owner access verified.":"Co-owner payment approver access verified.","ok");
     if(currentRole.isPrimary && window.ZamBrightBulkUploader)window.ZamBrightBulkUploader.mount(client,()=>loadRecords("materials"));
     const prepare=$("zb-prepare-edubridge");
     if(prepare&&!prepare.dataset.bound){
       prepare.dataset.bound="yes";
       prepare.addEventListener("click",async ()=>{
         prepare.disabled=true;const info=$("zb-prepare-batch-status");
         try{
           if(!await checkAdmin())throw Error("Owner access required");
           const files=[];
           for(const [name,suffix] of [["EduBridge_Blank_Agent_Referral_Form.pdf","blank-agent-referral-form.pdf"]]){
             const path="papers/study-opportunities/edubridge-2026-27/"+suffix;
             const r=await client.storage.from(filesBucket).createSignedUploadUrl(path,{upsert:false});if(r.error)throw r.error;
             if(!r.data?.signedUrl)throw Error("No upload URL returned");files.push({name,path,url:r.data.signedUrl});
           }
           const blob=new Blob([JSON.stringify({files})],{type:"application/json"});const url=URL.createObjectURL(blob);const link=document.createElement("a");link.href=url;link.download="ZamBright_EduBridge_Blank_Upload.json";document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);info.textContent="Blank referral form upload link prepared.";
         }catch(e){info.textContent="Unable to prepare links: "+(e.message||e);}finally{prepare.disabled=false;}
       });
     }
     await Promise.all([loadRecords("materials"),loadRecords("posts"),loadRecords("links")]);
   } else {
     dashboard.classList.add("hidden");
     loginPanel.classList.remove("hidden");
     signOut.classList.remove("hidden");
     notify("This account is signed in but has not been granted ZamBright owner permissions. Add its user UUID to zambright_admins in the Supabase SQL Editor.","error");
   }
 }
 async function loadRecords(kind){
   const info = {
     materials:["zambright_materials","material-list"],
     posts:["zambright_posts","post-list"],
     links:["zambright_links","link-list"]
   }[kind];
   if(!info)return;
   try{
     const rows=[],batch=250;
     for(let start=0;start<20000;start+=batch){
       const res=await client.from(info[0]).select("*")
         .order("created_at",{ascending:false}).order("id",{ascending:false})
         .range(start,start+batch-1);
       if(res.error)throw res.error;
       const page=res.data||[];
       rows.push(...page);
       if(page.length<batch)break;
     }
     cache[kind]=rows;
     drawRecords(kind,info[1]);
   }catch(error){sayError(error);}
 }
 function drawRecords(kind,targetId){
   const holder=$(targetId);holder.replaceChildren();
   const rows=(cache[kind]||[]).slice();
   if(kind==="materials")rows.sort((a,b)=>(Number(b.exam_year)||0)-(Number(a.exam_year)||0)||String(a.subject).localeCompare(String(b.subject))||String(a.title).localeCompare(String(b.title)));
   if(!rows.length){holder.append(renderTag("p","Nothing saved here yet. Create your first "+(kind==="materials"?"paper":kind==="posts"?"article":"link")+" above."));return;}
   let lastYear=null;
   rows.forEach(function(row){
     if(kind==="materials"){
       const y=row.exam_year?String(row.exam_year):"Missing year";
       if(y!==lastYear){
         holder.append(renderTag("h3",row.exam_year?"Examination year "+y:"Year not yet recorded","form-subhead"));
         lastYear=y;
       }
     }
     const container=renderTag("article",undefined,"entry");
     const top=renderTag("h3",row.title || row.name);
     top.append(renderTag("span",row.status==="published"?"Published — visible to visitors":row.status==="review"?"Under review — PRIVATE":"Draft — PRIVATE, not on website","badge"));
     container.append(top);
     const details=kind==="materials" ?
       [row.subject,row.grade,row.exam_year,row.paper_number,row.content_type,row.access_type==="paid"?"K"+Number(row.price_zmw).toFixed(2):"Free"].filter(Boolean).join(" · ") :
       kind==="posts"?row.category:row.category + (row.is_affiliate?" · Affiliate":"");
     container.append(renderTag("p",details,"meta"));
     if(kind!=="materials"){
       container.append(renderTag("p", (kind==="posts"?row.body:row.description).slice(0,190)));
     }else{
       if(row.description)container.append(renderTag("p",row.description));
       const issues=metadataIssues(row);
       if(issues.length)container.append(renderTag("p","⚠ Metadata needs review: "+issues.join(" "),"metadata-alert"));
       const size=Number(row.file_size_bytes||0);
       const pageTotal=Number(row.page_count||0);
       const details=[size>0?(size/(1024*1024)).toFixed(1)+" MB":"",pageTotal>0?pageTotal+" pages":""].filter(Boolean).join(" · ");
       if(details)container.append(renderTag("p","PDF · "+details,"meta"));
     }
     const actions=renderTag("div",undefined,"buttons");
     const edit=renderTag("button","Edit","button secondary");edit.type="button";edit.addEventListener("click",function(){editRecord(kind,row);});
     actions.append(edit);
     if(kind==="materials"){
       if(row.status!=="published"){
         const publish=renderTag("button","Publish now","button gold");
         publish.type="button";
         publish.addEventListener("click",async function(){
           publish.disabled=true;
           try{
             const res=await client.from("zambright_materials").update({status:"published"}).eq("id",row.id).select("id").single();
             if(res.error)throw res.error;
             notify("Published: "+row.title,"ok");
             await loadRecords("materials");
           }catch(err){sayError(err);}finally{publish.disabled=false;}
         });
         actions.append(publish);
       }else{
         const publicLink=renderTag("a","View on live website ↗","button secondary");
         publicLink.href=publicResourceUrl(row)||"index.html?subject="+encodeURIComponent(row.subject)+"#library";
         publicLink.target="_blank";
         publicLink.rel="noopener noreferrer";
         actions.append(publicLink);
       }
     }
     if(kind==="materials"&&row.storage_path){
       const preview=renderTag("button","Open PDF","button secondary");
       preview.type="button";preview.addEventListener("click",async function(){
         preview.disabled=true;
         try{
           const signed=await client.storage.from(filesBucket).createSignedUrl(row.storage_path,120);
           if(signed.error)throw signed.error;
           window.open(signed.data.signedUrl,"_blank","noopener,noreferrer");
         }catch(err){sayError(err);}finally{preview.disabled=false;}
       });actions.append(preview);
     }
     const remove=renderTag("button","Delete","button danger");remove.type="button";
     remove.addEventListener("click",function(){removeRecord(kind,row);});actions.append(remove);
     container.append(actions);holder.append(container);
   });
 }
 function editRecord(kind,row){
   showTab(kind);
   const form=$(kind==="materials"?"material-form":kind==="posts"?"post-form":"link-form");
   const common=kind==="materials" ? ["id","title","subject","grade","topic","exam_year","paper_number","page_count","content_type","access_type","price_zmw","status","storage_path","description"] :
     kind==="posts"?["id","title","category","body","status"]:["id","name","url","category","status","description"];
   common.forEach(function(k){const f=field(form,k);if(f)f.value = row[k] === null ? "" : row[k];});
   if(kind==="materials"){
     syncScienceSelector();
     ["branding_checked","page_order_checked","diagrams_checked","answers_checked"].forEach(k=>field(form,k).checked=Boolean(row[k]));
     publishMessage(row.status==="published"?"This paper is already published. Save to update it.":"This paper is private. Choose Published and Save PDF to make it public.",null,false);
     yearFeedback(row.exam_year?"Saved examination year: "+row.exam_year+". You may correct it by editing the year field.":"No examination year is saved for this paper. Please enter the correct year from its cover.",!row.exam_year);
   }
   if(kind==="links")field(form,"is_affiliate").value=row.is_affiliate?"yes":"no";
   if(kind==="posts"){const source=$("zb-facebook-source");if(source){source.replaceChildren();source.hidden=!row.facebook_permalink;if(row.facebook_permalink){try{const u=new URL(row.facebook_permalink);if(u.protocol==="https:"&&u.hostname==="www.facebook.com"){const a=renderTag("a","Review original Facebook post ↗");a.href=u.href;a.target="_blank";a.rel="noopener noreferrer";source.append(a);}}catch(_){}}}}
   form.scrollIntoView({behavior:"smooth",block:"start"});
   notify("Editing: "+(row.title||row.name)+(kind==="materials"&&row.status!=="published" ? ". Select Published and Save PDF to make it public." : ". Save changes when ready."));
 }
 // Used by the V2.1 bulk queue to open a newly saved draft in the existing review form.
 window.ZamBrightAdminReview=function(id){
   const row=cache.materials.find(item=>item.id===id);
   if(!row){
     loadRecords("materials").then(()=>{
       const found=cache.materials.find(item=>item.id===id);
       if(found)editRecord("materials",found);
       else notify("The uploaded paper is saved. Click Refresh under Saved resources, then select Edit.","error");
     });
     return;
   }
   editRecord("materials",row);
   notify("Edit the saved PDF details or choose Published and save.");
 };
  async function removeRecord(kind,row){
   if(!window.confirm("Permanently delete '"+(row.title||row.name)+"'? This cannot be undone."))return;
   const table={materials:"zambright_materials",posts:"zambright_posts",links:"zambright_links"}[kind];
   try{
     const res=await client.from(table).delete().eq("id",row.id);
     if(res.error)throw res.error;
     let warning="";
     if(kind==="materials"&&row.storage_path){
       const del=await client.storage.from(filesBucket).remove([row.storage_path]);
       if(del.error)warning=" The file may remain in storage. Please inspect the storage bucket.";
     }
     notify("Deleted successfully."+warning,warning?"error":"ok");
     await loadRecords(kind);
   }catch(e){sayError(e);}
 }
 async function saveMaterial(event){
   event.preventDefault();
   const form=event.currentTarget;const id=val(form,"id");let storagePath=val(form,"storage_path");
   const file=field(form,"file").files[0];
   if(!storagePath && !file){notify("Select a PDF before creating a new resource.","error");return;}
   if(file && !(file.type==="application/pdf" || /\.pdf$/i.test(file.name))){notify("Only PDF files are supported.","error");return;}
   if(file && file.size>50*1024*1024){notify("This file exceeds the 50 MB upload limit.","error");return;}
   const status=val(form,"status"),access=val(form,"access_type"),price=Number(val(form,"price_zmw")||0);
   const checks=["branding_checked","page_order_checked","diagrams_checked","answers_checked"];
   if(status==="published"&&val(form,"content_type")==="Past paper"){
     const issues=metadataIssues({title:val(form,"title"),subject:val(form,"subject"),exam_year:val(form,"exam_year")?Number(val(form,"exam_year")):null,paper_number:val(form,"paper_number"),content_type:"Past paper"});
     if(issues.length&&!window.confirm("Please check these suggested details:\n"+issues.join("\n")+"\nContinue saving?"))return;
   }
   if(access==="paid" && !(price>0)){notify("Enter a valid price greater than K0 for paid materials.","error");return;}
   const data={
     title:val(form,"title"),subject:val(form,"subject"),grade:val(form,"grade"),topic:val(form,"topic"),
     exam_year:val(form,"exam_year")?Number(val(form,"exam_year")):null,
     paper_number:val(form,"paper_number"),content_type:val(form,"content_type"),
     description:val(form,"description"),access_type:access,price_zmw:access==="free"?0:price,
     status:status,storage_path:storagePath
   };
   checks.forEach(k=>data[k]=field(form,k).checked);
   let newPath=null;
   setBusy(form,true);
   try{
     if(file){
       const folder=String(data.subject).toLowerCase().replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"")||"other";
       newPath="papers/"+folder+"/"+(data.exam_year||"year-pending")+"/"+crypto.randomUUID()+".pdf";
       const upload=await client.storage.from(filesBucket).upload(newPath,file,{contentType:"application/pdf",upsert:false});
       if(upload.error)throw upload.error;
       data.storage_path=newPath;
       data.file_size_bytes=file.size;
       const pages=Number(val(form,"page_count"));
       data.page_count=Number.isInteger(pages)&&pages>0?pages:null;
     }
     const res=id?await client.from("zambright_materials").update(data).eq("id",id).select("id").single():
       await client.from("zambright_materials").insert(data).select("id").single();
     if(res.error)throw res.error;
     if(newPath && storagePath && storagePath!==newPath){
       const removal=await client.storage.from(filesBucket).remove([storagePath]);
       if(removal.error)console.warn("Old PDF needs storage cleanup",removal.error);
     }
     clean(form);notify("Resource saved as "+status+". It will "+(status==="published"?"appear in the public library under "+data.subject+".":"remain private until you publish it.") ,"ok");
     if(status==="published"){
       const siteLink=renderTag("a"," View "+data.subject+" on public website ↗");
       siteLink.href=publicResourceUrl(data)||"index.html?subject="+encodeURIComponent(data.subject)+"#library";
       siteLink.target="_blank";siteLink.rel="noopener noreferrer";
       siteLink.style.display="inline-block";siteLink.style.marginTop="6px";siteLink.style.fontWeight="bold";
       message.append(siteLink);
     }
     await loadRecords("materials");
     publishMessage(status==="published"?"SUCCESS: "+data.title+" is published to the public "+data.subject+" library.":"Saved as a private draft. Visitors cannot see it yet.","ok",true);
     if(status==="published"){
       const target=$("publish-feedback");
       if(target){
         const link=document.createElement("a");
         link.href=publicResourceUrl(data)||"index.html?subject="+encodeURIComponent(data.subject)+"#library";
         link.target="_blank";link.rel="noopener noreferrer";
         link.textContent=" Open the public "+data.subject+" library ↗";
         target.append(document.createElement("br"),link);
       }
     }
     if(status==="published"){const preview=$("site-preview");if(preview)preview.src="index.html#library";}
   }catch(e){
     if(newPath){await client.storage.from(filesBucket).remove([newPath]).catch(()=>{});}
     sayError(e);
     publishMessage("Save failed: "+(e && e.message ? e.message : String(e))+". The paper has not been published.","error",true);
   }finally{setBusy(form,false);}
 }
 async function savePost(e){
   e.preventDefault();const form=e.currentTarget;setBusy(form,true);
   try{
     const id=val(form,"id");
     const data={title:val(form,"title"),category:val(form,"category"),body:val(form,"body"),status:val(form,"status")};
     const r=id?await client.from("zambright_posts").update(data).eq("id",id).select("id").single():await client.from("zambright_posts").insert(data).select("id").single();
     if(r.error)throw r.error;
     clean(form);notify("Article saved successfully.","ok");await loadRecords("posts");
   }catch(err){sayError(err);}finally{setBusy(form,false);}
 }
 async function saveLink(e){
   e.preventDefault();const form=e.currentTarget;
   const url=validateUrl(val(form,"url"));
   if(!url){notify("Enter a full, verified HTTPS URL.","error");return;}
   setBusy(form,true);
   try{
     const id=val(form,"id");
     const data={name:val(form,"name"),url,category:val(form,"category"),description:val(form,"description"),status:val(form,"status"),is_affiliate:val(form,"is_affiliate")==="yes"};
     const r=id?await client.from("zambright_links").update(data).eq("id",id).select("id").single():await client.from("zambright_links").insert(data).select("id").single();
     if(r.error)throw r.error;
     clean(form);notify("Partner link saved successfully.","ok");await loadRecords("links");
   }catch(err){sayError(err);}finally{setBusy(form,false);}
 }
 async function start(){
   ["material-form","post-form","link-form"].forEach(id=>setBusyName($(id)));
   if(!configReady()){setup.classList.remove("hidden");notify("Owner setup is incomplete. Create and connect a Supabase project before signing in.");return;}
   try{client=window.supabase.createClient(config.supabaseUrl,config.supabasePublishableKey);}
   catch(err){setup.classList.remove("hidden");sayError(err);return;}
   $("login-form").addEventListener("submit",async function(e){
     e.preventDefault();const f=e.currentTarget;const btn=f.querySelector("button");btn.disabled=true;
     try{
       const r=await client.auth.signInWithPassword({email:val(f,"email"),password:val(f,"password")});
       if(r.error)throw r.error;
       await showAuthenticated();
     }catch(err){sayError(err);}finally{btn.disabled=false;field(f,"password").value="";}
   });
   signOut.addEventListener("click",async function(){
     if(window.ZamBrightBulkUploader&&window.ZamBrightBulkUploader.isBusy()){
       notify("PDF files are still being analyzed or uploaded. Please wait until the batch finishes before signing out.","error");
       return;
     }
     const r=await client.auth.signOut();
     if(r.error){sayError(r.error);return;}
     if(window.ZamBrightBulkUploader)window.ZamBrightBulkUploader.unmount();
     dashboard.classList.add("hidden");loginPanel.classList.remove("hidden");signOut.classList.add("hidden");
     clearToday();analyticsRequest++;
     const ar=$("zb-analytics-results"),ast=$("zb-analytics-status");
     if(ar)ar.replaceChildren();
     if(ast)ast.textContent="Sign in to view reports.";
     notify("Signed out.");
   });
   document.querySelectorAll("[data-tab]").forEach(b=>b.addEventListener("click",()=>showTab(b.dataset.tab)));
    const trBtn=$("zb-today-refresh");
    if(trBtn)trBtn.addEventListener("click",()=>{loadToday();const ta=$("tab-analytics");if(ta&&!ta.classList.contains("hidden"))loadAnalytics();});
    const adStatsBtn=$("zb-ad-stats-refresh");
    if(adStatsBtn)adStatsBtn.addEventListener("click",()=>loadAdStats());
    const arBtn=$("zb-analytics-refresh");
   if(arBtn)arBtn.addEventListener("click",()=>{loadToday();loadAnalytics();});
   window.addEventListener("focus",()=>{if(!dashboard.classList.contains("hidden"))loadPayments();});
   const apSel=$("zb-analytics-period");
   if(apSel)apSel.addEventListener("change",loadAnalytics);
   document.querySelectorAll("[data-go-tab]").forEach(b=>b.addEventListener("click",()=>{showTab(b.dataset.goTab);window.scrollTo({top:0,behavior:"smooth"});}));
   const pdfInput=$("pdf-file"), uploadedStatus=$("chosen-pdf"), uploadPanel=$("upload-panel");
   let latestSelection=0;
   if(pdfInput)pdfInput.addEventListener("change",async ()=>{
     const file=pdfInput.files && pdfInput.files[0];
     const selection=++latestSelection;
     uploadedStatus.textContent=file ? "Selected: "+file.name+" ("+(file.size/1024/1024).toFixed(2)+" MB)" : "No PDF selected";
     field($("material-form"),"page_count").value="";
     const countInfo=$("pdf-page-count-feedback");
     if(countInfo)countInfo.textContent=file?"Checking page count…":"";
     if(!file){yearFeedback("Choose a PDF, or type the examination year manually.",false);return;}
     if(!(file.type==="application/pdf" || /\.pdf$/i.test(file.name))){yearFeedback("Only PDF files are supported.",true);return;}
     yearFeedback("Checking the first page for its examination year…",false);
     const previousYear=val($("material-form"),"exam_year");
     const result=await detectExamYear(file);
     if(selection!==latestSelection)return;
     const countPages=Number(result.pageCount||0);
     if(Number.isInteger(countPages)&&countPages>0)field($("material-form"),"page_count").value=String(countPages);
     if(countInfo)countInfo.textContent=(countPages>0?countPages+" pages":"Page count unavailable");
     if(result.year){
       if(!previousYear && !val($("material-form"),"exam_year")){
         field($("material-form"),"exam_year").value=String(result.year);
         yearFeedback("Detected "+result.year+" from the "+result.source+". Please verify it against the exam cover before publishing.",false);
       }else{
         yearFeedback("Detected "+result.year+" from the "+result.source+". Your existing year entry was kept — verify which is correct.",false);
       }
     }else yearFeedback(result.reason,true);
   });
   const yearInput=field($("material-form"),"exam_year");
   yearInput.addEventListener("input",function(){
     if(this.value)yearFeedback("Examination year set to "+this.value+". Please confirm this matches the cover before publishing.",false);
   });
   function openUploader(openFilePicker){
     showTab("materials");
     uploadPanel.scrollIntoView({behavior:"smooth",block:"start"});
     if(openFilePicker && pdfInput)pdfInput.click();
   }
   const bulkShortcut=$("quick-bulk");
   if(bulkShortcut)bulkShortcut.addEventListener("click",()=>{
     showTab("materials");
     $("bulk-upload-panel")?.scrollIntoView({behavior:"smooth",block:"start"});
     $("bulk-files")?.click();
   });
   const quickUpload=$("quick-upload");
   if(quickUpload)quickUpload.addEventListener("click",()=>openUploader(true));
   const sciencePreset=$("science-preset");
   if(sciencePreset)sciencePreset.addEventListener("click",()=>{
     clean($("material-form"));
     const form=$("material-form");
     field(form,"title").value="Science Paper 1";
     field(form,"subject").value="Science";
     field(form,"paper_number").value="Paper 1";
     field(form,"content_type").value="Past paper";
     field(form,"access_type").value="free";
     field(form,"status").value="published";
     syncScienceSelector();
     notify("Science Paper 1 selected. Choose a PDF and save to publish.");
     openUploader(true);
   });
   const science2Preset=$("science-2-preset");
   if(science2Preset)science2Preset.addEventListener("click",()=>{
     clean($("material-form"));
     const form=$("material-form");
     field(form,"title").value="Science Paper 2";
     field(form,"subject").value="Science";
     field(form,"paper_number").value="Paper 2";
     field(form,"content_type").value="Past paper";
     field(form,"access_type").value="free";
     field(form,"status").value="published";
     syncScienceSelector();
     notify("Science Paper 2 selected. Choose the actual examination PDF and confirm its year before publishing.");
     openUploader(true);
   });
   const materialsForm=$("material-form");
   field(materialsForm,"subject").addEventListener("change",syncScienceSelector);
   field(materialsForm,"content_type").addEventListener("change",syncScienceSelector);
   field(materialsForm,"paper_number").addEventListener("input",syncScienceSelector);
   field(materialsForm,"paper_number").addEventListener("change",syncScienceSelector);
   const scienceSelector=$("science-paper-selector");
   if(scienceSelector)scienceSelector.addEventListener("change",()=>{
     if(scienceSelector.value)field(materialsForm,"paper_number").value=scienceSelector.value;
   });
   syncScienceSelector();
   const refreshPreview=$("refresh-preview");
   if(refreshPreview)refreshPreview.addEventListener("click",()=>{const iframe=$("site-preview");if(iframe)iframe.src="index.html";});
   const refreshPayments=$("zb-payments-refresh");
   if(refreshPayments)refreshPayments.addEventListener("click",loadPayments);
   document.querySelectorAll("[data-refresh]").forEach(b=>b.addEventListener("click",()=>loadRecords(b.dataset.refresh)));
   $("material-form").addEventListener("submit",saveMaterial);
   field($("material-form"),"status").addEventListener("change",function(){
     publishMessage(this.value==="published"?"Published is selected. Save PDF to make it public.":"This paper will stay private until you select Published and save.",null,false);
   });
   $("post-form").addEventListener("submit",savePost);
   $("link-form").addEventListener("submit",saveLink);
   $("material-clear").addEventListener("click",()=>{clean($("material-form"));syncScienceSelector();});
   $("post-clear").addEventListener("click",()=>clean($("post-form")));
   $("link-clear").addEventListener("click",()=>clean($("link-form")));
   if(window.location.hash==="#upload")showTab("materials");
   const session=await client.auth.getSession();
   if(session.error){sayError(session.error);loginPanel.classList.remove("hidden");return;}
   if(session.data.session){
     try{await showAuthenticated();}catch(err){sayError(err);loginPanel.classList.remove("hidden");}
   }else{loginPanel.classList.remove("hidden");}
 }
 start();
})();