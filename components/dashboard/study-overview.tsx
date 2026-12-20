"use client";

import Link from "next/link";
import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowRight, Trophy, Zap, CalendarDays, Target, Flag, BookOpen, Flame, Pencil, Bookmark, Play, RotateCcw, Check } from "lucide-react";
import { toast } from "sonner";
import { request, type ApiQuestion } from "@/lib/api-client";
import { drafts, modes, quickLink, readLocal, type Saved } from "@/lib/study";
import type { UserStats, StudyDay, UserProfile } from "@/lib/types";

function Goal({ stats }: { stats: UserStats }) {
  const client = useQueryClient();
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const goal = stats.dailyGoal || 20;
  const count = stats.activity?.find(d => d.date === stats.today)?.answered ?? 0;
  const pct = Math.min(100, 100 * count / goal);
  return (
    <section className="goal-panel">
      <div className="goal-wheel" aria-hidden="true" style={{ background: `conic-gradient(#f6d48d ${pct}%, #ffffff28 0)` }}>
        <strong>{pct === 100 ? <Check/> : count}</strong>
      </div>
      <div>
        <button className="inline-flex items-center gap-2 font-semibold text-sm" onClick={() => setEditing(!editing)} aria-expanded={editing}>
          Daily goal <Pencil size={13}/></button>
        {editing ? <form className="flex items-center gap-1 mt-2" onSubmit={async e => {
          e.preventDefault();
          const target = Number(new FormData(e.currentTarget).get("goal"));
          setBusy(true);
          try {
            await request("/user/goal", { method: "PUT", body: JSON.stringify({ goal: target }) });
            await client.invalidateQueries({ queryKey: ["dashboard"] });
            setEditing(false);
          } catch { toast.error("Couldn’t save your goal. Try again."); }
          finally { setBusy(false); }
        }}>
          <input className="w-16 p-1 rounded bg-background text-foreground" type="number" name="goal" min="1" max="200" defaultValue={goal} aria-label="Daily question goal" required/>
          <button className="text-xs underline p-1" disabled={busy}>Save</button>
        </form> : <><p>{count} / {goal} questions</p>
          <small>{count >= goal ? "Goal reached!" : "Resets at 00:00 UTC"}</small></>}
      </div>
    </section>
  );
}

export function Welcome({ profile, stats }: { profile: UserProfile; stats: UserStats }) {
  const hour = new Date().getHours();
  return <header className="learner-cover study-welcome">
    <div className="welcome-text relative z-10">
      <p className="cover-label"><Flame size={16}/> {stats.currentStreak} day streak <span>·</span> Level {profile.level} <span>·</span> {profile.xp.toLocaleString()} XP</p>
      <h1 className="cover-title">Good {hour < 12 ? "morning" : hour < 18 ? "afternoon" : "evening"}, {profile.name.split(" ")[0]}.</h1>
      <div className="flex items-center flex-wrap gap-x-5 gap-y-2 mt-6">
        <Link className="cover-action" href="/quiz/stream"><BookOpen size={17}/> Build a quiz</Link>
        <Link className="flex gap-2 items-center text-sm font-semibold" href={quickLink("General Knowledge")}><Zap size={17}/> Quick 5</Link>
      </div>
    </div>
    <svg className="trail" viewBox="0 0 510 236" fill="none" aria-hidden="true">
      <circle cx="247" cy="91" r="58" fill="#f5ce83"/>
      <path d="M0 236 112 126 145 144 245 60 320 143 385 108 510 228V236" fill="#729584"/>
      <path d="m193 104 52-44 49 55-36-21-7 10-12-18-18 17 3-12Z" fill="#deead5"/>
      <path d="M0 236 75 204 167 137 249 191 350 125 510 180V236" fill="#436f60"/>
      <path d="M0 236Q127 180 214 204T390 170L510 166V236" fill="#183e34"/>
      <path d="M191 236c-25-24 118-21 70-41s-113-27-94-58M167 137V86" stroke="#f7da9c" strokeWidth="2.6" strokeDasharray="5 5"/>
      <path d="M166 86h3v51h-3zm3 0 33 10-33 10Z" fill="#f4b16e"/>
      <path d="M69 88q10-4 16 3 4-8 15-9m198-48q10-5 16 2 4-7 13-9" stroke="#c2d9c6" strokeWidth="2"/>
    </svg>
    <Goal stats={stats}/>
  </header>;
}

