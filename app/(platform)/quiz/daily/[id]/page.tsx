"use client";

import { useEffect, useState, use } from "react";
import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { useActiveTime } from "@/hooks/use-active-time";
import { Report } from "@/components/results/report";
import type { AttemptReport } from "@/lib/quiz-report";
import { Button } from "@/components/ui/button";
import { QuizIdleState } from "@/components/quiz/quiz-idle-state";
import { QuizPlayingState } from "@/components/quiz/quiz-playing-state";
import { useQuiz } from "@/hooks/use-quiz";
import { useTimer } from "@/hooks/use-timer";
import { getDailyQuizById, submitDailyQuizSolution } from "@/lib/api-client";
import type { DailyQuiz } from "@/lib/types";
import { cn } from "@/lib/utils";
import { toast } from "sonner";

export default function DailyQuizPlayPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const router = useRouter();
  const [quiz, setQuiz] = useState<DailyQuiz | null>(null);
  const [loading, setLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [replay, setReplay] = useState<AttemptReport>();
  const [submitted, setSubmitted] = useState(false);
  const [retryNonce, setRetryNonce] = useState(0);
  const client = useQueryClient();
  const [saveError, setSaveError] = useState("");
  const [saveAttempt, setSaveAttempt] = useState(0);

  const {
    state,
    currentQuestionIndex,
    selectedAnswer,
    showFeedback,
    isCorrect,
    startQuiz,
    selectAnswer,
    submitAnswer,
    nextQuestion,
    answers,
  } = useQuiz(quiz as any); // Type cast for reuse

  const currentQuestion = quiz?.questions[currentQuestionIndex] ?? null;
  const totalTime = quiz?.timePerQuestion ?? 30;

  const {
    timeRemaining,
    isExpired: isTimerExpired,
    resetAndStart: resetAndStartTimer,
    pause: pauseTimer,
  } = useTimer(totalTime, () => {
    if (state === "playing" && !showFeedback) {
      submitAnswer();
    }
  });

  const activeTime = useActiveTime(state === "playing");


  useEffect(() => {
    async function load() {
      setLoading(true);
      setQuiz(null);
      try {
        const data = await getDailyQuizById(id);
        
        // Map backend schema to frontend typing for useQuiz hook
        const mappedQuiz = {
          ...data,
          title: `Daily ${data.category}`,
          questions: data.questions.map((q: any, idx: number) => ({
            id: q._id || `q-${idx}`,
            text: q.question,
            options: q.options.map((opt: string, optIdx: number) => ({
              id: optIdx.toString(),
              label: String.fromCharCode(65 + optIdx),
              text: opt
            })),
            correctOptionId: q.answer.toString(),
            explanation: q.explanation || `The correct answer is ${String.fromCharCode(65 + parseInt(q.answer))}.`,
            concept: q.concept, difficulty: q.difficulty,
            topic: q.topic || data.category
          })),
          questionCount: data.questions.length,
          timePerQuestion: data.timePerQuestion || 30,
          difficulty: "medium" as const,
          theme: data.theme || "indigo"
        };

        setQuiz(mappedQuiz as any);
      } catch (error) {
        console.error("Failed to load daily quiz:", error);
        toast.error("Failed to load daily quiz");
      } finally {
        setLoading(false);
      }
    }
    load();
  }, [id, retryNonce]);

  useEffect(() => {
    if (state === "playing" && !showFeedback) {
      resetAndStartTimer(totalTime);
    }
  }, [currentQuestionIndex, state, totalTime, resetAndStartTimer, showFeedback]);

  useEffect(() => {
    if (showFeedback) pauseTimer();
  }, [showFeedback, pauseTimer]);

  // Handle submission when quiz ends
  useEffect(() => {
    if (state === "completed" && !submitted && quiz) {
      const formattedAnswers = quiz.questions.map(({ id: questionId }) => ({
        questionId,
        selectedOption: Number(answers[questionId] ?? -1),
      }));

      const submit = async () => {
        setSaveError("");
        setIsSubmitting(true);
        try {
          const activeMs = activeTime();
          const response = await submitDailyQuizSolution(id, formattedAnswers, activeMs);
          setSubmitted(true);
          for (const key of ["dashboard", "history", "leaderboard"]) {
            void client.invalidateQueries({ queryKey: [key] });
          }
          if (response.streak?.xpGained) {
            router.replace("/result/" + response.attemptId);
            return;
          }
          // A replay is an unranked practice run. Keep the first attempt intact.
          setReplay({
            _id: response.attemptId, stream: "Daily Quest", replay: true, topics: [id],
            createdAt: new Date().toISOString(), score: response.score, totalQuestions: response.total,
            activeMs, mode: "daily", answers: quiz.questions.map((q, i) => ({
              questionId: q.id, selectedOption: formattedAnswers[i].selectedOption,
              isCorrect: response.results[i].isCorrect,
              question: { question: q.text, answer: response.results[i].correctAnswer,
                explanation: q.explanation, options: q.options.map(o => o.text),
                concept: q.concept, topic: q.topic, difficulty: q.difficulty },
            })),
          });
        } catch (error) {
          setSaveError(error instanceof Error ? error.message : "Couldn’t save your score.");
        } finally {
          setIsSubmitting(false);
        }
      };
      submit();
    }
  }, [state, submitted, quiz, id, answers, client, saveAttempt, activeTime, router]);

  if (loading) {
    return (
      <div className="flex items-center justify-center h-[50vh]">
        <div className="h-5 w-5 border-2 border-primary border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  if (!quiz) {
    return (
      <div className="card-base max-w-md mx-auto text-center py-12 px-6 mt-12">
        <h2 className="font-heading text-base font-medium text-foreground">Quest not found</h2>
        <p className="text-xs text-muted-foreground mt-1">
          This daily quest has expired or doesn&apos;t exist.
        </p>

        <div className="mt-5 flex flex-col sm:flex-row justify-center gap-2">
          <Button
            onClick={() => setRetryNonce((value) => value + 1)}
            size="sm"
            className="cursor-pointer"
          >
            Retry
          </Button>
        <Button
          onClick={() => router.push("/quiz")}
          size="sm"
          variant="outline"
          className="cursor-pointer"
        >
          Back to library
        </Button>
        </div>
      </div>
    );
  }

  const themeColors = {
    emerald: "from-success/10 to-success/5 text-success border-success/20",
    indigo: "from-primary/10 to-primary/5 text-primary border-primary/20",
    amber: "from-warning/10 to-warning/5 text-warning border-warning/20",
    rose: "from-destructive/10 to-destructive/5 text-destructive border-destructive/20",
  };

  const currentTheme = themeColors[quiz.theme as keyof typeof themeColors] || themeColors.indigo;

  /* ── Idle ── */
  if (state === "idle") {
    return (
      <QuizIdleState
        isDaily={true}
        title={`Daily Quest`}
        description={`Your first completion today counts toward your streak, XP and rank. Replays are for practice.`}
        questionCount={quiz.questions.length}
        timePerQuestion={totalTime}
        themeClass={currentTheme}
        themeName={quiz.theme}
        xpReward={quiz.questions.length >= 20 ? 100 : 50}
        onStart={startQuiz}
        onBack={() => router.back()}
      />
    );
  }

  /* ── Completed ── */
  if (state === "completed") {
    if (!replay) {
      return (
        <section className="learner-panel status-panel">
          {saveError ? (
            <>
              <p role="alert">{saveError}</p>
              <Button onClick={() => setSaveAttempt(n => n + 1)}>Retry saving</Button>
              <Button variant="outline" onClick={() => router.push("/quiz")}>Daily quests</Button>
            </>
          ) : <p role="status">Saving your result…</p>}
        </section>
      );
    }
    return <Report attempt={replay}/>;
  }

  /* ── Playing ── */
  return (
    <QuizPlayingState
      isDaily={true}
      category={quiz.category}
      themeClass={currentTheme}
      themeName={quiz.theme}
      currentQuestionIndex={currentQuestionIndex}
      questionCount={quiz.questions.length}
      timeRemaining={timeRemaining}
      totalTime={totalTime}
      currentQuestion={currentQuestion}
      selectedAnswer={selectedAnswer}
      showFeedback={showFeedback}
      isCorrect={isCorrect}
      submitAnswer={submitAnswer}
      selectAnswer={selectAnswer}
      nextQuestion={nextQuestion}
      isSubmitting={isSubmitting}
      isTimerExpired={isTimerExpired}
    />
  );
}
