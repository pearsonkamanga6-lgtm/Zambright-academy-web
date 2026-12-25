/* ZamBright source-backed secondary curriculum selector. */
(function(){
"use strict";
const legacy={setMode, syncSubject, generate:$("generate").onclick, ref};
const control=document.createElement("div");
control.id="curriculumStatus";control.className="notice";control.setAttribute("aria-live","polite");control.textContent="Loading the CDC curriculum bank…";
$("controls").insertBefore(control,$("single"));
let dataset=null,doc=null,sourceRows=[],sourceHeadings=[],selectedRow=null,prepared=-1,preparedBase=-1,manual=false,resourcePacks=[];
const oldGrid=$("single").querySelector(".grid");
const oldTopicLabels=[$("mainTopic").closest("label"),$("topic").closest("label")];
const selector=document.createElement("div");selector.className="grid";selector.id="sourceSelectors";selector.hidden=true;
selector.innerHTML='<label>Topic<select id="sourceTopic"></select></label><label>Subtopic<select id="sourceSubtopic"></select></label><label style="grid-column:1/-1">Specific competence<select id="sourceCompetence"></select></label><label id="sourceActivityLabel" style="grid-column:1/-1">Syllabus learning activity<select id="sourceActivity"></select></label>';
$("single").insertBefore(selector,oldGrid);
const info=document.createElement("div");info.className="hint";info.id="sourceDetails";info.hidden=true;$("single").append(info);
const resources=document.createElement("fieldset");resources.id="localResourcePanel";resources.hidden=true;
resources.innerHTML='<legend>Teaching and learning materials</legend><p class="hint">Choose locally available materials suitable for this lesson. Suggestions are optional ZamBright adaptations.</p><label>Resource preference<select id="resourcePreference"><option value="auto">Automatic — suggest locally available materials</option><option value="0">Local option 1</option><option value="1">Local option 2</option><option value="both">Show both local alternatives</option><option value="standard">Standard equipment / teacher selection</option><option value="custom">My own available materials</option></select></label><div id="resourceSuggestions" style="margin:10px 0"></div><label>Other available materials (optional)<input id="localCustom" placeholder="e.g. cardboard, maize seeds, string"></label>';
$("lessonExtras").insertAdjacentElement("beforebegin",resources);
function chosenActivity(){return selectedRow?.activities?.[Number($("sourceActivity").value)]||null}
function selectedPacks(){const v=$("resourcePreference").value;return v==="standard"||v==="custom"?[]:v==="both"?resourcePacks:resourcePacks.length?[resourcePacks[v==="1"?1:0]||resourcePacks[0]]:[]}
function updateResources(reset=false){
 resources.hidden=mode!=="lesson"||!selectedRow||manual;
 if(resources.hidden)return;
 const focus=prepared>=0?(selectedFocus()?.title||""):(chosenActivity()?.text||selectedRow.subtopic);
 resourcePacks=typeof window.zbLocalResources==="function"?window.zbLocalResources(doc.subject,focus+" "+selectedRow.subtopic):[];
 if(reset){$("resourcePreference").value="auto";$("localCustom").value=""}
 $("resourcePreference").options[1].textContent=resourcePacks[0]?.name||"Local option 1";
 $("resourcePreference").options[2].textContent=resourcePacks[1]?.name||"Local option 2";
 $("resourcePreference").options[1].disabled=!resourcePacks[0];$("resourcePreference").options[2].disabled=!resourcePacks[1];
 const shown=resourcePacks;
 $("resourceSuggestions").innerHTML=shown.map((p,i)=>'<div style="padding:10px;border:1px solid #dce5f3;border-radius:8px;margin:6px 0"><strong>'+esc(p.name)+(selectedPacks().includes(p)?' (selected)':'')+'</strong><p style="margin:4px 0">'+esc(p.materials)+'</p><p class="hint" style="margin:4px 0"><strong>How to use:</strong> '+esc(p.use)+'</p><p class="hint" style="margin:4px 0"><strong>Check:</strong> '+esc(p.caution)+'</p></div>').join("");
}
$("resourcePreference").onchange=()=>updateResources();
function resourceBlock(){
 if(mode!=="lesson"||!selectedRow)return "";
 const a=chosenActivity(),packs=selectedPacks(),custom=$("localCustom").value.trim();
 return '<section class="resource-adaptation"><h3>Syllabus learning activity and local materials</h3>'+(a?'<p><strong>Selected syllabus activity (verify source):</strong> '+esc(a.text)+' — <a href="'+esc(doc.pdf+"#page="+a.page)+'">PDF p. '+a.page+'</a></p>':'')+
 packs.map(p=>'<p><strong>'+esc(p.name)+':</strong> '+esc(p.materials)+'</p><p><strong>Learner use:</strong> '+esc(p.use)+'</p><p><strong>Safety / validity:</strong> '+esc(p.caution)+'</p>').join("")+
 (custom?'<p><strong>Additional teacher-provided materials:</strong> '+esc(custom)+'</p>':'')+
 '<p>Teacher: choose the relevant materials before teaching, check safety and alignment, and retain required calibrated instruments or real practical equipment when the competence demands them. Learners should participate in preparing, using and evaluating suitable aids.</p></section>';
}
function addResourceBlock(html){
 const box=document.createElement("div");box.innerHTML=html;
 const h=[...box.querySelectorAll("h3")].find(x=>x.textContent.startsWith("Lesson progression"));
 if(h)h.insertAdjacentHTML("beforebegin",resourceBlock());else box.insertAdjacentHTML("beforeend",resourceBlock());
 const packs=selectedPacks(),custom=$("localCustom").value.trim();
 const row=box.querySelector("table tbody tr:nth-child(2)");
 if(row&&(packs.length||custom)){const td=row.querySelector("td");const teacherCell=row.querySelector("th")?td:row.querySelectorAll("td")[1];if(teacherCell){const p=document.createElement("p");p.textContent="Prepare the selected local materials above. Invite learners to help construct or arrange safe teaching aids and explain why the chosen material is suitable; preserve any required instrument or procedure.";teacherCell.append(p)}}
 return box.innerHTML;
}
function options(select,items,previous){select.replaceChildren();for(const [v,t] of items){const o=document.createElement("option");o.value=v;o.textContent=t;select.append(o)}if(items.some(x=>x[0]===previous))select.value=previous;}
function level(){return Number($("formChoice").value)>4?"alevel":"olevel"}
function currentForm(){return Number($("formChoice").value)}
function bankDocs(){return dataset.documents.filter(x=>x.level===level()).sort((a,b)=>a.subject.localeCompare(b.subject))}
function setSubjectOptions(preferred){const items=bankDocs().map(x=>[x.subject,x.subject+(x.rows.length?"":" — source pending")]);items.push(["other","Other subject — manual entry"]);options($("subjectChoice"),items,preferred);if(!items.some(x=>x[0]===preferred)&&items.some(x=>x[0]==="Physics"))$("subjectChoice").value="Physics"}
function cleanKey(v){return String(v||"").normalize("NFKC").toLocaleLowerCase().replace(/[^\p{L}\p{N}]/gu,"")}function key(r,sub){return JSON.stringify(sub?[r.track,r.topicCode,cleanKey(r.topic),r.subtopicCode,cleanKey(r.subtopic)]:[r.track,r.topicCode,cleanKey(r.topic)])}
function grouped(rows,sub){const m=new Map();for(const r of rows){const k=key(r,sub);if(!m.has(k))m.set(k,(sub?r.subtopicCode+" — "+r.subtopic:r.topicCode+" — "+r.topic))}return [...m]}
function sourceURL(r){return doc.pdf+"#page="+r.page}
function status(text){control.textContent=text}
function renderSubject(keep=false){
 manual=$("subjectChoice").value==="other";
 const oldT=$("sourceTopic").value,oldS=$("sourceSubtopic").value,oldC=$("sourceCompetence").value;
 $("otherSubject").hidden=!manual;
 $("subject").value=(manual?$("otherSubjectText").value.trim():$("subjectChoice").value)+" — Form "+currentForm();
 doc=manual?null:bankDocs().find(d=>d.subject===$("subjectChoice").value);
 sourceRows=doc?doc.rows.filter(r=>r.form===currentForm()):[];sourceHeadings=doc?.hierarchy?.filter(r=>r.form===currentForm())||sourceRows.map(r=>({...r,kind:"subtopic"}));resources.hidden=true;
 oldTopicLabels.forEach(el=>el.hidden=!manual);
 selector.hidden=manual;
 info.hidden=true;
 if(manual){selectedRow=null;prepared=-1;legacy.syncSubject();$("generate").textContent="Generate editable draft";status("Manual curriculum entry — use the official syllabus to supply the competence and expected standard.");if(mode==="scheme")$("choices").textContent="Select a subject from the curriculum bank to prepare a scheme.";return}
 $("custom").hidden=true;
 $("autoCurriculum").hidden=true;
 $("focusLabel").hidden=true;
 if(!sourceHeadings.length){
   selectedRow=null;prepared=-1;
   for(const id of ["sourceTopic","sourceSubtopic","sourceCompetence"])options($(id),[["","No extracted entries for this form"]],"");
   $("choices").textContent="No extracted curriculum entries available for this form.";
   status("No readable entries are saved for "+$("subjectChoice").value+" — Form "+currentForm()+". Use the source link below or choose manual entry.");
   if(doc){info.hidden=false;info.innerHTML='<a target="_blank" rel="noopener" href="'+esc(doc.pdf)+'">Open official syllabus for transcription</a>'}
   $("generate").textContent="Generate editable draft";return;
 }
 status(sourceRows.length+" saved competency entries for "+doc.subject+" — Form "+currentForm()+". The syllabus is organised by form, not automatically allocated to a term. These are source-extracted entries; verify the original page before use.");
 options($("sourceTopic"),grouped(sourceHeadings,false).map(([k,t])=>{const n=new Set(sourceHeadings.filter(r=>r.kind==="subtopic"&&key(r,false)===k).map(r=>key(r,true))).size;return [k,t+" ("+n+" "+(n===1?"subtopic":"subtopics")+")"]}),keep?oldT:"");
 renderSub(keep?oldS:"",keep?oldC:"");
 renderScheme();
}
function renderSub(previous="",previousC=""){
 const rows=sourceHeadings.filter(r=>r.kind==="subtopic"&&key(r,false)===$("sourceTopic").value);
 options($("sourceSubtopic"),grouped(rows,true),previous);if(!rows.length)options($("sourceSubtopic"),[["","Subtopic transcription pending"]],"");renderCompetence(previousC);
}
function renderCompetence(previous=""){
 const rows=sourceRows.filter(r=>key(r,false)===$("sourceTopic").value&&key(r,true)===$("sourceSubtopic").value);
 options($("sourceCompetence"),rows.length?rows.map(r=>[r.id,r.code+" — "+r.competence]):[["","Competency transcription pending"]],previous);renderSelection();
}
const focusMap={
 "1.1.1.1":[[0],[0],[1],[3],[2],[]],
 "1.1.2.1":[[0],[1]],"1.1.3.1":[[0],[1],[2]],"1.1.4.1":[[0],[1],[2]],"1.1.5.1":[[0],[1]],
 "1.2.1.1":[[0,1],[2]],"1.2.2.1":[[0],[1],[2],[3],[4],[5]],
 "1.2.3.1":[[0,1,2],[3],[4],[5],[6],[7,8],[9],[10],[11]],"1.2.4.1":[[0],[1],[2]]
};
function renderSelection(){
 aiPanel.hidden=true;
 selectedRow=sourceRows.find(r=>r.id===$("sourceCompetence").value)||null;
 prepared=preparedBase=-1;
 $("custom").hidden=true;$("autoCurriculum").hidden=!selectedRow;info.hidden=false;
 $("sourceActivityLabel").hidden=!selectedRow||mode==="assessment";
 if(!selectedRow){
  $("focusLabel").hidden=true;resources.hidden=true;
  const h=sourceHeadings.find(r=>r.kind==="subtopic"&&key(r,true)===$("sourceSubtopic").value)||sourceHeadings.find(r=>key(r,false)===$("sourceTopic").value);
  info.replaceChildren(document.createTextNode("This heading is saved, but its competency still needs verification. "));
  if(h){const a=document.createElement("a");a.href=doc.pdf+"#page="+h.page;a.target="_blank";a.rel="noopener";a.textContent="Review original source page "+h.page;info.append(a)}
  $("generate").textContent="Generate editable draft";return;
 }
 const r=selectedRow;
 if(doc.sourceId===237&&currentForm()===1&&$("term").value==="Term 1")preparedBase=bank.findIndex(b=>b.code===r.code);
 const acts=r.activities||[];
 options($("sourceActivity"),acts.length?acts.map((a,i)=>[String(i),a.text]):[["","Learning activity transcription pending"]],"");
 applyActivity(true);
}
function applyActivity(reset=false){
 if(!selectedRow)return;
 const r=selectedRow,activity=chosenActivity();
 prepared=preparedBase;
 if(preparedBase>=0&&mode==="lesson"){
   const fs=focusMap[r.code]?.[Number($("sourceActivity").value)];
   if(activity&&(!fs||!fs.length))prepared=-1;
 }
 if(prepared>=0){
   $("mainTopic").value=bank[prepared].topic;updateSubtopics();$("topic").value=String(prepared);showTopic();
   if(mode==="lesson"&&activity){
    const fs=focusMap[r.code]?.[Number($("sourceActivity").value)]||[];
    if(fs.length){options($("focus"),fs.map(i=>[String(i),focusBank[prepared][i].title]),"");updateFocus()}
   }
 }else{
   $("topic").innerHTML=opt("custom","Curriculum planning draft");$("topic").value="custom";
   $("prior").innerHTML=opt("","Automatic — establish relevant prior knowledge");
 }
 $("custom").hidden=true;$("autoCurriculum").hidden=false;
 $("focusLabel").hidden=mode!=="lesson"||prepared<0;
 $("autoCompetence").textContent="Specific competence: "+r.code+" — "+r.competence;
 $("autoStandard").textContent="Expected standard (source extraction): "+(r.standard||"Review the official syllabus");
 $("topicSource").replaceChildren();
 const a=document.createElement("a");a.href=sourceURL(r);a.target="_blank";a.rel="noopener";a.textContent="CDC syllabus — PDF page "+r.page+(r.pageEnd>r.page?"–"+r.pageEnd:"");$("topicSource").append(a);
 info.hidden=false;info.textContent=(prepared>=0?"Detailed ZamBright teaching content is available for the selected activity.":"Source-backed planning draft. Subject-specific teaching detail still needs preparation.")+(r.note?" Source numbering note: "+r.note+".":"");
 $("generate").textContent=mode==="lesson"&&prepared<0?"Open manual planning template":"Generate editable draft";
 updateResources(reset);updateAI();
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
 const d=Number(val("duration"));
 const [intro,dev,ex,hw,end]=d===40?[5,20,8,2,5]:d===80?[10,35,20,5,10]:d===60?[6,28,15,3,8]:d===120?[15,55,30,5,15]:[Math.round(d*.125),d-Math.round(d*.125)-Math.round(d*.22)-Math.max(2,Math.round(d*.06))-Math.round(d*.125),Math.round(d*.22),Math.max(2,Math.round(d*.06)),Math.round(d*.125)];
 const isOBC=$("curriculumMode")?.value==="obc";
 const eb=val("enrolledBoys"),eg=val("enrolledGirls"),pb=val("presentBoys"),pg=val("presentGirls");
 const et=(eb!==""||eg!=="")?String((Number(eb)||0)+(Number(eg)||0)):(val("classSize")||"_____");
 const pt=(pb!==""||pg!=="")?String((Number(pb)||0)+(Number(pg)||0)):"_____";
 const guidance=[
 ["Introduction ("+intro+" min)","[State a familiar question/scenario to introduce the lesson and check prior knowledge.]","[Learners answer diagnostic questions and share predictions.]","[Observe initial understanding.]"],
 ["Lesson Development ("+dev+" min)","[Guide learners through the syllabus activity; explain and write key notes on the board.]","[Learners participate in discussion/group work and record notes.]","[Check participation and understanding.]"],
 ["Exercise / Assessment ("+ex+" min)","[Give a short class exercise aligned to the competence; monitor and mark.]","[Learners complete the exercise individually.]","[Check individual accuracy.]"],
 ["Homework ("+hw+" min)","[Write a short transfer task on the board.]","[Learners copy the task into exercise books.]","[Check at the next lesson.]"],
 ["Conclusion ("+end+" min)","[Summarise key points and review the lesson goal.]","[Learners state one key takeaway.]","[Confirm learners met the lesson goal.]"]
 ];
 return '<h2>ZamBright Academy — '+(isOBC?"OBC/OBE":"CBC")+' Lesson Plan Draft</h2>'+meta()+'<p><strong>Date:</strong> '+esc(val("date")||"________")+' &nbsp; <strong>Class:</strong> '+esc(val("classSection")||"________")+' &nbsp; <strong>Time:</strong> '+esc(val("startTime")||"________")+' &nbsp; <strong>Duration:</strong> '+d+' min<br><strong>Enrolled:</strong> Boys: '+esc(eb||"___")+' &nbsp; Girls: '+esc(eg||"___")+' &nbsp; Total: '+esc(et)+' &nbsp;&nbsp;|&nbsp;&nbsp; <strong>Present:</strong> Boys: '+esc(pb||"___")+' &nbsp; Girls: '+esc(pg||"___")+' &nbsp; Total: '+esc(pt)+'</p><dl>'+field("Topic / Sub-topic",r.topicCode+" "+r.topic+" / "+r.subtopicCode+" "+r.subtopic)+field(isOBC?"Specific Outcome(s) (L.S.B.A.T.)":"Specific Competence(s)",r.code+" — "+r.competence)+field("General Competences",val("key")||"[Select from syllabus]")+field("Lesson Goal","[Write 1–2 sentences describing what learners will achieve.]")+field("Methodology","[e.g. Question and answer, group discussion, guided inquiry]")+field("Rationale","[Content / Value / Method / Position]")+field(isOBC?"Pre-requisite Knowledge / Skills":"Prior Knowledge",val("prior")||"[State what learners already know.]")+(isOBC?"":field("Learning Environment",val("environment")||"Natural: ___ | Artificial: Classroom | Technological: ___"))+field("Teaching & Learning Materials","[List locally available materials.]")+field("Expected Standard",r.standard||"Confirm in official syllabus")+'</dl><p><strong>References:</strong> <a href="'+esc(sourceURL(r))+'" target="_blank" rel="noopener">Official CDC syllabus, PDF p. '+r.page+'</a>.</p><h3>Lesson Development Table</h3>'+table(["Stage & Time","Teacher's Role / Activities","Learners' Role / Activities","Assessment Criteria"],guidance)+'<h3>Lesson Evaluation</h3><p><strong>Successes of the lesson:</strong> ___________________________________________________________</p><p><strong>Challenges of the lesson:</strong> ___________________________________________________________</p><p><strong>Follow-up Action:</strong> ___________________________________________________________</p>';
}
function bankScheme(){
 const checked=new Set([...$("choices").querySelectorAll("input:checked")].map(x=>x.value)),rows=sourceRows.filter(r=>checked.has(r.id));
 if(!rows.length)throw Error("Select the competencies to include in your scheme.");
 const w=Number(val("week")),p=Number(val("periods"));
 if(!Number.isInteger(w)||w<1||w>52||!Number.isInteger(p)||p<1||p>20)throw Error("Enter valid week and lessons per week.");
 if(w+rows.length-1>52)throw Error("Select a smaller group of competencies for the proposed weeks.");
 return '<h2>ZamBright Academy — Curriculum-based Scheme Draft</h2>'+meta()+'<p>Proposed pacing: one selected competency per week, '+p+' lessons per week. Confirm term allocation, teaching activities, resources and assessment with the school calendar and teaching module.</p>'+table(["Week","Topic / subtopic","Specific competence","Expected standard","Learning activities / resources","Source PDF page"],rows.map((r,i)=>[String(w+i),r.topicCode+" "+r.topic+" / "+r.subtopicCode+" "+r.subtopic,r.code+" "+r.competence,r.standard,(r.activities||[]).map(a=>a.text).join("; ")||"[Verify learning activities in syllabus]",String(r.page)]))+'<p><a href="'+esc(doc.pdf)+'">Official CDC syllabus</a> · Draft pacing only, not an official termly scheme.</p>';
}
const aiPanel=document.createElement("fieldset");
aiPanel.id="groqLessonPanel";aiPanel.hidden=true;
aiPanel.innerHTML='<legend>AI planning tools</legend><p class="hint">Uses the configured free AI provider pool for lesson plans, schemes of work and curriculum skimming. School and teacher names stay on this device. Review generated content before use.</p><p id="zbProviderStatus" class="hint">Checking configured AI providers…</p><div class="actions"><button type="button" class="gold" id="groqGenerate">Generate complete lesson with AI</button><button type="button" id="zbAIScheme">Generate scheme of work with AI</button><button type="button" id="zbAISkim">Skim selected syllabus entry</button><button type="button" id="zbAITest">Test configured AI providers</button></div><p id="groqStatus" role="status" aria-live="polite" class="hint"></p>';
$("lessonExtras").insertAdjacentElement("afterend",aiPanel);
let aiBusy=false;
function updateAI(){aiPanel.hidden=manual||!(mode==="scheme"||mode==="lesson"&&selectedRow);$("groqGenerate").hidden=mode!=="lesson";$("zbAISkim").hidden=mode!=="lesson";$("zbAIScheme").hidden=mode!=="scheme";$("groqGenerate").disabled=aiBusy||!selectedRow?.activities?.length||!selectedRow?.standard;$("zbAISkim").disabled=aiBusy||!selectedRow?.activities?.length||!selectedRow?.standard;$("zbAIScheme").disabled=aiBusy||!doc||!sourceRows.length;}
fetch("/api/teacher-lesson").then(r=>r.json()).then(d=>{const enabled=(d.providers||[]).filter(p=>p.configured).map(p=>p.name);$("zbProviderStatus").textContent=enabled.length?"Configured free providers: "+enabled.join(", ")+".":"AI provider status unavailable.";}).catch(()=>{$("zbProviderStatus").textContent="AI provider status unavailable."});
function renderAIPlan(d,localMeta){
 const p=d.plan,s=d.source,e=p.learningEnvironment||{},r=p.rationale||{};
 const isOBC=d.curriculum==="obc";
 const textList=xs=>'<ul>'+(xs||[]).map(x=>'<li>'+esc(x)+'</li>').join("")+'</ul>';
 const materials=Array.isArray(p.materials)?p.materials.map(x=>typeof x==="string"?x:x.item+(x.quantity?" ("+x.quantity+")":"")).join("; "):"";
 const ratText=typeof r==="string"?r:"Content: "+(r.content||"—")+" | Value: "+(r.value||"—")+" | Method: "+(r.method||"—")+" | Position: "+(r.position||"—");
 const envText="Natural: "+(e.natural||"Not used")+" | Artificial: "+(e.artificial||"Classroom")+" | Technological: "+(e.technological||"Not used");
 return '<h2>ZamBright Academy — '+(isOBC?"OBC/OBE":"CBC")+' Lesson Plan</h2>'+localMeta+
  '<dl>'+
  field("Topic / Sub-topic",s.topic+" / "+s.subtopic)+
  field(isOBC?"Specific Outcome(s) (L.S.B.A.T.)":"Specific Competence(s)",s.code+" — "+s.competence)+
  field("General Competences",(p.generalCompetences||[]).join(", "))+
  field("Lesson Goal",p.goal)+
  field("Methodology",p.methodology||"Question and answer, group discussion, guided inquiry")+
  field("Rationale",ratText)+
  field(isOBC?"Pre-requisite Knowledge / Skills":"Prior Knowledge",p.priorKnowledge)+
  (isOBC?"":field("Learning Environment",envText))+
  field("Teaching & Learning Materials",materials)+
  field("Expected Standard",s.standard)+
  '</dl>'+
  '<p><strong>References:</strong> <a href="'+esc(s.source)+'" target="_blank" rel="noopener">Official CDC syllabus, PDF p. '+esc(s.page||"")+'</a>; <a href="https://library.cdcrepository.info/resource.php?id=551&download=1" target="_blank" rel="noopener">CDC Sample Lesson Plan Format</a>.</p>'+
  '<h3>Lesson Development Table</h3>'+
  table(["Stage & Time","Teacher's Role / Activities","Learners' Role / Activities","Assessment Criteria"],(p.stages||[]).map(x=>[x.name+" ("+x.minutes+" min)",x.teacher,x.learners,x.criteria]))+
  '<h3>Key Teaching Notes (Chalkboard Notes)</h3>'+textList(p.teachingNotes)+
  '<h3>Class Exercise / Assessment</h3><p>'+esc(p.exercise||"")+'</p><p><strong>Expected Answer / Marking Guide (Teacher):</strong> '+esc(p.exerciseAnswer||"")+'</p>'+
  '<h3>Homework</h3><p>'+esc(p.homework||"")+'</p><p><strong>Expected Answer / Criteria (Teacher):</strong> '+esc(p.homeworkAnswer||"")+'</p>'+
  '<h3>Lesson Evaluation</h3>'+
  '<p><strong>Successes of the lesson:</strong> ___________________________________________________________</p>'+
  '<p><strong>Challenges of the lesson:</strong> ___________________________________________________________</p>'+
  '<p><strong>Follow-up Action:</strong> ___________________________________________________________</p>'+
  '<p class="hint">Draft generated with '+esc(d.validation?.model||"AI")+' and checked against official CDC/MoE structure. Review before teaching.</p>';
}
let lessonResume=null;
function loadLessonResume(key){
 try{const saved=JSON.parse(sessionStorage.getItem("zbLessonResumeV13")||"null");if(saved?.key===key&&saved.expires>Date.now())return saved;}catch{}
 return lessonResume?.key===key&&lessonResume.expires>Date.now()?lessonResume:null;
}
function saveLessonResume(value){
 lessonResume=value;try{if(value)sessionStorage.setItem("zbLessonResumeV13",JSON.stringify(value));else sessionStorage.removeItem("zbLessonResumeV13");}catch{}
}
$("groqGenerate").onclick=async()=>{
 if(aiBusy||!selectedRow||manual||mode!=="lesson")return;
 
 const rowId=selectedRow.id,docId=doc.id,activityIndex=Number($("sourceActivity").value),duration=Number(val("duration"));
 if(val("date")&&val("date").slice(0,4)!==val("year")){$("groqStatus").textContent="Lesson date and academic year must agree.";return}
 const eb=val("enrolledBoys"),eg=val("enrolledGirls"),pb=val("presentBoys"),pg=val("presentGirls");
 const et=(eb!==""||eg!=="")?String((Number(eb)||0)+(Number(eg)||0)):(val("classSize")||"45");
 const pt=(pb!==""||pg!=="")?String((Number(pb)||0)+(Number(pg)||0)):"___";
 const localMeta=meta()+'<p><strong>Date:</strong> '+esc(val("date")||"________")+' &nbsp; <strong>Class:</strong> '+esc(val("classSection")||"________")+' &nbsp; <strong>Time:</strong> '+esc(val("startTime")||"________")+' &nbsp; <strong>Duration:</strong> '+duration+' min<br><strong>Enrolled:</strong> Boys: '+esc(eb||"___")+' &nbsp; Girls: '+esc(eg||"___")+' &nbsp; Total: '+esc(et)+' &nbsp;&nbsp;|&nbsp;&nbsp; <strong>Present:</strong> Boys: '+esc(pb||"___")+' &nbsp; Girls: '+esc(pg||"___")+' &nbsp; Total: '+esc(pt)+'</p>';
 const payload={curriculum:$("curriculumMode")?.value||"cbc",id:rowId,docId,form:currentForm(),activityIndex,duration,classSize:Number(et)||Number(val("classSize"))||45,term:val("term"),focus:prepared>=0?selectedFocus()?.title||"":"",environment:val("environment"),materials:selectedPacks().map(x=>x.materials).join("; ")+" "+$("localCustom").value.trim(),prior:val("prior"),adaptation:val("adapt")};
 aiBusy=true;updateAI();$("groqStatus").textContent="Generating lesson and checking quality. If the free AI reaches a short usage limit, the app will pause and resume this request automatically. Keep this page open.";$("result").hidden=true;
 try{
  const key=JSON.stringify(payload),sameSelection=()=>mode==="lesson"&&selectedRow?.id===rowId&&doc?.id===docId&&Number($("sourceActivity").value)===activityIndex&&Number(val("duration"))===duration;
  let saved=loadLessonResume(key),response,d;
  const wait=async until=>{
   while(Date.now()<until){
    if(!sameSelection())throw Error("Selection changed. Saved progress is available for the original selection.");
    $("groqStatus").textContent="Free AI cooldown: "+Math.ceil((until-Date.now())/1000)+" seconds. Your lesson progress is preserved. Please keep this page open.";
    await new Promise(resolve=>setTimeout(resolve,Math.min(1000,Math.max(0,until-Date.now()))));
   }
  };
  for(let retry=0;retry<4;retry++){
   if(saved?.until>Date.now()){
    if(saved.until-Date.now()>65000){throw Error("Your lesson progress is saved. The provider has a longer cooldown; resume with the same selection after "+new Date(saved.until).toLocaleTimeString()+".");}
    await wait(saved.until);
   }
   if(!sameSelection())throw Error("Selection changed. Saved progress is available for the original selection.");
   $("groqStatus").textContent=saved?"Resuming saved lesson generation or review…":"Generating and reviewing the lesson…";
   response=await fetch("/api/teacher-lesson",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({...payload,...(saved?{checkpoint:saved.checkpoint}:{})})});
   d=await response.json();
   if(response.status===429&&d.progressSaved&&typeof d.checkpoint==="string"){
    const delay=Math.max(2,Number(d.retryAfter)||62);
    saved={key,checkpoint:d.checkpoint,until:Date.now()+delay*1000,expires:Date.now()+29*60000};
    saveLessonResume(saved);
    if(retry===3||delay>65)throw Error("Your lesson progress is saved. Resume with the same selection after "+new Date(saved.until).toLocaleTimeString()+". No paid service was used.");
    continue;
   }
   if(d.diagnostic==="assessment_completion_pending"&&d.progressSaved&&typeof d.checkpoint==="string"){
    saveLessonResume({key,checkpoint:d.checkpoint,until:0,expires:Date.now()+29*60000});
    throw Error(d.error+" Click Generate again with the same selection to resume.");
   }
   if(response.ok||d.diagnostic==="checkpoint_invalid"||response.status===422)saveLessonResume(null);
   break;
  }
  if(!response.ok||!d.validation?.structure||!d.validation?.review||!d.plan)throw Error((d.error||"AI generation failed.")+(Array.isArray(d.issues)?" "+d.issues.join("; "):""));
  if(mode!=="lesson"||selectedRow?.id!==rowId||doc?.id!==docId||Number($("sourceActivity").value)!==activityIndex){$("groqStatus").textContent="Selection changed. Generate again for the new selection.";return}
  $("output").innerHTML=renderAIPlan(d,localMeta);lastDraft=$("output").innerHTML;lastMode="lesson";$("result").hidden=false;
  window.zbTeachingAids?.clear();
  $("groqStatus").textContent="Ready — simplified to official Zambian CDC/MoE 5-stage format. Review before teaching.";$("result").scrollIntoView({behavior:"smooth"});
 }catch(e){$("groqStatus").textContent=e.message||"AI generation failed. No plan accepted."}
 finally{aiBusy=false;updateAI()}
};
async function runCurriculumAI(task){
 if(aiBusy||manual||!doc)return;
 
 const originalMode=mode,docId=doc.id,form=currentForm(),localMeta=meta();
 let payload;
 if(task==="scheme"){
  const checked=new Set([...$("choices").querySelectorAll("input:checked")].map(x=>x.value)),rows=sourceRows.filter(r=>checked.has(r.id));
  if(!rows.length||rows.length>16){$("groqStatus").textContent="Select 1–16 competencies for the AI-assisted scheme.";return}
  payload={task,docId,form,ids:rows.map(r=>r.id),week:Number(val("week")),periods:Number(val("periods")),term:val("term")};
 }else{
  if(!selectedRow)return;
  payload={task,docId,form,id:selectedRow.id};
 }
 aiBusy=true;updateAI();$("groqStatus").textContent=task==="scheme"?"Generating a source-grounded scheme of work…":"Skimming the selected syllabus entry…";
 try{
  let response,d;
  for(let i=0;i<3;i++){
   response=await fetch("/api/teacher-lesson",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(payload)});d=await response.json();
   if(response.status!==429||i===2||Number(d.retryAfter)>65)break;
   const until=Date.now()+Math.max(2,Number(d.retryAfter)||62)*1000;
   while(Date.now()<until){
    if(mode!==originalMode||doc?.id!==docId)throw Error("Selection changed; generate again.");
    $("groqStatus").textContent="Free AI cooldown: "+Math.ceil((until-Date.now())/1000)+" seconds.";await new Promise(resolve=>setTimeout(resolve,1000));
   }
  }
  if(!response.ok||!d.validation?.sourceGrounded)throw Error(d.error||"AI task did not complete.");
  if(mode!==originalMode||doc?.id!==docId||currentForm()!==form||(task==="skim"&&selectedRow?.id!==payload.id))throw Error("Selection changed; generate again.");
  let html;
  if(task==="scheme"){
   html='<h2>ZamBright Academy — AI-assisted CBC Scheme of Work</h2>'+localMeta+'<p>Proposed pacing, not an official term allocation. Official syllabus wording is retained. Suggested resources, environment and assessments need teacher verification.</p>'+table(["Week / periods","Topic / subtopic","Specific competence","Expected standard","Official learning activities","Suggested resources / environment","Assessment evidence / teacher guidance","Source page"],d.rows.map(r=>[r.week+" / "+r.periods,r.topic+" / "+r.subtopic,r.code+" — "+r.competence,r.standard,r.activities.map(a=>a.text).join("; "),r.suggestions.resources+"; "+r.suggestions.environment,r.suggestions.assessment+"; "+r.suggestions.teacherNotes,String(r.page)]))+'<p><a href="'+esc(d.source.pdf)+'" target="_blank" rel="noopener">Official CDC source</a></p>';
  }else{
   const s=d.source,r=d.result;html='<h2>ZamBright Academy — Selected Syllabus Entry</h2>'+localMeta+'<p><strong>Specific competence:</strong> '+esc(s.code+" — "+s.competence)+'<br><strong>Expected standard:</strong> '+esc(s.standard)+'</p><h3>Official learning activities (extracted)</h3><ul>'+s.activities.map(a=>'<li>'+esc(a.text)+' — PDF page '+esc(a.page)+'</li>').join("")+'</ul><h3>AI summary of this extract</h3><p>'+esc(r.summary)+'</p><ul>'+r.points.map(x=>'<li>'+esc(x)+'</li>').join("")+'</ul><h3>Limitations</h3><p>Only the selected extracted syllabus entry was skimmed, not the full syllabus or teaching module. Verify original wording and context.</p><ul>'+r.limitations.map(x=>'<li>'+esc(x)+'</li>').join("")+'</ul><p><a href="'+esc(s.source)+'" target="_blank" rel="noopener">Open original source page</a></p>';
  }
  window.zbTeachingAids?.clear();$("output").innerHTML=html;lastDraft=html;lastMode=mode;$("result").hidden=false;$("groqStatus").textContent="Completed using "+d.validation.model+". Read and verify before exporting.";$("result").scrollIntoView({behavior:"smooth"});
 }catch(e){$("groqStatus").textContent=e.message||"AI task failed."}finally{aiBusy=false;updateAI()}
}
$("zbAIScheme").onclick=()=>runCurriculumAI("scheme");
$("zbAISkim").onclick=()=>runCurriculumAI("skim");
$("zbAITest").onclick=async()=>{
 if(aiBusy)return;
 
 aiBusy=true;updateAI();$("zbAITest").disabled=true;$("groqStatus").textContent="Testing each configured provider independently…";
 try{
  const r=await fetch("/api/teacher-lesson",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({task:"test-providers"})});
  const d=await r.json();if(!r.ok||!Array.isArray(d.results))throw Error(d.error||"Provider test failed.");
  $("groqStatus").textContent=d.results.map(x=>x.provider+" / "+x.model+": "+(x.pass?"PASS — live JSON response":x.status==="response received"?"FAIL — output did not match test":x.status)).join(" · ")+" · Connectivity test only, not lesson approval.";
 }catch(e){$("groqStatus").textContent=e.message||"Provider test failed."}finally{aiBusy=false;updateAI();$("zbAITest").disabled=false}
};

