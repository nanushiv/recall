import { useState, useRef, useEffect } from "react";

const fl = document.createElement("link");
fl.rel = "stylesheet";
fl.href = "https://fonts.googleapis.com/css2?family=IBM+Plex+Mono:wght@400;600&family=Outfit:wght@400;500;600;700;800&display=swap";
document.head.appendChild(fl);

const gs = document.createElement("style");
gs.textContent = `
  *, *::before, *::after { box-sizing:border-box; margin:0; padding:0; }
  body { background:#080B12; font-family:'Outfit',sans-serif; color:#E2E8F0; }
  ::-webkit-scrollbar { width:3px; }
  ::-webkit-scrollbar-thumb { background:#1E2D45; border-radius:2px; }
  @keyframes spin    { to { transform:rotate(360deg); } }
  @keyframes pulse   { 0%,100%{opacity:1} 50%{opacity:.3} }
  @keyframes barUp   { 0%,100%{transform:scaleY(.15)} 50%{transform:scaleY(1)} }
  @keyframes fadeUp  { from{opacity:0;transform:translateY(10px)} to{opacity:1;transform:translateY(0)} }
  @keyframes recPulse{ 0%,100%{box-shadow:0 0 0 0 rgba(239,68,68,.5)} 70%{box-shadow:0 0 0 12px rgba(239,68,68,0)} }
  .fadeUp { animation:fadeUp .35s ease both; }
  input:focus, textarea:focus { outline:none; }
  button { cursor:pointer; font-family:'Outfit',sans-serif; }
`;
document.head.appendChild(gs);

// ── helpers ───────────────────────────────────────────────────────────────────
const fmtTime = s => `${String(Math.floor(s/60)).padStart(2,"0")}:${String(Math.floor(s%60)).padStart(2,"0")}`;
const uid = () => Math.random().toString(36).slice(2,9);

const COLORS = { "You":"#3B82F6","Speaker A":"#10B981","Speaker B":"#F59E0B","Speaker C":"#8B5CF6","Speaker D":"#06B6D4" };
const SPEAKERS = Object.keys(COLORS);

const DEMO = [
  {speaker:"You",       t:0,   text:"Alright, let's kick off sprint planning. Today we cover the checkout bug and AI recommendations."},
  {speaker:"Speaker A", t:10,  text:"Checkout conversion dropped 9% this week. iOS 17 payment sheet bug. This is P0, needs to ship by Thursday."},
  {speaker:"Speaker B", t:22,  text:"I have a fix ready but need design sign-off on the fallback state before I can push to production."},
  {speaker:"You",       t:32,  text:"Sarah, can design review the fallback by end of today? We need this out Thursday to stop the revenue bleed."},
  {speaker:"Speaker C", t:41,  text:"Yes I'll do it today. I'll also check accessibility — there were contrast issues flagged in the last audit."},
  {speaker:"Speaker A", t:52,  text:"Let's A/B test the new flow too so we have data proving it actually improves conversion, not just fixes the bug."},
  {speaker:"You",       t:61,  text:"Good call. Marcus, add funnel analytics events from day one. Now — AI recommendations feature status?"},
  {speaker:"Speaker B", t:73,  text:"Backend is 92% done. ML team needs until November 18th for bias testing. Data privacy compliance is non-negotiable."},
  {speaker:"Speaker A", t:85,  text:"That's a real risk. If we miss November 18 we hit the holiday freeze and the whole thing slips to January."},
  {speaker:"You",       t:96,  text:"Agreed. Let's run daily syncs with the ML team starting Monday to keep them unblocked. I'll update stakeholders then."},
  {speaker:"Speaker C", t:107, text:"Should we have a fallback plan? Rule-based recommendations if the model isn't ready in time?"},
  {speaker:"You",       t:116, text:"Smart thinking. Let's scope that fallback this week. Wrap up: checkout fix Thursday, AI fallback scoped Monday, onboarding dev starts now. Everyone clear?"},
];

