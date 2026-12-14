// Run: node tests/teacher-lesson-regression.mjs
// Offline regression suite: no actual API calls or secrets.
import assert from "node:assert/strict";
import fs from "node:fs/promises";
const src=await fs.readFile(new URL("../functions/api/teacher-lesson.js",import.meta.url),"utf8");
const {applyLessonPatch,normalizeLesson,validatePlan,validateAidLinks,stageAllocation,onRequest,providerDelay,resetSeconds,sealCheckpoint,openCheckpoint,fitDiagram,diagramProblems,normalizeDiagram,linkNamedAids,worksheetReadinessIssues,providerCandidates,providerStatus,callProvider,createRateAwareCaller,validateSchemeRows,validateSkim,normalizeTable,tableProblems,normalizeAssessment,assessmentProblems,answerCompletionTargets,applyAnswerCompletions}=await import("data:text/javascript;base64,"+Buffer.from(src).toString("base64"));
const names=["Introduction","Exploration","Development and application","Individual assessment","Conclusion","Homework briefing"];
const t="Learners explain the evidence and justify their decisions in pairs.";
const aid=(id,title="Example worksheet")=>({id,title,content:"A complete example with a specific learner task and instructions.",audience:"learner",table:{columns:[],rows:[]},diagram:[],questions:[]});
const p=Object.fromEntries(["goal","scenario","priorKnowledge","preparation","safety","homework","homeworkAnswer","adaptations","crossCutting"].map(k=>[k,t]));
Object.assign(p,{assessmentScenario:"A school garden has two identical beds, but one receives less water. Learners must investigate how watering affects plant growth.",generalCompetences:["Problem solving"],learningEnvironment:{natural:"Not used in this lesson",artificial:"Classroom and prepared materials",technological:"Not used in this lesson"},teachingAids:[aid("TA-1"),aid("TA-2")],materials:[{item:"cups",quantity:"9",alternative:"jars",use:"compare samples"},{item:"ruler",quantity:"1",alternative:"tape",use:"measure height"}],stages:names.map((name,i)=>({name,minutes:stageAllocation(80)[i],teacher:"Use [TA-"+(i===2?2:1)+"] to ask questions and discuss the learners' responses.",learners:t,criteria:t,bridge:t})),teachingNotes:[t,t],recordingTable:{columns:[],rows:[]},assessment:[1,2,3].map(i=>({question:t,answer:"One control is cup size.",marks:1,marking:"One mark for suitable control."}))});
let count=0;
const test=(label,fn)=>{fn();console.log("PASS "+(++count)+" "+label)};
test("complete baseline",()=>assert.deepEqual(validatePlan(p,80),[]));
test("one changed stage preserves six",()=>{const next=applyLessonPatch(p,{changes:{stages:[{name:names[2],teacher:"Use [TA-2] to discuss the actual learner evidence."}]}},80);assert.equal(next.stages.length,6);assert.equal(next.stages[0].teacher,p.stages[0].teacher);assert.deepEqual(validatePlan(next,80),[])});
test("one changed aid preserves all other aids",()=>{const next=applyLessonPatch(p,{changes:{teachingAids:[{id:"TA-2",title:"Revised task cards"}]}},80);assert.equal(next.teachingAids.length,2);assert.equal(next.teachingAids[0].title,p.teachingAids[0].title);assert.deepEqual(validatePlan(next,80),[])});
const broken={...p,teachingAids:[p.teachingAids[1]],stages:[{...p.stages[2],teacher:"Use [TA-1] to discuss the actual learner evidence."}]};
test("reported failure is reproduced",()=>{const errors=validatePlan(broken,80);assert(errors.some(x=>x.includes("Missing teaching aid TA-1")));assert(errors.some(x=>x.includes("TA-2 is not connected")));assert(errors.some(x=>x.includes("received 1")))});
test("missing five stages and exact missing aid recovered without loss",()=>{const next=applyLessonPatch(broken,{changes:{teachingAids:[aid("TA-1")],stages:[...p.stages.filter((_,i)=>i!==2),{name:names[2],teacher:"Use [TA-2] to discuss learner evidence and findings."}]}},80);assert.deepEqual(validatePlan(next,80),[]);assert.equal(next.stages.length,6);assert.equal(next.teachingAids.length,2)});
test("partial repair still missing stages is rejected",()=>{const next=applyLessonPatch(broken,{changes:{teachingAids:[aid("TA-1")]}},80);assert(validatePlan(next,80).some(x=>x.includes("received 1")))});
test("referenced aid cannot be removed",()=>assert.equal(applyLessonPatch(p,{changes:{},removeAidIds:["TA-1"]},80),null));
test("duplicate stage edits rejected",()=>assert.equal(applyLessonPatch(p,{changes:{stages:[{name:names[0]},{name:names[0]}]}},80),null));
test("invalid stage name rejected",()=>assert.equal(applyLessonPatch(p,{changes:{stages:[{name:"Random stage"}]}},80),null));
test("typographic dash is not a missing resource",()=>{const q={...p,stages:p.stages.map(s=>({...s,teacher:s.teacher.replace("TA-","TA‑")}))};assert.deepEqual(validateAidLinks(q),[])});
test("genuinely missing ID remains blocked",()=>{const q={...p,stages:p.stages.map((s,i)=>i===2?{...s,teacher:"Use [TA-9] to discuss evidence."}:s)};assert(validateAidLinks(q).some(x=>x.includes("Missing teaching aid TA-9")))});
test("server normalizes stage order and timing without inventing content",()=>{const q=normalizeLesson({...p,stages:p.stages.map(s=>({...s,minutes:999})).reverse()},80);assert.deepEqual(q.stages.map(s=>s.name),names);assert.deepEqual(q.stages.map(s=>s.minutes),stageAllocation(80));assert.equal(q.stages[0].teacher,p.stages[0].teacher)});
const env={GROQ_API_KEY:"test",ZAMBRIGHT_AI_PILOT_CODE:"test",ASSETS:{fetch:async()=>Response.json({documents:[{id:"1",subject:"Chemistry",pdf:"https://example.invalid",rows:[{id:"r",form:1,standard:"Apply inquiry",activities:[{text:"Investigate",page:1}]}]}]})}};
const request=()=>new Request("https://example.invalid/api/teacher-lesson",{method:"POST",headers:{"X-ZamBright-Pilot":"test"},body:JSON.stringify({duration:80,form:1,id:"r",docId:"1",activityIndex:0,classSize:45})});
const correctedPatch={changes:{teachingAids:[aid("TA-1")],stages:[...p.stages.filter((_,i)=>i!==2),{name:names[2],teacher:"Use [TA-2] to discuss learner evidence and findings."}]}};
const reviewPatch={changes:{stages:[{name:names[0],teacher:"Use [TA-1] to ask learners the initial practical question and record their ideas."}]}};
let i=0;
const responses=[broken,correctedPatch,{pass:false,issues:["Clarify introductory question."]},reviewPatch,{pass:true,issues:[]}];
globalThis.fetch=async(url,opts)=>{const input=JSON.parse(JSON.parse(opts.body).messages[1].content);if(i===1)assert.equal(input.previousDraft.stages.length,1);if(i===2||i===4){assert.equal(input.plan.stages.length,6);assert.deepEqual(validatePlan(input.plan,80),[])}return Response.json({choices:[{finish_reason:"stop",message:{content:JSON.stringify(responses[i++])}}]})};
const result=await onRequest({request:request(),env}),body=await result.json();
test("complete flow repairs structural and review issues before acceptance",()=>{assert.equal(result.status,200,JSON.stringify(body));assert.equal(i,5);assert.equal(body.plan.stages.length,6);assert.equal(body.validation.review,true)});
console.log(count+" regression tests passed");