export function NextSteps({ uid, stats }: { uid: string; stats: UserStats }) {
  const [sessions] = useState(() => drafts(uid));
  const [saved] = useState(() => readLocal<Saved[]>(uid, "bookmarks", []));
  const { data: missed } = useQuery({
    queryKey: ["revision", uid], queryFn: () => request<ApiQuestion[]>("/study/revision"),
    enabled: stats.totalQuizzes > 0,
  });
  const topic = stats.weakConcepts?.[0];
  const draft = sessions[0];
  const href = draft ? "/quiz/play?resume=" + draft.id : topic ? quickLink(topic.category) : "/quiz/stream";
  return <section className="learner-panel next-steps">
    <div className="flex items-center gap-4 min-w-0">
      <span className="quest-symbol shrink-0" data-subject="general_knowledge">{draft ? <Play size={21}/> : <Target size={22}/>}</span>
      <div className="min-w-0">
        <p className="page-kicker">{draft ? "Continue learning" : topic ? "Recommended practice" : "Your next step"}</p>
        <h2 className="panel-heading truncate">{draft ? draft.topics.join(", ") : topic?.category || (stats.totalQuizzes ? "Try a new topic" : "Take your first quiz")}</h2>
        <p className="text-sm text-muted-foreground mt-1">{draft ?
          `${modes[draft.mode]} · ${draft.choices.filter(v => v >= 0).length} of ${draft.questions.length} answered on this device`
          : topic ? `You got ${topic.score} of ${topic.total} right. Try five more questions.` : "Choose your subject, difficulty and pace."}</p>
      </div>
    </div>
    <div className="flex flex-wrap gap-4 items-center">
      {!!missed?.length && <Link className="study-link" href="/quiz/play?mode=revision&timer=0&count=10"><RotateCcw size={16}/>Revise mistakes ({missed.length})</Link>}
      <Link className="study-button" href={href}>{draft ? draft.pending ? "Retry saving" : "Resume quiz" : topic ? "Practice now" : "Choose topic"} <ArrowRight size={16}/></Link>
    </div>
    {(sessions.length > 1 || saved.length > 0) && <details className="basis-full text-sm">
      <summary className="cursor-pointer font-medium">Saved on this device · {sessions.length} {sessions.length === 1 ? "quiz" : "quizzes"} · {saved.length} {saved.length === 1 ? "bookmark" : "bookmarks"}</summary>
      {sessions.map(d => <Link key={d.id} className="flex items-center gap-2 py-3 underline" href={"/quiz/play?resume=" + d.id}><Play size={14}/>{d.topics.join(", ")} · {modes[d.mode]}</Link>)}
      {saved.map(q => <details key={q._id} className="py-2 border-t border-border"><summary className="cursor-pointer"><Bookmark size={14} className="inline"/> {q.question}</summary>
        <ol className="list-[upper-alpha] pl-8 py-2">{q.options.map((o,i) => <li key={i}>{o}</li>)}</ol>
        <Link className="study-link" href={quickLink(q.topic || "General")}>Practice this topic →</Link>
      </details>)}
    </details>}
  </section>;
}

