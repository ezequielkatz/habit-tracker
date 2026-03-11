import { useState, useEffect, useCallback } from "react";
import { LineChart, Line, XAxis, YAxis, Tooltip, Legend, ResponsiveContainer, CartesianGrid } from "recharts";
import { supabase } from "../supabaseClient";

const DEFAULT_HABITS = [
  { id: "wake", name: "Wake up early", icon: "☀️", goal: 5 },
  { id: "meditation", name: "Meditation", icon: "🧘", goal: 5 },
  { id: "stretching", name: "Stretching", icon: "🤸", goal: 4 },
  { id: "gym", name: "GYM", icon: "🏋️", goal: 4 },
  { id: "read", name: "Read a book", icon: "📚", goal: 5 },
  { id: "podcast", name: "Podcast", icon: "🎙️", goal: 3 },
  { id: "hobbie", name: "Hobbie", icon: "🎨", goal: 2 },
  { id: "finance", name: "Study Finance", icon: "📈", goal: 5 },
  { id: "steps", name: "10.000 steps", icon: "👟", goal: 5 },
];

const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const HABIT_COLORS = ["#c8a96e","#7ec8c8","#c87e7e","#7ec880","#c87ec8","#7e9ec8","#c8b47e","#9ec87e","#c87ea4","#7ebec8"];
const NOTE_THEMES = ["Goal","Achievement","Reflection","Health","Finance","Personal","Idea","Other"];
const ICONS = ["⭐","🔥","💪","📖","🎯","🧠","🏃","💤","🌿","🎵","✍️","🥗","💧","🤝"];

function getMondayOfWeek(offset = 0) {
  const now = new Date();
  const day = now.getDay();
  const diffToMon = day === 0 ? -6 : 1 - day;
  const monday = new Date(now);
  monday.setDate(now.getDate() + diffToMon + offset * 7);
  monday.setHours(0, 0, 0, 0);
  return monday;
}
function getWeekKey(offset = 0) { return getMondayOfWeek(offset).toISOString().slice(0, 10); }
function getWeekNumber(offset = 0) {
  const d = getMondayOfWeek(offset);
  const startOfYear = new Date(d.getFullYear(), 0, 1);
  const dayOfYear = Math.floor((d - startOfYear) / 86400000);
  return Math.ceil((dayOfYear + startOfYear.getDay() + 1) / 7);
}
function getDayDates(offset = 0) {
  const monday = getMondayOfWeek(offset);
  return DAYS.map((_, i) => {
    const d = new Date(monday); d.setDate(monday.getDate() + i);
    return `${String(d.getDate()).padStart(2,"0")}/${String(d.getMonth()+1).padStart(2,"0")}`;
  });
}
function getTodayIndex() { const d = new Date().getDay(); return d === 0 ? 6 : d - 1; }