test("Groq reset duration parser",()=>{assert.equal(resetSeconds("7.66s"),7.66);assert.equal(resetSeconds("1m2s"),62);assert.equal(providerDelay({retry:null,tokenReset:null}),62);assert.equal(providerDelay({retry:null,tokenReset:"26s"}),28)});
const checkpoint=await sealCheckpoint({attempt:0,step:"review",plan:p,issues:[],lastFailure:"structure",generationModel:"openai/gpt-oss-120b"},"binding","test-key",100);
assert((await openCheckpoint(checkpoint,"binding","test-key",101)).step==="review");
assert.equal(await openCheckpoint(checkpoint,"other","test-key",101),null);
assert.equal(await openCheckpoint(checkpoint,"binding","wrong-key",101),null);
assert.equal(await openCheckpoint(checkpoint+"x","binding","test-key",101),null);
assert.equal(await openCheckpoint(checkpoint,"binding","test-key",100+31*60000),null);
console.log("PASS signed checkpoint binding, expiry and tamper rejection");
let calls=[];
globalThis.fetch=async(url,opts)=>{
 const b=JSON.parse(opts.body),input=JSON.parse(b.messages[1].content);calls.push({model:b.model,review:!!input.plan});
 if(calls.length===1)return Response.json({choices:[{finish_reason:"stop",message:{content:JSON.stringify(p)}}]});
 return Response.json({error:{code:"rate_limit_exceeded"}},{status:429,headers:{"x-ratelimit-reset-tokens":"26s"}});
};
let first=await onRequest({request:request(),env});let paused=await first.json();
assert.equal(first.status,429,JSON.stringify(paused));assert(paused.progressSaved&&paused.checkpoint);assert.equal(paused.retryAfter,28);assert.equal(calls.length,3);
globalThis.fetch=async(url,opts)=>{const input=JSON.parse(JSON.parse(opts.body).messages[1].content);assert.equal(input.plan.stages.length,6);return Response.json({choices:[{finish_reason:"stop",message:{content:JSON.stringify({pass:true,issues:[]})}}]})};
const resumedReq=()=>new Request("https://example.invalid/api/teacher-lesson",{method:"POST",headers:{"X-ZamBright-Pilot":"test"},body:JSON.stringify({duration:80,form:1,id:"r",docId:"1",activityIndex:0,classSize:45,checkpoint:paused.checkpoint})});
let resumed=await onRequest({request:resumedReq(),env});let resumedBody=await resumed.json();assert.equal(resumed.status,200,JSON.stringify(resumedBody));assert(resumedBody.validation.review);assert.equal(resumedBody.plan.stages.length,6);console.log("PASS 429 during review resumes existing lesson directly at review");

