"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { ArrowLeft, ArrowRight, Award, BookOpen, ChartNoAxesColumn, Check, ChevronDown, Clock3, Download, Flame, Loader2, Minus, Share2, Timer, Trophy, X, Zap } from "lucide-react";
import { toast } from "sonner";
import { getHistory, getQuizAttemptById } from "@/lib/api-client";
import { summarize, type AttemptReport, type Summary } from "@/lib/quiz-report";
import { useAuth } from "@/components/providers/auth-provider";
import { modes } from "@/lib/study";
import { AnswerReview } from "./answer-review";
import { ShareCard } from "./share-card";
import "./results.css";

export function ResultPage({ id }: { id: string }) {
  const { user } = useAuth();
  const report = useQuery({
    queryKey: ["attempt", user?.uid, id],
    enabled: !!user,
    queryFn: async () => {
      const key = id === "latest" ? (await getHistory(1)).items[0]?.id : id;
      return key ? getQuizAttemptById(key) : null;
    },
    retry: 1,
  });
  if (report.isPending) return <div role="status" className="status-panel"><Loader2 className="animate-spin"/>Loading results…</div>;
  if (!report.data) return <section className="learner-panel status-panel mx-auto max-w-md my-12">
    <h1 className="panel-heading">{report.isError ? "Couldn’t load this result" : "No quizzes yet"}</h1>
    {report.isError && <button onClick={() => report.refetch()} className="study-button">Try again</button>}
    <Link href={report.isError ? "/profile" : "/quiz"} className="study-link">{report.isError ? "Quiz history" : "Choose a quiz"}</Link>
  </section>;
  return <Report key={report.data._id} attempt={report.data}/>;
}

function Breakdown({ data }: { data: Summary }) {
  const [byLevel, setLevel] = useState(false);
  const groups = byLevel ? data.byLevel : data.byTopic;
  return <section className="report-box">
    <div className="report-line">
      <h2>Accuracy</h2>
      <div className="study-switch" role="group" aria-label="Accuracy breakdown">
        <button aria-pressed={!byLevel} onClick={() => setLevel(false)}>Topic</button>
        <button aria-pressed={byLevel} onClick={() => setLevel(true)}>Difficulty</button>
      </div>
    </div>
    <div className="accuracy-bars" aria-live="polite">
      {groups.map(row => <div key={row.name}>
        <div className="report-line"><span>{row.name}</span><small>{row.correct}/{row.count} <b>{row.percent}%</b></small></div>
        <div className="accuracy-track"><i style={{width: row.percent + "%"}} data-low={row.percent < 60}/></div>
      </div>)}
      {!groups.length && <p className="report-muted">No breakdown recorded.</p>}
    </div>
    <p className="report-muted">Accuracy includes skipped questions.</p>
  </section>;
}

function Progress({ attempt: a }: { attempt: AttemptReport }) {
  const receipt = a.receipt;
  if (a.replay) return <section className="report-box">
    <h2>Practice replay</h2>
    <p className="report-muted">Your first score, XP and daily streak are unchanged. This replay is available until you leave.</p>
    <Link className="study-link" href={"/result/" + a._id}>View your first result <ArrowRight size={16}/></Link>
  </section>;
  return <section className="report-box">
    <div className="report-line"><h2>Progress</h2>
      {receipt && <strong className="xp-bonus"><Zap size={15}/> +{receipt.xpAwarded} XP</strong>}
    </div>
    {receipt ? <div>
      <div className="report-line">
        <strong>{receipt.levelChange > 0 ? "Level up · " : ""}Level {receipt.newLevel}</strong>
        {receipt.totalXp != null && <small>{receipt.totalXp.toLocaleString()} total XP</small>}
      </div>
      {receipt.totalXp != null && <>
        <div className="accuracy-track"><i style={{width: receipt.totalXp % 100 + "%"}}/></div>
        <p className="report-muted">{100 - receipt.totalXp % 100} XP to level {receipt.newLevel + 1} at completion</p>
      </>}
      {receipt.streak != null && <p className="report-inline text-sm mt-3"><Flame size={16}/> {receipt.streak}-day streak · Best {receipt.bestStreak} days</p>}
    </div> : <p className="report-muted">XP and level weren’t recorded for this attempt.</p>}
    {!!a.badges?.length && <div className="badge-list">
      <p className="report-label"><Award size={16}/>Unlocked this quiz</p>
      <div>{a.badges.map(b => <span key={b}><Trophy size={15}/>{b}</span>)}</div>
    </div>}
  </section>;
}

