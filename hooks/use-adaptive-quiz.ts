"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { newQuestions } from "@/lib/quiz-report";
import { getQuizAttemptById, generateQuiz, getQuizJobStatus, request, submitQuizAnswers, type ApiQuestion, type ApiSubmitResponse } from "@/lib/api-client";
import { drafts, modes, saveDraft, type Draft, type Mode } from "@/lib/study";

export function newSession(questions: ApiQuestion[], mode: Mode, topics: string[], stream: string, timer: number): Draft {
  const now = Date.now();
  const seconds = ["speed", "mock", "duel", "exam"].includes(mode) ? 0 : timer;
  const limit = mode === "mock" ? 1200 : mode === "speed" ? 120 : seconds;
  return {
    id: crypto.randomUUID(), topics, stream, mode, questions, seconds, index: 0, savedAt: now,
    choices: questions.map(() => -1), eliminated: questions.map(() => []), flags: [],
    feedback: questions.map(() => null), remaining: questions.map(() => seconds),
    deadline: limit ? now + limit * 1000 : 0,
  };
}

async function prepare(uid: string, params: URLSearchParams) {
  const resume = params.get("resume");
  if (resume) {
    const session = drafts(uid).find(d => d.id === resume);
    if (!session) throw new Error("This saved quiz is unavailable. Saved quizzes last seven days on this device.");
    return session;
  }
  const name = params.get("mode") || "adaptive";
  const mode = Object.hasOwn(modes, name) ? name as Mode : "adaptive";
  const topics = (params.get("topics") || "").split(",").map(s => s.trim()).filter(Boolean);
  const stream = params.get("stream") || "General";
  const count = mode === "mock" ? 20 : [5,10,20].includes(Number(params.get("count"))) ? Number(params.get("count")) : 10;
  const requested = Number(params.get("timer") ?? 90);
  const timer = [0,30,60,90,120].includes(requested) ? requested : 90;
  if (mode === "revision") {
    const questions = await request<ApiQuestion[]>("/study/revision");
    if (!questions.length) throw new Error("You have no missed custom questions to revise. Try a new quiz instead.");
    return newSession(questions.slice(0, count), mode, ["Missed questions"], "Revision", timer);
  }
  if (!topics.length) throw new Error("Choose a topic before starting your quiz.");
  const difficulty = params.get("difficulty");
  const payload = await generateQuiz(stream, topics, difficulty === "easy" ? 1 : difficulty === "hard" ? 5 : 3, false, count);
  let questions = payload.questions;
  if (payload.jobId) {
    for (let i = 0; i < 30; i++) {
      await new Promise(resolve => setTimeout(resolve, 2000));
      const job = await getQuizJobStatus(payload.jobId);
      if (job.status === "done") { questions = job.result; break; }
      if (job.status === "failed") break;
    }
  }
  if (!questions?.length) throw new Error("No questions available yet. Try again or choose another topic.");
  const source = params.get("source");
  if (source) {
    const original = await getQuizAttemptById(source);
    questions = newQuestions(questions, original.answers);
    if (!questions.length) throw new Error("No fresh questions were available on these concepts. Try another topic or retry later.");
  }
  if (mode === "mock" && questions.length < count) throw new Error("There aren’t enough questions for a full mock test. Try another topic.");
  return newSession(questions.slice(0, count), mode, topics, stream, timer);
}

export function useAdaptiveQuiz(uid: string, query: string) {
  const client = useQueryClient();
  const [session, setSession] = useState<Draft>();
  const [result, setResult] = useState<ApiSubmitResponse>();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [room, setRoom] = useState("");
  const [retry, setRetry] = useState(0);
  const started = useRef<Promise<Draft> | null>(null);
  const submitting = useRef(false);
  const warned = useRef(false);

  useEffect(() => {
    let mounted = true;
    const params = new URLSearchParams(query);
    if (params.has("room")) { setRoom(params.get("room") || "invalid"); return; }
    started.current ??= prepare(uid, params);
    started.current.then(async draft => {
      if (!mounted) return;
      if (draft.mode === "duel") {
        const { code } = await request<{code:string}>("/study/rooms", {
          method: "POST", body: JSON.stringify({ ids: draft.questions.map(q => q._id) }),
        });
        if (mounted) setRoom(code);
      } else setSession(draft);
    }).catch(err => { if (mounted) setError(err.message); });
    return () => { mounted = false; };
  }, [uid, query, retry]);

  useEffect(() => {
    if (!session || result) return;
    if (!saveDraft(uid, session) && !warned.current) {
      warned.current = true;
      toast.error("Device storage unavailable. Keep this tab open to finish.");
    }
  }, [session, uid, result]);

  const finish = useCallback(async (draft: Draft) => {
    if (submitting.current) return;
    submitting.current = true;
    const final = { ...draft, pending: true, savedAt: Date.now() };
    saveDraft(uid, final);
    setBusy(true);
    setSession(final);
    setError("");
    try {
      const questions = draft.mode === "survival" ? draft.questions.slice(0, draft.index + 1) : draft.questions;
      const response = await submitQuizAnswers({
        sessionId: draft.id, activeMs: draft.activeMs, mode: draft.mode,
        answers: questions.map((q, i) => ({ questionId: q._id, selectedOption: draft.choices[i] })),
      });
      saveDraft(uid, final, true);
      setResult(response);
      for (const key of ["dashboard","history","leaderboard","revision"]) {
        void client.invalidateQueries({ queryKey: [key] });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Check your connection and retry.");
    } finally {
      setBusy(false);
      submitting.current = false;
    }
  }, [uid, client]);

  useEffect(() => {
    if (!session?.pending || result || busy || !error) return;
    const recover = () => { void finish(session); };
    window.addEventListener("online", recover);
    return () => window.removeEventListener("online", recover);
  }, [session, busy, result, error, finish]);

  function retryRequest() {
    if (session?.pending) { void finish(session); return; }
    started.current = null;
    setError("");
    setRetry(n => n+1);
  }
  return { session, setSession, result, room, busy, error, retryRequest, finish };
}
