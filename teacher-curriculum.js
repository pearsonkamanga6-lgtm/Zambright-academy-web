/* ZamBright source-backed secondary curriculum selector. */
(function(){
"use strict";
const legacy={setMode, syncSubject, generate:$("generate").onclick, ref};
const control=document.createElement("div");
control.id="curriculumStatus";control.className="notice";control.setAttribute("aria-live","polite");control.textContent="Loading the CDC curriculum bank…";
$("controls").insertBefore(control,$("single"));
let dataset=null,doc=null,sourceRows=[],selectedRow=null,prepared=-1,manual=false;
const oldGrid=$("single").querySelector(".grid");
const oldTopicLabels=[$("mainTopic").closest("label"),$("topic").closest("label")];
const selector=document.createElement("div");selector.className="grid";selector.id="sourceSelectors";selector.hidden=true;
selector.innerHTML='<label>Topic<select id="sourceTopic"></select></label><label>Subtopic<select id="sourceSubtopic"></select></label><label style="grid-column:1/-1">Specific competence<select id="sourceCompetence"></select></label>';
$("single").insertBefore(selector,oldGrid);
const info=document.createElement("div");info.className="hint";info.id="sourceDetails";info.hidden=true;$("single").append(info);
function options(select,items,previous){select.replaceChildren();for(const [v,t] of items){const o=document.createElement("option");o.value=v;o.textContent=t;select.append(o)}if(items.some(x=>x[0]===previous))select.value=previous;}
function level(){return Number($("formChoice").value)>4?"alevel":"olevel"}
function currentForm(){return Number($("formChoice").value)}
function bankDocs(){return dataset.documents.filter(x=>x.level===level()).sort((a,b)=>a.subject.localeCompare(b.subject))}
function setSubjectOptions(preferred){const items=bankDocs().map(x=>[x.subject,x.subject+(x.rows.length?"":" — source pending")]);items.push(["other","Other subject — manual entry"]);options($("subjectChoice"),items,preferred);if(!items.some(x=>x[0]===preferred)&&items.some(x=>x[0]==="Physics"))$("subjectChoice").value="Physics"}
function key(r,sub){return JSON.stringify(sub?[r.track,r.topicCode,r.topic,r.subtopicCode,r.subtopic]:[r.track,r.topicCode,r.topic])}
function grouped(rows,sub){const m=new Map();for(const r of rows){const k=key(r,sub);if(!m.has(k))m.set(k,(sub?r.subtopicCode+" — "+r.subtopic:r.topicCode+" — "+r.topic))}return [...m]}
function sourceURL(r){return doc.pdf+"#page="+r.page}
function status(text){control.textContent=text}
function renderSubject(keep=false){
 manual=$("subjectChoice").value==="other";
 const oldT=$("sourceTopic").value,oldS=$("sourceSubtopic").value,oldC=$("sourceCompetence").value;
 $("otherSubject").hidden=!manual;
 $("subject").value=(manual?$("otherSubjectText").value.trim():$("subjectChoice").value)+" — Form "+currentForm();
 doc=manual?null:bankDocs().find(d=>d.subject===$("subjectChoice").value);
 sourceRows=doc?doc.rows.filter(r=>r.form===currentForm()):[];
 oldTopicLabels.forEach(el=>el.hidden=!manual);
 selector.hidden=manual;
 info.hidden=true;
 if(manual){selectedRow=null;prepared=-1;legacy.syncSubject();$("generate").textContent="Generate editable draft";status("Manual curriculum entry — use the official syllabus to supply the competence and expected standard.");if(mode==="scheme")$("choices").textContent="Select a subject from the curriculum bank to prepare a scheme.";return}
 $("custom").hidden=true;
 $("autoCurriculum").hidden=true;
 $("focusLabel").hidden=true;
 if(!sourceRows.length){
   selectedRow=null;prepared=-1;
   for(const id of ["sourceTopic","sourceSubtopic","sourceCompetence"])options($(id),[["","No extracted entries for this form"]],"");
   $("choices").textContent="No extracted curriculum entries available for this form.";
   status("No readable entries are saved for "+$("subjectChoice").value+" — Form "+currentForm()+". Use the source link below or choose manual entry.");
   if(doc){info.hidden=false;info.innerHTML='<a target="_blank" rel="noopener" href="'+esc(doc.pdf)+'">Open official syllabus for transcription</a>'}
   $("generate").textContent="Generate editable draft";return;
 }
 status(sourceRows.length+" saved competency entries for "+doc.subject+" — Form "+currentForm()+". The syllabus is organized by form, not automatically allocated to a term. These are source-extracted entries; verify the original page before use.");
 options($("sourceTopic"),grouped(sourceRows,false),keep?oldT:"");
 renderSub(keep?oldS:"",keep?oldC:"");
 renderScheme();
}
function renderSub(previous="",previousC=""){
 const rows=sourceRows.filter(r=>key(r,false)===$("sourceTopic").value);
 options($("sourceSubtopic"),grouped(rows,true),previous);renderCompetence(previousC);
}
function renderCompetence(previous=""){
 const rows=sourceRows.filter(r=>key(r,false)===$("sourceTopic").value&&key(r,true)===$("sourceSubtopic").value);
 options($("sourceCompetence"),rows.map(r=>[r.id,r.code+" — "+r.competence]),previous);renderSelection();
}
function renderSelection(){
 selectedRow=sourceRows.find(r=>r.id===$("sourceCompetence").value)||null;
 prepared=-1;
 $("custom").hidden=true;$("autoCurriculum").hidden=!selectedRow;info.hidden=!selectedRow;
 if(!selectedRow){$("focusLabel").hidden=true;return}
 const r=selectedRow;
 // The existing 38 detailed lessons are retained only for their matching original Physics competencies.
 if(doc.sourceId===237&&currentForm()===1&&$("term").value==="Term 1"){
   prepared=bank.findIndex(b=>b.code===r.code);
 }
 if(prepared>=0){
   $("mainTopic").value=bank[prepared].topic;updateSubtopics();$("topic").value=String(prepared);showTopic();
 }else{
   $("topic").innerHTML=opt("custom","Curriculum planning draft");$("topic").value="custom";
   $("prior").innerHTML=opt("","Automatic — establish relevant prior knowledge");
   $("focusLabel").hidden=true;
 }
 $("custom").hidden=true;$("autoCurriculum").hidden=false;
 $("focusLabel").hidden=mode!=="lesson"||prepared<0;
 $("autoCompetence").textContent="Specific competence: "+r.code+" — "+r.competence;
 $("autoStandard").textContent="Expected standard (source extraction): "+(r.standard||"Review the official syllabus");
 $("topicSource").replaceChildren();
 const a=document.createElement("a");a.href=sourceURL(r);a.target="_blank";a.rel="noopener";a.textContent="CDC syllabus — PDF page "+r.page+(r.pageEnd>r.page?"–"+r.pageEnd:"");$("topicSource").append(a);
 info.textContent=(prepared>=0?"Detailed ZamBright teaching content is available for this competence.":"Competence saved. A detailed, subject-specific teaching plan has not yet been authored for this entry; generate an editable curriculum planning draft.")+(r.note?" Source numbering note: "+r.note+".":"");
 $("generate").textContent=mode==="lesson"&&prepared<0?"Generate curriculum planning draft":"Generate editable draft";
}
function renderScheme(){
 if(mode!=="scheme")return;
 $("choices").replaceChildren();
 for(const r of sourceRows){
  const label=document.createElement("label"),c=document.createElement("input");c.type="checkbox";c.value=r.id;
  label.append(c,document.createTextNode(r.subtopicCode+" "+r.subtopic+" — "+r.competence));$("choices").append(label);
 }
}
function srcRef(b){return b.curriculumRef?'<a href="'+esc(b.curriculumRef)+'" target="_blank" rel="noopener">CDC syllabus, PDF p. '+esc(b.p)+'</a>; <a href="'+moduleURL+'#page='+esc(b.mp)+'">Form 1 Physics teaching module</a>':legacy.ref(b)}
ref=srcRef;
function preparedEntry(){
 const r=selectedRow,b=mode==="lesson"?selectedFocus():bank[prepared];
 return {...b,topic:r.topic,sub:r.subtopic,code:r.code,competence:r.competence,standard:r.standard,p:r.page,curriculumRef:sourceURL(r)};
}
function planningDraft(r){
 const d=Number(val("duration")),a=Math.round(d*.1),b=Math.round(d*.3),c=Math.round(d*.3),e=Math.round(d*.15),f=Math.round(d*.075),g=d-a-b-c-e-f;
 const guidance=[
 ["Introduction — "+a+" min","[Select a real-life context and diagnostic question related to the competence.]","[Learners share prior knowledge and identify the problem.]","[Record initial understanding.]"],
 ["Development: Activity 1 — "+b+" min","[Plan a subject-specific exploration or guided inquiry. Add materials, exact prompts and teaching notes from the module.]","[Specify observable learner actions and the evidence they will produce.]","[Define success criteria against the selected competence.]"],
 ["Development: Activity 2 — "+c+" min","[Plan a second application or investigation; consolidate correct subject knowledge after exploration.]","[Apply the competence in a new task and justify the outcome.]","[Specify the evidence demonstrating the expected standard.]"],
 ["Individual assessment — "+e+" min","[Insert an aligned task, expected response and marking criteria.]","[Complete the task independently.]","[Assess actual individual performance.]"],
 ["Homework — "+f+" min","[Set an appropriate transfer task.]","[Record the task.]","[Specify review criteria.]"],
 ["Conclusion — "+g+" min","[Consolidate the learning goal and correct misconceptions.]","[Explain learning and application.]","[Identify follow-up support.]"]
 ];
 return '<h2>ZamBright Academy — Curriculum Planning Draft</h2>'+meta()+'<p><strong>Curriculum entry:</strong> '+esc(r.topicCode+" "+r.topic+" / "+r.subtopicCode+" "+r.subtopic)+'</p><p><strong>Specific competence:</strong> '+esc(r.code+" "+r.competence)+'</p><p><strong>Expected standard:</strong> '+esc(r.standard||"Confirm in source")+'</p><p><strong>Source:</strong> <a href="'+esc(sourceURL(r))+'">Official CDC syllabus, PDF p. '+r.page+'</a>.</p><p><strong>Lesson date:</strong> '+esc(val("date")||"________")+' · <strong>Class:</strong> '+esc(val("classSection")||"________")+' · <strong>Duration:</strong> '+d+' minutes · <strong>Learners:</strong> '+esc(val("classSize")||"________")+'</p><p><strong>Planning status:</strong> Curriculum selection saved. Complete the bracketed fields using the subject teaching module before using this as a lesson plan. No detailed subject-specific content has been invented.</p><dl>'+field("Lesson focus / goal","[Identify a measurable component of the selected competence.]")+field("Prior knowledge",val("prior")||"[Identify prerequisite knowledge.]")+field("General competences",val("key")||"[Select relevant general competences from the syllabus.]")+field("Learning environment",val("environment")||"[Choose suitable environment.]")+field("Resources","[List appropriate resources.]")+field("Cross-cutting issues",val("adapt")||"[Identify relevant cross-cutting issues.]")+'</dl><h3>Lesson progression — complete before teaching</h3>'+table(["Stage / time","Teacher activities","Learner activities","Assessment criteria"],guidance)+'<h3>Post-lesson evaluation</h3><p>Successes: ____________________</p><p>Challenges: ____________________</p><p>Follow-up: ____________________</p>';
}
function bankScheme(){
 const checked=new Set([...$("choices").querySelectorAll("input:checked")].map(x=>x.value)),rows=sourceRows.filter(r=>checked.has(r.id));
 if(!rows.length)throw Error("Select the competencies to include in your scheme.");
 const w=Number(val("week")),p=Number(val("periods"));
 if(!Number.isInteger(w)||w<1||w>52||!Number.isInteger(p)||p<1||p>20)throw Error("Enter valid week and lessons per week.");
 if(w+rows.length-1>52)throw Error("Select a smaller group of competencies for the proposed weeks.");
 return '<h2>ZamBright Academy — Curriculum-based Scheme Draft</h2>'+meta()+'<p>Proposed pacing: one selected competency per week, '+p+' lessons per week. Confirm term allocation, teaching activities, resources and assessment with the school calendar and teaching module.</p>'+table(["Week","Topic / subtopic","Specific competence","Expected standard","Learning activities / resources","Source PDF page"],rows.map((r,i)=>[String(w+i),r.topicCode+" "+r.topic+" / "+r.subtopicCode+" "+r.subtopic,r.code+" "+r.competence,r.standard,"[Plan using teaching module]",String(r.page)]))+'<p><a href="'+esc(doc.pdf)+'">Official CDC syllabus</a> · Draft pacing only, not an official termly scheme.</p>';
}
function submit(){
 if(manual){legacy.generate();return}
 try{
  if(!doc||!sourceRows.length)throw Error("No extracted competencies for this subject/form. Consult the official source or choose manual entry.");
  if(!val("term")||!val("year"))throw Error("Enter term and year.");
  if(mode==="lesson"&&val("date")&&val("date").slice(0,4)!==val("year"))throw Error("Lesson date and academic year must agree.");
  let html;
  if(mode==="scheme"){html=bankScheme()}
  else{
   if(!selectedRow)throw Error("Choose a topic, subtopic and specific competence.");
   if(mode==="assessment"){if(prepared<0)throw Error("A reviewed, ready-made test is not yet available for this curriculum entry.");html=assessment(preparedEntry())}
   else html=prepared>=0?lesson(preparedEntry()):planningDraft(selectedRow);
  }
  $("output").innerHTML=html;lastDraft=html;lastMode=mode;$("result").hidden=false;$("err").textContent="";$("result").scrollIntoView({behavior:"smooth"});
 }catch(e){$("err").textContent=e.message}
}
function initialize(data){
 if(!data||data.schemaVersion!==1||!Array.isArray(data.documents)||!data.stats)throw Error("Invalid curriculum file");
 dataset=data;
 const formBefore=$("formChoice").value,subjectBefore=$("subjectChoice").value;
 options($("formChoice"),[1,2,3,4,5,6].map(n=>[String(n),"Form "+n]),formBefore);
 setSubjectOptions(subjectBefore);
 $("formChoice").onchange=()=>{setSubjectOptions($("subjectChoice").value);renderSubject(false)};
 $("subjectChoice").onchange=()=>renderSubject(false);
 $("term").onchange=()=>renderSubject(true);
 $("sourceTopic").onchange=()=>renderSub();
 $("sourceSubtopic").onchange=()=>renderCompetence();
 $("sourceCompetence").onchange=renderSelection;
 const previousFocus=$("focus").onchange;$("focus").onchange=()=>{if(prepared>=0&&previousFocus)previousFocus();if(selectedRow){$("autoCompetence").textContent="Specific competence: "+selectedRow.code+" — "+selectedRow.competence;$("autoStandard").textContent="Expected standard (source extraction): "+selectedRow.standard}};
 setMode=function(m){legacy.setMode(m);if(m==="lesson"||m==="scheme"||m==="assessment")renderSubject(true)};
 $("generate").onclick=submit;
 renderSubject(false);
 const tag=document.querySelector(".hero p:last-child");if(tag)tag.textContent=data.stats.competencies.toLocaleString()+" CDC competency entries · Forms 1–6 · Detailed Physics pilot · No AI credits required";
 const notice=$("controls").querySelector(".notice");if(notice)notice.textContent="Choose a subject, form, topic, subtopic and competence from the CDC curriculum bank. The full syllabus bank is still being verified; only prepared Physics lessons currently have detailed classroom teaching content.";
 const sourceInfo=document.createElement("p");sourceInfo.className="hint";sourceInfo.textContent=data.stats.sourcesWithEntries+" of "+data.stats.sourceDocuments+" secondary syllabus documents contain extracted rows. This is not a certified complete curriculum. Source pages and original numbering are retained; term allocations are not inferred.";control.insertAdjacentElement("afterend",sourceInfo);
}
fetch("curriculum-bank.json?v=20261214").then(r=>{if(!r.ok)throw Error("HTTP "+r.status);return r.json()}).then(initialize).catch(e=>{status("The wider curriculum bank could not load. The original Physics pilot remains available; refresh to retry.")});
})();
