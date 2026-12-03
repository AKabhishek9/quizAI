"use client";

import { cn } from "@/lib/utils";
import type { LucideIcon } from "lucide-react";

interface StatsCardProps {
  title: string;
  value: string | number;
  icon: LucideIcon;
  trend?: {
    value: number;
    isPositive: boolean;
  };
  /** Reserve the orange accent for the dominant metric (e.g. streak). */
  accent?: boolean;
  className?: string;
}

export function StatsCard({
  title,
  value,
  icon: Icon,
  trend,
  accent = false,
  className,
}: StatsCardProps) {
  return (
    <div
      className={cn(
        "metric-tile",
        className
      )}
    >
      <span
        className={cn(
          "flex h-9 w-9 shrink-0 items-center justify-center rounded-lg",
          accent ? "bg-primary/15 text-primary" : "bg-muted text-muted-foreground"
        )}
      >
        <Icon className="h-4 w-4" />
      </span>

      <div className="min-w-0 flex-1">
        <div className="flex items-baseline gap-1.5">
          <span className="stat-number metric-value text-foreground">{value}</span>
          {trend && (
            <span
              title="Score change between your last two sessions, in percentage points"
              className={cn(
                "text-xs font-medium tabular-nums",
                trend.isPositive ? "text-success" : "text-destructive"
              )}
            >
              {trend.isPositive ? "+" : ""}
              {trend.value} pp
            </span>
          )}
        </div>
        <p className="mt-1 text-sm font-medium text-muted-foreground leading-tight">
          {title}
        </p>
      </div>
    </div>
  );
}
