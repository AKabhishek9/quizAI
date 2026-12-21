"use client";

import { useEffect, Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Loader2 } from "lucide-react";
import Link from "next/link";
import { ErrorBoundary } from "@/components/shared/error-boundary";
import { useAdaptiveQuiz } from "@/hooks/use-adaptive-quiz";
import { StudyPlayer } from "@/components/quiz/study-player";
import { Duel } from "@/components/quiz/duel";
import { useAuth } from "@/components/providers/auth-provider";
function PlayQuizEngine({uid, query}: {uid: string; query: string}) {
  const router = useRouter();
  const { session, setSession, finish, room, result, busy, error, retryRequest } = useAdaptiveQuiz(uid, query);
  useEffect(() => {
    if (result) router.replace("/result/" + result.attemptId);
  }, [result, router]);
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
  if (result) return <p role="status" className="status-panel">Opening your results…</p>;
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