const originalDiagram=[{kind:"rect",coords:[-30,40,680,370],label:""},{kind:"circle",coords:[120,130,40],label:""},{kind:"arrow",coords:[140,140,620,380],label:""},{kind:"text",coords:[570,385],label:"Sample label"}];
test("oversized diagram is fitted without dropping elements or changing labels",()=>{const d=fitDiagram(originalDiagram);assert.equal(d.length,4);assert.deepEqual(d.map(x=>x.label),originalDiagram.map(x=>x.label));assert.deepEqual(diagramProblems(d),[]);const scale=d[0].coords[2]/680;assert(Math.abs(d[1].coords[2]/40-scale)<.0001);assert(Math.abs(d[0].coords[3]/370-scale)<.0001)});
test("invalid geometry remains rejected with element-specific reason",()=>{const d=[{kind:"circle",coords:[100,100,-3],label:""}];assert.deepEqual(fitDiagram(d),d);assert(diagramProblems(d)[0].includes("positive radius"))});
test("unsupported diagram shapes are not silently removed",()=>{const d=[{kind:"triangle",coords:[0,0,20,20,10,30],label:""}];assert(diagramProblems(fitDiagram(d))[0].includes("unsupported"))});
test("six complete stages allow concise concrete criteria",()=>{const q={...p,stages:p.stages.map(s=>({...s,criteria:"Names three indicators."}))};assert.deepEqual(validatePlan(q,80),[])});
test("six stages with missing field identify exact stage and field",()=>{const q={...p,stages:p.stages.map((s,i)=>i===2?{...s,teacher:""}:s)};assert(validatePlan(q,80).some(x=>x.includes("Development and application")&&x.includes("teacher")))});
test("unfilled stage fields are still rejected",()=>{const q={...p,stages:p.stages.map((s,i)=>i===4?{...s,criteria:"same as above"}:s)};assert(validatePlan(q,80).some(x=>x.includes("Conclusion")&&x.includes("criteria")))});
test("known field aliases are normalized without fabricating lesson content",()=>{const q={...p,stages:p.stages.map((s,i)=>i===2?{...s,teacher:undefined,teacherActivities:s.teacher}:s)};const normalized=normalizeLesson(q,80);assert.equal(normalized.stages[2].teacher,p.stages[2].teacher);assert.deepEqual(validatePlan(normalized,80),[])});
test("exact reported error scenario repaired by fitting and accepting concise criteria",()=>{const q={...p,teachingAids:p.teachingAids.map((a,i)=>i===0?{...a,diagram:originalDiagram}:a),stages:p.stages.map(s=>({...s,criteria:"Identifies two hazards."}))};assert.deepEqual(validatePlan(normalizeLesson(q,80),80),[])});