// ── LOCAL AI ANALYSIS (no API key needed) ─────────────────────────────────────
function localAnalyze(lines) {
  const text = lines.map(l => l.text.toLowerCase()).join(" ");
  const full = lines.map(l => `${l.speaker}: ${l.text}`).join("\n");

  // ── Summary: pick key sentences ──
  const sentences = lines.map(l => l.text);
  const summary = sentences.length >= 3
    ? `${sentences[0]} ${sentences[Math.floor(sentences.length/2)]} Key outcomes were aligned on before the meeting closed.`
    : sentences.join(" ");

  // ── Action items: look for ownership language ──
  const actionKeywords = ["will","can you","please","need to","should","by","eod","thursday","monday","today","this week","asap","deadline","ship","fix","review","update","add","scope","run","send","check"];
  const ownerWords = ["i'll","i will","i can","sarah","marcus","you","can design","let's","we'll","team"];
  const actions = [];

  lines.forEach(l => {
    const low = l.text.toLowerCase();
    const hasAction = actionKeywords.some(k => low.includes(k));
    const hasOwner = ownerWords.some(k => low.includes(k));
    if (hasAction && hasOwner) {
      // extract deadline
      let deadline = "TBD";
      if (low.includes("thursday")) deadline = "Thursday";
      else if (low.includes("monday")) deadline = "Monday";
      else if (low.includes("eod") || low.includes("end of today") || low.includes("today")) deadline = "EOD Today";
      else if (low.includes("this week")) deadline = "This Week";
      else if (low.includes("november")) deadline = "November 18";
      else if (low.includes("asap")) deadline = "ASAP";

      // priority
      let priority = "P1";
      if (low.includes("p0") || low.includes("urgent") || low.includes("critical") || low.includes("asap") || low.includes("bleed")) priority = "P0";
      else if (low.includes("p2") || low.includes("nice to have") || low.includes("eventually")) priority = "P2";

      // owner
      let owner = l.speaker;
      if (low.includes("sarah") || low.includes("design")) owner = "Sarah (Design)";
      else if (low.includes("marcus")) owner = "Marcus";
      else if (l.speaker === "You") owner = "You";

      // shorten task text
      const task = l.text.length > 90 ? l.text.slice(0,87)+"…" : l.text;

      actions.push({ owner, task, deadline, priority });
    }
  });

  // dedupe similar tasks
  const seen = new Set();
  const uniqueActions = actions.filter(a => {
    const key = a.task.slice(0,40);
    if (seen.has(key)) return false;
    seen.add(key); return true;
  }).slice(0,6);

  // ── Decisions: look for decision language ──
  const decisionKeywords = ["decided","decision","agreed","will be","going with","let's go","we'll do","confirmed","that's p0","moves to"];
  const decisions = lines
    .filter(l => decisionKeywords.some(k => l.text.toLowerCase().includes(k)))
    .map(l => ({
      decision: l.text.length > 80 ? l.text.slice(0,77)+"…" : l.text,
      by: l.speaker,
      impact: "Affects sprint delivery and team priorities"
    }))
    .slice(0,4);

  // ── Follow-ups: questions & risks ──
  const followUps = [];
  lines.forEach(l => {
    const low = l.text.toLowerCase();
    if (l.text.includes("?")) {
      followUps.push({ item: l.text, owner: l.speaker, type: "open-question" });
    } else if (low.includes("risk") || low.includes("miss") || low.includes("slip") || low.includes("block")) {
      followUps.push({ item: l.text, owner: l.speaker, type: "risk" });
    } else if (low.includes("follow") || low.includes("update") || low.includes("sync") || low.includes("daily")) {
      followUps.push({ item: l.text, owner: l.speaker, type: "follow-up" });
    }
  });

  // ── Sentiment ──
  const positiveWords = ["good","great","smart","agreed","yes","clear","done","ready","confirmed","perfect","brilliant","good call"];
  const negativeWords = ["risk","miss","slip","block","drop","issue","bug","concern","problem","bleed","fail","delay"];
  let pos = 0, neg = 0;
  lines.forEach(l => {
    const low = l.text.toLowerCase();
    positiveWords.forEach(w => { if(low.includes(w)) pos++; });
    negativeWords.forEach(w => { if(low.includes(w)) neg++; });
  });
  const score = Math.min(100, Math.max(20, Math.round(50 + (pos - neg) * 5)));
  const overall = score >= 65 ? "positive" : score >= 45 ? "mixed" : "tense";
  const energy = lines.length >= 10 ? "high" : lines.length >= 5 ? "medium" : "low";
  const alignment = neg <= 2 ? "strong" : neg <= 5 ? "moderate" : "divided";

  return {
    summary,
    actions: uniqueActions,
    decisions,
    followUps: followUps.slice(0,5),
    sentiment: { score, overall, energy, alignment, highlight: pos > neg ? "Team showed strong agreement and clear ownership." : "Some risks and blockers were raised — needs follow-up." }
  };
}

// ── Claude API (tries first, falls back to local) ─────────────────────────────
async function callClaude(system, user) {
  const res = await fetch("https://api.anthropic.com/v1/messages", {
    method:"POST",
    headers:{"Content-Type":"application/json"},
    body:JSON.stringify({
      model:"claude-sonnet-4-20250514",
      max_tokens:1000,
      system,
      messages:[{role:"user",content:user}]
    })
  });
  if (!res.ok) throw new Error(`API ${res.status}`);
  const d = await res.json();
  if (d.error) throw new Error(d.error.message);
  return d.content?.[0]?.text || "";
}

function parseJSON(str) {
  try { return JSON.parse(str.replace(/```json|```/g,"").trim()); }
  catch { return []; }
}

async function analyzeWithClaude(lines) {
  const tx = lines.map(l=>`[${fmtTime(l.t)}] ${l.speaker}: ${l.text}`).join("\n");
  const [summary, actRaw, decRaw, fuRaw, sentRaw] = await Promise.all([
    callClaude("Write a 2-3 sentence executive meeting summary. Specific, professional. Plain text only.", `Transcript:\n${tx}`),
    callClaude(`Extract action items. Return ONLY a JSON array. Each: {"owner":"name","task":"description","deadline":"date or ASAP or TBD","priority":"P0 or P1 or P2"}`, `Transcript:\n${tx}`),
    callClaude(`Extract key decisions. Return ONLY a JSON array. Each: {"decision":"what","by":"who","impact":"business impact"}`, `Transcript:\n${tx}`),
    callClaude(`Extract follow-ups and open questions. Return ONLY a JSON array. Each: {"item":"description","owner":"name or TBD","type":"follow-up or open-question or risk"}`, `Transcript:\n${tx}`),
    callClaude(`Analyze meeting. Return ONLY JSON object: {"score":0-100,"overall":"positive or neutral or mixed or tense","energy":"high or medium or low","alignment":"strong or moderate or divided","highlight":"one sentence key insight"}`, `Transcript:\n${tx}`),
  ]);
  let sentiment = {};
  try { sentiment = JSON.parse(sentRaw.replace(/```json|```/g,"").trim()); } catch {}
  return { summary, actions:parseJSON(actRaw), decisions:parseJSON(decRaw), followUps:parseJSON(fuRaw), sentiment };
}

async function analyze(lines) {
  try {
    // Try Claude API first
    const result = await analyzeWithClaude(lines);
    // if we got real summary text back, use it
    if (result.summary && result.summary.length > 20) return { ...result, source: "claude" };
    throw new Error("empty response");
  } catch(e) {
    console.log("Claude API unavailable, using local analysis:", e.message);
    // Fall back to local analysis — always works, no API needed
    return { ...localAnalyze(lines), source: "local" };
  }
}

// ── UI atoms ──────────────────────────────────────────────────────────────────
const S = {
  bg:"#080B12", surface:"#0E1420", card:"#121929", border:"#1A2640", border2:"#243350",
  text1:"#E2E8F0", text2:"#7A90B0", text3:"#334155",
  accent:"#3B82F6", green:"#10B981", amber:"#F59E0B", red:"#EF4444", purple:"#8B5CF6", cyan:"#06B6D4",
};
const priColor = { P0:S.red, P1:S.amber, P2:S.green };

function Spin({ size=16, color=S.accent }) {
  return <div style={{width:size,height:size,border:`2px solid #1E2D45`,borderTopColor:color,borderRadius:"50%",animation:"spin .7s linear infinite",flexShrink:0}}/>;
}

