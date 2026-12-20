"use client";

import { useQuery } from "@tanstack/react-query";
import { Welcome, NextSteps, Activity, Highlights } from "@/components/dashboard/study-overview";
import { DashboardStats } from "@/components/dashboard/dashboard-stats";
import { RecentActivity } from "@/components/dashboard/recent-activity";
import { DailyQuizWidget } from "@/components/dashboard/daily-quiz-widget";
import StatsSkeleton from "@/components/dashboard/stats-skeleton";
import { SkeletonCard } from "@/components/shared/skeleton-loader";
import { getUserDashboard } from "@/lib/api-client";
import { useAuth } from "@/components/providers/auth-provider";

export default function DashboardPage() {
  const { user } = useAuth();
  const { data, isPending, isError, refetch } = useQuery({
    queryKey: ["dashboard", user?.uid], queryFn: getUserDashboard, enabled: !!user,
    retry: 1, refetchInterval: 60000,
  });
  if (isPending || !user) return <div className="learner-page"><SkeletonCard className="h-56"/><StatsSkeleton/></div>;
  if (!data) return <section role="alert" className="learner-panel status-panel">
    <h1 className="panel-heading">Your dashboard couldn’t load</h1>
    <button className="study-button" onClick={() => refetch()}>Retry</button>
  </section>;
  const { stats, profile, history } = data;
  return <div className="learner-page">
    {isError && <button className="text-sm underline" onClick={() => refetch()}>Showing previous progress. Retry update</button>}
    <Welcome profile={profile} stats={stats}/>
    <DashboardStats stats={stats}/>
    <NextSteps uid={user.uid} stats={stats}/>
    <DailyQuizWidget/>
    <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] gap-5">
      <Activity stats={stats}/>
      <RecentActivity attempts={history}/>
    </div>
    <Highlights stats={stats} profile={profile}/>
  </div>;
}
