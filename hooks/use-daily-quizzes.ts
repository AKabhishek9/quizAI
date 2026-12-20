"use client";

import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { getDailyQuizzes } from "@/lib/api-client";

export function useDailyQuizzes() {
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ["daily-quizzes"],
    queryFn: getDailyQuizzes,
    // While the server prepares the next set, check for it without a reload.
    refetchInterval: query => {
      const deadline = query.state.data?.deadline;
      return !deadline || deadline <= Date.now() ? 30000 : false;
    },
  });
  const [now, setNow] = useState(Date.now);
  const deadline = data?.deadline;

  useEffect(() => {
    if (!deadline) return;
    const interval = setInterval(() => setNow(Date.now()), 1000);
    const refresh = setTimeout(() => {
      setNow(Date.now());
      void refetch();
    }, Math.max(0, deadline - Date.now()) + 250);
    return () => {
      clearInterval(interval);
      clearTimeout(refresh);
    };
  }, [deadline, refetch]);

  const seconds = deadline ? Math.max(0, Math.ceil((deadline - now) / 1000)) : 0;
  const timeLeft = seconds >= 60
    ? `${Math.floor(seconds / 3600)}h ${Math.floor(seconds / 60) % 60}m`
    : seconds ? `${seconds}s` : "";
  return { dailyQuizzes: seconds ? data?.quizzes : undefined, timeLeft, isLoading, isError, refetch };
}
