// Teacher Studio: Official Zambian CDC/MoE CBC (2023) & OBC/OBE (2013) lesson plans,
// source-grounded schemes of work, and syllabus skimming.
// No personal names, school names, student records, or API keys are sent to AI providers.
const MODEL = "openai/gpt-oss-120b";
const BACKUP = "openai/gpt-oss-20b";
const VERSION = "cdc-official-v38-scheme-chat-integration";

const str = { type: "string" }, integer = { type: "integer" };
const arr = items => ({ type: "array", items });
const obj = properties => ({ type: "object", properties, required: Object.keys(properties), additionalProperties: false });

export const STAGES = [
  "Introduction",
  "Lesson Development",
  "Exercise / Assessment",
  "Homework",
  "Conclusion"
];

// Official CDC/MoE stage timings (minutes sum exactly to duration).
export function stageAllocation(duration) {
  const d = Number(duration);
  if (d === 40) return [5, 20, 8, 2, 5];       // Single period (40 min)
  if (d === 80) return [10, 35, 20, 5, 10];    // Double period (80 min) — official CDC Accounts/Civic Ed sample
  if (d === 60) return [6, 28, 15, 3, 8];      // 60 min
  if (d === 120) return [15, 55, 30, 5, 15];   // 120 min
  const intro = Math.round(d * 0.125);
  const hw = Math.max(2, Math.round(d * 0.06));
  const concl = Math.round(d * 0.125);
  const ex = Math.round(d * 0.22);
  return [intro, d - intro - ex - hw - concl, ex, hw, concl];
}

const schema = obj({
  goal: str,
  hook: str,
  methodology: str,
  generalCompetences: arr(str),
  rationale: obj({
    content: str,
    value: str,
    method: str,
    position: str
  }),
  priorKnowledge: str,
  learningEnvironment: obj({
    natural: str,
    artificial: str,
    technological: str
  }),
  materials: arr(str),
  stages: arr(obj({
    name: str,
    minutes: integer,
    teacher: str,
    learners: str,
    criteria: str
  })),
  teachingNotes: arr(str),
  teacherTips: arr(str),
  exercise: str,
  exerciseAnswer: str,
  homework: str,
  homeworkAnswer: str
});

const reviewSchema = obj({
  pass: { type: "boolean" },
  issues: arr(str)
});

const schemeSchema = obj({
  rows: arr(obj({
    id: str,
    resources: str,
    assessment: str,
    environment: str,
    teacherNotes: str
  }))
});

const skimSchema = obj({
  summary: str,
  points: arr(str),
  limitations: arr(str)
});

const hooksSchema = obj({
  hooks: arr(obj({
    style: str,
    title: str,
    text: str
  }))
});

const hookCheckSchema = obj({
  verdict: str,
  feedback: str,
  improvedHook: str
});

const chatAssistantSchema = obj({
  reply: str
});

const chatLessonSchema = obj({
  reply: str,
  updated: { type: "boolean" },
  plan: schema
});

const chatSchemeSchema = obj({
  reply: str,
  updated: { type: "boolean" },
  rows: arr(obj({
    id: str,
    resources: str,
    assessment: str,
    environment: str,
    teacherNotes: str
  }))
});

function buildSystemPrompt(curriculum) {
  if (curriculum === "obc") {
    return [
      "You are a Zambian Ministry of Education teacher assistant preparing a SIMPLE, practical, classroom-ready Outcome-Based Curriculum (OBC/OBE, 2013 syllabus) lesson plan.",
      "Keep the language clear, direct, and easy for a busy teacher to read and write in a lesson plan book — do NOT overcomplicate.",
      "Use the supplied topic, sub-topic, learning outcome(s) ('Learners should be able to...'), and learning activity as official data. Never invent syllabus codes or references.",
      "Structure the lesson into EXACTLY 5 stages in this exact order using the exact supplied stage names and minutes:",
      "1. Introduction, 2. Lesson Development, 3. Exercise / Assessment, 4. Homework, 5. Conclusion.",
      "In 'goal', write a clear Specific Outcome statement starting with 'Learners should be able to...'.",
      "In 'hook', write 'Not applicable (OBC)'.",
      "In 'teacherTips', provide ['Standard OBC lesson delivery; guide learners through worked examples.'].",
      "In 'priorKnowledge', state the Pre-requisite Knowledge and Skills.",
      "In 'rationale', give 1 concise sentence each for content (what learners will learn), value (why it matters in Zambia/daily life), method (teaching approach), and position (where it fits in the topic sequence).",
      "In 'learningEnvironment', write {natural: 'Not applicable (OBC)', artificial: 'Not applicable (OBC)', technological: 'Not applicable (OBC)'}.",
      "Use traditional 2013 OBC phrasing: Specific Outcomes ('Learners should be able to...'), Pre-requisite Knowledge and Skills, Teaching/Learning Aids, and Chalkboard Summary. Do NOT include CBC 'General Competences', 'Expected Standard', 'Opening Hook', or 'Observation / Conversation / Product' labels.",
      "In 'materials', list 2 to 6 simple, realistic locally available materials.",
      "In 'stages', keep each column concise (2–4 clear sentences or short steps). Show what the teacher does/asks, what learners actually do, and observable assessment criteria.",
      "In 'teachingNotes', provide 3–5 brief, accurate key points / chalkboard notes.",
      "Provide one short 'exercise' with its 'exerciseAnswer' (marking guide), and one short 'homework' with its 'homeworkAnswer'.",
      "Never include placeholders, invented experimental results, or lesson evaluation text (the app provides blank Lesson Evaluation lines)."
    ].join("\n");
  }
  return [
    "You are a Zambian Ministry of Education / CDC teacher assistant preparing a GENUINELY COMPETENCE-BASED (CBC, 2023 ZECF) lesson plan grounded in the official CDC Secondary Teaching Modules (Physics, Chemistry, Biology, Agricultural Science, Maths II, ICT, Design & Technology, Civic Education, Accounts F2, Geography).",
    "Do NOT write an Outcome-Based (OBE) recall lesson! CBC is NOT 'state lesson goal -> ask recall Q&A -> teacher explains -> written recall exercise'.",
    "Use the supplied official Specific Competence, Expected Standard, and selected Learning Activity verbatim as data. Never change or invent syllabus codes, references, or EoC codes.",
    "Always refer to pupils as 'learners' (never 'students' or 'pupils'), and NEVER use the word 'objectives' (use 'lesson goal' or 'specific competence').",
    "Structure the lesson into EXACTLY 5 stages in this exact order using the exact supplied stage names and minutes:",
    "1. Introduction, 2. Lesson Development, 3. Exercise / Assessment, 4. Homework, 5. Conclusion.",
    "For 'goal' (Learning Goal), write 1–2 concise sentences stating the observable competence learners will demonstrate.",
    "For 'hook', write a vivid 2–3 sentence Zambian real-life HOOK / PHENOMENON / PROBLEM-POSING SCENARIO or dilemma that sparks curiosity BEFORE any explanation (e.g. pond ripples vs. guitar string in Physics; match burning vs. iron rusting in Chemistry; a small shop in Lavushimanda juggling cash vs. bank payments in Accounts; school changing rules overnight in Civic Ed.).",
    "For 'generalCompetences', list 2–4 relevant CBC general competences (e.g. Critical thinking, Communication, Collaboration, Problem solving, Analytical thinking, Creativity and innovation).",
    "For 'rationale', give 1 short sentence each for: content (what learners explore), value (real-life Zambian relevance), method (learner-centred facilitation approach), position (sequence in the sub-topic).",
    "For 'priorKnowledge', state briefly what everyday experiences or prior concepts learners bring.",
    "For 'learningEnvironment', select ONLY the category or categories actually used in this lesson (one, two, or all three — do NOT force 'technological' onto every lesson). Use 'natural' when learners explore outdoors or handle natural specimens; use 'artificial' for indoor classroom/lab setups, desks, chalkboard, or improvised models; use 'technological' ONLY when internet, video/YouTube clips, audio, simulations, or digital devices are actually used (e.g., playing a YouTube hook video inside the classroom uses BOTH 'artificial' and 'technological'). If 'hook' is a plain text scenario (no YouTube link or 'YouTube search:'), do NOT say 'show the hook video clip' in Stage 1 and leave 'technological' as '' unless another digital device is explicitly required by the activity. Leave unused categories as an empty string '' (do NOT write 'Not used in this lesson'). Only populate the 1, 2, or 3 categories actually used in this lesson.",
    "For 'materials', list 2–6 realistic, locally available materials, tagging them as Natural vs. Artificial/Improvised where appropriate (e.g., 'Natural: water, stones/leaves; Artificial: shallow tray, cardboard, chalk, stopwatch').",
    "For 'methodology', give a concise CBC learner-centred phrase (e.g., 'Inquiry-based learning, problem-posing scenario, collaborative group task, role-play, guided discovery'). Do NOT default to 'Question and answer'.",
    "STAGE 1 — Introduction: Open directly with the 'hook' (NO front-loading definitions, NO lecturing, NO 'Today we will learn... state the goal and ask Why is X important?'). Invite learners to observe, predict, brainstorm, or discuss the scenario in pairs/groups.",
    "STAGE 2 — Lesson Development: LEARNER-FIRST EXPLORATION. Put learners in mixed-ability groups of 4–5 to investigate, manipulate objects, build/sketch, sort/classify, role-play, debate, or solve a task BEFORE formal notes. Teacher acts strictly as facilitator (organises groups, circulates, probes reasoning with open-ended 'why / how would you...' questions, clears misconceptions, consolidates key points at the end).",
    "STAGE 3 — Exercise / Assessment: A real-life scenario or performance task testing the competence in action (NOT rote recall). It MUST describe the EXACT same scenario/task written in the 'exercise' field — never put one task in Stage 3 and a different task in 'exercise'.",
    "STAGE 4 — Homework: A short practical, observation, design, or real-life application task linking home/community to the competence.",
    "STAGE 5 — Conclusion: Learners briefly demonstrate, share one takeaway, or self/peer-check against the Expected Standard (not just teacher lecturing a recap).",
    "ASSESSMENT CRITERIA (CDC Triad): In every stage's 'criteria' column, explicitly label at least one of 'Observation:' (watching skills/values), 'Conversation:' (probing reasoning/justification, even when wrong), and/or 'Product:' (poster, model, diagram, calculation, checklist, written task, diary). Avoid bare 'Oral questions'.",
    "For 'teachingNotes', write 3–5 concise, scientifically accurate CHALKBOARD NOTES (key facts, rules, or definitions learners copy into their notebooks).",
    "For 'teacherTips', write 2–3 concise TEACHER-ONLY Content Tips (facilitation cues, common learner misconceptions to watch for, improvisation tips — explicitly NOT for learners to copy).",
    "STRICT SUBJECT LOCK & SAFETY ACCURACY: Keep EVERY hook, example, activity, exercise, and homework strictly inside the selected SUBJECT and TOPIC. For example, in a Physics lesson, use physical apparatus and hazards (electricity, heating water, glassware, springs, weights, sharp edges, eye protection) — NEVER drift into Chemistry exercises like 'mixing acid and water'. Verify practical safety facts: fire extinguishers are for fires, NEVER for chemical spills; before lighting a Bunsen burner, check the gas tap is CLOSED and the air hole is closed (never say 'check the water tap is on').",
    "Include one complete short 2–3 sentence scenario inside 'exercise' itself so nothing is missing. Provide concise 'exerciseAnswer' (expected answer / marking points) and 'homeworkAnswer'.",
    "Do NOT write complicated extra worksheets, SVG diagrams, recording tables, or long prose. Do NOT write invented experimental observations or unfinished placeholders. Leave post-lesson evaluation blank (the app adds it)."
  ].join("\n");
}

