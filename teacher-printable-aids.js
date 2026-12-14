/* Separate classroom teaching-aid previews and browser PDF printing.
   No arbitrary AI HTML or SVG is inserted; all content is escaped and diagrams use fixed primitives. */
(function(){
"use strict";
const safe=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const num=v=>typeof v==="number"&&Number.isFinite(v)&&v>=0&&v<=600?v:NaN;
const xy=(x,y)=>Number.isFinite(x)&&Number.isFinite(y)&&x>=0&&x<=600&&y>=0&&y<=360;
function diagram(elements){
 if(!Array.isArray(elements)||!elements.length)return "";
 const shapes=[];
 for(const e of elements.slice(0,70)){
  if(!e||!Array.isArray(e.coords))continue;
  const c=e.coords.map(num),[x,y,w,h]=c;
  if(c.some(n=>!Number.isFinite(n)))continue;
  switch(e.kind){
   case "line":case "arrow":
    if(c.length===4&&xy(x,y)&&xy(w,h)){
     shapes.push('<line x1="'+x+'" y1="'+y+'" x2="'+w+'" y2="'+h+'"/>');
     if(e.kind==="arrow"){const a=Math.atan2(h-y,w-x);const pts=[[w-10*Math.cos(a-.45),h-10*Math.sin(a-.45)],[w,h],[w-10*Math.cos(a+.45),h-10*Math.sin(a+.45)]];shapes.push('<polyline points="'+pts.map(p=>p.map(v=>v.toFixed(2)).join(",")).join(" ")+'"/>')}
    }break;
   case "rect":if(c.length===4&&w>0&&h>0&&xy(x,y)&&xy(x+w,y+h))shapes.push('<rect x="'+x+'" y="'+y+'" width="'+w+'" height="'+h+'"/>');break;
   case "circle":if(c.length===3&&w>0&&xy(x-w,y-w)&&xy(x+w,y+w))shapes.push('<circle cx="'+x+'" cy="'+y+'" r="'+w+'"/>');break;
   case "ellipse":if(c.length===4&&w>0&&h>0&&xy(x-w,y-h)&&xy(x+w,y+h))shapes.push('<ellipse cx="'+x+'" cy="'+y+'" rx="'+w+'" ry="'+h+'"/>');break;
   case "polyline":if(c.length>=4&&c.length<=80&&c.length%2===0&&c.every((n,i)=>i%2===0?n<=600:n<=360))shapes.push('<polyline points="'+c.reduce((a,n,i)=>a+(i%2?",":" ")+n,"").trim()+'"/>');break;
   case "text":if(c.length===2&&xy(x,y))shapes.push('<text x="'+x+'" y="'+y+'" fill="#111827" stroke="none" font-size="15" font-family="Arial">'+safe(String(e.label??"").slice(0,100))+'</text>');break;
  }
 }
 return shapes.length?'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 360" role="img" aria-label="Teaching diagram" style="display:block;width:100%;height:auto;max-height:150mm" fill="none" stroke="#172033" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">'+shapes.join("")+'</svg>':"";
}
function table(t){
 if(!t||!Array.isArray(t.columns)||!t.columns.length||!Array.isArray(t.rows))return "";
 return '<table class="zb-aid-table"><thead><tr>'+t.columns.map(x=>'<th>'+safe(x)+'</th>').join("")+'</tr></thead><tbody>'+t.rows.map(r=>'<tr>'+r.map(x=>'<td>'+safe(x||"")+'</td>').join("")+'</tr>').join("")+'</tbody></table>';
}
function questions(qs){
 if(!Array.isArray(qs)||!qs.length)return "";
 return '<ol class="zb-aid-questions">'+qs.map(q=>'<li><div>'+safe(q.text)+'</div>'+Array.from({length:Math.max(0,Math.min(12,Number(q.lines)||0))},()=>'<div class="zb-answer-line"></div>').join("")+'</li>').join("")+'</ol>';
}
function makeAids(d){
 const p=d.plan;
 const aids=(p.teachingAids||[]).map(a=>({...a}));
 if(p.recordingTable?.columns?.length)aids.push({id:"Recording sheet",title:"Observation and recording sheet",audience:"learner",content:"Enter your actual measurements or observations as instructed in the lesson. Do not invent results.",table:p.recordingTable,diagram:[],questions:[]});
 if(p.assessment?.length)aids.push({id:"Assessment sheet",title:"Scenario-based classroom assessment",audience:"learner",content:"Scenario\n"+(p.assessmentScenario||"")+"\n\nTasks: Use the situation above to answer each part. Show your reasoning where required.",table:{columns:[],rows:[]},diagram:[],questions:p.assessment.map(q=>({text:q.question+" ("+q.marks+" marks)",lines:Math.min(6,Math.max(2,q.marks))}))});
 return aids;
}
function aidHTML(a,source){
 return '<article class="zb-aid-document"><div class="zb-aid-brand">ZAMBRIGHT ACADEMY · CBC TEACHING RESOURCES</div><h2>'+safe(a.id)+' — '+safe(a.title)+'</h2><p class="zb-aid-meta">'+safe(source.subject)+' · Form '+safe(source.form)+' · '+safe(source.subtopic)+'<br>Audience: '+safe(a.audience||"teacher")+'</p>'+(a.audience==="learner"?'<p class="zb-aid-name">Name: __________________________ &nbsp; Class: __________ &nbsp; Date: __________</p>':"")+'<div class="zb-aid-copy">'+safe(a.content)+'</div>'+diagram(a.diagram)+table(a.table)+questions(a.questions)+'</article>';
}
const style=".zb-aid-document{background:#fff;color:#172033;font:14px/1.55 Arial,sans-serif}.zb-aid-brand{font-size:11px;font-weight:bold;letter-spacing:.6px;color:#082d73}.zb-aid-document h2{margin:10px 0 8px;font-size:21px;color:#082d73}.zb-aid-meta{font-size:12px;color:#52637c;border-bottom:1px solid #9caec6;padding-bottom:8px}.zb-aid-name{font-size:13px}.zb-aid-copy{white-space:pre-wrap;overflow-wrap:anywhere;margin:14px 0}.zb-aid-table{border-collapse:collapse;width:100%;margin:15px 0;font-size:13px}.zb-aid-table th,.zb-aid-table td{border:1px solid #8997aa;padding:8px;min-height:28px;height:28px;text-align:left;vertical-align:top;overflow-wrap:anywhere}.zb-aid-table th{background:#edf1f7}.zb-aid-questions{padding-left:24px}.zb-aid-questions li{margin:13px 0;break-inside:avoid}.zb-answer-line{height:24px;border-bottom:1px solid #a8b0bb}.zb-aid-document svg{margin:12px auto}.zb-aid-preview{border:1px solid #dce5f3;border-radius:8px;margin:12px 0;padding:12px}.zb-aid-preview summary{font-weight:bold;cursor:pointer}.zb-aid-preview .zb-aid-document{margin-top:16px;padding:16px;border:1px solid #dce5f3}.zb-aid-preview .actions{margin-top:10px}";
function printAid(a,source){
 const w=window.open("","_blank","width=900,height=850");
 if(!w){alert("Allow pop-ups to print this teaching aid.");return;}
 w.opener=null;
 w.document.open();
 w.document.write('<!doctype html><html><head><meta charset="utf-8"><title>'+safe("ZamBright-"+a.id+"-"+a.title)+'</title><style>'+style+'body{padding:18px;margin:0}button{font:inherit;padding:8px 16px;margin-bottom:16px}@page{size:A4;margin:15mm}@media print{body{padding:0}.zb-print-controls{display:none!important}.zb-aid-table thead{display:table-header-group}.zb-aid-table tr{break-inside:avoid}.zb-aid-document h2{break-after:avoid}}</style></head><body><div class="zb-print-controls"><button id="printAid">Print / save PDF</button><p>Choose Save as PDF in the print dialog to save this resource separately.</p></div>'+aidHTML(a,source)+'</body></html>');
 w.document.close();w.document.getElementById("printAid").onclick=()=>w.print();w.focus();setTimeout(()=>w.print(),200);
}
let panel=null;
function mount(){
 if(panel)return panel;
 const css=document.createElement("style");css.textContent=style;document.head.append(css);
 panel=document.createElement("section");panel.id="zbSeparateAids";panel.className="no-print";panel.hidden=true;
 document.getElementById("result").append(panel);return panel;
}
function clear(){if(panel){panel.hidden=true;panel.replaceChildren()}}
function show(d){
 const node=mount();node.replaceChildren();
 const h=document.createElement("h3");h.textContent="Separate printable teaching resources";node.append(h);
 const intro=document.createElement("p");intro.className="hint";intro.textContent="The lesson plan above ends at evaluation. Preview each aid, then print or save that resource as its own PDF. Learner worksheets exclude the marking guide.";node.append(intro);
 for(const a of makeAids(d)){
  const details=document.createElement("details");details.className="zb-aid-preview";
  const summary=document.createElement("summary");summary.textContent=a.id+" — "+a.title+" ("+(a.audience||"teacher")+")";details.append(summary);
  const actions=document.createElement("div");actions.className="actions";
  const button=document.createElement("button");button.type="button";button.textContent="Print / save this aid as PDF";button.onclick=()=>printAid(a,d.source);actions.append(button);details.append(actions);
  const body=document.createElement("div");body.innerHTML=aidHTML(a,d.source);details.append(body);node.append(details);
 }
 node.hidden=false;
}
window.zbTeachingAids={show,clear,diagram,table,questions,aidHTML,makeAids};
})();
