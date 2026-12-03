"use client";

import Link from "next/link";
import Image from "next/image";
import { ThemeToggle } from "./theme-toggle";
import { useAuth } from "@/components/providers/auth-provider";

export function Navbar() {
  const { user } = useAuth();
  return (
    <header className="site-header">
      <a className="skip-link" href="#main-content">Skip to content</a>
      <div className="study-wrap site-nav">
        <Link className="wordmark" href="/"><Image src="/logo.png" alt="" width={36} height={36} />QuizAI</Link>
        <nav aria-label="Main navigation">
          <Link href="/#features">Features</Link><Link href="/#how-it-works">How it works</Link>
          <Link href="/pricing">Pricing</Link><Link href="/dashboard">Dashboard</Link>
        </nav>
        <div className="nav-actions">
          <ThemeToggle className="size-10" />
          <Link className="study-button small" href={user ? "/dashboard" : "/login"}>{user ? "My dashboard" : "Sign in"}</Link>
        </div>
      </div>
    </header>
  );
}