test("diagram type and shape aliases preserve six specified primitives",()=>{const elements=[{type:"rectangle",coordinates:[10,30,90,60]},{shape:"circle",cx:180,cy:90,r:30},{type:"ellipse",coords:[280,100,30,20]},{type:"line",x1:10,y1:120,x2:80,y2:120},{type:"polyline",points:[[90,140],[120,160],[150,140]]},{type:"text",x:160,y:200,text:"Sample label"}];const d=normalizeDiagram(elements);assert.equal(d.length,6);assert.deepEqual(d.map(x=>x.kind),["rect","circle","ellipse","line","polyline","text"]);assert.equal(d[5].label,"Sample label");assert.deepEqual(diagramProblems(d),[])});
test("conflicting or genuinely absent shape is rejected",()=>{const a=normalizeDiagram([{kind:"circle",type:"rect",coords:[80,80,20],label:""}]);assert(diagramProblems(a)[0].includes("conflicting shape identifiers"));const b=normalizeDiagram([{coords:[10,10,20,20],label:""}]);assert(diagramProblems(b)[0].includes("missing drawing primitive kind"));});
test("unique named teaching aid is linked to actual activity",()=>{const q={...p,teachingAids:[...p.teachingAids,aid("TA-3","River observation worksheet")],stages:p.stages.map((s,i)=>i===1?{...s,learners:"Complete the River observation worksheet using evidence from the activity."}:s)};const next=linkNamedAids(q);assert(next.stages[1].learners.includes("[TA-3]"));assert.deepEqual(validateAidLinks(next),[])});
test("unmentioned teaching aid remains rejected",()=>{const q={...p,teachingAids:[...p.teachingAids,aid("TA-3","River observation worksheet")]};assert(validateAidLinks(linkNamedAids(q)).some(x=>x.includes("TA-3 is not connected")))});
test("ambiguous duplicate aid titles do not get automatically linked",()=>{const q={...p,teachingAids:[...p.teachingAids,aid("TA-3","River observation worksheet"),aid("TA-4","River observation worksheet")],stages:p.stages.map((s,i)=>i===1?{...s,learners:"Complete the River observation worksheet using evidence."}:s)};assert(!linkNamedAids(q).stages[1].learners.includes("[TA-3]"))});
test("conclusion and homework need no artificial transition field",()=>{const q={...p,stages:p.stages.map((s,i)=>i>=4?{...s,bridge:""}:s)};assert.deepEqual(validatePlan(q,80),[])});
test("separate bridge fields are optional when progression is assessed by review",()=>{const q={...p,stages:p.stages.map(s=>({...s,bridge:""}))};assert.deepEqual(validatePlan(q,80),[])});

test("named aid with another explicit ID is not silently relinked",()=>{const q={...p,teachingAids:[...p.teachingAids,aid("TA-3","River observation worksheet")],stages:p.stages.map((s,i)=>i===1?{...s,learners:"Complete the River observation worksheet [TA-2] using evidence."}:s)};assert(!linkNamedAids(q).stages[1].learners.includes("[TA-3]"));});

