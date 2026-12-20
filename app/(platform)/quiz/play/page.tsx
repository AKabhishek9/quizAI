"use client";

import { useEffect, useState, Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { motion } from "framer-motion";
import { ArrowRight, ArrowLeft, Loader2, TrendingUp, TrendingDown, Minus } from "lucide-react";
import { Button } from "@/components/ui/button";
import Link from "next/link";
import { QuizCelebration } from "@/components/quiz/quiz-celebration";
import { ProgressBar } from "@/components/dashboard/progress-bar";
import { ErrorBoundary } from "@/components/shared/error-boundary";
import { useAdaptiveQuiz } from "@/hooks/use-adaptive-quiz";
import { StudyPlayer } from "@/components/quiz/study-player";
import { Duel } from "@/components/quiz/duel";
import { useAuth } from "@/components/providers/auth-provider";
import { cn } from "@/lib/utils";

/** Animated count-up for a final number (e.g. accuracy). Respects reduced motion. */
function CountUp({ value, suffix = "", durationMs = 600 }: { value: number; suffix?: string; durationMs?: number }) {
  const [display, setDisplay] = useState(0);
  useEffect(() => {
    const prefersReduced =
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    if (prefersReduced) {
      setDisplay(value);
      return;
    }
    let raf = 0;
    let start = 0;
    const tick = (t: number) => {
      if (!start) start = t;
      const progress = Math.min(1, (t - start) / durationMs);
      const eased = 1 - Math.pow(1 - progress, 3);
      setDisplay(Math.round(eased * value));
      if (progress < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [value, durationMs]);
  return (
    <span className="tabular-nums">
      {display}
      {suffix}
    </span>
  );
}


function PlayQuizEngine({uid, query}: {uid: string; query: string}) {
  const router = useRouter();
  const { session, setSession, finish, room, result, busy, error, retryRequest } = useAdaptiveQuiz(uid, query);
  if (room) return <Duel uid={uid} code={room} host={!new URLSearchParams(query).has("room")}/>;
  if (error || (session?.pending && !result && !busy)) return (
    <section className="learner-panel status-panel max-w-lg my-12 mx-auto">
      <h1 className="panel-heading">{session?.pending ? "Finish saving your result" : "Quiz unavailable"}</h1>
      <p role="alert">{error || "Retry to save your answers."}</p>
      <button className="study-button" onClick={retryRequest}>{session?.pending ? "Retry saving" : "Try again"}</button>
      <Link className="study-link" href="/quiz/stream">Choose another quiz</Link>
      <Link className="study-link" href="/dashboard">Dashboard</Link>
    </section>
  );
  if (busy || !session) return (
    <section className="learner-panel status-panel mx-auto my-16 max-w-md" role="status">
      <Loader2 className="animate-spin"/>
      <h1 className="panel-heading">{busy ? "Saving your results" : "Preparing your quiz"}</h1>
      {!busy && <p>This can take a minute for a new topic.</p>}
      <Link href="/dashboard" className="study-link">Back to dashboard</Link>
    </section>
  );
  /* ── Completed ── */
  if (result && session) {
    return (
      <motion.div
        initial={{ opacity: 0, scale: 0.98 }}
        animate={{ opacity: 1, scale: 1 }}
        className="player-results relative max-w-3xl mx-auto py-10 space-y-6"
      >
        <QuizCelebration show={result.accuracy >= 80} />

        <div className="text-center">
          <h1 className="page-title">Quiz results</h1>
          <p className="text-sm text-muted-foreground mt-1">
            {session.topics.join(" · ")} · +{result.xpAwarded} XP
          </p>
        </div>

        <div className="grid grid-cols-1 gap-6 p-6 card-base sm:grid-cols-3">
          <div className="text-center sm:text-left sm:border-r border-border sm:pr-6">
            <p className="text-[11px] font-medium text-muted-foreground uppercase tracking-wider mb-2">
              Accuracy
            </p>
            <div
              className={cn(
                "text-4xl font-semibold tracking-tight",
                result.accuracy >= 80
                  ? "text-success"
                  : result.accuracy >= 50
                  ? "text-warning"
                  : "text-destructive"
              )}
            >
              <CountUp value={result.accuracy} suffix="%" />
            </div>
            <p className="text-xs text-muted-foreground mt-1">
              {result.score} of {result.total} correct
            </p>
          </div>

          <div className="text-center sm:text-left sm:border-r border-border sm:pr-6">
            <p className="text-[11px] font-medium text-muted-foreground uppercase tracking-wider mb-2">
              Level Status
            </p>
            <div className="flex items-center justify-center sm:justify-start gap-2 text-2xl font-semibold">
              Level {result.newLevel}
              {result.levelChange > 0 && <TrendingUp className="h-5 w-5 text-success" />}
              {result.levelChange < 0 && <TrendingDown className="h-5 w-5 text-destructive" />}
              {result.levelChange === 0 && <Minus className="h-5 w-5 text-muted-foreground" />}
            </div>
            <p className="text-xs text-muted-foreground mt-1">
              {result.levelChange > 0
                ? "Level up! Great job."
                : result.levelChange < 0
                ? "Level dropped. Keep practicing."
                : "No level change."}
            </p>
          </div>

          <div className="text-center sm:text-left overflow-y-auto max-h-[140px] pr-2 custom-scrollbar">
            <p className="text-[11px] font-medium text-muted-foreground uppercase tracking-wider mb-3">
              Concepts Covered
            </p>
            <div className="space-y-2">
              {result.conceptBreakdown.map((concept) => (
                <div key={concept.concept} className="flex justify-between items-center text-xs">
                  <span className="text-foreground truncate pr-2 w-full text-left" title={concept.concept}>
                    {concept.concept}
                  </span>
                  <span
                    className={cn(
                      "font-medium shrink-0",
                      concept.correct / concept.total >= 0.8
                        ? "text-success"
                        : concept.correct / concept.total >= 0.5
                        ? "text-warning"
                        : "text-destructive"
                    )}
                  >
                    {concept.correct}/{concept.total}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap justify-center gap-3">
          <Button
            variant="outline"
            size="sm"
            onClick={() => router.push("/quiz/review/" + result.attemptId)}
            className="cursor-pointer h-9 text-sm border-primary/30 text-primary hover:bg-primary/5"
          >
            Detailed Review
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => router.push("/quiz/topic?stream=" + encodeURIComponent(session.stream))}
            className="cursor-pointer h-9 text-sm"
          >
            Mix New Topics
          </Button>
          <Button
            onClick={() => router.push("/dashboard")}
            size="sm"
            className="cursor-pointer h-9 text-sm"
          >
            Dashboard
          </Button>
        </div>
      </motion.div>
    );
  }


  return <StudyPlayer uid={uid} session={session} update={setSession} finish={finish}/>;
}

function QuizPage() {
  const {user} = useAuth();
  const query = useSearchParams().toString();
  return user ? <PlayQuizEngine key={query} uid={user.uid} query={query}/> : null;
}

export default function PlayQuizPage() {
  return <Suspense fallback={<p role="status">Loading quiz…</p>}>
    <ErrorBoundary fallback={({reset}) => <section className="learner-panel status-panel">
      <h1 className="panel-heading">Couldn’t display this quiz</h1>
      <button className="study-button" onClick={reset}>Try again</button>
      <Link href="/dashboard" className="study-link">Back to dashboard</Link>
    </section>}>
      <QuizPage/>
    </ErrorBoundary>
  </Suspense>;
}
