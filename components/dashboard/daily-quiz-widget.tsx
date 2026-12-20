"use client";

import { useDailyQuizzes } from "@/hooks/use-daily-quizzes";
import { motion } from "framer-motion";
import { Zap, Brain, Calculator, Globe, Clock, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { useMemo } from "react";

const CATEGORY_MAP: Record<string, { icon: LucideIcon; label: string }> = {
  general_knowledge: { icon: Globe, label: "General Knowledge" },
  tech: { icon: Brain, label: "Tech" },
  aptitude: { icon: Zap, label: "Aptitude" },
  maths: { icon: Calculator, label: "Maths" },
};

export function DailyQuizWidget() {
  const { dailyQuizzes, timeLeft, isLoading, isError, refetch } = useDailyQuizzes();

  const quizzes = useMemo(() => {
    return dailyQuizzes
      ? Object.keys(dailyQuizzes).map((key) => ({
          ...dailyQuizzes[key],
          type: key,
        }))
      : [];
  }, [dailyQuizzes]);


  return (
    <section className="learner-panel daily-quests">
      <div className="relative z-10 flex flex-col h-full flex-1">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
        <div className="flex items-center gap-1.5">
          <h2 className="panel-heading">Daily Quests</h2>
        </div>
        {timeLeft && (
          <div className="flex items-center gap-1 text-sm font-semibold text-muted-foreground">
            <Clock className="w-3 h-3" />
            <span>Resets in {timeLeft}</span>
          </div>
        )}
      </div>

      {isLoading ? (
        <div className="grid grid-cols-1 min-[460px]:grid-cols-2 lg:grid-cols-4 gap-2 flex-1">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-14 rounded-lg bg-muted/40 animate-pulse" />
          ))}
        </div>
      ) : isError ? (
        <button className="text-sm underline" onClick={() => refetch()}>Couldn’t load quests. Retry</button>
      ) : quizzes.length === 0 ? (
        <div className="flex-1 flex flex-col items-center justify-center gap-1.5 rounded-lg border border-dashed border-border/20 bg-muted/20 p-4 text-center">
          <Clock className="h-4 w-4 text-muted-foreground" />
          <p className="text-[10px] text-muted-foreground">Daily quests generating…</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 min-[460px]:grid-cols-2 lg:grid-cols-4 gap-2 flex-1">
          {quizzes.map((quiz, index) => {
            const config = CATEGORY_MAP[quiz.type] ?? { icon: Brain, label: quiz.type };
            const Icon = config.icon;
            return (
              <motion.div
                key={quiz.id}
                initial={{ opacity: 0, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: index * 0.04 }}
              >
                <Link href={`/quiz/daily/${quiz.type}`}>
                  <div className="quest-tile group">
                    <span className="quest-symbol" data-subject={quiz.type}><Icon size={21} /></span>
                    <div className="min-w-0 flex-1">
                      <p className="text-base font-semibold text-foreground leading-tight">{config.label}</p>
                      <p className="text-xs text-muted-foreground leading-snug mt-0.5">
                        {quiz.questionCount} questions
                      </p>
                    </div>
                  </div>
                </Link>
              </motion.div>
            );
          })}
        </div>
      )}
      </div>
    </section>
  );
}