const voltageAid={...aid("TA-3","Voltage prediction worksheet"),audience:"learner",content:"Record expected voltage and explanation in the table below. Use the hypothetical numbers shown.",questions:[{text:"Calculate expected voltage.",lines:2}],table:{columns:[],rows:[]}};
test("empty voltage worksheet table and missing hypothetical values are caught before AI review",()=>{const issues=worksheetReadinessIssues(voltageAid);assert(issues.some(x=>x.includes("table headings")));assert(issues.some(x=>x.includes("numeric inputs")))});
test("actual voltage prediction and explanation columns plus hypothetical input pass preflight",()=>{const a={...voltageAid,content:voltageAid.content+" Hypothetical data: supply voltage 6 V; identical resistors connected in series.",table:{columns:["Scenario","Expected voltage (V)","Explanation"],rows:[["Two identical resistors","",""]]}};assert.deepEqual(worksheetReadinessIssues(a),[])});
test("missing explanation column is flagged even if voltage column exists",()=>{const a={...voltageAid,content:"Record expected voltage and explanation in the table below. Hypothetical supply voltage 6 V.",table:{columns:["Scenario","Expected voltage (V)"],rows:[["Two identical resistors",""]]}};assert(worksheetReadinessIssues(a).some(x=>x.includes("explanation column")))});
test("a table with headings but no answer rows is rejected",()=>{const a={...voltageAid,content:"Complete the table below.",table:{columns:["Scenario","Expected voltage (V)","Explanation"],rows:[]}};assert(worksheetReadinessIssues(a).some(x=>x.includes("response rows")))});
test("actual measured values need not be fabricated",()=>{const a={...voltageAid,content:"Measure the voltage and enter it in the table below.",questions:[{text:"Explain the measured voltage.",lines:2}],table:{columns:["Scenario","Measured voltage (V)"],rows:[["Series circuit",""]]}};assert.deepEqual(worksheetReadinessIssues(a),[])});
test("explicit reference to separate data sheet is allowed at preflight",()=>{const a={...voltageAid,content:"Use the hypothetical numbers shown in TA-1. Calculate expected voltage.",questions:[{text:"Calculate and explain the result.",lines:3}],table:{columns:[],rows:[]}};assert.deepEqual(worksheetReadinessIssues(a),[])});
test("formative oral closure does not require a separate formal assessment field",()=>{const q={...p,stages:p.stages.map(s=>s.name==="Conclusion"?{...s,teacher:"Invite learners to summarise the results aloud and correct misconceptions.",learners:"Summarise the findings orally.",criteria:"Explains the main finding accurately.",bridge:""}:s)};assert.deepEqual(validatePlan(q,80),[])});

test("ten distinct provider adapters; only authenticated and explicitly enabled candidates",()=>{assert.equal(providerStatus(env).length,10);assert.deepEqual(providerCandidates(env).map(c=>c.provider),["groq","groq"]);const x={...env,GEMINI_API_KEY:"mock",GEMINI_MODEL:"gemini-test",OPENROUTER_API_KEY:"mock",OPENROUTER_FREE_ONLY:"true",OPENROUTER_MODEL:"paid/model"};assert.deepEqual(providerCandidates(x).map(c=>c.provider),["groq","groq"]);});
test("free router allows only free model IDs and Cloudflare requires attestation",()=>{const x={...env,OPENROUTER_API_KEY:"mock",OPENROUTER_FREE_ONLY:"true",AI:{run:async()=>({})},CF_AI_FREE_ONLY:"true"};assert(providerCandidates(x).some(c=>c.provider==="cloudflare"));assert(providerCandidates(x).some(c=>c.provider==="openrouter"&&c.model==="openrouter/free"));assert(!providerCandidates({...x,CF_AI_FREE_ONLY:"false"}).some(c=>c.provider==="cloudflare"));});
const freeEnv={...env,CF_AI_FREE_ONLY:"true",AI:{run:async(model,body)=>{assert.equal(model,"@cf/openai/gpt-oss-20b");return {response:JSON.stringify({pass:true,issues:[]})}}}};
const pool=providerCandidates(freeEnv);let used=[];
const routing=createRateAwareCaller(async(sys,input,fmt,max,id)=>{used.push(id);if(id==="openai/gpt-oss-120b"){const e=new Error("limit");e.status=429;e.retry="60";throw e}return {ok:true}},{candidates:pool,maxWaitMs:0});
assert((await routing.run("test",{},null,200)).ok);assert.equal(used[0],"openai/gpt-oss-120b");assert.equal(used[1],"cloudflare:@cf/openai/gpt-oss-20b");console.log("PASS independent provider fallback before waiting");
const cf=pool.find(c=>c.provider==="cloudflare");assert.equal((await callProvider(freeEnv,"return JSON",{},null,100,cf)).pass,true);console.log("PASS Cloudflare adapter returns parsed JSON");
const row={id:"r",resources:"Paper and local samples",assessment:"Teacher checks correct explanation.",environment:"Artificial: classroom",teacherNotes:"Use safe familiar examples."};
test("scheme requires every selected source ID exactly once",()=>{assert(validateSchemeRows({rows:[row]},[{id:"r"}]));assert(!validateSchemeRows({rows:[row,row]},[{id:"r"},{id:"s"}]));assert(!validateSchemeRows({rows:[{...row,id:"invented"}]},[{id:"r"}]));});
test("skim requires real summary and source points",()=>{assert(validateSkim({summary:"Selected extract summary",points:["Investigate the topic."],limitations:["Only an extract."]}));assert(!validateSkim({summary:"Missing points",points:[],limitations:[]}));});
const taskReq=b=>new Request("https://example.invalid/api/teacher-lesson",{method:"POST",headers:{"X-ZamBright-Pilot":"test"},body:JSON.stringify(b)});
let seenInput;
globalThis.fetch=async(u,o)=>{seenInput=JSON.parse(JSON.parse(o.body).messages[1].content);return Response.json({choices:[{finish_reason:"stop",message:{content:JSON.stringify({rows:[row]})}}]})};
let scheme=await onRequest({request:taskReq({task:"scheme",form:1,docId:"1",ids:["r"],week:2,periods:3,term:"Term 1"}),env});let schemeBody=await scheme.json();assert.equal(scheme.status,200,JSON.stringify(schemeBody));assert.equal(schemeBody.rows[0].week,2);assert.equal(schemeBody.rows[0].standard,"Apply inquiry");assert.equal(seenInput.records[0].activities[0].text,"Investigate");console.log("PASS scheme uses server-resolved official source and pacing");
globalThis.fetch=async(u,o)=>Response.json({choices:[{finish_reason:"stop",message:{content:JSON.stringify({summary:"An inquiry activity is required.",points:["Investigate the topic."],limitations:["Only an extracted entry."]})}}]});
let skim=await onRequest({request:taskReq({task:"skim",form:1,docId:"1",id:"r"}),env});let skimBody=await skim.json();assert.equal(skim.status,200,JSON.stringify(skimBody));assert.equal(skimBody.source.standard,"Apply inquiry");console.log("PASS skim uses selected extracted source");

