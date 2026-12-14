/* ZamBright Academy public catalogue. No admin privileges or secret keys in this file. */
(function () {
  "use strict";
  const config = window.ZAMBRIGHT_CONFIG || {};
  const ready = Boolean(config.supabaseUrl && config.supabasePublishableKey && window.supabase && window.supabase.createClient);
  if (!ready) return; // Keep the existing honest "library being prepared" message during setup.
  const client = window.supabase.createClient(config.supabaseUrl, config.supabasePublishableKey);
  let materials = [];
  const resultHolder = document.getElementById("material-results");
  const count = document.getElementById("count");
  const subject = document.getElementById("subject");
  const grade = document.getElementById("grade");
  const type = document.getElementById("type");
  const search = document.getElementById("search");
  const year = document.getElementById("year-filter");
  const paper = document.getElementById("paper-filter");
  let audience = "pupil";

  function el(tag, className, content) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (content !== undefined) node.textContent = content;
    return node;
  }
  function wa(message) { return "https://wa.me/" + (config.whatsapp || "260973731979") + "?text=" + encodeURIComponent(message); }
  function isTeacherType(value) { return ["Lesson plan", "Weekly forecast", "Scheme of work"].includes(value); }
  function matchesGrade(savedGrade, selectedGrade) {
    if(!selectedGrade) return true;
    const current=String(savedGrade||"").trim().toLowerCase();
    const chosen=String(selectedGrade).trim().toLowerCase();
    if(current===chosen) return true;
    const numberedGrade=chosen.match(/^grade\s+(\d+)$/);
    return Boolean(numberedGrade && [numberedGrade[1], "grade"+numberedGrade[1], "g"+numberedGrade[1]].includes(current));
  }
  function clear(node) { if (node) node.replaceChildren(); }
  function selectedResults() {
    return materials.filter(function (m) {
      const text = [m.title,m.subject,m.grade,m.topic,m.description,m.paper_number,m.exam_year].join(" ").toLowerCase();
      return (!subject.value || m.subject===subject.value)
        && matchesGrade(m.grade,grade.value)
        && (!type.value || m.content_type===type.value)
        && (!year || !year.value || String(m.exam_year || "") === year.value)
        && (!paper || !paper.value || String(m.paper_number || "").toLowerCase().includes(paper.value.toLowerCase()))
        && (!search.value || text.includes(search.value.trim().toLowerCase()))
        && (audience==="teacher" || !isTeacherType(m.content_type));
    });
  }

  const pdfModal=document.getElementById("pdf-preview");
  let previewItem=null,previewCaller=null;
  function fileNameFor(item){
    const title=String(item.title||"Past paper");
    const base=[item.exam_year,title].filter(Boolean).join(" ")
      .replace(/[^\w\s.-]/g,"").replace(/\s+/g,"_").slice(0,110);
    return (base||"ZamBright_Paper").replace(/\.pdf$/i,"")+".pdf";
  }
  function fileSizeText(bytes){
    const size=Number(bytes);
    if(!Number.isFinite(size)||size<=0)return "";
    return (size/(1024*1024)).toFixed(1)+" MB";
  }
  function closePreview(){
    if(!pdfModal||pdfModal.hidden)return;
    pdfModal.hidden=true;document.body.classList.remove("pdf-preview-open");
    const frame=document.getElementById("pdf-preview-frame");
    if(frame)frame.src="about:blank";
    previewItem=null;
    if(previewCaller)previewCaller.focus();
    previewCaller=null;
  }
  function bindPreview(){
    if(!pdfModal)return;
    const close=document.getElementById("pdf-preview-close");
    if(close)close.addEventListener("click",closePreview);
    pdfModal.addEventListener("click",function(event){if(event.target===pdfModal)closePreview();});
    document.addEventListener("keydown",function(event){
      if(event.key==="Escape"&&!pdfModal.hidden){event.preventDefault();closePreview();}
      if(event.key==="Tab"&&!pdfModal.hidden){
        // Keep keyboard focus within the open preview dialog.
        const focusables=[...pdfModal.querySelectorAll('a[href],button:not([disabled])')];
        if(!focusables.length)return;
        const first=focusables[0],last=focusables[focusables.length-1];
        if(event.shiftKey&&document.activeElement===first){event.preventDefault();last.focus();}
        else if(!event.shiftKey&&document.activeElement===last){event.preventDefault();first.focus();}
      }
    });
    const download=document.getElementById("pdf-preview-download");
    if(download)download.addEventListener("click",function(){if(previewItem)downloadPdf(previewItem,download);});
  }
  async function viewPdf(item,button){
    if(item.access_type!=="free")return;
    if(!pdfModal){
      window.alert("PDF preview is unavailable on this browser. Use Download PDF instead.");
      return;
    }
    previewItem=item;previewCaller=button;
    const title=document.getElementById("pdf-preview-title");
    const status=document.getElementById("pdf-preview-status");
    const frame=document.getElementById("pdf-preview-frame");
    const newTab=document.getElementById("pdf-preview-newtab");
    title.textContent=(item.exam_year?item.exam_year+" ":"")+item.title;
    status.textContent="Preparing PDF preview. A large PDF may use considerable mobile data.";
    frame.src="about:blank";newTab.removeAttribute("href");
    pdfModal.hidden=false;document.body.classList.add("pdf-preview-open");
    document.getElementById("pdf-preview-close").focus();
    button.disabled=true;
    try{
      const result=await client.storage.from("zambright-materials").createSignedUrl(item.storage_path,120);
      if(result.error)throw result.error;
      if(previewItem!==item)return;
      frame.src=result.data.signedUrl;
      newTab.href=result.data.signedUrl;
      status.textContent="Showing PDF preview"+(fileSizeText(item.file_size_bytes)?" · "+fileSizeText(item.file_size_bytes):"")+". If it does not display on this device, use Open PDF in new tab or Download PDF.";
    }catch(error){
      if(previewItem===item)status.textContent="Preview unavailable: "+(error.message||"Please retry.")+" Try Download PDF or contact ZamBright Academy.";
    }finally{button.disabled=false;}
  }
  async function downloadPdf(item,button){
    if(item.access_type!=="free")return;
    const original=button.textContent;
    button.disabled=true;button.textContent="Preparing download…";
    try{
      // Stream the file directly from Supabase: avoids buffering large PDFs in mobile memory.
      // The signed URL enforces Content-Disposition: attachment and preserves the filename.
      const response=await client.storage.from("zambright-materials")
        .createSignedUrl(item.storage_path,120,{download:fileNameFor(item)});
      if(response.error)throw response.error;
      if(!response.data||!response.data.signedUrl)throw Error("Unable to prepare a secure download link.");
      const a=document.createElement("a");
      a.href=response.data.signedUrl;
      a.download=fileNameFor(item);
      a.rel="noopener noreferrer";
      if(window.ZamBrightTraffic)window.ZamBrightTraffic.record("pdf_download",null,item.id);
      document.body.appendChild(a);a.click();a.remove();
      const status=document.getElementById("pdf-preview-status");
      if(pdfModal&&!pdfModal.hidden&&status)status.textContent="Download started. Check your browser's Downloads folder when it finishes.";
    }catch(error){
      window.alert("Download failed. Please try again or contact ZamBright Academy. "+(error.message||""));
    }finally{button.disabled=false;button.textContent=original;}
  }
  // Keep editorial/processing notes in the saved record; show only useful paper details on public cards.
  function publicMaterialDescription(item){
    const raw=String(item.description||"").trim();
    if(String(item.content_type||"").toLowerCase()!=="past paper"){
      return raw||(item.topic?"Topic: "+item.topic:"ZamBright Academy educational resource");
    }
    if(/^Updated Grade 12 ECZ Science Paper 2 \(5124\/2\), 15 July 2026 GCE\. Partial question paper: pages 1-18 of 24\. Previously obscured C3 wording on page 18 has been reconstructed from a worked-solutions reference and is not verified word for word against the original\. Pages 19-24, including the Periodic Table, are not included\.$/.test(raw)){
      return "Pages 1–18 of 24 only. Periodic Table missing. C3 wording partly reconstructed; exact wording unverified.";
    }
    if(/^Complete cleaned Grade 12 ECZ Science Paper 2 \(5124\/2\), School Certificate \(Internal\), 10 November 2025\. All 21 pages including the Periodic Table\. Straightened pages with ZamBright Academy branding; original examination wording and layout preserved\.$/.test(raw)){
      return "";
    }
    let brief=raw.replace(/^One examination only\.\s*/i,"");
    if(/\bquestion paper\b/i.test(item.title||"")){
      brief=brief.replace(/^Question paper; no worked-answer booklet attached\.\s*/i,"")
        .replace(/^Questions without the separate worked-answer booklet\.\s*/i,"")
        .replace(/^No matching GCE answer booklet was supplied\.\s*/i,"");
    }
    return brief||(item.topic?"Topic: "+item.topic:"");
  }
  const indexedSciencePapers=new Set(["97f06a70-1efc-4674-b80e-00e7521045da","c5d933ee-5735-4cc4-a711-ac1a36069085","92ad399a-57fb-4a41-b7fa-012f43858f62","6e77a8f8-4a82-4bca-9f0d-97ca542af60b","0b09df3e-2da8-4681-8026-0fc1cd56747a","b24f83b7-5054-43e6-b58b-5f844c0c2fd4","df46a8f1-8fa9-4f4c-ab5b-6e71a70ef6a2","85d1229f-bb9d-4670-a9a9-7b5bde30dae0","4e75c22e-7123-465b-acac-d724144cf7ff","c3717ebd-b5ba-4913-9702-785edde17882","603dd45d-3b06-4d95-a76f-53d4d94ef46b","11a0dadf-cbe6-4f33-91df-6bffa03772d6","d0390449-b899-48f6-ab38-d22219e21f77","9afa166a-ebe3-4e0a-9bb6-f19f9c872182","da0819a0-be99-493e-8d0e-6f123a1cb366","a2465c45-71d8-44cb-ad1d-343de3b5f68a","0eaaf959-cace-42b8-8f27-c2a4dd24b799","bb92c010-2ab6-4665-b6e5-9ea2972fe1a7","cb2760f4-995d-4c06-9d7a-c2d39a7f4fb2","bb4f7680-6e86-4762-82f2-624429171728","0e57d716-3e66-4699-91fe-c4bd623e3d0b","88108e68-febc-487a-87f6-5a34e26a44c6","e0be9b35-75f3-49d4-b143-28e8d8fc22af","edc94a6e-7fb7-490a-bbcd-240e615c355b","c4638c10-c561-4a11-83b2-a53d770fa340","21db3dea-cf1f-4c94-81a3-bafd55c60ba6","63b21740-5650-48fb-96c9-ee2471b498d7","b4e0119e-bdcb-47df-b1a7-cd331ca20205","676d9ae7-1c09-465e-b031-26a2edf72b5b","b6cf2f1e-d8bf-4a45-ae4d-69bc02e75707","f13f4232-39c4-4b8f-864a-7681c84d3630","65c1b8b0-3b35-4645-afc4-830871b42808","ae3bcfca-83ac-4804-bb54-0cd820f28db2","98b1272d-7ad4-472c-a256-d20f0bb21c68","4f8a11b0-a980-4ba1-b51a-4a3d2446e179","92214e72-95a6-45cd-b2dd-a894333b4d8b","d2a5b75b-15d9-4a66-b2ae-ef75f4b575a4","b76b41f2-8895-4762-bf94-96e6b850ff0e","e3d6d58c-7d22-4f12-ab6b-ec2bf05eaac2","ac5579f3-d008-465a-858c-ec0bb0300a52","9353680e-53de-42ef-8d95-82c18a35db34","40324e38-8902-4166-8654-3e1b5e9845ad","f9d875e5-fd5b-424f-a9bf-738efcf912de","4e8c5677-e490-4457-a5c9-97db1be417af","8f4cdbc4-ff74-4020-8c13-6e402fffad3a","008faf1f-3f4c-487c-9d88-f81232b574eb","1d5af447-1f1a-48d0-934c-30be60fe76c7","dec3adcd-dd92-4bd1-86de-3b01fe0e1b5f","b99ed3c4-87d0-4f63-8655-06d2466eedca","d325ad52-3f71-403b-b8a7-a6bcd69b4e5d","8bb1fab3-e3b6-4386-aaa6-04953da1df6f","010c31ba-7c4a-4e98-ac01-b2ec1aedadf6","4d1ec188-2408-4088-9610-7d487bea02e6"]);
  function renderMaterial(item){
    const card=el("article","catalogue-card");
    const year=item.exam_year?String(item.exam_year):"Year not recorded";
    const tag=el("span","catalogue-tag",year+" · "+item.content_type+" · Grade/Form "+item.grade);
    const titleText=item.exam_year&&!new RegExp("\\b"+String(item.exam_year)+"\\b").test(item.title)
      ?item.exam_year+" "+item.title:item.title;
    const title=el("h3","",titleText);
    const meta=el("p","catalogue-meta",[item.subject,item.paper_number].filter(Boolean).join(" · "));
    card.append(tag,title,meta);
    const description=publicMaterialDescription(item);
    if(description)card.append(el("p","",description));
    const detail=[fileSizeText(item.file_size_bytes),Number(item.page_count)>0?item.page_count+" pages":""].filter(Boolean).join(" · ");
    if(detail)card.append(el("p","catalogue-meta-extra","PDF · "+detail));
    const actions=el("div","catalogue-actions");
    if(item.access_type==="free"){
      const view=el("button","btn gold","View PDF");
      view.type="button";view.addEventListener("click",function(){viewPdf(item,view);});
      const save=el("button","btn","Download PDF");
      save.type="button";save.addEventListener("click",function(){downloadPdf(item,save);});
      if(item.content_type==="Past paper"&&indexedSciencePapers.has(item.id)){
        const practise=el("a","btn gold","Practise this paper →");
        practise.href="/digital-learning-practice?paperId="+encodeURIComponent(item.id);
        view.className="btn";actions.append(practise);
      }
      actions.append(view,save);
    }else{
      const price=Number(item.price_zmw||0);
      const b=el("a","btn gold","Enquire to buy · K"+price.toFixed(2));
      b.href=wa("Hello ZamBright Academy. I would like to purchase: "+item.title+" (K"+price.toFixed(2)+"). How do I pay?");
      b.target="_blank";b.rel="noopener noreferrer";
      actions.append(b);
    }
    card.append(actions);
    return card;
  }
  const libraryPageSize=48;
  let libraryPage=0, libraryRequest=0, filterTimer;
  const onLibrary=()=>["library","subjects"].includes(document.documentElement.dataset.zbRoute)&&!new URLSearchParams(location.search).has("view");
  const catalogueFields="id,title,subject,grade,topic,exam_year,paper_number,content_type,description,access_type,price_zmw,storage_path,status,file_size_bytes,page_count";
  const obcCategoryTypes={"papers":["Past paper","Answer booklet"],"assessments":["School-based assessment","SBA","SBS","Test / assessment"],"lessons":["Lesson plan"],"schemes":["Scheme of work","Weekly forecast"],"notes":["Revision notes","Teaching notes","Learning notes","Notes"],"pamphlets":["Pamphlet"],"syllabuses":["Syllabus"],"marking":["Marking guide"],"practicals":["Practical assessment"]};
  const obcCategory=new URLSearchParams(location.search).get("category");
  const obcSelectedTypes=Object.prototype.hasOwnProperty.call(obcCategoryTypes,obcCategory)?obcCategoryTypes[obcCategory]:null;
  function scheduleMaterials(){libraryPage=0;clearTimeout(filterTimer);filterTimer=setTimeout(drawMaterials,250);}
  async function drawMaterials(){
    if(!resultHolder||!onLibrary())return;
    const request=++libraryRequest;
    if(count)count.textContent="Loading published resources…";
    try{
      let query=client.from("zambright_materials").select(catalogueFields,{count:"exact"}).eq("status","published");
      query=query.not("grade","ilike","form%").not("storage_path","like","cbc/%").neq("content_type","Prospectus");
      if(obcSelectedTypes)query=query.in("content_type",obcSelectedTypes);
      if(subject.value)query=query.eq("subject",subject.value);
      if(grade.value){const m=grade.value.match(/^Grade\s+(\d+)$/i);query=m?query.or("grade.ilike.Grade "+m[1]+",grade.ilike."+m[1]+",grade.ilike.grade"+m[1]+",grade.ilike.g"+m[1]):query.ilike("grade",grade.value);}
      if(type.value)query=query.eq("content_type",type.value);
      if(!obcSelectedTypes&&audience!=="teacher")query=query.not("content_type","in",'("Lesson plan","Weekly forecast","Scheme of work")');
      if(year&&year.value)query=query.eq("exam_year",Number(year.value));
      if(paper&&paper.value){const x=paper.value.replace(/[^\p{L}\p{N}\s-]/gu," ").trim();if(x)query=query.ilike("paper_number","%"+x+"%");}
      const term=search.value.replace(/[^\p{L}\p{N}\s-]/gu," ").trim().slice(0,100);
      if(term){const pattern="%"+term.split(/\s+/).join("%")+"%";const fields=["title","subject","topic","description","paper_number"];const filters=fields.map(x=>x+".ilike."+pattern);if(/^\d{4}$/.test(term))filters.push("exam_year.eq."+term);query=query.or(filters.join(","));}
      const offset=libraryPage*libraryPageSize;
      const r=await query.order("exam_year",{ascending:false,nullsFirst:false}).order("id",{ascending:true}).range(offset,offset+libraryPageSize-1);
      if(request!==libraryRequest)return;
      if(r.error)throw r.error;
      const total=r.count||0,rows=r.data||[];
      clear(resultHolder);
      if(count)count.textContent=total.toLocaleString()+" published resources";
      if(!rows.length){resultHolder.append(el("p","desc","No published resources match your filters. Try clearing filters."));return;}
      const years=new Map();rows.forEach(m=>{const k=m.exam_year?String(m.exam_year):"Year not recorded";if(!years.has(k))years.set(k,[]);years.get(k).push(m);});
      years.forEach((items,label)=>{const group=el("section","catalogue-year-group");group.append(el("h3","browse-year-heading",label==="Year not recorded"?label:"Examination year "+label));const cards=el("div","catalogue-grid");items.forEach(m=>cards.append(renderMaterial(m)));group.append(cards);resultHolder.append(group);});
      const controls=el("div","catalogue-actions");
      const prev=el("button","btn","← Previous"),next=el("button","btn","Next →");prev.type=next.type="button";prev.disabled=libraryPage===0;next.disabled=offset+rows.length>=total;
      prev.addEventListener("click",()=>{libraryPage--;drawMaterials();});next.addEventListener("click",()=>{libraryPage++;drawMaterials();});
      controls.append(prev,el("span","catalogue-meta","Showing "+(offset+1)+"–"+(offset+rows.length)+" of "+total),next);resultHolder.append(controls);
    }catch(err){if(request!==libraryRequest)return;clear(resultHolder);if(count)count.textContent="Library temporarily unavailable";resultHolder.append(el("p","desc","Unable to load the catalogue. Refresh or try again."));console.warn("ZamBright catalogue",err);}
  }
  function bindFilters(){
    [subject,grade,type,search,year,paper].filter(Boolean).forEach(function(input){ input.addEventListener("input",scheduleMaterials);input.addEventListener("change",scheduleMaterials);});
    document.querySelectorAll("[data-subject]").forEach(function(button){
      button.addEventListener("click",function(){openBrowse("subject",button.getAttribute("data-subject"),0,true);});
    });
    const reset=document.getElementById("reset");if(reset)reset.addEventListener("click",function(){if(year)year.value="";if(paper)paper.value="";libraryPage=0;drawMaterials();});
    [["pupil","pupil"],["teacher","teacher"]].forEach(function(pair){const tab=document.getElementById(pair[0]);if(tab)tab.addEventListener("click",function(){audience=pair[1];libraryPage=0;drawMaterials();});});
  }
  function renderPosts(posts,holderId="post-list"){
    const holder=document.getElementById(holderId);if(!holder)return;
    clear(holder);
    if(!posts.length){holder.append(el("p","desc","Our first articles are coming soon."));return;}
    posts.forEach(function(item){
      const card=el("article","catalogue-card");
      card.id="post-"+item.id;
      card.append(el("span","catalogue-tag",item.category),el("h3","",item.title));
      if(item.id==="31e33e8a-6db9-4b2c-bb80-49e94f774aac"){
        card.id="research-guide";
        const picture=el("img","");picture.src="images/articles/research-guide.png";picture.alt="ZamBright Academy illustrated guide to writing a focused research title and the six stages from research idea to report";picture.loading="lazy";picture.width=1199;picture.height=1312;picture.style.cssText="display:block;max-width:100%;height:auto;margin:16px auto;border-radius:10px";card.append(picture);
        const body=el("div","post-body");
        for(const block of item.body.split(/\n\n+/)){
          if(/^(?:\d+\. [A-Z][A-Z ]+|RECOMMENDED ACADEMIC READING|DO YOU NEED RESEARCH GUIDANCE\?)$/.test(block)){body.append(el("h3","",block));continue;}
          const para=el("p","");para.style.whiteSpace="pre-line";
          for(const part of block.split(/(https:\/\/[^\s]+)/g)){if(part.startsWith("https://")){const link=el("a","",part);link.href=part;link.rel="noopener noreferrer";link.style.overflowWrap="anywhere";para.append(link);}else para.append(document.createTextNode(part));}
          body.append(para);
        }
        card.append(body);
        const more=el("a","btn gold","Explore our research and academic support");more.href="?service=academic-support";card.append(more);const samples=el("a","btn","Browse free sample research proposals");samples.href="?service=academic-support#research-proposal-library";card.append(samples);
      }else{const body=el("p","post-body",item.body);card.append(body);}
      if(item.facebook_permalink){try{const u=new URL(item.facebook_permalink);if(u.protocol==="https:"&&u.hostname==="www.facebook.com"){
        const action=el("div","zb-social-actions");const a=el("a","btn gold","View original on Facebook ↗");a.href=u.href;a.target="_blank";a.rel="noopener noreferrer";action.append(a);
        if(/\/(reel|videos)\//.test(u.pathname)){const watch=el("button","btn","Load Facebook video");watch.type="button";watch.addEventListener("click",()=>{const frame=document.createElement("iframe");frame.className="zb-social-frame";frame.title="Facebook video: "+item.title;frame.src="https://www.facebook.com/plugins/video.php?href="+encodeURIComponent(u.href)+"&show_text=false";frame.allow="encrypted-media; picture-in-picture; fullscreen";frame.allowFullscreen=true;frame.loading="lazy";card.append(frame);watch.disabled=true;});action.append(watch);}
        card.append(action);card.append(el("p","catalogue-meta","Originally posted on ZamBright Academy Facebook Page. Video playback depends on Facebook availability."));
      }}catch(_){} }
      holder.append(card);
    });
  }
  function classifyPartner(item){
    const name=String(item.name||"").toLowerCase().replace(/[^a-z0-9]/g,"");
    const category=String(item.category||"").toLowerCase();
    if(/^(zamloan|zamcash|biumoney|zedloans)/.test(name))return "loans";
    if(/^(unicaf|edubridge)/.test(name))return "education";
    if(/\b(loan|loans|lending|credit|finance|financial|microfinance)\b/.test(category))return "loans";
    if(/\b(education|educational|university|scholarship|college|training|study|learning)\b/.test(category))return "education";
    return "";
  }
  const loanCardInfo={"zamloan":{"name":"ZamLoan","tag":"Payroll loans","headline":"A payroll loan without the journey","summary":"Are you a civil servant or salaried employee looking for a loan without travelling to a branch? Apply directly from your phone and receive funds if the lender approves your application.","benefits":["Advertised loans from K5,000 to K100,000","Repayment periods of 6 to 48 months","Apply online from home or work","Salary-linked repayments"],"cost":"Check your approved amount, monthly deductions, interest and total repayment before accepting."},"zamcash":{"name":"Zamcash","tag":"Short-term mobile loans","headline":"Apply for a small loan from your phone","summary":"Are you a Zambian citizen aged 21–60 with a valid NRC and an active mobile-money account? If you meet Zamcash's employment and credit requirements, you can check your loan eligibility online.","benefits":["Published range: K200–K2,000","First-time customer limit advertised as K500; availability varies","Online application without a branch visit","Mobile-money disbursement after approval"],"cost":"Example advertised: K500 with K600 repayment in 14 days. A processing fee may be deducted; check the net amount received, all charges and your due date."},"biumoney":{"name":"BIU Money","tag":"Mobile salary advances","headline":"A mobile borrowing option for government workers","summary":"Are you a government worker or service member looking for a short-term salary advance? Check your eligibility from your phone without travelling to a branch. Funds are sent to your supported mobile wallet after approval.","benefits":["Online application for eligible civil servants","Have your NRC and mobile-money number ready","14- or 28-day options advertised","Receive funds through supported mobile money"],"cost":"Illustrative offer: K1,000 with K1,200 repayment in 14 days. Check origination and late-payment fees, the amount received and your actual offer."},"zeedloans":{"name":"ZeedLoans","tag":"Online personal loans","headline":"Explore a personal loan from your smartphone","summary":"Are you a Zambian adult with a valid ID and an active mobile number? ZeedLoans lets eligible applicants submit their details online and check available credit without visiting a branch.","benefits":["Published product range: K200–K5,000","Apply using your smartphone","Upload required identity documents directly to the lender","Disbursement after credit approval"],"cost":"Illustrative referral-page offer: K500 with K600 repayment in 15 days. Other advertised terms differ; confirm the exact interest, service fee and due date offered to you."}};
  function renderLinks(links,area){
    const holder=document.getElementById(area==="education"?"education-affiliate-list":"affiliate-list");if(!holder)return;
    clear(holder);
    links=links.filter(item=>classifyPartner(item)===area);
    const unicafSlot=area==="education"?document.getElementById("unicaf-apply"):null;
    if(unicafSlot){clear(unicafSlot);unicafSlot.append(el("p","desc","Application link unavailable. Enquire on WhatsApp below."));}
    if(area==="loans"){const order=["Zamloan","Zamcash","BIU Money","ZeedLoans"];const rank=x=>{const n=order.indexOf(x.name);return n<0?order.length:n;};links.sort((a,b)=>rank(a)-rank(b));}
    if(!links.length){holder.append(el("p","desc",area==="education"?"No education application links have been published yet.":"No loan application links have been published yet."));return;}
    links.forEach(function(item){
      let target;
      try {target=new URL(item.url);if(target.protocol!=="https:")return;} catch(_){return;}
      const card=el("article","catalogue-card");
      const key=String(item.name||"").toLowerCase().replace(/[^a-z0-9]/g,"");
      const details=area==="loans"?loanCardInfo[key]:null;
      if(details){
        card.classList.add("zb-loan-card");
        const hero=el("div","zb-loan-hero zb-loan-"+key);
        const heading=el("div","zb-loan-heading");heading.append(el("span","zb-loan-label","Independent referral"),el("strong","zb-loan-name",details.name),el("span","zb-loan-subtitle",details.tag));
        const photo=el("img","zb-loan-photo");photo.src="images/loan-referrals/"+key+".jpg";photo.alt="Original illustrative promotional portrait for "+details.name;photo.loading="lazy";photo.decoding="async";hero.append(heading,photo);card.append(hero,el("p","zb-loan-image-note","ZamBright Academy illustration · not an official lender advertisement"),el("h3","",details.headline),el("p","",details.summary),el("p","zb-loan-cost",details.cost));
        const benefits=el("ul","zb-loan-benefits");for(const benefit of details.benefits){benefits.append(el("li","",benefit));}card.insertBefore(benefits,card.querySelector(".zb-loan-cost"));
      }else card.append(el("span","catalogue-tag",item.category||"Partner"),el("h3","",item.name),el("p","",item.description||"View more information on the provider's own website."));
      if(item.is_affiliate)card.append(el("p","disclosure",area==="loans"?"Affiliate link: ZamBright Academy may earn a referral commission. We do not provide or approve loans.":"Affiliate link: ZamBright Academy may earn a referral commission. The institution determines admission and eligibility."));
      const eduBridge=area==="education"&&/^edubridge/i.test(item.name||"");
      const unicaf=area==="education"&&/^unicaf/i.test(item.name||"");
      const link=el("a","btn gold",area==="loans"?"Apply on "+(details?details.name:item.name)+" ↗":eduBridge?"Register interest on WhatsApp ↗":unicaf?"Apply here — Unicaf referral ↗":"Visit provider ↗");
      link.href=target.href;link.dataset.zbProvider=item.id;link.target="_blank";link.rel=item.is_affiliate?"sponsored nofollow noopener noreferrer":"noopener noreferrer";
      if(details)card.append(el("p","zb-loan-image-note","Apply directly on "+target.hostname+" using our referral link. Approval and terms depend on the lender."));
      card.append(link);holder.append(card);
      if(unicaf&&unicafSlot&&!unicafSlot.querySelector("a")){clear(unicafSlot);unicafSlot.append(link.cloneNode(true));if(item.is_affiliate)unicafSlot.append(el("p","disclosure","ZamBright Academy may earn a referral commission. Unicaf determines admission and eligibility."));}
    });
  }


  // The public subject library operates entirely inside the one ZamBright homepage.
  // Navigation history and deep links are supported without creating separate websites.
  const browserPanel=document.getElementById("browse-workspace");
  let browse={kind:"home",subject:"",paper:0,section:""};
  let papersLoaded=false,browseLoadError=false,loadedSubject="",subjectRequest=0;
  const subjectNames=["Mathematics","Science","Physics","Biology","Chemistry","Civic Education","Religious Education","English","Literature","Agricultural Science","Principles of Accounts"];
  const browsingIds={
    choices:"browse-choices",papers:"browse-papers",general:"browse-general",
    current:"browse-current",title:"browse-title",description:"browse-description",
    paperResult:"browse-paper-results",generalResult:"browse-general-results"
  };
  function element(id){return document.getElementById(id);}
  function paperIndex(item){
    const raw=String(item.paper_number||"").trim().toLowerCase();
    if(raw){
      const found=raw.match(/^(?:paper[\s:-]*)?(0?[1234]|one|two|three|four)$/);
      if(!found)return null;
      return {"1":1,"01":1,one:1,"2":2,"02":2,two:2,"3":3,"03":3,three:3,"4":4,"04":4,four:4}[found[1]]||null;
    }
    // Explicit titles only: don't confuse a topic's question number with the paper number.
    const matches=[...String(item.title||"").toLowerCase().matchAll(/\bpaper[\s:-]*(0?[1234]|one|two|three|four)\b/g)];
    if(matches.length!==1)return null;
    return {"1":1,"01":1,one:1,"2":2,"02":2,two:2,"3":3,"03":3,three:3,"4":4,"04":4,four:4}[matches[0][1]]||null;
  }
  function publishedPapers(subjectName,paperNumber){
    return materials.filter(function(m){
      return m.subject===subjectName&&m.content_type==="Past paper"&&paperIndex(m)===paperNumber;
    });
  }
  function otherSubjectMaterials(subjectName){
    return materials.filter(function(m){
      return m.subject===subjectName&&m.topic!=="Physics — Additional GCE"&&m.content_type!=="Answer booklet"&&(m.content_type!=="Past paper"||!paperIndex(m));
    });
  }
  function scienceAnswers(){return materials.filter(m=>m.subject==="Science"&&m.content_type==="Answer booklet"&&paperIndex(m)===1);}
  function extraGce(kind){return materials.filter(m=>m.subject==="Science"&&m.topic==="Physics — Additional GCE"&&m.content_type===kind);}
  function matchesBrowseSearch(item,term){
    if(!term)return true;
    return [item.title,item.subject,item.exam_year,item.paper_number,item.grade,item.topic,item.description].join(" ").toLowerCase().includes(term);
  }
  function browseEmpty(parent,heading,description){
    const container=el("div","browse-empty");
    container.append(el("strong","",heading),el("p","",description));
    parent.append(container);
  }
  function renderYearGroups(rows,id,emptyDescription){
    const holder=element(id);if(!holder)return;
    clear(holder);
    if(!papersLoaded){
      browseEmpty(holder,browseLoadError?"Unable to load the library":"Loading published papers…",
        browseLoadError?"Please refresh the website or contact ZamBright Academy.":"Fetching the current approved materials.");return;
    }
    if(!rows.length){
      browseEmpty(holder,"No published resources found",emptyDescription);return;
    }
    const sessionRank=m=>/\binternal\b/i.test(m.title||"")?0:/\bgce\b/i.test(m.title||"")?2:1;
    const ordered=rows.slice().sort(function(a,b){
      return (Number(b.exam_year)||0)-(Number(a.exam_year)||0)||sessionRank(a)-sessionRank(b)||
        String(a.title||"").localeCompare(String(b.title||""),undefined,{numeric:true});
    });
    if(browse.subject==="Science"&&(browse.paper===1||browse.section==="answers")){
      ordered.forEach(m=>holder.append(renderMaterial(m)));
      return;
    }
    const years=new Map();
    ordered.forEach(function(m){
      const key=m.exam_year?String(m.exam_year):"Year not recorded";
      if(!years.has(key))years.set(key,[]);
      years.get(key).push(m);
    });
    years.forEach(function(group,yearName){
      const section=el("section","browse-year");
      section.append(el("h3","browse-year-heading",yearName==="Year not recorded"?yearName:"Examination year "+yearName));
      const cards=el("div","catalogue-grid");
      group.forEach(m=>cards.append(renderMaterial(m)));
      section.append(cards);holder.append(section);
    });
  }
  function buildPaperChoice(subjectName,paperNumber,count){
    const button=el("button","browse-choice");button.type="button";
    button.append(el("strong","",subjectName+" Paper "+paperNumber));
    button.append(el("span","browse-choice-note","Browse approved Paper "+paperNumber+" PDFs, arranged by examination year and session."));
    const detail=el("em","browse-choice-count",
      (papersLoaded?count+" published paper"+(count===1?"":"s"):"Loading papers…")+" · Open Paper "+paperNumber+" →");
    button.append(detail);
    button.addEventListener("click",function(){
      const input=element("browse-paper-search");if(input)input.value="";
      openBrowse(browse.kind,browse.subject,paperNumber,true,"");
    });
    return button;
  }
  function buildBrowseChoices(){
    const holder=element(browsingIds.choices);
    if(!holder)return;
    clear(holder);
    const paperNumbers=[1,2];
    if(publishedPapers(browse.subject,3).length)paperNumbers.push(3);
    if(publishedPapers(browse.subject,4).length)paperNumbers.push(4);
    paperNumbers.forEach(function(n){
      holder.append(buildPaperChoice(browse.subject,n,publishedPapers(browse.subject,n).length));
    });
    if(browse.subject==="Physics"){const link=el("a","browse-choice");link.href="?view=science&paper=1";link.append(el("strong","","Science Physics (5124) — Yearly Collections"),el("span","browse-choice-note","Open the Science Physics question-paper collection; answers are listed separately under Science."),el("em","browse-choice-count","Browse Science Physics →"));holder.append(link);}
    if(browse.subject==="Science"){
      const button=el("button","browse-choice");button.type="button";
      button.append(el("strong","","Science Paper 1 Answers"),el("span","browse-choice-note","Internal and GCE answer booklets in descending year order."),el("em","browse-choice-count",(papersLoaded?scienceAnswers().length+" answer booklet"+(scienceAnswers().length===1?"":"s"):"Loading answers…")+" · Open answers →"));
      button.addEventListener("click",()=>{const input=element("browse-general-search");if(input)input.value="";openBrowse("science","Science",0,true,"answers");});holder.append(button);
    }
    const extras=otherSubjectMaterials(browse.subject);
    if(extras.length || browse.subject!=="Science"){
      const button=el("button","browse-choice");button.type="button";
      button.append(el("strong","",browse.subject==="Science"?"Yearly Collections & Other Materials":"Yearly Collections, Notes & Other Materials"));
      button.append(el("span","browse-choice-note","Past papers organised by year, including combined collections, revision notes and assessments."));
      button.append(el("em","browse-choice-count",
        (papersLoaded?extras.length+" published item"+(extras.length===1?"":"s"):"Loading materials…")+" · View materials →"));
      button.addEventListener("click",function(){
        const input=element("browse-general-search");if(input)input.value="";
        openBrowse(browse.kind,browse.subject,0,true,"other");
      });
      holder.append(button);
    }
  }
  function displayBrowse(){
    if(!browserPanel)return;
    const active=browse.kind!=="home";
    document.body.classList.toggle("zb-browse-mode",active);
    browserPanel.hidden=!active;
    if(!active)return;
    const choices=element(browsingIds.choices),papers=element(browsingIds.papers),general=element(browsingIds.general);
    const showingPaper=Boolean(browse.paper),showingAnswers=browse.section==="answers",showingGceQ=browse.section==="gce-questions",showingGceA=browse.section==="gce-answers",showingOther=browse.section==="other"||showingAnswers||showingGceQ||showingGceA;
    choices.hidden=showingPaper||showingOther;
    papers.hidden=!showingPaper;
    general.hidden=!showingOther;
    const back=element("browse-back-subject");
    back.hidden=!(showingPaper||showingOther);
    back.textContent=browse.subject;
    const pageTitle=showingPaper?browse.subject+" Paper "+browse.paper:
      showingGceQ?"Additional GCE Question Papers":showingGceA?"Additional GCE Answers":showingAnswers?"Science Paper 1 Answers":showingOther?browse.subject+" — Yearly Collections & Other Materials":browse.subject;
    element(browsingIds.title).textContent=pageTitle;
    element(browsingIds.current).textContent=showingPaper?"Paper "+browse.paper:showingGceQ?"GCE questions":showingGceA?"GCE answers":showingAnswers?"Paper 1 Answers":showingOther?"Other materials":browse.subject;
    element(browsingIds.description).textContent=showingPaper?
      (browse.subject==="Science"&&browse.paper===1?"One examination per PDF, newest year first, Internal before GCE. Preview or download each paper.":"Browse all published "+pageTitle+" documents by examination year. Preview a PDF or download it for offline study."):
      (showingGceQ||showingGceA)?"Additional GCE sessions, separated into individual examination PDFs. Original paper codes are in the titles.":showingAnswers?"Browse individual Science Physics answer booklets, newest year first, Internal before GCE.":showingOther?"Browse "+browse.subject+" yearly past-paper collections, revision notes and other materials.":
      "Choose a paper number to see its complete collection immediately. All papers stay inside the ZamBright Academy website.";
    if(!showingPaper&&!showingOther){
      buildBrowseChoices();
    }else if(showingPaper){
      const input=element("browse-paper-search");
      const q=(input&&input.value||"").trim().toLowerCase();
      const rows=publishedPapers(browse.subject,browse.paper).filter(m=>matchesBrowseSearch(m,q));
      element("browse-paper-count").textContent=papersLoaded?rows.length+" paper"+(rows.length===1?"":"s"):"Loading…";
      renderYearGroups(rows,browsingIds.paperResult,
        q?"Try another year or paper title.":"No "+pageTitle+" has been published yet. This collection is ready for future approved uploads.");
    }else{
      const input=element("browse-general-search");
      const q=(input&&input.value||"").trim().toLowerCase();
      const rows=(showingGceQ?extraGce("Past paper"):showingGceA?extraGce("Answer booklet"):showingAnswers?scienceAnswers():otherSubjectMaterials(browse.subject)).filter(m=>matchesBrowseSearch(m,q));
      element("browse-general-count").textContent=papersLoaded?rows.length+" resource"+(rows.length===1?"":"s"):"Loading…";
      renderYearGroups(rows,browsingIds.generalResult,
        q?"Try searching by another title or year.":showingAnswers?"Separate answer booklets will appear here when uploaded.":"Approved "+browse.subject+" notes and other resources will appear here when published.");
    }
  }
  function browseUrl(kind,subjectName,paper,section){
    const u=new URL(window.location.href);
    ["view","paper","subject","material"].forEach(key=>u.searchParams.delete(key));
    u.hash="";
    if(kind!=="home"){
      if(subjectName==="Science")u.searchParams.set("view","science");
      else{
        u.searchParams.set("view","subject");
        u.searchParams.set("subject",subjectName);
      }
      if(paper)u.searchParams.set("paper",String(paper));
      if(["other","answers","gce-questions","gce-answers"].includes(section))u.searchParams.set("material",section);
    }
    return u.pathname+u.search;
  }
  function openBrowse(kind,subjectName,paper,addHistory,section){
    if(!subjectNames.includes(subjectName)){goHome(false);return;}
    if(subjectName==="Science"&&section==="gce-questions"){paper=1;section="";}
    if(subjectName==="Science"&&section==="gce-answers"){paper=0;section="answers";}
    browse={kind:subjectName==="Science"?"science":"subject",subject:subjectName,
      paper:[1,2,3,4].includes(paper)?paper:0,section:["answers","gce-questions","gce-answers"].includes(section)&&subjectName==="Science"?section:section==="other"?"other":""};
    if(browse.paper)browse.section="";
    if(addHistory)window.history.pushState({zbBrowse:true},"",browseUrl(browse.kind,browse.subject,browse.paper,browse.section));
    if(loadedSubject!==subjectName){papersLoaded=false;materials=[];loadSubjectMaterials(subjectName);}
    displayBrowse();
    if(addHistory&&window.ZamBrightTraffic)window.ZamBrightTraffic.view();
    window.scrollTo({top:0,behavior:"instant"});
  }
  function goHome(addHistory){
    if(addHistory){window.location.assign("?service=obc&category=papers");return;}
    browse={kind:"home",subject:"",paper:0,section:""};
    if(addHistory)window.history.pushState({zbBrowse:true},"",browseUrl("home","",0,""));
    displayBrowse();window.scrollTo({top:0,behavior:"instant"});
  }
  function syncBrowseFromUrl(){
    const query=new URLSearchParams(window.location.search);
    const requested=query.get("view"),target=query.get("subject");
    const paper=Number(query.get("paper"));
    const section=query.get("material");
    if(requested==="science")openBrowse("science","Science",paper,false,section);
    else if(requested==="subject"&&subjectNames.includes(target))openBrowse("subject",target,paper,false,section);
    else goHome(false);
  }
  function bindBrowse(){
    const scienceCard=document.querySelector('[data-view-subject="Science"]');
    if(scienceCard)scienceCard.addEventListener("click",function(event){
      event.preventDefault();openBrowse("science","Science",0,true,"");
    });
    const home=element("browse-home"),back=element("browse-back-subject");
    if(home)home.addEventListener("click",()=>goHome(true));
    if(back)back.addEventListener("click",()=>openBrowse(browse.kind,browse.subject,0,true,""));
    const paperSearch=element("browse-paper-search"),generalSearch=element("browse-general-search");
    if(paperSearch)paperSearch.addEventListener("input",displayBrowse);
    if(generalSearch)generalSearch.addEventListener("input",displayBrowse);
    // Main website menus still reach the homepage's original information sections.
    document.querySelectorAll('a[href^="#"]').forEach(function(link){
      link.addEventListener("click",function(event){
        if(browse.kind==="home")return;
        event.preventDefault();
        const hash=link.getAttribute("href");
        goHome(false);
        const url=new URL(window.location.href);
        ["view","paper","subject","material"].forEach(key=>url.searchParams.delete(key));
        url.hash=hash;
        window.history.pushState({zbBrowse:true},"",url.pathname+url.search+url.hash);
        window.requestAnimationFrame(function(){
          const section=document.getElementById(hash.slice(1));
          if(section)section.scrollIntoView({behavior:"smooth",block:"start"});
        });
      });
    });
    window.addEventListener("popstate",syncBrowseFromUrl);
    syncBrowseFromUrl();
  }

  async function revealOwnerToolbar(){
    const traffic=window.ZamBrightTraffic;
    try{
      const current=await client.auth.getSession();
      if(current.error){traffic?.setEligibility(false);return;}
      if(!current.data?.session){traffic?.setEligibility(true);return;}
      const userResult=await client.auth.getUser();
      const user=userResult.data?.user;
      if(userResult.error||!user){traffic?.setEligibility(false);return;}
      const membership=await client.from("zambright_admins").select("user_id").eq("user_id",user.id).maybeSingle();
      if(membership.error){traffic?.setEligibility(false);return;}
      if(membership.data){
        try{localStorage.setItem("zb_owner_analytics_excluded_v1","1");}catch(_){}
        traffic?.setEligibility(false);
        const toolbar=document.getElementById("owner-toolbar");
        if(toolbar)toolbar.hidden=false;
      }else traffic?.setEligibility(true);
    }catch(error){traffic?.setEligibility(false);console.warn("Owner check unavailable; analytics skipped",error);}
  }

  async function fetchPublishedMaterials(subjectName){
    const batchSize=250,all=[];
    // Fetch every published record, not only the first 300, so old examination years remain discoverable.
    for(let start=0;start<20000;start+=batchSize){
      const result=await client.from("zambright_materials")
        .select("id,title,subject,grade,topic,exam_year,paper_number,content_type,description,access_type,price_zmw,storage_path,status,file_size_bytes,page_count")
        .eq("status","published").eq("subject",subjectName).not("grade","ilike","form%").not("storage_path","like","cbc/%")
        .order("created_at",{ascending:false}).order("id",{ascending:false})
        .range(start,start+batchSize-1);
      if(result.error)throw result.error;
      const rows=result.data||[];
      all.push(...rows);
      if(rows.length<batchSize)return {data:all,error:null};
    }
    throw Error("The public catalogue has exceeded its configured record limit. Please contact ZamBright Academy.");
  }
  async function loadSubjectMaterials(subjectName){
    const request=++subjectRequest;loadedSubject=subjectName;browseLoadError=false;
    try{const r=await fetchPublishedMaterials(subjectName);if(request!==subjectRequest)return;materials=r.data||[];papersLoaded=true;displayBrowse();}catch(err){if(request!==subjectRequest)return;papersLoaded=true;browseLoadError=true;loadedSubject="";displayBrowse();console.warn("Subject library",err);}
  }
  async function loadLatestEducationArticles(){
    const holder=document.getElementById("zb-home-article-links");if(!holder)return;
    try{const r=await client.from("zambright_posts").select("id,title,category,body").eq("status","published").in("category",["Education","Academy news"]).order("created_at",{ascending:false}).limit(3);if(r.error)throw r.error;if(!r.data?.length)return;clear(holder);for(const item of r.data){const research=item.id==="31e33e8a-6db9-4b2c-bb80-49e94f774aac";const a=el("a","zb-featured-article");a.href="?service=articles#"+(research?"research-guide":"post-"+item.id);a.append(el("strong","",item.title),el("span","",research?"Learn how to choose a research title, develop objectives and write a report.":(item.body||"").replace(/\s+/g," ").slice(0,130)+((item.body||"").length>130?"…":"")),el("b","","Read the article →"));holder.append(a);}}catch(e){console.warn("Latest education articles",e);}
  }
  async function init(){
    bindFilters();
    bindPreview();
    bindBrowse();
    const requestedSubject=new URLSearchParams(window.location.search).get("subject");
    if(requestedSubject && Array.from(subject.options).some(function(option){return option.value===requestedSubject;})){
      subject.value=requestedSubject;
    }
    revealOwnerToolbar();
    const route=document.documentElement.dataset.zbRoute||"home";
    if(onLibrary())drawMaterials();
    if(route==="home")loadLatestEducationArticles();
    if(["home","articles","loans","partners"].includes(route)){
      try{const financial=route!=="articles";let q=client.from("zambright_posts").select("id,title,category,body,facebook_permalink").eq("status","published");q=financial?q.eq("category","Financial literacy"):q.in("category",["Education","Academy news"]);if(route==="home")q=q.is("facebook_post_id",null);const b=await q.order("created_at",{ascending:false}).limit(route==="home"?6:30);if(b.error)throw b.error;if(route!=="home"||(b.data||[]).length)renderPosts(b.data||[],route==="home"?"home-finance-post-list":financial?"finance-post-list":"post-list");if(route==="articles"&&/^#(?:research-guide|post-[0-9a-f-]{36})$/.test(location.hash)){document.getElementById(location.hash.slice(1))?.scrollIntoView({block:"start"});}}catch(e){console.warn("Articles",e);}
      if(["loans","partners"].includes(route)){try{const b=await client.from("zambright_posts").select("id,title,category,body,facebook_permalink").eq("status","published").eq("category","Loan updates").order("created_at",{ascending:false}).limit(30);if(b.error)throw b.error;if((b.data||[]).length)renderPosts(b.data||[],"loan-social-post-list");}catch(e){console.warn("Loan updates",e);}}
    }
    if(route==="digital-learning"){
      loadPastPaperSubjects();
      const holder=document.getElementById("zb-literature-books");
      if(holder){
        const bookIds=["6251e875-5eaf-4967-acf8-d079d938698a","5844dd6a-8876-4082-ad0d-6182befd02b2"];
        try{
          const r=await client.from("zambright_materials").select(catalogueFields).eq("status","published").eq("access_type","free").in("id",bookIds);
          if(r.error)throw r.error;
          clear(holder);
          for(const item of (r.data||[]).sort((a,b)=>bookIds.indexOf(a.id)-bookIds.indexOf(b.id))){
            const card=el("article","catalogue-card");
            card.append(el("span","catalogue-tag","LITERATURE REVIEW · CHAPTER "+(bookIds.indexOf(item.id)+1)),el("h3","",item.title),el("p","",item.description),el("p","catalogue-meta-extra","Illustrated PDF · "+item.page_count+" pages · "+fileSizeText(item.file_size_bytes)));
            const actions=el("div","catalogue-actions");
            const view=el("button","btn gold","Read book");view.type="button";view.addEventListener("click",()=>viewPdf(item,view));
            const save=el("button","btn","Download PDF");save.type="button";save.addEventListener("click",()=>downloadPdf(item,save));
            actions.append(view,save);card.append(actions);holder.append(card);
          }
          if(!r.data?.length)holder.append(el("p","desc","Learner books are not currently available."));
        }catch(e){clear(holder);holder.append(el("p","desc","The learner books could not be loaded. Refresh the page or contact ZamBright Academy."));}
      }
    }
    if(route==="education-opportunities"){
      const holder=document.getElementById("edubridge-documents");
      if(holder){try{const r=await client.from("zambright_materials").select(catalogueFields).eq("status","published").in("storage_path",["papers/study-opportunities/edubridge-2026-27/prospectus.pdf","papers/study-opportunities/edubridge-2026-27/blank-agent-referral-form.pdf"]);if(r.error)throw r.error;clear(holder);for(const item of (r.data||[]).sort((a,b)=>Number(a.storage_path.endsWith("blank-agent-referral-form.pdf"))-Number(b.storage_path.endsWith("blank-agent-referral-form.pdf")))){const card=el("article","catalogue-card");card.append(el("h3","",item.title),el("p","",item.description));const actions=el("div","catalogue-actions");const view=el("button","btn gold","View PDF");view.type="button";view.addEventListener("click",()=>viewPdf(item,view));const save=el("button","btn","Download PDF");save.type="button";save.addEventListener("click",()=>downloadPdf(item,save));actions.append(view,save);card.append(actions);holder.append(card);}if(!r.data?.length)holder.append(el("p","desc","Documents are not yet available."));}catch(e){clear(holder);holder.append(el("p","desc","Documents could not be loaded. Contact ZamBright Academy."));}}
    }
    if(["loans","partners","education-opportunities"].includes(route)){
      const area=route==="education-opportunities"?"education":"loans";
      try{const c=await client.from("zambright_links").select("id,name,url,description,category,is_affiliate").eq("status","published").order("created_at",{ascending:false}).limit(100);if(c.error)throw c.error;renderLinks(c.data||[],area);}catch(e){const h=document.getElementById(area==="education"?"education-affiliate-list":"affiliate-list");if(h)h.textContent="Partner links temporarily unavailable. Please refresh.";console.warn("Partner links",e);}
    }
  }
  async function loadPastPaperSubjects(){
    const host=document.getElementById("zb-past-paper-subjects"),status=document.getElementById("zb-past-paper-status");
    if(!host||!status)return;
    try{
      const counts=new Map();
      for(let offset=0;;offset+=500){
        const r=await client.from("zambright_materials").select("id,subject").eq("status","published").eq("content_type","Past paper").order("id").range(offset,offset+499);
        if(r.error)throw r.error;
        for(const row of r.data||[]){const name=String(row.subject||"").trim();if(name)counts.set(name,(counts.get(name)||0)+1);}
        if((r.data||[]).length<500)break;
      }
      const names=[...new Set(["Science","Mathematics","Biology",...counts.keys()])].sort((a,b)=>a.localeCompare(b));
      const cards=names.map(name=>{
        const a=el("a");a.href="/digital-learning-practice?"+new URLSearchParams({subject:name}).toString();
        a.append(el("strong","",name),el("span","",name==="Science"?"Physics and Chemistry paper collections":"Browse by paper number and examination year"),el("b","","Choose paper →"));return a;
      });
      host.replaceChildren(...cards);
      status.textContent=counts.size+" subjects with published past-paper records. Select a subject to see interactive and PDF-only papers.";
    }catch(e){status.textContent="Additional subjects could not be loaded. Use Browse all interactive papers or refresh.";console.warn("Past-paper subjects",e);}
  }
  init();
})();