const reviewPrompt = [
  "Independently check this Zambian CBC or OBC lesson plan against the supplied official syllabus entry, subject, and duration.",
  "Reject ONLY material errors:",
  "1. Scientifically/factually incorrect content or unsafe practical instructions (e.g. saying to check a water tap before lighting a Bunsen burner, or using a fire extinguisher on chemical spills).",
  "2. Cross-subject drift (e.g. a Physics lesson mentioning 'chemistry practical' or mixing acid and water).",
  "3. For CBC ONLY: failing to use a genuine Hook/scenario in Introduction (i.e. using pure recall Q&A or lecturing definitions upfront), Stage 1 telling the teacher to show/play a video clip when 'hook' is plain text with no video link, Stage 3 describing a different task than 'exercise', missing Observation/Conversation/Product tags in criteria, using 'objectives'/'student'/'students'/'pupil'/'pupils', or putting teacher-coaching notes inside teachingNotes.",
  "4. Wrong competence alignment, missing essential exercise/homework answer, or invented experimental results.",
  "Do NOT reject OBC lessons for using traditional recall Q&A. Do NOT reject a lesson for being simple or concise.",
  "Return JSON: {pass: boolean, issues: string[]}. If pass is true, issues must be empty."
].join("\n");

const clean = (v, n) => typeof v === "string" ? v.trim().slice(0, n) : "";
const isText = (v, n = 4) => typeof v === "string" && v.trim().length >= n;
const plain = v => !!v && typeof v === "object" && !Array.isArray(v);
const list = (v, min, max, check) => Array.isArray(v) && v.length >= min && v.length <= max && v.every(check);

const stageKey = v => {
  if (typeof v !== "string") return null;
  const s = v.trim().toLowerCase().replace(/\s+/g, " ");
  if (s === "introduction" || s.startsWith("intro")) return "Introduction";
  if (s === "lesson development" || s === "development" || s.includes("development")) return "Lesson Development";
  if (s.includes("exercise") || s.includes("assessment") || s.includes("application")) return "Exercise / Assessment";
  if (s.includes("homework")) return "Homework";
  if (s.includes("conclusion") || s.includes("closure")) return "Conclusion";
  return null;
};

export function normalizeLesson(plan, duration) {
  if (!plain(plan)) return plan;
  const out = { ...plan };
  const alloc = stageAllocation(duration);
  if (Array.isArray(out.stages)) {
    const mapped = new Map();
    for (const s of out.stages) {
      if (!plain(s)) continue;
      const name = stageKey(s.name);
      if (!name || mapped.has(name)) continue;
      mapped.set(name, {
        name,
        minutes: alloc[STAGES.indexOf(name)],
        teacher: clean(s.teacher ?? s.teacherActivities ?? s.teachersRole, 2000),
        learners: clean(s.learners ?? s.learnerActivities ?? s.learnersRole, 2000),
        criteria: clean(s.criteria ?? s.assessmentCriteria, 1200)
      });
    }
    if (mapped.size === STAGES.length) {
      out.stages = STAGES.map(n => mapped.get(n));
    }
  }
  if (Array.isArray(out.materials)) {
    out.materials = out.materials.map(m => typeof m === "string" ? m.trim() : plain(m) && m.item ? String(m.item + (m.quantity ? " (" + m.quantity + ")" : "")).trim() : "").filter(Boolean).slice(0, 12);
  }
  if (typeof out.rationale === "string") {
    out.rationale = { content: out.rationale, value: "Relevant to everyday life in Zambia.", method: out.methodology || "Learner-centred.", position: "Part of the current syllabus sequence." };
  }
  if (typeof out.learningEnvironment === "string") {
    out.learningEnvironment = { natural: "Not used in this lesson", artificial: out.learningEnvironment, technological: "Not used in this lesson" };
  }
  if (typeof out.hook !== "string" || !out.hook.trim()) {
    out.hook = "Not applicable (OBC)";
  }
  if (!Array.isArray(out.teacherTips)) {
    out.teacherTips = [];
  } else {
    out.teacherTips = out.teacherTips.map(x => clean(String(x || ""), 500)).filter(Boolean).slice(0, 6);
  }
  return out;
}