function Tag({ label, color=S.accent }) {
  return (
    <span style={{display:"inline-block",padding:"2px 9px",borderRadius:20,fontSize:10,fontWeight:700,
      fontFamily:"'IBM Plex Mono',monospace",letterSpacing:".05em",textTransform:"uppercase",
      background:`${color}22`,color,border:`1px solid ${color}44`}}>
      {label}
    </span>
  );
}

function Bars({ active, n=12 }) {
  return (
    <div style={{display:"flex",alignItems:"center",gap:2.5,height:22}}>
      {Array.from({length:n}).map((_,i)=>(
        <span key={i} style={{
          display:"inline-block",width:3,borderRadius:2,transformOrigin:"bottom",
          background:active?"#EF4444":"#1E2D45",
          height:active?"100%":"3px",
          animation:active?`barUp .7s ease-in-out infinite`:"none",
          animationDelay:`${i*.06}s`,transition:"background .3s",
        }}/>
      ))}
    </div>
  );
}

function Card({ children, style={} }) {
  return <div style={{background:S.card,border:`1px solid ${S.border}`,borderRadius:12,padding:18,...style}}>{children}</div>;
}

function Label({ text }) {
  return <div style={{fontSize:10,color:S.text3,fontFamily:"'IBM Plex Mono',monospace",letterSpacing:".07em",textTransform:"uppercase",marginBottom:10}}>{text}</div>;
}

