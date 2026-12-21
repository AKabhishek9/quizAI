"use client";

import { useEffect, useRef, useState } from "react";
import { useActiveTime } from "@/hooks/use-active-time";
import { useRouter } from "next/navigation";
import { ArrowLeft, ArrowRight, Bookmark, Check, CircleAlert, Clock3, Flag, Maximize, Minimize, Save, Strikethrough, Type, Volume2, VolumeX, X } from "lucide-react";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { modes, readLocal, saveLocal, saveDraft, type Draft, type Feedback, type Saved } from "@/lib/study";
import { request } from "@/lib/api-client";
import { QuestionText } from "./question-text";

function replace<T>(values: T[], i: number, value: T) {
  return values.map((v, j) => i === j ? value : v);
}
function toggle(list: number[], i: number) {
  return list.includes(i) ? list.filter(j => j !== i) : [...list, i];
}
function remaining(end: number) {
  return Math.max(0, Math.ceil((end - Date.now()) / 1000));
}
function clock(n: number) {
  return Math.floor(n / 60) + ":" + String(n % 60).padStart(2,"0");
}

interface PlayerProps {
  uid: string;
  session: Draft;
  update: (draft: Draft) => void;
  finish: (draft: Draft) => void;
  opponentDone?: boolean;
}

export function StudyPlayer({ uid, session: d, update, finish, opponentDone }: PlayerProps) {
  const router = useRouter();
  const activeTime = useActiveTime(!d.pending, d.activeMs);
  const root = useRef<HTMLDivElement>(null);
  const audio = useRef<AudioContext | null>(null);
  const [focused, setFocused] = useState(false);
  const [large, setLarge] = useState(false);
  const [sound, setSound] = useState(false);
  const [eliminate, setEliminate] = useState(false);
  const [checking, setChecking] = useState(false);
  const [dialog, setDialog] = useState<"submit" | "report" | null>(null);
  const [reporting, setReporting] = useState(false);
  const [saved, setSaved] = useState(() => readLocal<Saved[]>(uid, "bookmarks", []));
  const [now, setNow] = useState(Date.now);
  const { index: i, mode, questions, choices, feedback, flags } = d;
  const q = questions[i];
  const total = questions.length;
  const count = choices.filter(v => v >= 0).length;
  const checked = feedback[i];
  const isLast = i === total - 1;
  const survival = mode === "survival";
  const duel = mode === "duel";
  const instant = ["practice", "revision", "survival"].includes(mode);
  const timed = !!d.deadline;
  const seconds = timed ? Math.max(0, Math.ceil((d.deadline - now) / 1000)) : 0;
  const expired = timed && !seconds;
  const locked = !!checked || checking || expired;
  const crossed = d.eliminated[i];
  const isSaved = saved.some(s => s._id === q._id);
  const lost = survival && (expired || (checked && checked.answer !== choices[i]));
  const final = lost || isLast;
  const shouldCheck = instant && !checked && !expired && choices[i] >= 0;

  useEffect(() => {
    if (!d.deadline || d.pending) return;
    const tick = () => setNow(Date.now());
    tick();
    const interval = setInterval(tick, 300);
    document.addEventListener("visibilitychange", tick);
    return () => {
      clearInterval(interval);
      document.removeEventListener("visibilitychange", tick);
    };
  }, [d.deadline, d.pending]);

  useEffect(() => {
    if (expired && !d.seconds && !d.pending) {
      if (document.fullscreenElement) void document.exitFullscreen();
      finish({ ...d, activeMs: activeTime() });
    }
  }, [expired, d, finish, activeTime]);

  useEffect(() => {
    const onFullscreen = () => setFocused(!!document.fullscreenElement);
    document.addEventListener("fullscreenchange", onFullscreen);
    return () => {
      document.removeEventListener("fullscreenchange", onFullscreen);
      void audio.current?.close();
    };
  }, []);

  function patch(values: Partial<Draft>) { update({ ...d, ...values, savedAt: Date.now(), activeMs: activeTime() }); }
  function beep() {
    if (!sound || !audio.current) return;
    const ctx = audio.current;
    const wave = ctx.createOscillator();
    const gain = ctx.createGain();
    wave.frequency.value = 540;
    gain.gain.setValueAtTime(.04, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(.0001, ctx.currentTime + .12);
    wave.connect(gain).connect(ctx.destination);
    wave.start();
    wave.stop(ctx.currentTime + .13);
  }
  function pick(option: number) {
    if (locked || !q.options[option] || (timed && Date.now() >= d.deadline)) return;
    if (eliminate) {
      patch({ eliminated: replace(d.eliminated, i, toggle(crossed, option)),
        choices: choices[i] === option ? replace(choices, i, -1) : choices });
      return;
    }
    if (crossed.includes(option)) return;
    beep();
    patch({ choices: replace(choices, i, option) });
  }
  function go(index: number) {
    if (checking || index === i || index < 0 || index >= total) return;
    if (survival && (!checked || lost || index !== i + 1)) return;
    const time = Date.now();
    const left = d.seconds && !checked ? replace(d.remaining, i, remaining(d.deadline)) : d.remaining;
    const deadline = d.seconds ? feedback[index] ? 0 : time + left[index] * 1000 : d.deadline;
    setNow(time);
    setEliminate(false);
    setDialog(null);
    patch({ index, remaining: left, deadline });
    if (focused) root.current?.scrollTo(0, 0);
    else root.current?.scrollIntoView({ block: "start" });
  }
  async function advance() {
    if (checking) return;
    if (shouldCheck) {
      setChecking(true);
      try {
        const info = await request<Feedback>("/study/check", { method: "POST", body: JSON.stringify({ questionId: q._id, choice: choices[i] }) });
        patch({ feedback: replace(feedback, i, info), deadline: 0 });
        setEliminate(false);
        beep();
      } catch { toast.error("Couldn’t check that answer. Please retry."); }
      finally { setChecking(false); }
      return;
    }
    if (survival && !checked && !expired) return;
    if (final) setDialog("submit");
    else go(i + 1);
  }
  function bookmark() {
    const items = isSaved ? saved.filter(s => s._id !== q._id) : [{ _id: q._id, question: q.question, topic: q.topic, options: q.options }, ...saved];
    if (saveLocal(uid, "bookmarks", items)) {
      setSaved(items);
      toast.success(isSaved ? "Bookmark removed" : "Bookmarked on your dashboard");
    } else toast.error("Couldn’t save the bookmark on this device.");
  }
  async function fullscreen() {
    if (document.fullscreenElement) { await document.exitFullscreen(); return; }
    if (!focused && document.documentElement.requestFullscreen) {
      try { await document.documentElement.requestFullscreen(); } catch { /* CSS focus mode also works on mobile. */ }
    }
    setFocused(!focused);
  }
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (dialog || e.repeat || e.ctrlKey || e.altKey || e.metaKey || checking) return;
      if (e.key === "ArrowLeft") go(i - 1);
      else if (e.key === "ArrowRight") void advance();
      else if (/^[1-6]$/.test(e.key)) pick(Number(e.key) - 1);
      else if (e.key.toLowerCase() === "f" && !survival) patch({ flags: toggle(flags, i) });
      else if (e.key.toLowerCase() === "b") bookmark();
      else if (e.key === "Escape") setFocused(false);
      else return;
      e.preventDefault();
    }
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  });

  const label = checking ? "Checking…" : shouldCheck ? "Check answer" : final ? "Finish quiz" : choices[i] < 0 && !expired ? "Skip" : "Next question";
  return <div ref={root} className={`play-shell ${focused ? "play-focus" : ""} ${large ? "play-large" : ""}`}>
    <header className="play-header">
      {duel ? <span className="study-link">{opponentDone ? "Opponent finished" : "Live round"}</span> :
        <button disabled={checking} onClick={() => {
          if (!saveDraft(uid, { ...d, activeMs: activeTime() })) { toast.error("Can’t save to this device. Keep the quiz open."); return; }
          if (document.fullscreenElement) void document.exitFullscreen();
          router.push("/dashboard");
        }}><Save size={17}/> Save & exit</button>}
      <div className="play-tools">
        <button title="Larger text" aria-label="Larger text" aria-pressed={large} onClick={() => setLarge(!large)}><Type size={18}/></button>
        <button title="Sound effects" aria-label="Sound effects" aria-pressed={sound} onClick={() => {
          if (!sound) {
            if (!window.AudioContext) { toast.error("Sound isn’t supported in this browser."); return; }
            audio.current ??= new AudioContext();
            void audio.current.resume();
          }
          setSound(!sound);
        }}>{sound ? <Volume2 size={18}/> : <VolumeX size={18}/>}</button>
        <button aria-label="Focus mode" title="Focus mode" aria-pressed={focused} onClick={fullscreen}>{focused ? <Minimize size={18}/> : <Maximize size={18}/>}</button>
      </div>
    </header>
    <div className="play-grid">
      <section className="question-sheet">
        <div className="play-counter">
          <span>{modes[mode]} · {i+1} / {total}</span>
          {timed && <strong role="timer" className={seconds <= 10 ? "text-destructive" : ""}><Clock3 size={16}/>{clock(seconds)}</strong>}
        </div>
        <progress className="w-full h-2 my-4 accent-primary" value={count} max={total} aria-label="Questions answered"/>
        <p className="question-meta">{q.topic || d.stream}</p>
        <h1 className="question-title" aria-live="polite"><QuestionText text={q.question}/></h1>
        <div className="answer-grid" role="group" aria-label="Answer options">
          {q.options.map((text, j) => {
            const selected = choices[i] === j;
            const right = checked?.answer === j;
            const state = right ? "correct" : selected ? checked ? "wrong" : "selected" : crossed.includes(j) ? "crossed" : "";
            return <button key={j} className="play-option" data-state={state} aria-pressed={selected}
              disabled={locked || (!eliminate && crossed.includes(j))} onClick={() => pick(j)}>
              <b>{String.fromCharCode(65+j)}</b><span><QuestionText text={text}/></span>
              {right || selected ? state === "wrong" ? <X size={19}/> : <Check size={19}/> : null}
            </button>;
          })}
        </div>
        {checked && <div className="study-feedback" role="status"><strong>{checked.answer === choices[i] ? "Correct" : "Correct answer · " + String.fromCharCode(65+checked.answer)}</strong>
          {checked.explanation && <p><QuestionText text={checked.explanation}/></p>}</div>}
        {expired && d.seconds > 0 && <p className="study-feedback" role="status">{choices[i] >= 0 ? "Time’s up. Your answer is locked." : "Time’s up. This question will count as skipped."}</p>}
        <div className="play-tools play-marks">
          {!survival && <button disabled={checking} title="Flag for review (F)" aria-pressed={flags.includes(i)} onClick={() => patch({ flags: toggle(flags,i) })}><Flag size={16}/>{flags.includes(i) ? "Flagged" : "Flag"}</button>}
          <button aria-pressed={isSaved} onClick={bookmark} title="Bookmark (B)"><Bookmark size={16}/>Bookmark</button>
          {!locked && <button aria-pressed={eliminate} onClick={() => setEliminate(!eliminate)}><Strikethrough size={16}/>Eliminate</button>}
          <button onClick={() => setDialog("report")}><CircleAlert size={16}/>Report</button>
        </div>
        {eliminate && !locked && <p className="text-xs text-muted-foreground">Tap an option to cross it out or restore it. Turn off Eliminate to answer.</p>}
        <div className="session-actions">
          {!survival && <button className="study-link p-2" disabled={!i || checking} onClick={() => go(i-1)}><ArrowLeft size={17}/>Previous</button>}
          <button className="study-button ml-auto" disabled={checking || !!(survival && choices[i] < 0 && !expired)} onClick={advance}>{label}<ArrowRight size={17}/></button>
        </div>
      </section>
      <aside className="play-nav">
        <p className="cover-label">{duel ? "Head to head" : "Session progress"}</p>
        <h2>{count} of {total} answered</h2>
        <div className="number-grid">{questions.map((question, j) =>
          <button key={question._id} aria-label={`Question ${j+1}${flags.includes(j) ? ", flagged" : ""}${choices[j] >= 0 ? ", answered" : ""}`}
            aria-current={i === j ? "step" : undefined} data-done={choices[j] >= 0} disabled={survival || checking} onClick={() => go(j)}>
            {j+1}{flags.includes(j) && <Flag size={10}/>}
          </button>)}</div>
        {!survival && <div className="flex flex-wrap gap-3 text-sm">
          <button disabled={!flags.length} onClick={() => go(flags.find(n => n > i) ?? flags[0])}>⚑ {flags.length} flagged</button>
          <button disabled={count === total} onClick={() => go(choices.indexOf(-1))}>{total-count} unanswered</button>
        </div>}
        <p className="rail-note">{survival ? "Keep answering correctly to stay in the game." : "1–6 to select · ← → to navigate · F to flag · B to bookmark"}</p>
        {!duel && <p className="text-xs text-emerald-100">Up to five quizzes save on this device for seven days. Timers keep running while away.</p>}
        {!survival && <button className="finish-link" disabled={checking} onClick={() => setDialog("submit")}>Finish quiz</button>}
      </aside>
    </div>
    <Dialog open={!!dialog} onOpenChange={open => { if (!open) setDialog(null); }}>
      <DialogContent>
        <DialogHeader><DialogTitle>{dialog === "report" ? "Report a question" : "Submit your answers?"}</DialogTitle></DialogHeader>
        {dialog === "report" ? <form className="grid gap-4" onSubmit={async e => {
          e.preventDefault();
          const reason = new FormData(e.currentTarget).get("reason");
          setReporting(true);
          try {
            await request("/study/report", { method: "POST", body: JSON.stringify({ questionId: q._id, reason }) });
            toast.success("Question reported for review.");
            setDialog(null);
          } catch { toast.error("Couldn’t send your report. Try again."); }
          finally { setReporting(false); }
        }}>
          <textarea required name="reason" minLength={2} maxLength={500} aria-label="Report reason" className="border rounded-lg p-3" placeholder="What needs correcting?"/>
          <button className="study-button" disabled={reporting}>Send report</button>
        </form> : <>
          <p>{survival ? `Your run reached question ${i+1}.` : `${count} answered · ${total-count} skipped · ${flags.length} flagged`}</p>
          <p className="text-sm text-muted-foreground">Skipped questions count toward your total. You can’t change your answers after submitting.</p>
          <div className="flex justify-between gap-3">
            <button className="study-link" onClick={() => setDialog(null)}>Go back</button>
            <button className="study-button" onClick={() => { if (document.fullscreenElement) void document.exitFullscreen(); setDialog(null); finish({ ...d, activeMs: activeTime() }); }}>Submit assessment</button>
          </div>
        </>}
      </DialogContent>
    </Dialog>
  </div>;
}