export function validatePlan(p, duration) {
  const errors = [];
  if (!plain(p)) return ["Missing plan"];
  for (const k of ["goal", "methodology", "priorKnowledge", "exercise", "exerciseAnswer", "homework", "homeworkAnswer"]) {
    if (!isText(p[k], 5)) errors.push("Missing " + k);
  }
  if (!isText(p.hook, 5)) errors.push("Missing hook");
  if (!list(p.teacherTips, 1, 6, x => isText(x, 6))) errors.push("Missing teacherTips");
  if (!list(p.generalCompetences, 1, 8, x => isText(x, 3))) errors.push("Missing general competences");
  if (!plain(p.rationale) || !["content", "value", "method", "position"].every(k => isText(p.rationale[k], 5))) {
    errors.push("Incomplete rationale (content, value, method, position required)");
  }
  if (!plain(p.learningEnvironment) || !["natural", "artificial", "technological"].some(k => isText(p.learningEnvironment[k], 3))) {
    errors.push("Incomplete learning environment");
  }
  if (!list(p.materials, 1, 12, x => isText(x, 2))) errors.push("Missing teaching and learning materials");
  if (!list(p.teachingNotes, 2, 10, x => isText(x, 8))) errors.push("Missing key teaching notes (at least 2)");
  if (!Array.isArray(p.stages) || p.stages.length !== 5) {
    errors.push("Expected 5 official stages: " + STAGES.join(", "));
  } else {
    const alloc = stageAllocation(duration);
    STAGES.forEach((name, i) => {
      const s = p.stages[i];
      if (!s || s.name !== name) errors.push("Stage " + (i + 1) + " must be " + name);
      else {
        if (s.minutes !== alloc[i]) errors.push(name + " must be " + alloc[i] + " min");
        if (!isText(s.teacher, 8)) errors.push(name + " missing teacher's role");
        if (!isText(s.learners, 8)) errors.push(name + " missing learners' role");
        if (!isText(s.criteria, 5)) errors.push(name + " missing assessment criteria");
      }
    });
  }
  const all = JSON.stringify(p);
  if (/\[(?:insert|select|choose|specify|add|write|complete|teacher to)\b/i.test(all)) errors.push("Contains unfilled placeholders");
  if (/\b(?:the experiment showed|the results showed|learners observed that|observations confirmed)\b/i.test(all)) errors.push("Possible invented experimental observation");
  // Catch unrequested video claim in Stage 1 when hook has no video link/search
  const hookHasVideo = /youtube|youtu\.be|http:\/\/|https:\/\//i.test(String(p.hook || ""));
  const introTeacher = String(p.stages?.[0]?.teacher || "");
  if (!hookHasVideo && /\b(?:show|play)\s+(?:the\s+)?(?:hook\s+)?video\b/i.test(introTeacher)) {
    errors.push("Stage 1 says to show/play a video clip, but the hook is a plain text scenario (read or present the scenario directly without inventing a video).");
  }
  return errors;
}

const planShape = {
  goal: "Clear observable lesson goal (or L.S.B.A.T. for OBC)",
  hook: "2-3 sentence Zambian real-life Hook / scenario (CBC only; 'Not applicable (OBC)' for OBC)",
  methodology: "Inquiry-based learning, problem-posing scenario, collaborative group task",
  generalCompetences: ["Critical thinking", "Communication", "Collaboration"],
  rationale: {
    content: "What learners will explore",
    value: "Why it matters in Zambia / daily life",
    method: "How learners will discover it",
    position: "Where it fits in the topic sequence"
  },
  priorKnowledge: "Everyday experience or prior knowledge learners bring",
  learningEnvironment: {
    natural: "Not used in this lesson (or natural materials/outdoor setting)",
    artificial: "Classroom or lab with chalkboard and desks",
    technological: "Not used in this lesson"
  },
  materials: ["Natural: ...", "Artificial: Chalkboard, exercise books, locally available material"],
  stages: STAGES.map((name, i) => ({
    name,
    minutes: stageAllocation(80)[i],
    teacher: "Facilitator actions and open-ended probing questions",
    learners: "Active group/hands-on learner tasks",
    criteria: "Observation: ... / Conversation: ... / Product: ..."
  })),
  teachingNotes: ["Learner-facing key fact 1", "Learner-facing key fact 2", "Learner-facing key fact 3"],
  teacherTips: ["Teacher-only facilitation cue / misconception check 1", "Teacher-only tip 2"],
  exercise: "Complete 2-3 sentence subject-locked scenario/performance task",
  exerciseAnswer: "Expected answers / marking guide",
  homework: "Short practical/observation homework task",
  homeworkAnswer: "Expected answer / checking criteria"
};

// Fixed provider endpoints. Gemini 3.5/3.8 already mapped; OpenAI added cleanly (disabled until env key + flag are set).
const PROVIDER_DEFS = [
  { id: "groq", label: "Groq", key: "GROQ_API_KEY", url: "https://api.groq.com/openai/v1/chat/completions", models: [MODEL, BACKUP] },
  { id: "openai", label: "OpenAI", flag: "OPENAI_FREE_ONLY", key: "OPENAI_API_KEY", url: "https://api.openai.com/v1/chat/completions", setting: "OPENAI_MODEL", models: ["gpt-4o-mini"] },
  { id: "cloudflare", label: "Cloudflare Workers AI", flag: "CF_AI_FREE_ONLY", binding: "AI", models: ["@cf/openai/gpt-oss-20b", "@cf/meta/llama-3.3-70b-instruct-fp8-fast"] },
  { id: "gemini", label: "Google Gemini", flag: "GEMINI_FREE_ONLY", key: "GEMINI_API_KEY", setting: "GEMINI_MODEL", models: [] },
  { id: "openrouter", label: "OpenRouter", flag: "OPENROUTER_FREE_ONLY", key: "OPENROUTER_API_KEY", url: "https://openrouter.ai/api/v1/chat/completions", setting: "OPENROUTER_MODEL", models: ["openrouter/free", "google/gemma-4-31b-it:free", "nvidia/nemotron-3.5-lightning:free", "z-ai/glm-5.3:free"] },
  { id: "zai", label: "Z.ai", flag: "ZAI_FREE_ONLY", key: "ZAI_API_KEY", url: "https://api.z.ai/api/paas/v4/chat/completions", models: ["glm-4.7-flash", "glm-4.5-flash"] },
  { id: "vercel", label: "Vercel AI Gateway", flag: "VERCEL_AI_FREE_ONLY", key: "VERCEL_AI_GATEWAY_API_KEY", url: "https://ai-gateway.vercel.sh/v1/chat/completions", setting: "VERCEL_AI_MODEL", models: [] },
  { id: "ollama", label: "Ollama Cloud", flag: "OLLAMA_FREE_ONLY", key: "OLLAMA_API_KEY", url: "https://ollama.com/v1/chat/completions", setting: "OLLAMA_MODEL", models: [] },
  { id: "cerebras", label: "Cerebras", flag: "CEREBRAS_FREE_ONLY", key: "CEREBRAS_API_KEY", url: "https://api.cerebras.ai/v1/chat/completions", setting: "CEREBRAS_MODEL", models: [] },
  { id: "siliconflow", label: "SiliconFlow", flag: "SILICONFLOW_FREE_ONLY", key: "SILICONFLOW_API_KEY", url: "https://api.siliconflow.com/v1/chat/completions", setting: "SILICONFLOW_MODEL", models: [] },
  { id: "sambanova", label: "SambaNova", flag: "SAMBANOVA_FREE_ONLY", key: "SAMBANOVA_API_KEY", url: "https://api.sambanova.ai/v1/chat/completions", setting: "SAMBANOVA_MODEL", models: [] }
];

export function providerCandidates(env) {
  return PROVIDER_DEFS.flatMap(p => {
    if (p.flag && env[p.flag] !== "true") return [];
    if (p.binding ? typeof env[p.binding]?.run !== "function" : typeof env[p.key] !== "string" || !env[p.key]) return [];
    const configured = p.setting && env[p.setting];
    const models = configured
      ? (p.id === "gemini" && configured === "gemini-2.5-flash" ? ["gemini-3.5-flash-lite", "gemini-3.8-flash"] : [configured])
      : p.models;
    return models
      .filter(m => typeof m === "string" && /^[a-z0-9@._:/-]{1,160}$/i.test(m) && (p.id !== "openrouter" || m === "openrouter/free" || m.endsWith(":free")))
      .map(model => ({ provider: p.id, model, id: p.id === "groq" ? model : p.id + ":" + model }));
  });
}

export function providerStatus(env) {
  const enabled = providerCandidates(env);
  return PROVIDER_DEFS.map(p => ({
    id: p.id,
    name: p.label,
    configured: enabled.some(c => c.provider === p.id),
    models: enabled.filter(c => c.provider === p.id).map(c => c.model),
    status: enabled.some(c => c.provider === p.id) ? "configured" : "disabled — credentials/flag required"
  }));
}

function providerError(status, headers, code) {
  const e = new Error("provider");
  e.status = status;
  e.providerCode = code;
  e.retry = headers?.get("retry-after");
  e.tokenReset = headers?.get("x-ratelimit-reset-tokens");
  e.requestReset = headers?.get("x-ratelimit-reset-requests");
  e.requestsRemaining = headers?.get("x-ratelimit-remaining-requests");
  return e;
}

function unwrap(d, kind) {
  if (!plain(d)) return d;
  if (kind === "plan" && typeof d.goal === "string") return d;
  if (kind === "review" && typeof d.pass === "boolean") return d;
  for (const v of Object.values(d)) {
    if (plain(v) && (kind === "plan" ? typeof v.goal === "string" : typeof v.pass === "boolean")) return v;
  }
  return d;
}

function parseProviderJson(value, format) {
  const kind = format === schema ? "plan" : "review";
  if (plain(value)) return unwrap(value, kind);
  try {
    const cleaned = String(value ?? "").trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");
    const d = JSON.parse(cleaned);
    if (!plain(d)) throw Error("not an object");
    return unwrap(d, kind);
  } catch {
    throw providerError(502, null, "invalid_json");
  }
}

function formatPrompt(system, format) {
  if (format === hooksSchema) return system + "\nReturn JSON only: {hooks:[{style:string,title:string,text:string}]}. Provide EXACTLY 3 distinct hooks.";
  if (format === hookCheckSchema) return system + "\nReturn JSON only: {verdict:string,feedback:string,improvedHook:string}.";
  if (format === chatAssistantSchema) return system + "\nReturn JSON only: {reply:string}.";
  if (format === chatLessonSchema) return system + "\nReturn JSON only: {reply:string,updated:boolean,plan:object}. If you only answered a question without changing the plan, set updated:false and return the existing plan unchanged. If you edited the plan, set updated:true and output the COMPLETE plan with all exact keys and exact 5 stage names and minutes: " + JSON.stringify(planShape);
  if (format === chatSchemeSchema) return system + "\nReturn JSON only: {reply:string,updated:boolean,rows:[{id,resources,assessment,environment,teacherNotes}]}. Include every supplied row ID exactly once. If you only answered a question, set updated:false and return existing rows unchanged.";
  if (format === schemeSchema) return system + "\nReturn JSON only: {rows:[{id,resources,assessment,environment,teacherNotes}]}. Include every supplied row ID exactly once.";
  if (format === skimSchema) return system + "\nReturn JSON only: {summary:string,points:[string],limitations:[string]}. Use only facts from the supplied source extract.";
  if (format === schema) return system + "\nOutput exactly ONE JSON object matching these exact keys and types (replace values with real lesson content, using the exact 5 stage names and minutes from input): " + JSON.stringify(planShape);
  return system + "\nReturn only JSON: {pass: boolean, issues: string[]}.";
}

export async function callProvider(env, system, input, format, max, candidate) {
  const p = PROVIDER_DEFS.find(x => x.id === candidate.provider);
  if (!p || !providerCandidates(env).some(c => c.id === candidate.id)) throw providerError(403, null, "provider_disabled");
  const model = candidate.model;
  const sys = formatPrompt(system, format);
  const messages = [{ role: "system", content: sys }, { role: "user", content: JSON.stringify(input) }];
  const ac = new AbortController(), timer = setTimeout(() => ac.abort(), 45000);
  try {
    if (p.binding) {
      let result;
      try {
        result = await env[p.binding].run(model, { messages, max_tokens: max, temperature: 0.2, response_format: { type: "json_object" } });
      } catch (cfErr) {
        if (/quota|limit|429|neurons/i.test(String(cfErr?.message || ""))) throw cfErr;
        result = await env[p.binding].run(model, { messages, max_tokens: max, temperature: 0.2 });
      }
      const v = result?.choices?.[0]?.message?.content ?? result?.response ?? result?.result?.response;
      if (result?.choices?.[0]?.finish_reason === "length") throw providerError(502, null, "output_limit");
      return parseProviderJson(v, format);
    }
    let url = p.url;
    let headers = { "Authorization": "Bearer " + env[p.key], "Content-Type": "application/json" };
    let body = { model, messages, temperature: 0.2, max_tokens: max, stream: false, response_format: { type: "json_object" } };
    if (p.id === "groq") {
      delete body.max_tokens;
      body.max_completion_tokens = max;
      body.reasoning_effort = "low";
      body.reasoning_format = "hidden";
      if ([MODEL, BACKUP].includes(model) && [schema, reviewSchema].includes(format)) {
        body.response_format = { type: "json_schema", json_schema: { name: format === schema ? "cbc_lesson_simple" : "lesson_review", strict: true, schema: format } };
      }
    }
    if (p.id === "openrouter") body.provider = { max_price: { prompt: 0, completion: 0 } };
    if (p.id === "gemini") {
      url = "https://generativelanguage.googleapis.com/v1beta/models/" + encodeURIComponent(model) + ":generateContent";
      headers = { "x-goog-api-key": env[p.key], "Content-Type": "application/json" };
      body = {
        systemInstruction: { parts: [{ text: sys }] },
        contents: [{ role: "user", parts: [{ text: JSON.stringify(input) }] }],
        generationConfig: { temperature: 0.2, maxOutputTokens: max, responseMimeType: "application/json" }
      };
    }
    const response = await fetch(url, { method: "POST", headers, body: JSON.stringify(body), signal: ac.signal });
    if (!response.ok) {
      let code = "unknown";
      try { const d = await response.json(); const c = d?.error?.code; code = typeof c === "string" && /^[a-z0-9_-]{1,64}$/i.test(c) ? c : "unknown"; } catch {}
      throw providerError(response.status, response.headers, code);
    }
    const d = await response.json();
    if (p.id === "gemini") {
      const c = d.candidates?.[0];
      if (c?.finishReason !== "STOP") throw providerError(502, null, c?.finishReason === "MAX_TOKENS" ? "output_limit" : "incomplete_response");
      return parseProviderJson(c.content?.parts?.filter(x => !x.thought).map(x => x.text || "").join(""), format);
    }
    const choice = d.choices?.[0];
    if (choice?.finish_reason !== "stop" || !choice?.message?.content) throw providerError(502, null, choice?.finish_reason === "length" ? "output_limit" : "incomplete_response");
    return parseProviderJson(choice.message.content, format);
  } catch (e) {
    if (p.binding && !e.status && /quota|limit|429|neurons/i.test(String(e.message || ""))) throw providerError(429, null, "rate_limit_exceeded");
    throw e;
  } finally {
    clearTimeout(timer);
  }
}

export function resetSeconds(raw, now = Date.now()) {
  if (raw == null || String(raw).trim() === "") return null;
  const t = String(raw).trim();
  if (/^\d+(?:\.\d+)?$/.test(t)) return Number(t);
  if (/^(?:\d+(?:\.\d+)?(?:ms|s|m|h|d)\s*)+$/.test(t)) {
    let sec = 0;
    for (const m of t.matchAll(/(\d+(?:\.\d+)?)(ms|s|m|h|d)/g)) sec += Number(m[1]) * ({ ms: .001, s: 1, m: 60, h: 3600, d: 86400 }[m[2]]);
    return sec;
  }
  const d = Date.parse(t);
  return Number.isFinite(d) ? Math.max(0, (d - now) / 1000) : null;
}

export function providerDelay(e, now = Date.now()) {
  const explicit = resetSeconds(e.retry, now);
  if (explicit !== null) return Math.max(2, Math.ceil(explicit) + 2);
  if (e.requestsRemaining === "0") {
    const day = resetSeconds(e.requestReset, now);
    if (day !== null) return Math.max(2, Math.ceil(day) + 2);
  }
  const tokens = resetSeconds(e.tokenReset, now);
  return tokens !== null ? Math.max(5, Math.ceil(tokens) + 2) : 62;
}

export function createRateAwareCaller(call, { now = () => Date.now(), sleep = ms => new Promise(r => setTimeout(r, ms)), maxWaitMs = 15000, maxSleeps = 1, candidates = [] } = {}) {
  const cooldown = new Map(), modelsUsed = new Set();
  let waited = 0, sleeps = 0, lastModel = MODEL;
  async function run(system, input, format, max, accept) {
    const badFormat = new Set();
    let lastError;
    const order = [...candidates].sort((a, b) => {
      const rank = c => format === reviewSchema || format === skimSchema
        ? (c.provider === "groq" && c.id === BACKUP ? 0 : c.provider === "gemini" ? 1 : c.provider === "groq" ? 2 : 3)
        : (c.id === MODEL ? 0 : c.provider === "openai" ? 1 : c.provider === "gemini" ? 2 : c.provider === "groq" ? 3 : 4);
      return rank(a) - rank(b);
    }).map(c => c.id);
    for (let round = 0; round < 3; round++) {
      for (const model of order) {
        if (badFormat.has(model) || (cooldown.get(model) || 0) > now()) continue;
        try {
          const result = await call(system, input, format, max, model);
          if (accept && !accept(result)) throw providerError(502, null, "invalid_content");
          lastModel = model;
          modelsUsed.add(model);
          cooldown.delete(model);
          return result;
        } catch (e) {
          lastError = e;
          if (e.status === 429) { cooldown.set(model, now() + providerDelay(e, now()) * 1000); continue; }
          if (["json_validate_failed", "invalid_json", "output_limit", "incomplete_response", "provider_disabled"].includes(e.providerCode) || [400, 401, 402, 403, 404, 408, 422, 500, 502, 503, 504].includes(e.status) || e.name === "AbortError" || e instanceof TypeError) {
            badFormat.add(model);
            continue;
          }
          throw e;
        }
      }
      const alive = order.filter(m => !badFormat.has(m));
      if (!alive.length) throw lastError || new Error("No provider succeeded");
      const earliest = Math.min(...alive.map(m => cooldown.get(m) || now()));
      const delay = Math.max(0, earliest - now());
      if (!delay || waited + delay > maxWaitMs || sleeps >= maxSleeps) {
        const e = new Error("Provider cooldown");
        e.status = 429;
        e.retry = String(Math.max(2, Math.ceil(delay / 1000) || 62));
        throw e;
      }
      waited += delay;
      sleeps++;
      await sleep(delay);
    }
    const e = new Error("Retry budget exhausted");
    e.status = 429;
    e.retry = "62";
    throw e;
  }
  return { run, modelsUsed, get lastModel() { return lastModel; }, get waitedMs() { return waited; } };
}

export function validateSchemeRows(result, records) {
  if (!plain(result) || !Array.isArray(result.rows) || result.rows.length !== records.length) return false;
  const expected = new Set(records.map(r => r.id)), seen = new Set();
  return result.rows.every(r => {
    if (!plain(r) || !expected.has(r.id) || seen.has(r.id)) return false;
    seen.add(r.id);
    return ["resources", "assessment", "environment", "teacherNotes"].every(k => isText(r[k], 5) && r[k].length <= 1200);
  });
}

export function validateSkim(result) {
  return plain(result) && isText(result.summary, 10) && result.summary.length <= 2200 && list(result.points, 1, 12, x => isText(x, 5) && x.length <= 800) && list(result.limitations, 0, 8, x => isText(x, 3) && x.length <= 800);
}

export function validateHooks(result) {
  return plain(result) && list(result.hooks, 3, 3, h => plain(h) && isText(h.style, 3) && isText(h.title, 3) && isText(h.text, 20) && h.text.length <= 600);
}

async function hookCheckTask(b, env, request, reply) {
  const form = Number(b?.form), activityIndex = Number(b?.activityIndex || 0);
  const id = clean(b?.id, 100), docId = clean(b?.docId, 40), draftHook = clean(b?.hook, 600);
  if (![1, 2, 3, 4, 5, 6, 10, 11, 12].includes(form) || !Number.isInteger(activityIndex) || activityIndex < 0 || !id || !docId) {
    return reply({ error: "Select a valid subject, form, competence and activity first." }, 400);
  }
  if (!isText(draftHook, 6)) return reply({ error: "Type a hook idea or question first so I can review it." }, 400);
  let doc, row;
  try {
    const a = await env.ASSETS.fetch(new URL(String(docId || "").startsWith("obc-") ? "/obc-bank-2013.json" : "/curriculum-bank-v2.json", request.url));
    if (!a.ok) throw Error("bank");
    doc = (await a.json()).documents.find(d => d.id === docId);
    row = doc?.rows.find(r => r.id === id && r.form === form);
  } catch {
    return reply({ error: "Curriculum source unavailable." }, 503);
  }
  if (!row || !row.activities?.[activityIndex]) return reply({ error: "This syllabus entry needs source verification." }, 422);
  const source = { subject: doc.subject, form, topic: row.topic, subtopic: row.subtopic, code: row.code, competence: row.competence, standard: row.standard, activity: row.activities[activityIndex].text };
  const candidates = providerCandidates(env);
  const caller = createRateAwareCaller((system, input, format, max, cid) => callProvider(env, system, input, format, max, candidates.find(c => c.id === cid)), { candidates });
  const prompt = [
    "You are a warm, practical Zambian CDC teacher mentor reviewing a teacher's CBC Opening Hook idea.",
    "Check whether it fits the selected subject, topic, competence, and age group, sparks curiosity WITHOUT lecturing definitions upfront, and uses 'learners' (not 'students' or 'pupils').",
    "In 'verdict', write a short label like 'Strong Hook', 'Good — Needs Polish', or 'Too Recall-Focused'.",
    "In 'feedback', write 2–3 direct, helpful sentences explaining what works and what to improve (never patronising).",
    "In 'improvedHook', write one ready-to-use 2–3 sentence Zambian CBC hook ending with an open-ended thinking question. Do NOT invent fake YouTube URLs. If the teacher asked for a video hook, include YouTube search: \"<short search query>\".",
    "STRICT SUBJECT LOCK: Keep 'feedback' and 'improvedHook' strictly inside the selected 'source.subject' and 'source.topic'. For example, in Physics NEVER mention 'chemistry experiment', mixing acids, or test tubes with chemicals — use physical apparatus, electricity, heat, water, motion, light, or mechanics."
  ].join("\n");
  try {
    const result = await caller.run(prompt, { source, teacherHook: draftHook }, hookCheckSchema, 700);
    if (!plain(result) || !isText(result.verdict, 3) || !isText(result.feedback, 10) || !isText(result.improvedHook, 15)) {
      return reply({ error: "Could not review the hook right now. Please try again." }, 422);
    }
    return reply({ task: "hook-check", verdict: clean(result.verdict, 60), feedback: clean(result.feedback, 700), improvedHook: clean(result.improvedHook, 600), model: caller.lastModel });
  } catch (e) {
    if (e.status === 429) return reply({ error: "AI providers are temporarily rate limited. Try again in a moment.", retryAfter: Math.max(2, Math.ceil(Number(e.retry) || 62)) }, 429);
    return reply({ error: "Could not check the hook right now. Please try again.", diagnostic: e.providerCode || "provider_failed" }, 502);
  }
}

async function chatTask(b, env, reply) {
  const kind = b?.kind === "scheme" ? "scheme" : (b?.kind === "assistant" ? "assistant" : "lesson");
  const curriculum = b?.curriculum === "obc" ? "obc" : "cbc";
  const message = clean(b?.message, 900);
  if (!isText(message, 2)) return reply({ error: "Type a message or edit request first." }, 400);
  const history = Array.isArray(b?.history)
    ? b.history.filter(m => plain(m) && (m.role === "user" || m.role === "assistant") && isText(m.text, 1)).slice(-10).map(m => ({ role: m.role, text: clean(m.text, 600) }))
    : [];
  const candidates = providerCandidates(env);
  const caller = createRateAwareCaller((system, input, format, max, cid) => callProvider(env, system, input, format, max, candidates.find(c => c.id === cid)), { candidates });

  try {
    if (kind === "assistant") {
      const ctx = plain(b?.source) ? b.source : {};
      const sys = [
        "You are a sharp, warm, experienced Zambian Ministry of Education / CDC colleague chatting directly with a teacher inside ZamBright Academy.",
        curriculum === "obc"
          ? "The teacher is working in the 2013 Outcome-Based Curriculum (OBC/OBE, Grades 10–12). Use OBC terminology ('Specific Outcomes', 'Pre-requisite knowledge', 'Teaching/Learning Aids')."
          : "The teacher is working in the 2023 Competence-Based Curriculum (CBC, Forms 1–6). Use CBC terminology ('learners', 'Specific Competence', 'Expected Standard', 'opening hook / problem-posing scenario'). Never use 'objectives', 'students', or 'pupils'.",
        "INTELLIGENT DIALOGUE: Read the full conversation in 'history' and the selected syllabus context in 'source' carefully. Answer the teacher's exact question directly, build on previous turns when it's a follow-up, and solve the real classroom problem behind what they asked.",
        "STRICT SUBJECT LOCK: Stay 100% inside 'source.subject' and 'source.topic'. For Physics, use ONLY physical examples and hazards (electricity/loose wires, plugs, hot water, broken glass, sharp metal edges, heavy falling objects, springs, motion, light, heat, sound) — NEVER mention 'spilled chemicals', 'fume hood', 'acids', 'burettes', or chemistry lab items. For Chemistry, use chemistry examples. For Biology, use biology examples.",
        "RESPECT CLASSROOM CONSTRAINTS & ZAMBIAN REALITY: When a teacher asks for 'zero lab equipment', 'no internet', 'no printing', 'large class', or 'outdoor', strictly obey it — do NOT sneak in fume hoods, projectors, lab kits, or printed handouts. Use real low-resource items every Zambian school actually has: chalkboard, learners' desks and notebooks, bottle caps, stones, string, plastic bottles with water, shadow/sunlight, body movement, or quick oral role-play.",
        "FORMAT: Keep replies natural, concrete, and ready to run in the next 5 minutes — 3 to 6 crisp sentences or short plain bullets. No filler openings, no robotic praise, no invented syllabus codes, no fake YouTube URLs.",
        "Return JSON with a single non-empty string field: { \"reply\": \"your helpful answer\" }."
      ].join("\n");
      const result = await caller.run(sys, { curriculum, source: ctx, history, teacherMessage: message }, chatAssistantSchema, 1800);
      if (!plain(result) || !isText(result.reply, 4)) return reply({ error: "AI reply was incomplete. Please try again." }, 422);
      return reply({
        task: "chat",
        kind: "assistant",
        reply: clean(result.reply, 1500),
        updated: false,
        model: caller.lastModel
      });
    }

    if (kind === "scheme") {
      const rows = Array.isArray(b?.rows) ? b.rows : [];
      if (!rows.length || rows.length > 16 || !rows.every(r => plain(r) && isText(r.id, 1) && plain(r.suggestions))) {
        return reply({ error: "No active Scheme of Work found to refine." }, 400);
      }
      const compactRows = rows.map(r => ({
        id: r.id, week: r.week, topic: r.topic, subtopic: r.subtopic, competence: r.competence,
        resources: clean(r.suggestions.resources, 600),
        assessment: clean(r.suggestions.assessment, 600),
        environment: clean(r.suggestions.environment, 400),
        teacherNotes: clean(r.suggestions.teacherNotes, 600)
      }));
      const sys = [
        "You are a helpful Zambian curriculum teacher assistant having a direct conversation about an active Scheme of Work.",
        "If the teacher asks a question (e.g. 'is week 2 too packed?'), answer briefly in 'reply', set updated:false, and return all existing rows unchanged.",
        "If the teacher asks to edit/improve resources, assessment, environment, or teacherNotes, apply ONLY what they asked, explain clearly in 'reply', set updated:true, and return EVERY supplied row ID exactly once.",
        "Never invent syllabus codes, outcomes, or fake URLs. Use 'learners' (not 'students' or 'pupils')."
      ].join("\n");
      const result = await caller.run(sys, { curriculum, source: b.source || {}, rows: compactRows, history, teacherMessage: message }, chatSchemeSchema, Math.min(3600, 900 + rows.length * 200));
      if (!plain(result) || !isText(result.reply, 4)) return reply({ error: "AI reply was incomplete. Please try again." }, 422);
      const validRows = validateSchemeRows({ rows: result.rows }, compactRows);
      return reply({
        task: "chat",
        kind: "scheme",
        reply: clean(result.reply, 1200),
        updated: Boolean(result.updated && validRows),
        rows: result.updated && validRows ? result.rows : null,
        model: caller.lastModel
      });
    }

    const duration = Number(b?.duration) || 80;
    if (![40, 60, 80, 120].includes(duration) || !plain(b?.plan) || !plain(b?.source)) {
      return reply({ error: "No active Lesson Plan found to refine." }, 400);
    }
    const sys = [
      buildSystemPrompt(curriculum),
      "CONVERSATIONAL MODE: The teacher is chatting with you directly about the CURRENT lesson plan JSON provided in 'currentPlan'. Read the full conversation in 'history' so follow-ups make complete sense.",
      "STRICT SUBJECT & CONSTRAINT LOCK: Stay 100% inside 'source.subject' and 'source.topic' (e.g. never mention chemistry spills or fume hoods in Physics). Strictly honour classroom constraints like 'no internet', 'zero lab equipment', 'outdoor', or 'large class' — use real Zambian low-resource materials (chalkboard, desks, bottle caps, stones, string, recycled bottles, sunlight/shadows, role-play).",
      "If the teacher is ONLY asking a question or seeking feedback (e.g. 'how is this hook?', 'is Stage 3 too long?'), answer directly and concisely in 'reply', set updated:false, and return 'currentPlan' unchanged.",
      "If the teacher asks to change, shorten, deepen, swap the hook, adjust learning environment (natural/artificial/technological), or rewrite a stage/exercise/notes, apply ONLY the requested changes cleanly while keeping all other parts strong and accurate, explain briefly what you changed in 'reply', set updated:true, and output the COMPLETE updated lesson plan.",
      "Keep all 5 exact stage names and exact stage minutes summing to duration. For CBC learningEnvironment, leave unused categories as '' (NEVER write 'Not used in this lesson')."
    ].join("\n");
    const result = await caller.run(sys, { curriculum, duration, source: b.source, currentPlan: b.plan, history, teacherMessage: message }, chatLessonSchema, 2900);
    if (!plain(result) || !isText(result.reply, 4)) return reply({ error: "AI reply was incomplete. Please try again." }, 422);
    let updatedPlan = null;
    if (result.updated && plain(result.plan)) {
      const normalized = normalizeLesson(result.plan, duration);
      const errs = validatePlan(normalized, duration);
      if (!errs.length) updatedPlan = normalized;
    }
    return reply({
      task: "chat",
      kind: "lesson",
      reply: clean(result.reply, 1200),
      updated: Boolean(updatedPlan),
      plan: updatedPlan,
      model: caller.lastModel
    });
  } catch (e) {
    if (e.status === 429) return reply({ error: "AI providers are temporarily rate limited. Try again in a moment.", retryAfter: Math.max(2, Math.ceil(Number(e.retry) || 62)) }, 429);
    return reply({ error: "Could not complete your request right now. Please try again.", diagnostic: e.providerCode || "provider_failed" }, 502);
  }
}

async function hooksTask(b, env, request, reply) {
  const form = Number(b?.form), activityIndex = Number(b?.activityIndex || 0);
  const id = clean(b?.id, 100), docId = clean(b?.docId, 40);
  const previousHooks = Array.isArray(b?.previousHooks) ? b.previousHooks.map(x => clean(String(x || ""), 350)).filter(Boolean).slice(0, 12) : [];
  if (![1, 2, 3, 4, 5, 6, 10, 11, 12].includes(form) || !Number.isInteger(activityIndex) || activityIndex < 0 || !id || !docId) {
    return reply({ error: "Select a valid subject, form, competence and activity first." }, 400);
  }
  let doc, row;
  try {
    const a = await env.ASSETS.fetch(new URL(String(docId || "").startsWith("obc-") ? "/obc-bank-2013.json" : "/curriculum-bank-v2.json", request.url));
    if (!a.ok) throw Error("bank");
    doc = (await a.json()).documents.find(d => d.id === docId);
    row = doc?.rows.find(r => r.id === id && r.form === form);
  } catch {
    return reply({ error: "Curriculum source unavailable." }, 503);
  }
  if (!row || !row.activities?.[activityIndex]) {
    return reply({ error: "This syllabus entry needs source verification." }, 422);
  }
  const source = {
    subject: doc.subject,
    form,
    topic: row.topic,
    subtopic: row.subtopic,
    code: row.code,
    competence: row.competence,
    standard: row.standard,
    activity: row.activities[activityIndex].text
  };
  const candidates = providerCandidates(env);
  const caller = createRateAwareCaller((system, input, format, max, cid) => callProvider(env, system, input, format, max, candidates.find(c => c.id === cid)), { candidates });
  const prompt = [
    "You are a Zambian CDC teacher assistant creating 3 DISTINCT, vivid, classroom-ready CBC Opening Hooks (2023 ZECF) for the supplied subject, topic, sub-topic, specific competence, and activity.",
    "Give EXACTLY 3 different angles:",
    "1. style: 'Everyday Zambian Scenario' — relatable local Zambian home/school/market/community situation.",
    "2. style: 'Problem / Dilemma' — a tricky decision, mistake, or urgent challenge learners must think through.",
    "3. style: 'Video / YouTube Hook' — a short 1–3 minute video clip the teacher plays to open the Introduction so learners observe and unlock key ideas. Include the exact phrase: YouTube search: \"<short accurate search query>\" followed by what learners watch for and an open-ended discussion question. Do NOT invent fake YouTube URLs.",
    "Each 'text' must be 2–3 sentences ending with an open-ended thinking question (NOT a recall definition question).",
    "Keep every hook STRICTLY locked to the selected SUBJECT and TOPIC (e.g. in Physics, NEVER mention mixing acids — use physical apparatus/electricity/motion/heat/water/light).",
    "Use 'learners' (never 'students' or 'pupils'). Do NOT give away the answer or lecture definitions.",
    "If 'previousHooks' are provided, make ALL 3 hooks completely fresh and DIFFERENT from every item in 'previousHooks'."
  ].join("\n");
  try {
    const result = await caller.run(prompt, { source, previousHooks }, hooksSchema, 900);
    if (!validateHooks(result)) return reply({ error: "Could not generate 3 valid hooks. Please try again." }, 422);
    return reply({ task: "hooks", hooks: result.hooks, model: caller.lastModel });
  } catch (e) {
    if (e.status === 429) return reply({ error: "AI providers are temporarily rate limited. Try again in a moment.", retryAfter: Math.max(2, Math.ceil(Number(e.retry) || 62)) }, 429);
    return reply({ error: "Could not generate hooks right now. Please try again.", diagnostic: e.providerCode || "provider_failed" }, 502);
  }
}

async function curriculumTask(b, env, request, reply) {
  const task = b.task, form = Number(b.form), docId = clean(b.docId, 40), week = Number(b.week), periods = Number(b.periods);
  const ids = task === "skim" ? [clean(b.id, 100)] : Array.isArray(b.ids) ? b.ids.map(x => clean(x, 100)) : [];
  if (![1, 2, 3, 4, 5, 6, 10, 11, 12].includes(form) || !docId || !ids.length || ids.length > (task === "scheme" ? 16 : 1) || ids.some(x => !x) || new Set(ids).size !== ids.length) {
    return reply({ error: "Select valid curriculum entries (up to 16 competencies per scheme)." }, 400);
  }
  if (task === "scheme" && (!Number.isInteger(week) || week < 1 || week + ids.length - 1 > 52 || !Number.isInteger(periods) || periods < 1 || periods > 20)) {
    return reply({ error: "Choose valid weeks and lessons per week." }, 400);
  }
  let doc, records;
  try {
    const a = await env.ASSETS.fetch(new URL(String(docId || "").startsWith("obc-") ? "/obc-bank-2013.json" : "/curriculum-bank-v2.json", request.url));
    if (!a.ok) throw Error("bank");
    doc = (await a.json()).documents.find(d => d.id === docId);
    if (!doc) return reply({ error: "Curriculum source not found." }, 422);
    const found = doc.rows.filter(r => r.form === form && ids.includes(r.id));
    if (found.length !== ids.length || found.some(r => !r.standard || !r.activities?.length)) return reply({ error: "One or more selected entries need source verification." }, 422);
    records = found.map(r => ({ id: r.id, topic: r.topic, subtopic: r.subtopic, code: r.code, competence: r.competence, standard: r.standard, activities: r.activities.map(x => ({ text: x.text, page: x.page })), page: r.page || r.activities[0].page, source: doc.pdf + "#page=" + (r.page || r.activities[0].page) }));
  } catch {
    return reply({ error: "Curriculum source unavailable." }, 503);
  }
  const candidates = providerCandidates(env);
  const caller = createRateAwareCaller((system, input, format, max, id) => callProvider(env, system, input, format, max, candidates.find(c => c.id === id)), { candidates });
  try {
    if (task === "skim") {
      const source = { subject: doc.subject, form, ...records[0] };
      const result = await caller.run("You are a Zambia CBC curriculum reading assistant. Summarize only the supplied extracted syllabus entry. Preserve competence wording. Do not invent term placement, page numbers or activities.", { source }, skimSchema, 1000);
      if (!validateSkim(result)) return reply({ error: "The AI summary did not meet completeness checks." }, 422);
      return reply({ task, source, result, validation: { sourceGrounded: true, teacherReviewRequired: true, model: caller.lastModel } });
    }
    const term = clean(b.term, 20);
    const teacherPreferences = Array.isArray(b?.teacherPreferences)
      ? b.teacherPreferences
          .filter(m => plain(m) && (m.role === "user" || m.role === "assistant") && isText(m.text, 1))
          .slice(-10)
          .map(m => ({ role: m.role, text: clean(m.text, 600) }))
      : [];
    const schemeSys = "You are a Zambia CBC scheme-of-work assistant. Preserve exact specific competence, expected standard and learning activity text from the supplied extract. For each row provide concise suggested resources (with local alternatives), observable assessment evidence, learning environment, and brief teacher notes. Use only supplied row IDs."
      + (teacherPreferences.length
        ? "\nIMPORTANT — INTEGRATE TEACHER'S APPROVED CHAT IDEAS: Before generating, the teacher discussed preferences in 'teacherPreferences'. Weave ALL approved priorities (e.g. zero lab equipment, locally available improvised resources, outdoor activities, large class strategies, practical assessments, environment, notes) directly into every row's resources, assessment, environment, and teacherNotes while staying strictly inside the selected subject."
        : "");
    const result = await caller.run(schemeSys, { subject: doc.subject, form, term, week, periods, records, teacherPreferences }, schemeSchema, Math.min(4000, 800 + records.length * 200));
    if (!validateSchemeRows(result, records)) return reply({ error: "The AI scheme did not include a complete row for every selected competence." }, 422);
    const byId = new Map(result.rows.map(r => [r.id, r]));
    return reply({ task, source: { subject: doc.subject, form, term, pdf: doc.pdf }, rows: records.map((r, i) => ({ week: week + i, periods, ...r, suggestions: byId.get(r.id) })), validation: { sourceGrounded: true, teacherReviewRequired: true, model: caller.lastModel } });
  } catch (e) {
    if (e.status === 429) return reply({ error: "Configured free AI providers are temporarily rate limited. Try again after the cooldown.", retryAfter: Math.max(2, Math.ceil(Number(e.retry) || 62)) }, 429);
    return reply({ error: "No configured provider completed this curriculum task. Try again shortly.", diagnostic: e.providerCode || "provider_failed" }, 502);
  }
}

async function testConfiguredProviders(env, reply) {
  const candidates = providerCandidates(env);
  const results = await Promise.all(candidates.map(async c => {
    const started = Date.now();
    try {
      const data = await callProvider(env, "Return a JSON object with summary, points and limitations. summary must be 'A complete circuit permits current to flow.' points must contain 'Closed circuit'. limitations must be empty.", { source: "A complete circuit permits current to flow." }, skimSchema, 300, c);
      return { provider: c.provider, model: c.model, pass: validateSkim(data) && data.summary === "A complete circuit permits current to flow." && data.points.includes("Closed circuit"), status: "response received", elapsedMs: Date.now() - started };
    } catch (e) {
      return { provider: c.provider, model: c.model, pass: false, status: e.status === 429 ? "rate limited" : e.status === 401 || e.status === 403 ? "authentication or access denied" : "request or output failed", httpStatus: e.status || null, elapsedMs: Date.now() - started };
    }
  }));
  return reply({ task: "test-providers", results, warning: "Connectivity test only." });
}

export async function onRequest({ request, env }) {
  const reply = (d, status = 200) => new Response(JSON.stringify(d), { status, headers: { "Content-Type": "application/json", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" } });
  if (request.headers.get("Origin") && request.headers.get("Origin") !== new URL(request.url).origin) return reply({ error: "Origin not permitted." }, 403);
  if (request.method === "GET") {
    return reply({
      ready: providerCandidates(env).length > 0,
      model: MODEL,
      backup: BACKUP,
      providers: providerStatus(env),
      version: VERSION,
      stages: STAGES,
      curricula: ["cbc", "obc"],
      tasks: ["lesson", "hooks", "hook-check", "chat", "scheme", "skim", "test-providers"]
    });
  }
  if (request.method !== "POST") return reply({ error: "Use POST." }, 405);
  if (!providerCandidates(env).length) return reply({ error: "AI teacher pilot is not configured." }, 503);
  let b;
  try {
    const raw = await request.text();
    if (raw.length > 112000) return reply({ error: "Request too large." }, 413);
    b = JSON.parse(raw);
  } catch {
    return reply({ error: "Invalid request." }, 400);
  }
  if (b?.task === "test-providers") return testConfiguredProviders(env, reply);
  if (b?.task === "hooks") return hooksTask(b, env, request, reply);
  if (b?.task === "hook-check") return hookCheckTask(b, env, request, reply);
  if (b?.task === "chat") return chatTask(b, env, reply);
  if (b?.task === "scheme" || b?.task === "skim") return curriculumTask(b, env, request, reply);

  const curriculum = b?.curriculum === "obc" ? "obc" : "cbc";
  const duration = Number(b?.duration), form = Number(b?.form), activityIndex = Number(b?.activityIndex);
  const id = clean(b?.id, 100), docId = clean(b?.docId, 40);
  if (![40, 60, 80, 120].includes(duration) || ![1, 2, 3, 4, 5, 6, 10, 11, 12].includes(form) || !Number.isInteger(activityIndex) || activityIndex < 0 || !id || !docId) {
    return reply({ error: "Choose a valid curriculum entry, activity and duration." }, 400);
  }

  let doc, row;
  try {
    const a = await env.ASSETS.fetch(new URL(String(docId || "").startsWith("obc-") ? "/obc-bank-2013.json" : "/curriculum-bank-v2.json", request.url));
    if (!a.ok) throw Error("bank");
    const bank = await a.json();
    doc = bank.documents.find(d => d.id === docId);
    row = doc?.rows.find(r => r.id === id && r.form === form);
  } catch {
    return reply({ error: "Curriculum source unavailable." }, 503);
  }
  if (!row || !row.activities?.[activityIndex] || !row.standard) {
    return reply({ error: "This syllabus entry needs source verification before AI generation." }, 422);
  }

  const source = {
    subject: doc.subject,
    form,
    topic: row.topic,
    subtopic: row.subtopic,
    code: row.code,
    competence: row.competence,
    standard: row.standard,
    activity: row.activities[activityIndex].text,
    page: row.activities[activityIndex].page || row.page,
    source: doc.pdf + "#page=" + (row.activities[activityIndex].page || row.page)
  };
  const alloc = stageAllocation(duration);
  const classSize = Math.min(150, Math.max(1, Math.round(Number(b.classSize) || 45)));
  const teacherPreferences = Array.isArray(b?.teacherPreferences)
    ? b.teacherPreferences
        .filter(m => plain(m) && (m.role === "user" || m.role === "assistant") && isText(m.text, 1))
        .slice(-10)
        .map(m => ({ role: m.role, text: clean(m.text, 600) }))
    : [];
  const context = {
    curriculum,
    duration,
    stageMinutes: Object.fromEntries(STAGES.map((name, i) => [name, alloc[i]])),
    classSize,
    term: clean(b.term, 20),
    focus: clean(b.focus, 180),
    environment: clean(b.environment, 120),
    materials: clean(b.materials, 700),
    priorKnowledge: clean(b.prior, 180),
    selectedHook: curriculum === "cbc" ? clean(b.selectedHook, 600) : "",
    teacherPreferences
  };

  const candidates = providerCandidates(env);
  const caller = createRateAwareCaller((system, input, format, max, cid) => callProvider(env, system, input, format, max, candidates.find(c => c.id === cid)), { candidates });
  const sysPrompt = buildSystemPrompt(curriculum)
    + (curriculum === "cbc" && context.selectedHook
      ? "\nIMPORTANT: The teacher has chosen this exact opening Hook. Use 'context.selectedHook' VERBATIM as the 'hook' field and build Stage 1 (Introduction) directly around it."
      : "")
    + (teacherPreferences.length
      ? "\nIMPORTANT — INTEGRATE TEACHER'S APPROVED CHAT IDEAS: Before generating, the teacher discussed and adjusted preferences in 'context.teacherPreferences'. You MUST weave ALL approved activities, role-plays, hooks, class-size adaptations, timing adjustments, material/equipment constraints (e.g. 'zero lab equipment', 'only the chalkboard', 'outdoor', 'no internet'), and closing checks DIRECTLY into the actual 5-stage lesson plan (Hook, Stage 1–5, Materials, Learning Environment, Chalkboard Notes, Exercise, Homework) — while preserving the official syllabus competence, Expected Standard, exact 5 stage names/minutes, and subject accuracy."
      : "");

  let plan = null, issues = [], genModel = MODEL;
  try {
    for (let attempt = 0; attempt < 2; attempt++) {
      const input = attempt === 0 ? { source, context } : { source, context, previousDraft: plan, issuesToFix: issues, requiredStages: STAGES };
      plan = normalizeLesson(await caller.run(sysPrompt, input, schema, 2600), duration);
      genModel = caller.lastModel;
      issues = validatePlan(plan, duration);
      if (issues.length) continue;

      const review = await caller.run(reviewPrompt, { source, context, plan }, reviewSchema, 600);
      if (review?.pass === true) {
        return reply({
          curriculum,
          plan,
          source,
          validation: {
            structure: true,
            review: true,
            model: genModel,
            reviewModel: caller.lastModel,
            modelsUsed: [...new Set([genModel, ...caller.modelsUsed])],
            teacherReviewRequired: true,
            automaticallyRepaired: attempt > 0,
            attempts: attempt + 1
          }
        });
      }
      issues = Array.isArray(review?.issues) ? review.issues.filter(x => typeof x === "string" && x.trim()).slice(0, 6) : ["Review did not pass."];
    }
    return reply({ error: "Lesson draft did not pass quality checks after correction.", issues }, 422);
  } catch (e) {
    if (e.status === 429) {
      return reply({ error: "Configured free AI providers are temporarily rate limited. Please try again in a minute.", retryAfter: Math.max(2, Math.ceil(Number(e.retry) || 62)) }, 429);
    }
    return reply({ error: "AI lesson generation failed. Please try again shortly.", diagnostic: e.providerCode || "provider_failed" }, 502);
  }
}