function submit(){
 if(manual){window.zbTeachingAids?.clear();legacy.generate();return}
 try{
  if(!doc||!sourceRows.length)throw Error("No extracted competencies for this subject/form. Consult the official source or choose manual entry.");
  if(!val("term")||!val("year"))throw Error("Enter term and year.");
  if(mode==="lesson"&&val("date")&&val("date").slice(0,4)!==val("year"))throw Error("Lesson date and academic year must agree.");
  let html;
  if(mode==="scheme"){html=bankScheme()}
  else{
   if(!selectedRow)throw Error("Choose a topic, subtopic and specific competence.");
   if(mode==="assessment"){if(prepared<0)throw Error("A reviewed, ready-made test is not yet available for this curriculum entry.");html=assessment(preparedEntry())}
   else {html=prepared>=0?lesson(preparedEntry()):planningDraft(selectedRow);html=addResourceBlock(html)}
  }
  window.zbTeachingAids?.clear();$("output").innerHTML=html;lastDraft=html;lastMode=mode;$("result").hidden=false;$("err").textContent="";$("result").scrollIntoView({behavior:"smooth"});
 }catch(e){$("err").textContent=e.message}
}
function initialize(data){
 if(!data||data.schemaVersion!==1||!Array.isArray(data.documents)||!data.stats)throw Error("Invalid curriculum file");
 dataset=data;
 const formBefore=$("formChoice").value,subjectBefore=$("subjectChoice").value;
 options($("formChoice"),[1,2,3,4,5,6].map(n=>[String(n),"Form "+n]),formBefore);
 const params=new URLSearchParams(location.search);const requestedMode=(params.get("tool")||params.get("mode")||"").toLowerCase();const requestedCurr=(params.get("curriculum")||"").toLowerCase();if((requestedCurr==="cbc"||requestedCurr==="obc")&&$("curriculumMode"))$("curriculumMode").value=requestedCurr;const requestedSubject=(params.get("subject")||"").trim();const requestedForm=(params.get("form")||"").trim();const requestedImprovise=params.get("improvise")==="1";if(/^[1-6]$/.test(requestedForm))$("formChoice").value=requestedForm;let initialSubject=subjectBefore;if(requestedSubject){const exact=dataset.documents.filter(d=>d.subject===requestedSubject);const ci=exact.length?exact:dataset.documents.filter(d=>d.subject.toLowerCase()===requestedSubject.toLowerCase());if(ci.length){const inCurrent=ci.find(d=>d.level===level());const pick=inCurrent||ci[0];if(!inCurrent&&!/^[1-6]$/.test(requestedForm))$("formChoice").value=pick.level==="alevel"?"5":"1";initialSubject=pick.subject}}
 setSubjectOptions(initialSubject);
 if(requestedImprovise&&$("resourcePreference"))$("resourcePreference").value="both";
 $("formChoice").onchange=()=>{setSubjectOptions($("subjectChoice").value);renderSubject(false)};
 $("subjectChoice").onchange=()=>renderSubject(false);
 $("term").onchange=()=>renderSubject(true);
 $("sourceTopic").onchange=()=>renderSub();
 $("sourceSubtopic").onchange=()=>renderCompetence();
 $("sourceCompetence").onchange=renderSelection;$("sourceActivity").onchange=()=>applyActivity(true);
 const previousFocus=$("focus").onchange;$("focus").onchange=()=>{if(prepared>=0&&previousFocus)previousFocus();if(selectedRow){$("autoCompetence").textContent="Specific competence: "+selectedRow.code+" — "+selectedRow.competence;$("autoStandard").textContent="Expected standard (source extraction): "+selectedRow.standard}updateResources(true)};
 const tabNotices={
  lesson:"Choose a subject, form, topic, subtopic and competence from the CDC curriculum bank. Choose a syllabus learning activity and local teaching materials. Source extraction is still being verified; prepared Physics activities have detailed classroom teaching content. For other activities, choose AI generation to create a complete lesson instead of a blank planning template.",
  scheme:"Choose a subject and form, then tick the competencies you want in teaching order. Adjust the starting week and lessons per week to match your school calendar, or use AI generation to draft a source-grounded scheme of work.",
  assessment:"Choose a subject, form, topic, subtopic and competence to generate a context-based test item with a separate teacher marking guide. Ready-made reviewed items currently cover the nine Form 1 Physics Term 1 entries."
 };
 setMode=function(m){legacy.setMode(m);const notice=$("controls").querySelector(".notice");if(notice&&tabNotices[m])notice.textContent=tabNotices[m];if(m==="lesson"||m==="scheme"||m==="assessment")renderSubject(true);updateAI()};
 $("generate").onclick=submit;
 if(requestedMode==="scheme"||requestedMode==="lesson"||requestedMode==="assessment"){setMode(requestedMode)}else{renderSubject(false);}
 const tag=document.querySelector(".hero p:last-child");if(tag)tag.textContent=data.stats.competencies.toLocaleString()+" CDC competency entries · Forms 1–6 · Detailed Physics pilot · Optional multi-provider AI pilot";
 const notice=$("controls").querySelector(".notice");if(notice)notice.textContent=tabNotices[mode]||tabNotices.lesson;
 const sourceInfo=document.createElement("p");sourceInfo.className="hint";sourceInfo.textContent=data.stats.sourcesWithEntries+" of "+data.stats.sourceDocuments+" secondary syllabus documents contain extracted rows. This is not a certified complete curriculum. Source pages and original numbering are retained; term allocations are not inferred. Topic headings without a matched competence are marked as pending.";control.insertAdjacentElement("afterend",sourceInfo);
}
fetch("curriculum-bank-v2.json?v=20261214b").then(r=>{if(!r.ok)throw Error("HTTP "+r.status);return r.json()}).then(initialize).catch(e=>{status("The wider curriculum bank could not load. The original Physics pilot remains available; refresh to retry.")});
})();