test("numeric hypothetical values and null blank cells normalize without inventing readings",()=>{const t=normalizeTable({headers:["Scenario","Voltage (V)","Reason"],data:[["Hypothetical supply",6,null]]});assert.deepEqual(t,{columns:["Scenario","Voltage (V)","Reason"],rows:[["Hypothetical supply","6",""]]});assert.deepEqual(tableProblems(t,10,30),[])});
test("object rows convert only if all named columns match",()=>{const t=normalizeTable({headings:["Time","Observation"],rows:[{Time:0,Observation:null}]});assert.deepEqual(t.rows,[["0",""]]);assert.deepEqual(tableProblems(t,8,15),[]);assert(tableProblems(normalizeTable({columns:["Time","Observation"],rows:[{Time:0}]}),8,15).length)});
test("malformed table gives exact row diagnosis without padding or truncation",()=>{const t=normalizeTable({columns:["A","B"],rows:[["one"]]});assert(tableProblems(t,10,30)[0].includes("row 1 has 1 cells, expected 2"))});
test("numeric real observations remain rejected after normalization",()=>{const q=normalizeLesson({...p,recordingTable:{headers:["Time","Voltage"],data:[[0,2]]}},80);assert(validatePlan(q,80).some(x=>x.includes("pre-filled observations")))});
let probes=0;
globalThis.fetch=async()=>{probes++;return Response.json({choices:[{finish_reason:"stop",message:{content:JSON.stringify({summary:"A complete circuit permits current to flow.",points:["Closed circuit"],limitations:[]})}}]})};
const probe=await onRequest({request:taskReq({task:"test-providers"}),env});let probeBody=await probe.json();assert.equal(probe.status,200,JSON.stringify(probeBody));assert.equal(probes,2);assert(probeBody.results.every(x=>x.pass));console.log("PASS independent authenticated probes verify both configured Groq models");
const rejectedProbe=await onRequest({request:new Request("https://example.invalid/api/teacher-lesson",{method:"POST",body:JSON.stringify({task:"test-providers"})}),env});assert.equal(rejectedProbe.status,401);assert.equal(probes,2);console.log("PASS unauthenticated provider tests blocked");