function accuracy(days: StudyDay[]) {
  const n = days.reduce((s, d) => s + d.questions, 0);
  return n ? Math.round(100 * days.reduce((s,d) => s + d.correct, 0) / n) : null;
}
function dateName(d: StudyDay, short = false) {
  return new Date(d.date).toLocaleDateString("en-US", { timeZone: "UTC", ...(short ? { weekday: "short" } : { month: "short", day: "numeric" }) });
}
export function Activity({ stats }: { stats: UserStats }) {
  const [metric, setMetric] = useState<"quizzes" | "accuracy">("quizzes");
  const end = Date.parse(stats.today) || Date.now();
  const byDay = new Map(stats.activity?.map(d => [d.date, d]));
  const days = Array.from({ length: 91 }, (_, i) => {
    const date = new Date(end - (90 - i) * 86400000).toISOString().slice(0, 10);
    return byDay.get(date) ?? { date, correct: 0, questions: 0, quizzes: 0, answered: 0 };
  });
  const week = days.slice(-7);
  const previous = accuracy(days.slice(-14,-7));
  const current = accuracy(week);
  const delta = current !== null && previous !== null ? current - previous : null;
  const peak = metric === "accuracy" ? 100 : Math.max(1, ...week.map(d => d.quizzes));
  const [detail, setDetail] = useState("");
  const [active, setActive] = useState(90);
  return <section className="learner-panel space-y-5">
    <div className="flex justify-between gap-3 flex-wrap items-center">
      <h2 className="panel-heading">Last 7 days</h2>
      <div className="study-switch">{(["quizzes","accuracy"] as const).map(m => <button key={m} aria-pressed={metric === m} onClick={() => setMetric(m)}>{m === "quizzes" ? "Quizzes" : "Accuracy"}</button>)}</div>
    </div>
    <div className="week-plot">{week.map(d => {
      const value = metric === "accuracy" ? accuracy([d]) : d.quizzes;
      return <div key={d.date} title={dateName(d)}>
        <b>{value === null ? "–" : value + (metric === "accuracy" ? "%" : "")}</b>
        <span><i style={{height: (value || 0) / peak * 100 + "%"}}/></span>
        {dateName(d, true)}
      </div>;
    })}</div>
    <p className="text-sm text-muted-foreground">{current === null ? "Complete a quiz to start this week’s graph." :
      `${current}% accuracy over the last 7 days. ` + (delta === null ? "A comparison will appear after another week of practice." :
        delta === 0 ? "Unchanged from the prior week." : `${Math.abs(delta)} percentage points ${delta > 0 ? "higher" : "lower"} than the prior week.`)}</p>
    <div className="border-t border-border pt-4">
      <h3 className="flex gap-2 items-center font-semibold text-sm"><CalendarDays size={16}/> {days.filter(d => d.quizzes).length} active days in 13 weeks</h3>
      <div className="study-map" role="group" aria-label="Activity by day. Use the arrow keys to explore.">{days.map((d,index) => {
        const label = dateName(d) + " · " + d.answered + " answered · " + d.quizzes + " quizzes";
        return <button key={d.date} tabIndex={active === index ? 0 : -1} onKeyDown={e => {
          const move = { ArrowLeft: -7, ArrowRight: 7, ArrowUp: -1, ArrowDown: 1 }[e.key];
          if (!move) return;
          e.preventDefault();
          const next = index + move;
          (e.currentTarget.parentElement?.children[next] as HTMLElement | undefined)?.focus();
        }} title={label} aria-label={label} data-count={Math.min(4, d.quizzes)} onFocus={() => {setActive(index); setDetail(label);}} onMouseEnter={() => setDetail(label)} onClick={() => setDetail(label)}/>;
      })}</div>
      <p className="text-xs text-muted-foreground" aria-live="polite">{detail || "Select a day for details. Darker squares mean more quizzes."}</p>
    </div>
  </section>;
}

export function Highlights({ stats, profile }: { stats: UserStats; profile: UserProfile }) {
  const weak = stats.weakConcepts ?? [];
  const strong = stats.categoryPerformance.filter(t => t.percentage >= 70 && t.total > 0).slice(0,3);
  const goals = [
    { label: "First Steps", value: stats.totalQuizzes, goal: 1 },
    { label: "Week Warrior", value: stats.bestStreak, goal: 7 },
    { label: "Flawless", value: stats.bestScore, goal: 100 },
    { label: "Mastery", value: profile.level, goal: 10 },
  ];
  const next = goals.find(g => g.value < g.goal);
  return <section className="learner-panel">
    <h2 className="panel-heading">Practice insights</h2>
    <div className="highlights">
      {[{ title: "Needs practice", items: weak }, { title: "Strongest concepts", items: strong }].map(({ title, items }) => <div key={title}>
        <h3>{title}</h3>
        {!items.length && <p className="text-sm text-muted-foreground">{stats.totalQuizzes ? title === "Needs practice" ? "No concepts below 70%." : "Reach 70% to see strengths here." : "Complete a custom quiz to see your concepts."}</p>}
        {items.map(c => <Link key={c.category} href={quickLink(c.category)} className="concept-line"><span>{c.category}</span><b>{c.percentage}%</b><ArrowRight size={14}/></Link>)}
      </div>)}
      <div>
        <h3><Trophy size={16}/>Personal bests</h3>
        <p className="text-sm">{stats.totalQuizzes ? stats.bestScore + "% high score" : "No scores yet"} · {stats.bestStreak} day streak</p>
        <h3 className="mt-5"><Flag size={15}/>{next ? "Next badge" : "Badges complete"}</h3>
        <p className="text-sm">{next ? `${next.label} · ${next.value} / ${next.goal}` : "All four achievements unlocked"}</p>
        <progress className="w-full h-2 accent-primary" aria-label="Achievement progress" value={next?.value ?? 1} max={next?.goal ?? 1}/>
        <p className="text-xs text-muted-foreground mt-2">{Math.max(0, profile.xpToNextLevel - profile.xp)} XP to level {profile.level+1}</p>
      </div>
    </div>
  </section>;
}