export function Report({ attempt: a }: { attempt: AttemptReport }) {
  const { user } = useAuth();
  const [share, setShare] = useState(false);
  const [exporting, setExporting] = useState(false);
  const data = summarize(a);
  const { label, correct, incorrect, skipped, time, average, delta, focus } = data;
  const mode = a.replay ? "Daily replay" : a.mode === "daily" ? "Daily quest" : modes[a.mode as keyof typeof modes] || "Quiz";
  async function download() {
    setExporting(true);
    try {
      const { downloadReport } = await import("@/lib/report-pdf");
      await downloadReport(a, data);
    } catch { toast.error("Couldn’t create the PDF. Please retry."); }
    finally { setExporting(false); }
  }
  return <div className="results">
    <nav className="report-line report-toolbar" aria-label="Result actions">
      <Link className="report-inline" href="/dashboard"><ArrowLeft size={17}/> Dashboard</Link>
      <div className="report-inline">
        <button onClick={download} disabled={exporting}>{exporting ? <Loader2 className="animate-spin" size={16}/> : <Download size={16}/>} {exporting ? "Preparing…" : "Download PDF"}</button>
        <button onClick={() => setShare(true)}><Share2 size={16}/> Share</button>
      </div>
    </nav>
    <header className="result-cover learner-cover">
      <div className="score-ring" role="img" aria-label={a.score + "% score"}>
        <svg viewBox="0 0 120 120" aria-hidden="true">
          <circle cx="60" cy="60" r="53" stroke="#ffffff28"/>
          <circle cx="60" cy="60" r="53" stroke="#f5d294" strokeLinecap="round" pathLength={100} strokeDasharray={a.score + " 100"} opacity={a.score ? 1 : 0}/>
        </svg>
        <strong>{a.score}%</strong><span>Score</span>
      </div>
      <div className="score-head">
        <p className="cover-label"><ChartNoAxesColumn size={15}/>{mode} · {data.date}</p>
        <h1><span className="sr-only">Quiz results for </span>{label}</h1>
        <p>{correct} of {a.totalQuestions} correct</p>
        {delta !== null ? <p className="comparison">{!delta ? "Same score as last time" : (delta > 0 ? "+" : "") + delta + " percentage points"} · Previous {a.previous?.score}%</p>
          : !a.replay && <p className="comparison">First recorded score for this topic set</p>}
      </div>
      <div className="score-time">
        <div><Clock3 size={18}/><span>Active time</span><strong>{time}</strong></div>
        <div><Timer size={18}/><span>Per question</span><strong>{average}</strong></div>
      </div>
    </header>
    <div className="score-counts">
      <div><Check/><strong>{correct}</strong> Correct</div>
      <div><X/><strong>{incorrect}</strong> Incorrect</div>
      <div><Minus/><strong>{skipped}</strong> Skipped</div>
    </div>
    <div className="report-grid">
      <Breakdown data={data}/>
      <Progress attempt={a}/>
    </div>
    <section className="report-next">
      <div>
        <p className="report-label"><BookOpen size={16}/> Recommended next</p>
        <h2>{focus.length ? "Practice " + focus[0] : a.score === 100 ? "Try a harder set" : "Keep practicing"}</h2>
        <p className="report-muted">{focus.length > 1 ? "Also covers " + focus.slice(1).join(", ") + "." : focus.length ? "Try fresh questions on a concept you missed." : "Continue with a new practice quiz."}</p>
      </div>
      <Link className="study-button" href={data.next} prefetch={false}>{focus.length ? "Practice missed concepts" : "Start practice"}<ArrowRight size={17}/></Link>
    </section>
    <a href="#review" className="review-jump">Review answers <ChevronDown size={16}/></a>
    {user && <AnswerReview key={a._id} attempt={a} uid={user.uid}/>}
    <footer className="report-line"><Link href="/profile" className="study-link">Quiz history</Link><Link href="/quiz/stream" className="study-link">Build another quiz <ArrowRight size={16}/></Link></footer>
    {share && <ShareCard report={a} data={data} close={() => setShare(false)}/>}
  </div>;
}