test("short scenario-based assessment with two linked parts accepted structurally",()=>{const q={...p,assessment:[{question:"Explain how the learners should compare the two garden beds fairly.",answer:"Use identical plants and soil, vary water only.",marks:2,marking:"One mark each for controlling plant and soil conditions."},{question:"Recommend a watering investigation that helps the school decide how much water to use.",answer:"Compare different measured volumes and monitor plant growth.",marks:2,marking:"One mark for measured volumes and one for monitoring growth."}]};assert.deepEqual(validatePlan(q,80),[])});
test("missing shared assessment scenario rejected",()=>{assert(validatePlan({...p,assessmentScenario:""},80).some(x=>x.includes("Assessment scenario:")))});
test("lesson may use no extra printable teaching aids where none needed",()=>{const q={...p,teachingAids:[],stages:p.stages.map(s=>({...s,teacher:s.teacher.replace(/Use \[TA-\d+\] to ask/,"Ask")}))};assert.deepEqual(validatePlan(q,80),[])});
test("missing referenced aid still rejected even when empty inventory",()=>{assert(validateAidLinks({...p,teachingAids:[]}).some(x=>x.includes("Missing teaching aid TA-1")))});

const oneScenario={assessmentScenario:"The school garden plants are wilting. The pupils need to decide how to compare watering methods.",assessment:[{question:"Propose a fair investigation and explain how the results could guide watering.",answer:"Keep plant type, soil and light the same, vary the water volume, measure growth and choose the suitable method from the evidence.",marks:4,marking:"1 mark each for control, varying water, measurement and evidence-based decision."}]};
test("one substantive scenario-based assessment item is accepted",()=>{assert.deepEqual(validatePlan({...p,...oneScenario},80),[])});
test("nested scenario item with alternate field names and string marks is normalized",()=>{const x=normalizeAssessment({assessment:{stimulus:oneScenario.assessmentScenario,tasks:[{task:oneScenario.assessment[0].question,expectedAnswer:oneScenario.assessment[0].answer,marks:"4 marks",markingGuide:oneScenario.assessment[0].marking}]}});assert.deepEqual(x.assessment,oneScenario.assessment);assert.equal(x.assessmentScenario,oneScenario.assessmentScenario);assert.deepEqual(assessmentProblems(x),[])});
test("explicit structured marking allocations retain all criteria",()=>{const x=normalizeAssessment({assessmentScenario:oneScenario.assessmentScenario,assessment:[{question:"Explain your proposed method.",expectedResponse:"Compare controlled samples.",points:"2",rubric:[{criterion:"Controls",marks:1},{criterion:"Comparison",marks:"1 mark"}]}]});assert.equal(x.assessment[0].marking,"Controls (1 marks); Comparison (1 marks)");assert.equal(x.assessment[0].marks,2);assert.deepEqual(assessmentProblems(x),[])});
test("incomplete marking reports exact task and field without inventing content",()=>{const x=normalizeAssessment({assessmentScenario:oneScenario.assessmentScenario,assessment:[{question:"Choose the method.",answer:"A",marks:"2 marks"}]});assert.deepEqual(assessmentProblems(x),["Assessment task 1: missing explicit scoring criteria (marking)"])});
test("conflicting marks are rejected instead of guessing",()=>{const x=normalizeAssessment({assessmentScenario:oneScenario.assessmentScenario,assessment:[{question:"Explain your choice.",answer:"Use a fair comparison.",marks:2,points:3,marking:"One mark for evidence."}]});assert(assessmentProblems(x).some(x=>x.includes("marks must be")))});