export default function HabitTracker({ session, onLogout }) {
  const userId = session.user.id;
  const userEmail = session.user.email;

  const [habits, setHabits] = useState([]);
  const [checks, setChecks] = useState({});   // { "weekKey_habitId_dayIdx": true }
  const [notes, setNotes] = useState([]);
  const [dataLoading, setDataLoading] = useState(true);

  const [weekOffset, setWeekOffset] = useState(0);
  const [activeTab, setActiveTab] = useState("board");
  const [newHabitName, setNewHabitName] = useState("");
  const [newHabitIcon, setNewHabitIcon] = useState("⭐");
  const [newHabitGoal, setNewHabitGoal] = useState(5);
  const [editingGoal, setEditingGoal] = useState({});
  const [ytdFilter, setYtdFilter] = useState([]);
  const [noteDate, setNoteDate] = useState(() => new Date().toISOString().slice(0,10));
  const [noteTheme, setNoteTheme] = useState("Goal");
  const [noteText, setNoteText] = useState("");
  const [noteFilter, setNoteFilter] = useState("All");

  // ── LOAD DATA FROM SUPABASE ──
  const loadData = useCallback(async () => {
    setDataLoading(true);
    try {
      const [habitsRes, checksRes, notesRes] = await Promise.all([
        supabase.from("habits").select("*").eq("user_id", userId).order("created_at"),
        supabase.from("checks").select("*").eq("user_id", userId),
        supabase.from("notes").select("*").eq("user_id", userId).order("date", { ascending: false }),
      ]);

      // If user has no habits yet, seed with defaults
      if (!habitsRes.error && habitsRes.data.length === 0) {
        const defaultRows = DEFAULT_HABITS.map(h => ({ user_id: userId, habit_id: h.id, name: h.name, icon: h.icon, goal: h.goal }));
        const { data: inserted } = await supabase.from("habits").insert(defaultRows).select();
        setHabits(inserted || defaultRows);
      } else {
        setHabits(habitsRes.data || []);
      }

      // Convert checks array to flat object for O(1) lookup
      const checksObj = {};
      (checksRes.data || []).forEach(c => { checksObj[`${c.week_key}_${c.habit_id}_${c.day_index}`] = true; });
      setChecks(checksObj);

      setNotes(notesRes.data || []);
    } catch (e) {
      console.error("Load error:", e);
    }
    setDataLoading(false);
  }, [userId]);

  useEffect(() => { loadData(); }, [loadData]);

  const weekKey = getWeekKey(weekOffset);
  const todayIdx = weekOffset === 0 ? getTodayIndex() : -1;
  const dayDates = getDayDates(weekOffset);
  const weekNum = getWeekNumber(weekOffset);

  // ── CHECKS ──
  const getCheck = (hid, d, wk = weekKey) => !!checks[`${wk}_${hid}_${d}`];

  const toggleCheck = async (hid, dayIdx) => {
    const key = `${weekKey}_${hid}_${dayIdx}`;
    const isChecked = !!checks[key];
    // Optimistic update
    setChecks(p => ({ ...p, [key]: !isChecked }));
    if (isChecked) {
      await supabase.from("checks").delete().eq("user_id", userId).eq("week_key", weekKey).eq("habit_id", hid).eq("day_index", dayIdx);
    } else {
      await supabase.from("checks").insert({ user_id: userId, week_key: weekKey, habit_id: hid, day_index: dayIdx });
    }
  };

  const getWeekCount = (hid, wk = weekKey) => DAYS.reduce((s,_,i) => s + (getCheck(hid,i,wk)?1:0), 0);
  const getPct = (hid, wk = weekKey) => { const h = habits.find(x=>x.habit_id===hid||x.id===hid); const g = h?.goal||7; return g===0?0:Math.min(100,Math.round((getWeekCount(hid,wk)/g)*100)); };

  const getStreak = (hid) => {
    let streak = 0;
    for (let w = 0; w <= 52; w++) {
      const wk = getWeekKey(-w);
      const limit = w === 0 ? getTodayIndex() : 6;
      for (let d = limit; d >= 0; d--) {
        if (checks[`${wk}_${hid}_${d}`]) streak++; else return streak;
      }
    }
    return streak;
  };

  // ── HABITS ──
  const addHabit = async () => {
    if (!newHabitName.trim()) return;
    const habit_id = `custom_${Date.now()}`;
    const row = { user_id: userId, habit_id, name: newHabitName.trim(), icon: newHabitIcon, goal: newHabitGoal };
    const { data } = await supabase.from("habits").insert(row).select().single();
    setHabits(p => [...p, data || row]);
    setNewHabitName(""); setNewHabitIcon("⭐"); setNewHabitGoal(5);
  };

  const removeHabit = async (habit_id) => {
    setHabits(p => p.filter(h => h.habit_id !== habit_id));
    await supabase.from("habits").delete().eq("user_id", userId).eq("habit_id", habit_id);
  };

  const updateGoal = async (habit_id, val) => {
    const n = Math.max(1, Math.min(7, parseInt(val) || 1));
    setHabits(p => p.map(h => h.habit_id === habit_id ? { ...h, goal: n } : h));
    await supabase.from("habits").update({ goal: n }).eq("user_id", userId).eq("habit_id", habit_id);
  };

  // ── NOTES ──
  const addNote = async () => {
    if (!noteText.trim()) return;
    const row = { user_id: userId, date: noteDate, theme: noteTheme, text: noteText.trim() };
    const { data } = await supabase.from("notes").insert(row).select().single();
    setNotes(p => [data || row, ...p]);
    setNoteText("");
  };

  const removeNote = async (id) => {
    setNotes(p => p.filter(n => n.id !== id));
    await supabase.from("notes").delete().eq("id", id).eq("user_id", userId);
  };

  // ── YTD ──
  const buildYtdData = () => {
    const cur = getWeekNumber(0);
    return Array.from({ length: cur }, (_, i) => {
      const wn = i + 1;
      const wk = getWeekKey(wn - cur);
      const row = { week: `W${wn}`, overall: habits.length ? Math.round(habits.reduce((s,h)=>s+getPct(h.habit_id||h.id,wk),0)/habits.length) : 0 };
      habits.forEach(h => { row[h.habit_id||h.id] = getPct(h.habit_id||h.id, wk); });
      return row;
    });
  };

  const ytdData = buildYtdData();
  const visibleHabits = ytdFilter.length === 0 ? habits : habits.filter(h => ytdFilter.includes(h.habit_id||h.id));
  const filteredNotes = noteFilter === "All" ? notes : notes.filter(n => n.theme === noteFilter);

  const worstHabit = () => habits.length ? habits.reduce((w,h) => { const hid=h.habit_id||h.id; return getPct(hid)<getPct(w.habit_id||w.id)?h:w; }, habits[0]) : null;
  const overallPct = habits.length ? Math.round(habits.reduce((s,h)=>s+getPct(h.habit_id||h.id),0)/habits.length) : 0;
  const prevOverallPct = habits.length ? Math.round(habits.reduce((s,h)=>s+getPct(h.habit_id||h.id,getWeekKey(weekOffset-1)),0)/habits.length) : 0;

  const TooltipContent = ({ active, payload, label }) => {
    if (!active || !payload?.length) return null;
    return (
      <div style={{ background:"#1a1a1a", border:"1px solid #333", borderRadius:6, padding:"10px 14px", fontSize:11, fontFamily:"'DM Mono',monospace" }}>
        <div style={{ color:"#777", marginBottom:6 }}>{label}</div>
        {payload.map((p,i) => <div key={i} style={{ color:p.color, marginBottom:2 }}>{p.name}: {p.value}%</div>)}
      </div>
    );
  };

  if (dataLoading) return (
    <div style={{ display:"flex", alignItems:"center", justifyContent:"center", minHeight:"100vh", background:"#0d0d0d" }}>
      <div style={{ color:"#555", fontFamily:"'DM Mono',monospace", fontSize:12, letterSpacing:2 }}>LOADING YOUR DATA...</div>
    </div>
  );

  return (
    <div style={{ fontFamily:"'DM Mono',monospace", minHeight:"100vh", background:"#0d0d0d", color:"#f0ede8" }}>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=DM+Mono:wght@300;400;500&family=Playfair+Display:wght@700;900&display=swap');
        *{box-sizing:border-box;margin:0;padding:0;}
        ::-webkit-scrollbar{width:4px}::-webkit-scrollbar-track{background:#1a1a1a}::-webkit-scrollbar-thumb{background:#444;border-radius:2px}
        .tb{background:none;border:none;cursor:pointer;font-family:'DM Mono',monospace;font-size:11px;letter-spacing:2px;text-transform:uppercase;padding:10px 18px;color:#666;transition:color .2s;border-bottom:2px solid transparent}
        .tb.act{color:#f0ede8;border-bottom:2px solid #c8a96e}.tb:hover{color:#aaa}
        .dc{width:36px;height:36px;border-radius:50%;border:1.5px solid #2e2e2e;background:none;cursor:pointer;transition:all .15s;display:flex;align-items:center;justify-content:center;font-size:13px;color:#0d0d0d}
        .dc.ck{background:#c8a96e;border-color:#c8a96e}.dc.tr{border-color:#c8a96e}.dc.ft{opacity:.25;cursor:not-allowed}
        .dc:hover:not(.ft):not(.ck){border-color:#c8a96e55}
        .pb{height:3px;background:#222;border-radius:2px;width:100%}.pf{height:3px;background:#c8a96e;border-radius:2px;transition:width .3s}
        .if{background:#1a1a1a;border:1px solid #333;color:#f0ede8;padding:8px 12px;font-family:'DM Mono',monospace;font-size:12px;border-radius:4px;outline:none}
        .if:focus{border-color:#c8a96e}
        .bg{background:#c8a96e;color:#0d0d0d;border:none;padding:8px 18px;font-family:'DM Mono',monospace;font-size:11px;letter-spacing:1px;text-transform:uppercase;cursor:pointer;border-radius:3px;font-weight:500;transition:opacity .2s}
        .bg:hover{opacity:.85}
        .gh{background:none;border:1px solid #333;color:#888;padding:6px 14px;font-family:'DM Mono',monospace;font-size:11px;cursor:pointer;border-radius:3px;transition:all .2s}
        .gh:hover{border-color:#c8a96e;color:#c8a96e}
        .mc{background:#141414;border:1px solid #222;border-radius:8px;padding:18px 22px}
        .gi{width:52px;background:#1a1a1a;border:1px solid #333;color:#f0ede8;padding:4px 8px;font-family:'DM Mono',monospace;font-size:12px;border-radius:3px;outline:none;text-align:center}
        .gi:focus{border-color:#c8a96e}
        .nb{background:none;border:1px solid #333;color:#888;width:28px;height:28px;border-radius:50%;cursor:pointer;font-size:14px;display:flex;align-items:center;justify-content:center;transition:all .2s}
        .nb:hover{border-color:#c8a96e;color:#c8a96e}.nb:disabled{opacity:.3;cursor:not-allowed}
        .db{background:none;border:none;color:#3a3a3a;cursor:pointer;font-size:13px;transition:color .2s;padding:4px}.db:hover{color:#e06060}
        .ic{background:none;border:1px solid #333;border-radius:4px;padding:6px;cursor:pointer;font-size:16px}
        .ic.si{border-color:#c8a96e;background:#1a1a1a}
        .ch{border:1px solid #333;border-radius:20px;padding:4px 10px;font-size:10px;cursor:pointer;transition:all .15s;background:none;color:#888;font-family:'DM Mono',monospace;letter-spacing:1px}
        select.if{cursor:pointer}
        @keyframes fi{from{opacity:0;transform:translateY(5px)}to{opacity:1;transform:translateY(0)}}
        .fi{animation:fi .22s ease}
      `}</style>

      {/* HEADER */}
      <div style={{ borderBottom:"1px solid #1a1a1a", padding:"22px 32px 0" }}>
        <div style={{ display:"flex", justifyContent:"space-between", alignItems:"flex-end", marginBottom:18 }}>
          <div>
            <div style={{ fontSize:10, letterSpacing:4, color:"#444", textTransform:"uppercase", marginBottom:3 }}>Weekly</div>
            <h1 style={{ fontFamily:"'Playfair Display',serif", fontSize:28, fontWeight:900, letterSpacing:-1, lineHeight:1 }}>Habit Tracker</h1>
          </div>
          <div style={{ display:"flex", alignItems:"center", gap:16 }}>
            {/* Week nav */}
            <div style={{ display:"flex", alignItems:"center", gap:10 }}>
              <button className="nb" onClick={() => setWeekOffset(w=>w-1)}>‹</button>
              <div style={{ textAlign:"center", minWidth:88 }}>
                <div style={{ fontSize:10, letterSpacing:2, color:"#666" }}>{weekOffset===0?"THIS WEEK":weekOffset===-1?"LAST WEEK":`${Math.abs(weekOffset)}W AGO`}</div>
                <div style={{ fontSize:14, color:"#c8a96e", letterSpacing:1, fontWeight:500 }}>Week {weekNum}</div>
              </div>
              <button className="nb" disabled={weekOffset>=0} onClick={() => setWeekOffset(w=>w+1)}>›</button>
            </div>
            {/* User info + logout */}
            <div style={{ display:"flex", alignItems:"center", gap:10, borderLeft:"1px solid #222", paddingLeft:16 }}>
              <div style={{ fontSize:10, color:"#555", maxWidth:160, overflow:"hidden", textOverflow:"ellipsis", whiteSpace:"nowrap" }}>{userEmail}</div>
              <button className="gh" style={{ fontSize:9, padding:"5px 10px", letterSpacing:1 }} onClick={onLogout}>Log out</button>
            </div>
          </div>
        </div>
        <div style={{ display:"flex" }}>
          {[{k:"board",l:"📋 Board"},{k:"goals",l:"🎯 Goals"},{k:"progress",l:"📊 Progress"},{k:"ytd",l:"📈 YTD"},{k:"notes",l:"📝 Notes"}].map(t=>(
            <button key={t.k} className={`tb${activeTab===t.k?" act":""}`} onClick={()=>setActiveTab(t.k)}>{t.l}</button>
          ))}
        </div>
      </div>

      <div style={{ padding:"24px 32px", maxWidth:980, margin:"0 auto" }}>

        {/* ── BOARD ── */}
        {activeTab==="board" && (
          <div className="fi">
            <div style={{ display:"grid", gridTemplateColumns:"188px repeat(7,52px) 64px", gap:2, paddingBottom:10, borderBottom:"1px solid #1e1e1e" }}>
              <div style={{ fontSize:9, letterSpacing:2, color:"#3a3a3a", textTransform:"uppercase" }}>Habit</div>
              {DAYS.map((d,i)=>(
                <div key={d} style={{ width:52, textAlign:"center" }}>
                  <div style={{ fontSize:10, letterSpacing:1, color:i===todayIdx?"#c8a96e":"#4a4a4a", textTransform:"uppercase", fontWeight:i===todayIdx?500:400 }}>{d}</div>
                  <div style={{ fontSize:9, color:i===todayIdx?"#c8a96e99":"#333", marginTop:2 }}>{dayDates[i]}</div>
                </div>
              ))}
              <div style={{ fontSize:9, letterSpacing:1, color:"#3a3a3a", textTransform:"uppercase", textAlign:"center" }}>Done</div>
            </div>
            {habits.map(habit=>{
              const hid = habit.habit_id||habit.id;
              const done = getWeekCount(hid);
              const pct = getPct(hid);
              return (
                <div key={hid} style={{ display:"grid", gridTemplateColumns:"188px repeat(7,52px) 64px", gap:2, alignItems:"center", padding:"8px 0", borderBottom:"1px solid #161616" }}>
                  <div style={{ display:"flex", alignItems:"center", gap:8, paddingRight:8 }}>
                    <span style={{ fontSize:15 }}>{habit.icon}</span>
                    <div style={{ flex:1, minWidth:0 }}>
                      <div style={{ fontSize:11, color:"#ccc", whiteSpace:"nowrap", overflow:"hidden", textOverflow:"ellipsis" }}>{habit.name}</div>
                      <div className="pb" style={{ marginTop:4 }}><div className="pf" style={{ width:`${pct}%` }}/></div>
                    </div>
                  </div>
                  {DAYS.map((_,di)=>{
                    const checked = getCheck(hid,di);
                    const isFuture = weekOffset===0 && di>todayIdx;
                    return (
                      <div key={di} style={{ display:"flex", justifyContent:"center" }}>
                        <button className={`dc${checked?" ck":""}${di===todayIdx&&weekOffset===0?" tr":""}${isFuture?" ft":""}`}
                          onClick={()=>{ if(!isFuture) toggleCheck(hid,di); }}>
                          {checked?"✓":""}
                        </button>
                      </div>
                    );
                  })}
                  <div style={{ textAlign:"center" }}>
                    <span style={{ fontSize:13, color:pct>=100?"#c8a96e":"#777" }}>{done}</span>
                    <span style={{ fontSize:10, color:"#333" }}>/{habit.goal||7}</span>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* ── GOALS ── */}
        {activeTab==="goals" && (
          <div className="fi">
            <div style={{ marginBottom:20 }}>
              <h2 style={{ fontFamily:"'Playfair Display',serif", fontSize:22 }}>Weekly Goals</h2>
              <p style={{ fontSize:11, color:"#555", marginTop:2 }}>Set targets and manage your habits</p>
            </div>
            <div style={{ display:"flex", flexDirection:"column", gap:8, marginBottom:28 }}>
              {habits.map(habit=>{
                const hid=habit.habit_id||habit.id, done=getWeekCount(hid), pct=getPct(hid), isEditing=editingGoal[hid];
                return (
                  <div key={hid} style={{ background:"#141414", border:"1px solid #1e1e1e", borderRadius:8, padding:"14px 18px", display:"flex", alignItems:"center", gap:14 }}>
                    <span style={{ fontSize:20, width:28, textAlign:"center" }}>{habit.icon}</span>
                    <div style={{ flex:1 }}>
                      <div style={{ fontSize:13, color:"#ddd", marginBottom:5 }}>{habit.name}</div>
                      <div style={{ display:"flex", alignItems:"center", gap:10 }}>
                        <div className="pb" style={{ flex:1 }}><div className="pf" style={{ width:`${pct}%` }}/></div>
                        <span style={{ fontSize:10, color:"#555", minWidth:50 }}>{done}/{habit.goal||7} days</span>
                      </div>
                    </div>
                    <div style={{ display:"flex", alignItems:"center", gap:10 }}>
                      <div style={{ textAlign:"center" }}>
                        <div style={{ fontSize:9, letterSpacing:1, color:"#444", textTransform:"uppercase", marginBottom:4 }}>Goal/week</div>
                        {isEditing
                          ? <input className="gi" type="number" min={1} max={7} value={habit.goal||7}
                              onChange={e=>updateGoal(hid,e.target.value)}
                              onBlur={()=>setEditingGoal(p=>({...p,[hid]:false}))} autoFocus/>
                          : <button onClick={()=>setEditingGoal(p=>({...p,[hid]:true}))}
                              style={{ background:"#1a1a1a", border:"1px solid #333", color:"#c8a96e", padding:"4px 12px", borderRadius:3, cursor:"pointer", fontSize:13, fontFamily:"'DM Mono',monospace" }}>
                              {habit.goal||7}d
                            </button>
                        }
                      </div>
                      <span style={{ fontSize:10, letterSpacing:1, padding:"2px 7px", borderRadius:20, fontWeight:500, background:pct>=100?"#1a2a10":"#1a1a1a", color:pct>=100?"#7ec850":"#666", border:`1px solid ${pct>=100?"#3a4a20":"#252525"}` }}>{pct}%</span>
                      <button className="db" onClick={()=>removeHabit(hid)}>✕</button>
                    </div>
                  </div>
                );
              })}
            </div>
            <div style={{ background:"#141414", border:"1px dashed #252525", borderRadius:8, padding:20 }}>
              <div style={{ fontSize:9, letterSpacing:3, color:"#444", textTransform:"uppercase", marginBottom:14 }}>Add new habit</div>
              <div style={{ display:"flex", gap:8, flexWrap:"wrap", marginBottom:12 }}>
                {ICONS.map(ic=><button key={ic} className={`ic${newHabitIcon===ic?" si":""}`} onClick={()=>setNewHabitIcon(ic)}>{ic}</button>)}
              </div>
              <div style={{ display:"flex", gap:10, alignItems:"center" }}>
                <input className="if" style={{ flex:1 }} placeholder="Habit name..." value={newHabitName} onChange={e=>setNewHabitName(e.target.value)} onKeyDown={e=>e.key==="Enter"&&addHabit()}/>
                <div style={{ display:"flex", alignItems:"center", gap:6 }}>
                  <span style={{ fontSize:10, color:"#555" }}>Goal:</span>
                  <input className="gi" type="number" min={1} max={7} value={newHabitGoal} onChange={e=>setNewHabitGoal(parseInt(e.target.value)||1)}/>
                  <span style={{ fontSize:10, color:"#555" }}>days</span>
                </div>
                <button className="bg" onClick={addHabit}>+ Add</button>
              </div>
            </div>
          </div>
        )}

        {/* ── PROGRESS ── */}
        {activeTab==="progress" && (
          <div className="fi">
            <div style={{ marginBottom:20 }}>
              <h2 style={{ fontFamily:"'Playfair Display',serif", fontSize:22 }}>Weekly Progress</h2>
              <p style={{ fontSize:11, color:"#555", marginTop:2 }}>Week {weekNum} · {weekOffset===0?"Current":weekOffset===-1?"Last week":`${Math.abs(weekOffset)}w ago`}</p>
            </div>
            <div style={{ display:"grid", gridTemplateColumns:"repeat(4,1fr)", gap:12, marginBottom:20 }}>
              {[
                { label:"Overall", value:`${overallPct}%`, sub:"completion" },
                { label:"vs last week", value:(()=>{const d=overallPct-prevOverallPct;return `${d>=0?"+":""}${d}pp`;})(), gold:overallPct>=prevOverallPct },
                { label:"Best streak", value:(()=>{if(!habits.length)return"—";const b=habits.reduce((b,h)=>{const s=getStreak(h.habit_id||h.id);return s>b.s?{s,h}:b;},{s:0,h:habits[0]});return`${b.s}d`;})(), sub:(()=>{if(!habits.length)return"";const b=habits.reduce((b,h)=>{const s=getStreak(h.habit_id||h.id);return s>b.s?{s,h}:b;},{s:0,h:habits[0]});return b.h?.name||"";})() },
                { label:"Needs work", value:worstHabit()?.icon||"—", sub:worstHabit()?.name||"—", warn:true },
              ].map((m,i)=>(
                <div key={i} className="mc">
                  <div style={{ fontSize:9, letterSpacing:3, color:"#444", textTransform:"uppercase", marginBottom:8 }}>{m.label}</div>
                  <div style={{ fontSize:26, fontFamily:"'Playfair Display',serif", color:m.warn?"#e07070":m.gold?"#c8a96e":"#f0ede8", lineHeight:1, marginBottom:4 }}>{m.value}</div>
                  {m.sub&&<div style={{ fontSize:10, color:"#444" }}>{m.sub}</div>}
                </div>
              ))}
            </div>
            <div style={{ background:"#141414", border:"1px solid #1e1e1e", borderRadius:8, overflow:"hidden" }}>
              <div style={{ padding:"12px 20px", borderBottom:"1px solid #1a1a1a" }}>
                <span style={{ fontSize:9, letterSpacing:3, color:"#444", textTransform:"uppercase" }}>Habit Breakdown</span>
              </div>
              {habits.map((habit,idx)=>{
                const hid=habit.habit_id||habit.id, pct=getPct(hid), prevPct=getPct(hid,getWeekKey(weekOffset-1)), diff=pct-prevPct, streak=getStreak(hid);
                return (
                  <div key={hid} style={{ display:"grid", gridTemplateColumns:"26px 1fr 80px 60px 60px", alignItems:"center", gap:16, padding:"12px 20px", borderBottom:idx<habits.length-1?"1px solid #161616":"none" }}>
                    <span style={{ fontSize:16 }}>{habit.icon}</span>
                    <div>
                      <div style={{ fontSize:12, color:"#ccc", marginBottom:4 }}>{habit.name}</div>
                      <div className="pb"><div className="pf" style={{ width:`${pct}%`, background:pct>=100?"#7ec850":"#c8a96e" }}/></div>
                    </div>
                    <div style={{ textAlign:"center" }}>
                      <div style={{ fontSize:15, color:pct>=100?"#7ec850":"#f0ede8" }}>{pct}%</div>
                      <div style={{ fontSize:9, color:"#3a3a3a", letterSpacing:1 }}>COMPLETION</div>
                    </div>
                    <div style={{ textAlign:"center" }}>
                      <div style={{ fontSize:13, color:diff>=0?"#7ec850":"#e07070" }}>{diff>=0?"+":""}{diff}pp</div>
                      <div style={{ fontSize:9, color:"#3a3a3a", letterSpacing:1 }}>VS PREV</div>
                    </div>
                    <div style={{ textAlign:"center" }}>
                      <div style={{ fontSize:13, color:"#c8a96e" }}>{streak}d</div>
                      <div style={{ fontSize:9, color:"#3a3a3a", letterSpacing:1 }}>STREAK</div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* ── YTD ── */}
        {activeTab==="ytd" && (
          <div className="fi">
            <div style={{ marginBottom:24 }}>
              <h2 style={{ fontFamily:"'Playfair Display',serif", fontSize:22 }}>Year to Date</h2>
              <p style={{ fontSize:11, color:"#555", marginTop:2 }}>W1 → W{getWeekNumber(0)} · {new Date().getFullYear()}</p>
            </div>
            <div style={{ background:"#141414", border:"1px solid #1e1e1e", borderRadius:8, padding:"20px 24px", marginBottom:20 }}>
              <div style={{ fontSize:9, letterSpacing:3, color:"#555", textTransform:"uppercase", marginBottom:16 }}>Overall avg completion — week by week</div>
              <ResponsiveContainer width="100%" height={200}>
                <LineChart data={ytdData} margin={{ top:4, right:16, left:-20, bottom:0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#1c1c1c"/>
                  <XAxis dataKey="week" tick={{ fontSize:10, fill:"#555", fontFamily:"'DM Mono',monospace" }} axisLine={false} tickLine={false}/>
                  <YAxis domain={[0,100]} tick={{ fontSize:10, fill:"#555", fontFamily:"'DM Mono',monospace" }} axisLine={false} tickLine={false}/>
                  <Tooltip content={<TooltipContent/>}/>
                  <Line type="monotone" dataKey="overall" stroke="#c8a96e" strokeWidth={2} dot={{ r:3, fill:"#c8a96e" }} name="Overall" activeDot={{ r:5 }}/>
                </LineChart>
              </ResponsiveContainer>
            </div>
            <div style={{ background:"#141414", border:"1px solid #1e1e1e", borderRadius:8, padding:"20px 24px" }}>
              <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", marginBottom:12 }}>
                <div style={{ fontSize:9, letterSpacing:3, color:"#555", textTransform:"uppercase" }}>By habit — weekly completion</div>
                {ytdFilter.length>0 && <button className="gh" style={{ fontSize:9, padding:"4px 10px" }} onClick={()=>setYtdFilter([])}>Clear ×</button>}
              </div>
              <div style={{ display:"flex", gap:6, flexWrap:"wrap", marginBottom:16 }}>
                {habits.map((h,i)=>{
                  const hid=h.habit_id||h.id, isActive=ytdFilter.length===0||ytdFilter.includes(hid), col=HABIT_COLORS[i%HABIT_COLORS.length];
                  return (
                    <button key={hid} className="ch" style={{ borderColor:isActive?col:"#2a2a2a", color:isActive?col:"#444", background:isActive?"#0f0f0f":"none" }}
                      onClick={()=>setYtdFilter(p=>p.includes(hid)?p.filter(x=>x!==hid):[...p,hid])}>
                      {h.icon} {h.name}
                    </button>
                  );
                })}
              </div>
              <ResponsiveContainer width="100%" height={250}>
                <LineChart data={ytdData} margin={{ top:4, right:16, left:-20, bottom:0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#1c1c1c"/>
                  <XAxis dataKey="week" tick={{ fontSize:10, fill:"#555", fontFamily:"'DM Mono',monospace" }} axisLine={false} tickLine={false}/>
                  <YAxis domain={[0,100]} tick={{ fontSize:10, fill:"#555", fontFamily:"'DM Mono',monospace" }} axisLine={false} tickLine={false}/>
                  <Tooltip content={<TooltipContent/>}/>
                  <Legend wrapperStyle={{ fontSize:10, fontFamily:"'DM Mono',monospace", paddingTop:12 }}/>
                  {visibleHabits.map((h,i)=>{
                    const hid=h.habit_id||h.id;
                    return <Line key={hid} type="monotone" dataKey={hid} stroke={HABIT_COLORS[habits.indexOf(h)%HABIT_COLORS.length]} strokeWidth={1.5} dot={false} name={`${h.icon} ${h.name}`} activeDot={{ r:4 }}/>;
                  })}
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>
        )}

        {/* ── NOTES ── */}
        {activeTab==="notes" && (
          <div className="fi">
            <div style={{ marginBottom:20 }}>
              <h2 style={{ fontFamily:"'Playfair Display',serif", fontSize:22 }}>Notes</h2>
              <p style={{ fontSize:11, color:"#555", marginTop:2 }}>Goals, ideas, reflections and personal logs</p>
            </div>
            <div style={{ background:"#141414", border:"1px solid #1e1e1e", borderRadius:8, padding:20, marginBottom:20 }}>
              <div style={{ fontSize:9, letterSpacing:3, color:"#444", textTransform:"uppercase", marginBottom:14 }}>New entry</div>
              <div style={{ display:"flex", gap:10, marginBottom:10 }}>
                <input type="date" className="if" value={noteDate} onChange={e=>setNoteDate(e.target.value)} style={{ width:145 }}/>
                <select className="if" value={noteTheme} onChange={e=>setNoteTheme(e.target.value)} style={{ width:130 }}>
                  {NOTE_THEMES.map(t=><option key={t} value={t}>{t}</option>)}
                </select>
              </div>
              <div style={{ display:"flex", gap:10 }}>
                <textarea className="if" style={{ flex:1, resize:"vertical", minHeight:76, lineHeight:1.7 }}
                  placeholder="Write your note... (⌘+Enter to save)"
                  value={noteText} onChange={e=>setNoteText(e.target.value)}
                  onKeyDown={e=>{ if(e.key==="Enter"&&e.metaKey) addNote(); }}/>
                <button className="bg" style={{ alignSelf:"flex-end" }} onClick={addNote}>+ Add</button>
              </div>
            </div>
            <div style={{ display:"flex", gap:6, flexWrap:"wrap", marginBottom:16 }}>
              {["All",...NOTE_THEMES].map(t=>(
                <button key={t} className="ch" style={{ borderColor:noteFilter===t?"#c8a96e":"#2a2a2a", color:noteFilter===t?"#c8a96e":"#555", background:noteFilter===t?"#1e1a0e":"none" }}
                  onClick={()=>setNoteFilter(t)}>{t}</button>
              ))}
            </div>
            {filteredNotes.length===0
              ? <div style={{ textAlign:"center", padding:"48px 0", color:"#333", fontSize:12 }}>No notes yet. Start writing above.</div>
              : <div style={{ display:"flex", flexDirection:"column", gap:8 }}>
                  {filteredNotes.map(note=>{
                    const d=new Date(note.date+"T12:00:00");
                    const fmt=`${String(d.getDate()).padStart(2,"0")}/${String(d.getMonth()+1).padStart(2,"0")}/${d.getFullYear()}`;
                    return (
                      <div key={note.id} style={{ background:"#141414", border:"1px solid #1a1a1a", borderRadius:6, padding:"14px 18px", display:"grid", gridTemplateColumns:"72px 96px 1fr 28px", alignItems:"start", gap:14 }}>
                        <div style={{ fontSize:11, color:"#666", paddingTop:1 }}>{fmt}</div>
                        <span style={{ fontSize:9, letterSpacing:2, padding:"3px 8px", borderRadius:20, textTransform:"uppercase", border:"1px solid #2a2a2a", color:"#888", display:"inline-block", whiteSpace:"nowrap" }}>{note.theme}</span>
                        <div style={{ fontSize:12, color:"#ccc", lineHeight:1.65 }}>{note.text}</div>
                        <button className="db" style={{ justifySelf:"end" }} onClick={()=>removeNote(note.id)}>✕</button>
                      </div>
                    );
                  })}
                </div>
            }
          </div>
        )}
      </div>
    </div>
  );
}