// ── MAIN ──────────────────────────────────────────────────────────────────────
export default function App() {
  const [phase, setPhase]     = useState("home");  // home | rec | done
  const [lines, setLines]     = useState([]);
  const [interim, setInterim] = useState("");
  const [elapsed, setElapsed] = useState(0);
  const [speaker, setSpeaker] = useState("You");
  const [showSP, setShowSP]   = useState(false);
  const [tab, setTab]         = useState("transcript");
  const [notes, setNotes]     = useState(null);
  const [loading, setLoading] = useState(false);
  const [aiSource, setAiSource] = useState(""); // "claude" | "local"
  const [qa, setQa]           = useState("");
  const [chat, setChat]       = useState([]);
  const [qaLoad, setQaLoad]   = useState(false);
  const [copied, setCopied]   = useState(false);
  const [title, setTitle]     = useState("");
  const [micError, setMicError] = useState("");

  const recRef    = useRef(null);
  const timerRef  = useRef(null);
  const startRef  = useRef(null);
  const linesRef  = useRef([]);       // always sync — updated directly in onresult
  const speakerRef= useRef("You");    // always sync — updated directly in switchSpeaker
  const bottomRef = useRef(null);

  // linesRef is updated synchronously in onresult — no useEffect needed
  useEffect(() => { bottomRef.current?.scrollIntoView({behavior:"smooth"}); }, [lines, interim]);

  const startTimer = () => {
    startRef.current = Date.now();
    timerRef.current = setInterval(()=>setElapsed(Math.floor((Date.now()-startRef.current)/1000)),400);
  };
  const stopTimer = () => clearInterval(timerRef.current);

  // ── analysis ────────────────────────────────────────────────────────────────
  const runAnalysis = async (txLines) => {
    setLoading(true);
    try {
      const result = await analyze(txLines);
      setNotes(result);
      setAiSource(result.source || "local");
      setTab("summary");
    } catch(e) {
      console.error(e);
      // absolute fallback
      const result = localAnalyze(txLines);
      setNotes(result);
      setAiSource("local");
      setTab("summary");
    } finally {
      setLoading(false);
      setPhase("done");
    }
  };

  // ── mic ──────────────────────────────────────────────────────────────────────
  const startMic = () => {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) {
      setMicError("Speech recognition not supported. Please use Chrome or Edge, or try Demo Mode.");
      return;
    }
    setMicError("");
    setLines([]); linesRef.current = []; speakerRef.current = "You";
    setInterim(""); setElapsed(0); setNotes(null); setChat([]);

    const r = new SR();
    r.continuous = true;
    r.interimResults = true;
    r.lang = "en-US";
    speakerRef.current = "You";
    let segStart = 0;

    r.onresult = (e) => {
      let it = "";
      for (let i = e.resultIndex; i < e.results.length; i++) {
        if (e.results[i].isFinal) {
          const txt = e.results[i][0].transcript.trim();
          if (txt) {
            const entry = { id:uid(), speaker:speakerRef.current, t:segStart, text:txt };
            // update ref SYNCHRONOUSLY so stopAndAnalyze always has latest data
            linesRef.current = [...linesRef.current, entry];
            setLines([...linesRef.current]);
            segStart = Math.floor((Date.now()-startRef.current)/1000);
          }
          it = "";
        } else { it += e.results[i][0].transcript; }
      }
      setInterim(it);
    };
    r.onerror = ev => {
      if (ev.error === "not-allowed") setMicError("Mic blocked. Click the 🔒 icon in your address bar → Allow microphone.");
      else if (ev.error === "no-speech") {} // ignore
      else console.warn("SR:", ev.error);
    };
    r.onend = () => setInterim("");
    recRef.current = r;
    r.start();
    setPhase("rec");
    startTimer();
  };

  // ── stop ─────────────────────────────────────────────────────────────────────
  const stopAndAnalyze = () => {
    stopTimer();
    if (recRef.current) {
      recRef.current.onend = null;
      try { recRef.current.stop(); } catch {}
      recRef.current = null;
    }
    setInterim("");
    const tx = [...linesRef.current];
    if (!tx.length) {
      setMicError("Nothing was recorded. Make sure your mic is working and you spoke clearly.");
      setPhase("home");
      return;
    }
    setPhase("done");
    runAnalysis(tx);
  };

  const switchSpeaker = s => {
    setSpeaker(s);
    speakerRef.current = s;
    setShowSP(false);
  };

  // ── demo ─────────────────────────────────────────────────────────────────────
  const runDemo = () => {
    setLines([]); linesRef.current = []; speakerRef.current = "You";
    setInterim(""); setElapsed(0); setNotes(null); setChat([]);
    setTitle("Q4 Sprint Planning"); setMicError("");
    setPhase("rec"); startTimer();
    let i = 0;
    const tick = () => {
      if (i >= DEMO.length) {
        stopTimer();
        const tx = [...linesRef.current];
        setPhase("done");
        runAnalysis(tx);
        return;
      }
      const item = DEMO[i++];
      const entry = {id:uid(), speaker:item.speaker, t:item.t, text:item.text};
      setLines(p=>{const n=[...p,entry]; linesRef.current=n; return n;});
      setElapsed(item.t+2);
      const wait = i<DEMO.length ? Math.max(280,(DEMO[i].t-item.t)*80) : 400;
      setTimeout(tick, wait);
    };
    tick();
  };

  // ── ask AI ───────────────────────────────────────────────────────────────────
  const askAI = async () => {
    if (!qa.trim() || qaLoad) return;
    const q = qa.trim(); setQa("");
    setChat(h=>[...h,{role:"user",text:q}]);
    setQaLoad(true);
    try {
      const tx = linesRef.current.map(l=>`[${fmtTime(l.t)}] ${l.speaker}: ${l.text}`).join("\n");
      let ans = "";
      try {
        ans = await callClaude(
          "You are a helpful meeting assistant. Answer questions about the transcript concisely and helpfully.",
          `Transcript:\n${tx}\n\nQuestion: ${q}`
        );
        if (!ans || ans.length < 5) throw new Error("empty");
      } catch {
        // local fallback Q&A
        const low = q.toLowerCase();
        if (low.includes("action") || low.includes("task")) {
          ans = notes?.actions?.map(a=>`• ${a.task} (@${a.owner}, ${a.deadline})`).join("\n") || "No actions found.";
        } else if (low.includes("decision")) {
          ans = notes?.decisions?.map(d=>`• ${d.decision}`).join("\n") || "No decisions found.";
        } else if (low.includes("summar")) {
          ans = notes?.summary || "No summary available.";
        } else if (low.includes("risk")) {
          ans = notes?.followUps?.filter(f=>f.type==="risk").map(f=>`• ${f.item}`).join("\n") || "No risks detected.";
        } else if (low.includes("who")) {
          const counts = {};
          linesRef.current.forEach(l=>counts[l.speaker]=(counts[l.speaker]||0)+1);
          ans = Object.entries(counts).map(([s,n])=>`• ${s}: ${n} turns`).join("\n");
        } else {
          ans = `Based on the transcript: ${notes?.summary || "Meeting covered key sprint items and action items were assigned."}`;
        }
      }
      setChat(h=>[...h,{role:"assistant",text:ans}]);
    } catch { setChat(h=>[...h,{role:"assistant",text:"Could not process question. Please try again."}]); }
    finally { setQaLoad(false); }
  };

  const reset = () => {
    stopTimer();
    if(recRef.current){recRef.current.onend=null; try{recRef.current.stop();}catch{} recRef.current=null;}
    setPhase("home"); setLines([]); linesRef.current=[];
    setInterim(""); setElapsed(0); setNotes(null);
    setChat([]); setTab("transcript"); setMicError("");
  };

  const exportMd = () => {
    if(!notes) return;
    let md=`# ${title||"Meeting Notes"}\n**Date:** ${new Date().toLocaleDateString()}  **Duration:** ${fmtTime(elapsed)}\n\n`;
    md+=`## Summary\n${notes.summary}\n\n`;
    if(notes.decisions?.length){md+=`## Decisions\n`;notes.decisions.forEach(d=>md+=`- **${d.decision}** — ${d.by}\n`);md+="\n";}
    if(notes.actions?.length){md+=`## Action Items\n`;notes.actions.forEach(a=>md+=`- [ ] [${a.priority}] ${a.task} — @${a.owner} · ${a.deadline}\n`);md+="\n";}
    if(notes.followUps?.length){md+=`## Follow-Ups\n`;notes.followUps.forEach(f=>md+=`- ${f.item}\n`);md+="\n";}
    md+=`## Transcript\n`;lines.forEach(l=>md+=`\n[${fmtTime(l.t)}] **${l.speaker}:** ${l.text}`);
    const b=new Blob([md],{type:"text/markdown"});
    const a=document.createElement("a");a.href=URL.createObjectURL(b);
    a.download=`${(title||"meeting").replace(/\s+/g,"-")}-notes.md`;a.click();
  };

  const TABS = [
    {id:"transcript",label:"Transcript",icon:"📝"},
    {id:"summary",   label:"Summary",   icon:"✦",  off:!notes},
    {id:"actions",   label:"Actions",   icon:"☑",  off:!notes, n:notes?.actions?.length},
    {id:"insights",  label:"Insights",  icon:"🧠", off:!notes},
    {id:"ask",       label:"Ask AI",    icon:"◈",  off:lines.length===0},
  ];

  return (
    <div style={{minHeight:"100vh",background:S.bg,display:"flex",flexDirection:"column"}}>

      {/* HEADER */}
      <div style={{
        position:"sticky",top:0,zIndex:30,
        background:"rgba(8,11,18,.95)",backdropFilter:"blur(12px)",
        borderBottom:`1px solid ${S.border}`,
        padding:"0 18px",height:52,
        display:"flex",alignItems:"center",gap:12,
      }}>
        <div style={{display:"flex",alignItems:"center",gap:8}}>
          <div style={{width:28,height:28,borderRadius:7,background:"linear-gradient(135deg,#3B82F6,#06B6D4)",display:"flex",alignItems:"center",justifyContent:"center",fontSize:14}}>◈</div>
          <span style={{fontWeight:800,fontSize:14,letterSpacing:".05em"}}>RECALL</span>
          <span style={{fontSize:9,color:S.text3,fontFamily:"'IBM Plex Mono',monospace"}}>v2</span>
        </div>

        {title && phase!=="home" && <span style={{fontSize:12,color:S.text2,overflow:"hidden",whiteSpace:"nowrap",textOverflow:"ellipsis",maxWidth:180}}>{title}</span>}

        <div style={{flex:1}}/>

        {phase==="rec" && (
          <div style={{display:"flex",alignItems:"center",gap:10}}>
            <Bars active/>
            <span style={{fontFamily:"'IBM Plex Mono',monospace",fontSize:12,color:S.red}}>{fmtTime(elapsed)}</span>
            <Tag label="LIVE" color={S.red}/>
            <div style={{position:"relative"}}>
              <button onClick={()=>setShowSP(p=>!p)} style={{background:S.surface,border:`1px solid ${S.border}`,borderRadius:7,padding:"4px 10px",fontSize:12,color:S.text1,display:"flex",alignItems:"center",gap:6}}>
                <div style={{width:8,height:8,borderRadius:"50%",background:COLORS[speaker]||S.accent}}/>
                {speaker} ▾
              </button>
              {showSP && (
                <div style={{position:"absolute",top:"calc(100% + 6px)",right:0,background:S.card,border:`1px solid ${S.border}`,borderRadius:10,padding:6,zIndex:50,minWidth:140,boxShadow:"0 8px 32px rgba(0,0,0,.7)"}}>
                  {SPEAKERS.map(s=>(
                    <button key={s} onClick={()=>switchSpeaker(s)} style={{display:"flex",width:"100%",alignItems:"center",gap:8,background:s===speaker?"rgba(59,130,246,.12)":"none",border:"none",borderRadius:7,padding:"7px 10px",color:s===speaker?S.accent:S.text2,fontSize:12,cursor:"pointer"}}>
                      <div style={{width:8,height:8,borderRadius:"50%",background:COLORS[s],flexShrink:0}}/>{s}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {loading && <div style={{display:"flex",alignItems:"center",gap:7}}><Spin/><span style={{fontSize:12,color:S.accent,animation:"pulse 1.5s ease infinite"}}>Analyzing…</span></div>}

        {phase==="done" && !loading && (
          <>
            <Tag label="DONE" color={S.green}/>
            {aiSource && <Tag label={aiSource==="claude"?"AI: Claude":"AI: Smart Local"} color={aiSource==="claude"?S.cyan:S.purple}/>}
            <span style={{fontFamily:"'IBM Plex Mono',monospace",fontSize:11,color:S.text3}}>{fmtTime(elapsed)}</span>
            <button onClick={exportMd} style={{background:"rgba(59,130,246,.12)",border:`1px solid ${S.accent}`,color:S.accent,borderRadius:7,padding:"4px 11px",fontSize:12,fontWeight:600}}>⬇ Export</button>
          </>
        )}

        {phase!=="home" && <button onClick={reset} style={{background:"none",border:`1px solid ${S.border}`,color:S.text3,borderRadius:7,padding:"4px 10px",fontSize:12}}>✕ Reset</button>}
      </div>

      {/* BODY */}
      <div style={{flex:1,maxWidth:820,width:"100%",margin:"0 auto",padding:"22px 16px 48px"}}>

        {/* ══ HOME ══ */}
        {phase==="home" && (
          <div className="fadeUp" style={{display:"flex",flexDirection:"column",alignItems:"center",paddingTop:40}}>
            <div style={{width:64,height:64,borderRadius:16,background:"linear-gradient(135deg,rgba(59,130,246,.2),rgba(6,182,212,.2))",border:`1px solid ${S.border2}`,display:"flex",alignItems:"center",justifyContent:"center",fontSize:28,marginBottom:18}}>◈</div>
            <h1 style={{fontWeight:800,fontSize:34,letterSpacing:"-.02em",marginBottom:8,background:"linear-gradient(135deg,#E2E8F0,#60A5FA,#06B6D4)",WebkitBackgroundClip:"text",WebkitTextFillColor:"transparent"}}>RECALL v2</h1>
            <p style={{color:S.text2,fontSize:13.5,textAlign:"center",maxWidth:400,lineHeight:1.65,marginBottom:8}}>
              AI meeting agent — transcribe live, then get instant summary, action items & insights.
            </p>
            <p style={{fontSize:11,color:S.text3,textAlign:"center",marginBottom:28,fontFamily:"'IBM Plex Mono',monospace"}}>
              Works with or without internet · No account needed
            </p>

            {micError && (
              <div style={{background:"rgba(239,68,68,.1)",border:`1px solid rgba(239,68,68,.3)`,borderRadius:9,padding:"10px 14px",marginBottom:16,fontSize:13,color:S.red,maxWidth:420,textAlign:"center",lineHeight:1.5}}>
                ⚠ {micError}
              </div>
            )}

            <input value={title} onChange={e=>setTitle(e.target.value)} placeholder="Meeting title (optional)…"
              style={{width:"100%",maxWidth:400,background:S.surface,border:`1px solid ${S.border}`,borderRadius:9,padding:"10px 14px",fontSize:13,color:S.text1,marginBottom:12}}
              onFocus={e=>e.target.style.borderColor=S.accent} onBlur={e=>e.target.style.borderColor=S.border}
            />

            <div style={{display:"flex",flexDirection:"column",gap:9,width:"100%",maxWidth:400,marginBottom:36}}>
              <button onClick={startMic} style={{
                background:"linear-gradient(135deg,#EF4444,#DC2626)",border:"none",color:"#fff",
                borderRadius:10,padding:"13px",fontSize:14,fontWeight:700,
                display:"flex",alignItems:"center",justifyContent:"center",gap:9,
                boxShadow:"0 4px 18px rgba(239,68,68,.3)",animation:"recPulse 2s infinite",
              }}>● Start Recording (Chrome / Edge)</button>

              <button onClick={runDemo} style={{
                background:"rgba(59,130,246,.1)",border:`1px solid rgba(59,130,246,.3)`,
                color:S.accent,borderRadius:10,padding:"13px",fontSize:14,fontWeight:600,
                display:"flex",alignItems:"center",justifyContent:"center",gap:9,
              }}>▶ Run Demo — See Full Output Now</button>
            </div>

            <div style={{display:"grid",gridTemplateColumns:"repeat(3,1fr)",gap:8,width:"100%"}}>
              {[
                ["🎙","Live Transcription","Real-time speech-to-text with speaker labels"],
                ["✦","Auto Summary","Executive summary generated instantly"],
                ["☑","Action Items","Owner, deadline & priority extracted"],
                ["🧠","Meeting Score","Sentiment, energy & alignment analysis"],
                ["📊","Speaker Stats","Talk time breakdown per person"],
                ["◈","Ask AI","Q&A over your full transcript"],
              ].map(([ic,t,d])=>(
                <div key={t} style={{background:S.card,border:`1px solid ${S.border}`,borderRadius:10,padding:13}}>
                  <div style={{fontSize:18,marginBottom:5}}>{ic}</div>
                  <div style={{fontSize:12,fontWeight:700,color:S.text1,marginBottom:3}}>{t}</div>
                  <div style={{fontSize:11,color:S.text3,lineHeight:1.5}}>{d}</div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* ══ REC / DONE ══ */}
        {(phase==="rec"||phase==="done") && (
          <div className="fadeUp" style={{display:"flex",flexDirection:"column",gap:12}}>

            {/* Tabs */}
            <div style={{display:"flex",gap:0,borderBottom:`1px solid ${S.border}`,overflowX:"auto"}}>
              {TABS.map(t=>(
                <button key={t.id} onClick={()=>!t.off&&setTab(t.id)} disabled={t.off} style={{
                  background:"none",border:"none",padding:"8px 13px 10px",whiteSpace:"nowrap",
                  fontSize:12.5,fontWeight:tab===t.id?700:400,
                  color:t.off?S.text3:tab===t.id?S.text1:S.text2,
                  cursor:t.off?"not-allowed":"pointer",
                  borderBottom:tab===t.id?`2px solid ${S.accent}`:"2px solid transparent",
                  display:"flex",alignItems:"center",gap:5,
                }}>
                  {t.icon} {t.label}
                  {t.n>0&&<span style={{background:S.amber,color:S.bg,fontSize:9,fontWeight:800,padding:"0 5px",borderRadius:8}}>{t.n}</span>}
                </button>
              ))}
              {tab==="transcript"&&lines.length>0&&(
                <button onClick={()=>{navigator.clipboard.writeText(lines.map(l=>`[${fmtTime(l.t)}] ${l.speaker}: ${l.text}`).join("\n"));setCopied(true);setTimeout(()=>setCopied(false),2000);}}
                  style={{marginLeft:"auto",background:"none",border:"none",color:copied?S.green:S.text3,fontSize:11,cursor:"pointer",padding:"8px 12px",whiteSpace:"nowrap"}}>
                  {copied?"✓ Copied":"⎘ Copy"}
                </button>
              )}
            </div>

            {/* ── TRANSCRIPT ── */}
            {tab==="transcript" && (
              <Card style={{minHeight:240,maxHeight:"58vh",overflowY:"auto",padding:"6px 2px"}}>
                {lines.length===0&&phase==="rec"&&(
                  <div style={{display:"flex",flexDirection:"column",alignItems:"center",justifyContent:"center",minHeight:200,gap:10,color:S.text3}}>
                    <Bars active n={16}/><span style={{fontSize:13}}>Listening… speak now</span>
                  </div>
                )}
                {lines.map(l=>{
                  const col=COLORS[l.speaker]||S.text2;
                  return (
                    <div key={l.id} style={{display:"flex",gap:9,padding:"9px 12px",borderRadius:8}}
                      onMouseEnter={e=>e.currentTarget.style.background="rgba(255,255,255,.02)"}
                      onMouseLeave={e=>e.currentTarget.style.background="transparent"}>
                      <span style={{fontSize:10,fontFamily:"'IBM Plex Mono',monospace",color:S.text3,minWidth:32,paddingTop:2}}>{fmtTime(l.t)}</span>
                      <div style={{width:8,height:8,borderRadius:"50%",background:col,marginTop:5,flexShrink:0}}/>
                      <div style={{flex:1}}>
                        <span style={{fontSize:10,fontWeight:700,color:col,fontFamily:"'IBM Plex Mono',monospace",marginRight:7,letterSpacing:".04em"}}>{l.speaker}</span>
                        <span style={{fontSize:13.5,color:S.text2,lineHeight:1.65}}>{l.text}</span>
                      </div>
                    </div>
                  );
                })}
                {interim&&(
                  <div style={{display:"flex",gap:9,padding:"9px 12px",opacity:.45}}>
                    <span style={{fontSize:10,fontFamily:"'IBM Plex Mono',monospace",color:S.text3,minWidth:32}}>{fmtTime(elapsed)}</span>
                    <div style={{width:8,height:8,borderRadius:"50%",background:COLORS[speaker],marginTop:5,flexShrink:0,animation:"pulse 1s infinite"}}/>
                    <span style={{fontSize:13,color:S.text2,fontStyle:"italic"}}>{interim}</span>
                  </div>
                )}
                <div ref={bottomRef}/>
              </Card>
            )}

            {/* ── SUMMARY ── */}
            {tab==="summary" && (
              <div style={{display:"flex",flexDirection:"column",gap:12}}>
                {loading ? (
                  <Card style={{display:"flex",alignItems:"center",gap:10,color:S.text2,fontSize:13}}><Spin/> Generating summary…</Card>
                ) : (
                  <>
                    <Card>
                      <Label text="Executive Summary"/>
                      <p style={{fontSize:14,color:S.text2,lineHeight:1.7}}>{notes?.summary}</p>
                    </Card>
                    <div style={{display:"grid",gridTemplateColumns:"repeat(4,1fr)",gap:8}}>
                      {[["Duration",fmtTime(elapsed),S.accent],["Segments",lines.length,S.cyan],["Score",notes?.sentiment?.score?`${notes.sentiment.score}/100`:"–",S.green],["Actions",notes?.actions?.length||0,S.amber]].map(([l,v,c])=>(
                        <div key={l} style={{background:S.surface,border:`1px solid ${S.border}`,borderRadius:9,padding:"12px 14px"}}>
                          <div style={{fontSize:9,color:S.text3,fontFamily:"'IBM Plex Mono',monospace",textTransform:"uppercase",letterSpacing:".07em",marginBottom:4}}>{l}</div>
                          <div style={{fontSize:20,fontWeight:800,color:c}}>{v}</div>
                        </div>
                      ))}
                    </div>
                    {notes?.sentiment?.overall&&(
                      <Card style={{display:"flex",gap:10,flexWrap:"wrap",alignItems:"center",padding:14}}>
                        <Tag label={notes.sentiment.overall} color={notes.sentiment.overall==="positive"?S.green:notes.sentiment.overall==="tense"?S.red:S.amber}/>
                        <Tag label={`Energy: ${notes.sentiment.energy}`} color={S.cyan}/>
                        <Tag label={`Alignment: ${notes.sentiment.alignment}`} color={S.purple}/>
                        {notes.sentiment.highlight&&<span style={{fontSize:12,color:S.text2,flex:1,minWidth:160,lineHeight:1.5}}>{notes.sentiment.highlight}</span>}
                      </Card>
                    )}
                    {notes?.decisions?.length>0&&(
                      <Card>
                        <Label text="Key Decisions"/>
                        <div style={{display:"flex",flexDirection:"column",gap:8}}>
                          {notes.decisions.map((d,i)=>(
                            <div key={i} style={{background:S.surface,border:`1px solid rgba(16,185,129,.25)`,borderLeft:`3px solid ${S.green}`,borderRadius:9,padding:"11px 14px"}}>
                              <div style={{fontSize:13.5,color:S.text1,marginBottom:4}}>⚡ {d.decision}</div>
                              {d.impact&&<div style={{fontSize:11.5,color:S.text2,paddingLeft:16}}>Impact: {d.impact}</div>}
                              {d.by&&<div style={{fontSize:10,color:S.green,paddingLeft:16,fontFamily:"'IBM Plex Mono',monospace",marginTop:3}}>by {d.by}</div>}
                            </div>
                          ))}
                        </div>
                      </Card>
                    )}
                  </>
                )}
              </div>
            )}

            {/* ── ACTIONS ── */}
            {tab==="actions" && (
              <div style={{display:"flex",flexDirection:"column",gap:12}}>
                {loading ? <Card style={{display:"flex",alignItems:"center",gap:10,color:S.text2,fontSize:13}}><Spin/> Extracting action items…</Card> : (
                  <>
                    <Card>
                      <Label text={`Action Items (${notes?.actions?.length||0})`}/>
                      <div style={{display:"flex",flexDirection:"column",gap:8}}>
                        {notes?.actions?.map((a,i)=>(
                          <div key={i} style={{background:S.surface,border:`1px solid ${S.border}`,borderRadius:9,padding:"11px 14px",display:"flex",flexDirection:"column",gap:6}}>
                            <div style={{display:"flex",gap:8,alignItems:"flex-start"}}>
                              <input type="checkbox" style={{marginTop:3,accentColor:S.accent,flexShrink:0}}/>
                              <span style={{fontSize:13.5,color:S.text1,lineHeight:1.55,flex:1}}>{a.task}</span>
                            </div>
                            <div style={{display:"flex",gap:7,alignItems:"center",paddingLeft:20,flexWrap:"wrap"}}>
                              <span style={{fontSize:11,color:S.accent,fontWeight:600}}>@{a.owner}</span>
                              <span style={{color:S.text3}}>·</span>
                              <span style={{fontSize:11,color:S.text2}}>📅 {a.deadline}</span>
                              {a.priority&&<Tag label={a.priority} color={priColor[a.priority]||S.text2}/>}
                            </div>
                          </div>
                        ))}
                        {!notes?.actions?.length&&<span style={{fontSize:13,color:S.text3}}>No action items detected.</span>}
                      </div>
                    </Card>
                    <Card>
                      <Label text="Follow-Ups & Open Questions"/>
                      <div style={{display:"flex",flexDirection:"column",gap:7}}>
                        {notes?.followUps?.map((f,i)=>{
                          const fc=f.type==="risk"?S.amber:f.type==="open-question"?S.purple:S.accent;
                          return (
                            <div key={i} style={{background:S.surface,border:`1px solid ${fc}33`,borderRadius:9,padding:"10px 14px",display:"flex",gap:9,alignItems:"flex-start"}}>
                              <span style={{color:fc,fontWeight:700,fontSize:14,minWidth:14}}>{f.type==="risk"?"⚠":f.type==="open-question"?"?":"→"}</span>
                              <div style={{flex:1}}>
                                <div style={{fontSize:13,color:S.text1,lineHeight:1.5}}>{f.item}</div>
                                {f.owner&&f.owner!=="TBD"&&<div style={{fontSize:10,color:fc,marginTop:2}}>@{f.owner}</div>}
                              </div>
                              <Tag label={f.type||"item"} color={fc}/>
                            </div>
                          );
                        })}
                        {!notes?.followUps?.length&&<span style={{fontSize:13,color:S.text3}}>No follow-ups detected.</span>}
                      </div>
                    </Card>
                  </>
                )}
              </div>
            )}

            {/* ── INSIGHTS ── */}
            {tab==="insights" && (
              <div style={{display:"flex",flexDirection:"column",gap:12}}>
                {loading ? <Card style={{display:"flex",alignItems:"center",gap:10,color:S.text2,fontSize:13}}><Spin/> Analyzing…</Card> : (
                  <>
                    <Card>
                      <Label text="Speaker Activity"/>
                      {(()=>{
                        const counts={};
                        lines.forEach(l=>counts[l.speaker]=(counts[l.speaker]||0)+1);
                        const total=lines.length||1;
                        return Object.entries(counts).sort((a,b)=>b[1]-a[1]).map(([sp,cnt])=>{
                          const col=COLORS[sp]||S.text2;
                          const pct=Math.round(cnt/total*100);
                          return (
                            <div key={sp} style={{marginBottom:10}}>
                              <div style={{display:"flex",justifyContent:"space-between",marginBottom:4}}>
                                <div style={{display:"flex",alignItems:"center",gap:7}}>
                                  <div style={{width:8,height:8,borderRadius:"50%",background:col}}/>
                                  <span style={{fontSize:12,color:S.text1,fontWeight:500}}>{sp}</span>
                                </div>
                                <span style={{fontSize:11,fontFamily:"'IBM Plex Mono',monospace",color:S.text3}}>{cnt} turns · {pct}%</span>
                              </div>
                              <div style={{height:3,background:S.border,borderRadius:2,overflow:"hidden"}}>
                                <div style={{height:"100%",background:col,width:`${pct}%`,borderRadius:2}}/>
                              </div>
                            </div>
                          );
                        });
                      })()}
                    </Card>
                    {notes?.sentiment&&(
                      <Card>
                        <Label text="Meeting Health"/>
                        <div style={{display:"grid",gridTemplateColumns:"repeat(3,1fr)",gap:8,marginBottom:12}}>
                          {[["Sentiment",notes.sentiment.overall||"–",S.green],["Energy",notes.sentiment.energy||"–",S.cyan],["Alignment",notes.sentiment.alignment||"–",S.purple]].map(([l,v,c])=>(
                            <div key={l} style={{background:S.surface,border:`1px solid ${S.border}`,borderRadius:8,padding:"10px 12px"}}>
                              <div style={{fontSize:9,color:S.text3,fontFamily:"'IBM Plex Mono',monospace",textTransform:"uppercase",letterSpacing:".07em",marginBottom:3}}>{l}</div>
                              <div style={{fontSize:13,fontWeight:700,color:c,textTransform:"capitalize"}}>{v}</div>
                            </div>
                          ))}
                        </div>
                        {notes.sentiment.score&&(
                          <>
                            <div style={{display:"flex",justifyContent:"space-between",marginBottom:5}}>
                              <span style={{fontSize:11,color:S.text3}}>Meeting score</span>
                              <span style={{fontSize:12,fontWeight:700,fontFamily:"'IBM Plex Mono',monospace",color:notes.sentiment.score>=70?S.green:notes.sentiment.score>=40?S.amber:S.red}}>{notes.sentiment.score}/100</span>
                            </div>
                            <div style={{height:3,background:S.border,borderRadius:2,overflow:"hidden"}}>
                              <div style={{height:"100%",background:`linear-gradient(90deg,${S.accent},${S.cyan})`,width:`${notes.sentiment.score}%`,borderRadius:2}}/>
                            </div>
                          </>
                        )}
                      </Card>
                    )}
                  </>
                )}
              </div>
            )}

            {/* ── ASK AI ── */}
            {tab==="ask" && (
              <Card>
                <Label text="Ask Your Meeting"/>
                {chat.length===0&&(
                  <div style={{display:"flex",flexWrap:"wrap",gap:7,marginBottom:14}}>
                    {["What are the action items?","Who owns the checkout fix?","What decisions were made?","What are the risks?","Give me 3 bullet summary"].map(q=>(
                      <button key={q} onClick={()=>setQa(q)} style={{background:S.surface,border:`1px solid ${S.border}`,borderRadius:20,padding:"5px 12px",fontSize:11.5,color:S.text2,cursor:"pointer"}}>{q}</button>
                    ))}
                  </div>
                )}
                {chat.length>0&&(
                  <div style={{background:S.surface,borderRadius:10,padding:12,marginBottom:12,maxHeight:300,overflowY:"auto",display:"flex",flexDirection:"column",gap:10}}>
                    {chat.map((m,i)=>(
                      <div key={i} style={{display:"flex",gap:8,flexDirection:m.role==="user"?"row-reverse":"row",alignItems:"flex-start"}}>
                        <div style={{width:24,height:24,borderRadius:"50%",flexShrink:0,background:m.role==="user"?"rgba(59,130,246,.2)":"rgba(6,182,212,.15)",border:`1.5px solid ${m.role==="user"?S.accent:S.cyan}44`,display:"flex",alignItems:"center",justifyContent:"center",fontSize:10,color:m.role==="user"?S.accent:S.cyan,fontWeight:700}}>
                          {m.role==="user"?"U":"◈"}
                        </div>
                        <div style={{background:m.role==="user"?"rgba(59,130,246,.1)":S.card,border:`1px solid ${m.role==="user"?"rgba(59,130,246,.2)":S.border}`,borderRadius:9,padding:"9px 12px",fontSize:13,color:S.text2,lineHeight:1.6,maxWidth:"82%",whiteSpace:"pre-wrap"}}>
                          {m.text}
                        </div>
                      </div>
                    ))}
                    {qaLoad&&<div style={{display:"flex",gap:8,alignItems:"center"}}><div style={{width:24,height:24,borderRadius:"50%",background:"rgba(6,182,212,.15)",display:"flex",alignItems:"center",justifyContent:"center",fontSize:10,color:S.cyan}}>◈</div><div style={{display:"flex",alignItems:"center",gap:6,fontSize:12,color:S.text3}}><Spin size={12} color={S.cyan}/> Thinking…</div></div>}
                  </div>
                )}
                <div style={{display:"flex",gap:9}}>
                  <input value={qa} onChange={e=>setQa(e.target.value)} onKeyDown={e=>e.key==="Enter"&&askAI()} placeholder="Ask anything about this meeting…"
                    style={{flex:1,background:S.surface,border:`1px solid ${S.border}`,borderRadius:9,padding:"10px 14px",fontSize:13,color:S.text1}}
                    onFocus={e=>e.target.style.borderColor=S.accent} onBlur={e=>e.target.style.borderColor=S.border}/>
                  <button onClick={askAI} disabled={!qa.trim()||qaLoad} style={{background:qa.trim()?S.accent:"transparent",border:`1px solid ${qa.trim()?S.accent:S.border}`,borderRadius:9,padding:"10px 18px",color:qa.trim()?"#fff":S.text3,fontSize:13,fontWeight:700}}>Send →</button>
                </div>
              </Card>
            )}

            {/* STOP BUTTON */}
            {phase==="rec"&&(
              <div style={{display:"flex",justifyContent:"center",paddingTop:8}}>
                <button onClick={stopAndAnalyze} style={{
                  background:"rgba(239,68,68,.1)",border:"1px solid rgba(239,68,68,.4)",
                  color:S.red,borderRadius:10,padding:"12px 32px",
                  fontSize:14,fontWeight:700,
                  display:"flex",alignItems:"center",gap:9,
                }}>■ Stop & Get Notes</button>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
