"use client";

import Link from "next/link";
import { PencilLine, Flame, Star } from "lucide-react";

interface HeroRowProps {
  profile?: {
    name: string;
    level: number;
    xp: number;
    xpToNextLevel: number;
  };
  stats?: {
    currentStreak: number;
  };
}

export function HeroRow({ profile, stats }: HeroRowProps) {
  const firstName = profile?.name?.split(" ")[0] ?? "there";
  const hour = new Date().getHours();
  const greeting =
    hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";

  const level = profile?.level ?? 1;
  const xp = profile?.xp ?? 0;
  const xpToNext = profile?.xpToNextLevel ?? 100;
  const pct = Math.min(100, Math.max(0, Math.round((xp / Math.max(1, xpToNext)) * 100)));
  const xpLeft = xpToNext - xp;
  const streak = stats?.currentStreak ?? 0;

  return (
    <header className="learner-cover dashboard-cover">
      <div>
        <p className="cover-label">Practice dashboard</p>
        <h1 className="cover-title">{greeting}, {firstName}.</h1>
        <div className="cover-facts">
          <span><Flame size={16} />{streak}-day streak</span>
          <span><Star size={16} />{xp.toLocaleString()} XP earned</span>
        </div>
        <Link href="/quiz" className="cover-action"><PencilLine size={17} />Start a quiz</Link>
      </div>
      {profile && (
        <div className="level-summary">
          <span className="cover-label">Current level</span>
          <strong>{level}</strong>
          <progress aria-label="Progress to the next level" max={100} value={pct} />
          <span>{Math.max(0, xpLeft).toLocaleString()} XP to level {level + 1}</span>
        </div>
      )}
    </header>
  );
}