const firstPlan={...p,...oneScenario,assessment:[{...oneScenario.assessment[0],answer:undefined}]};
test("missing answer repair targets only exact incomplete fields",()=>{const targets=answerCompletionTargets(firstPlan);assert.equal(targets.length,1);assert.equal(targets[0].taskIndex,1);assert.deepEqual(targets[0].missing,["answer"]);assert.equal(targets[0].question,oneScenario.assessment[0].question);});
test("completion cannot change question marks rubric or other fields",()=>{const fixed=applyAnswerCompletions(firstPlan,{completions:[{taskIndex:1,answer:oneScenario.assessment[0].answer,marking:"wrong replacement",marks:99,question:"changed question"}]});assert.deepEqual(fixed.assessment,oneScenario.assessment);assert.deepEqual(fixed.stages,p.stages);assert.equal(fixed.goal,p.goal);});
test("empty placeholder or wrong-index completion rejected",()=>{for(const answer of ["","N/A","see above","placeholder"])assert.equal(applyAnswerCompletions(firstPlan,{completions:[{taskIndex:1,answer,marking:""}]}),null);assert.equal(applyAnswerCompletions(firstPlan,{completions:[{taskIndex:2,answer:"Valid answer",marking:""}]}),null);});
test("a general correction cannot remove a valid assessment answer",()=>{assert.equal(applyLessonPatch({...p,...oneScenario},{changes:{assessment:[{...oneScenario.assessment[0],answer:""}]}},80),null);});
let focusCalls=0,completionModels=[];
globalThis.fetch=async(u,o)=>{
 const req=JSON.parse(o.body),input=JSON.parse(req.messages[1].content);let payload;
 if(focusCalls===0){assert.equal(req.response_format.type,"json_schema");assert.equal(req.response_format.json_schema.strict,true);assert(req.response_format.json_schema.schema.properties.assessment.items.required.includes("answer"));payload=firstPlan;}
 else if(focusCalls===1||focusCalls===2){
  assert.equal(req.response_format.json_schema.name,"assessment_completion");
  assert.equal(req.response_format.json_schema.strict,true);
  assert.deepEqual(input.tasks[0].missing,["answer"]);
  assert(!input.previousDraft);assert.equal(input.tasks[0].question,oneScenario.assessment[0].question);
  completionModels.push(req.model);
  payload={completions:[{taskIndex:1,answer:focusCalls===1?"":oneScenario.assessment[0].answer,marking:"replacement ignored"}]};
 }else{assert.equal(input.plan.goal,p.goal);assert.deepEqual(input.plan.assessment,oneScenario.assessment);assert.deepEqual(input.plan.stages,p.stages);payload={pass:true,issues:[]};}
 focusCalls++;
 return Response.json({choices:[{finish_reason:"stop",message:{content:JSON.stringify(payload)}}]});
};
const focused=await onRequest({request:request(),env});const focusedBody=await focused.json();assert.equal(focused.status,200,JSON.stringify(focusedBody));assert.equal(focusCalls,4);assert.equal(new Set(completionModels).size,2);assert.equal(focusedBody.plan.goal,p.goal);console.log("PASS exact reported missing answer: incomplete model output falls through to another model, valid lesson preserved, independent review still required");
let failedCalls=0;
globalThis.fetch=async(u,o)=>{
 const req=JSON.parse(o.body);failedCalls++;
 const payload=req.response_format.json_schema?.name==="cbc_lesson"?firstPlan:{completions:[{taskIndex:1,answer:"",marking:""}]};
 return Response.json({choices:[{finish_reason:"stop",message:{content:JSON.stringify(payload)}}]});
};
const pending=await onRequest({request:request(),env});const pendingBody=await pending.json();assert.equal(pending.status,503,JSON.stringify(pendingBody));assert.equal(pendingBody.diagnostic,"assessment_completion_pending");assert(pendingBody.progressSaved&&pendingBody.checkpoint);assert.equal(failedCalls,3);
let resumedCalls=0;
globalThis.fetch=async(u,o)=>{
 const req=JSON.parse(o.body),input=JSON.parse(req.messages[1].content);resumedCalls++;
 assert.notEqual(req.response_format.json_schema?.name,"cbc_lesson");
 const payload=req.response_format.json_schema?.name==="assessment_completion"?{completions:[{taskIndex:1,answer:oneScenario.assessment[0].answer,marking:""}]}:{pass:true,issues:[]};
 if(payload.pass)assert.deepEqual(input.plan.assessment,oneScenario.assessment);
 return Response.json({choices:[{finish_reason:"stop",message:{content:JSON.stringify(payload)}}]});
};
const resumedAnswerReq=new Request("https://example.invalid/api/teacher-lesson",{method:"POST",headers:{"X-ZamBright-Pilot":"test"},body:JSON.stringify({duration:80,form:1,id:"r",docId:"1",activityIndex:0,classSize:45,checkpoint:pendingBody.checkpoint})});
const resumedAnswer=await onRequest({request:resumedAnswerReq,env});assert.equal(resumedAnswer.status,200,JSON.stringify(await resumedAnswer.clone().json()));assert.equal(resumedCalls,2);console.log("PASS all models incomplete: save draft, resume answer completion without regenerating lesson");
