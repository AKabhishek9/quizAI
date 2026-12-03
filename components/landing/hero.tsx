import Link from "next/link";
import { BookOpen, PencilLine } from "lucide-react";
import { HeroProductPreview } from "./hero-product-preview";

export function Hero() {
  return (
    <section className="study-wrap study-hero" aria-labelledby="hero-title">
      <div className="hero-copy">
        <p className="study-kicker"><BookOpen size={17} aria-hidden="true" /> Adaptive quiz practice</p>
        <h1 id="hero-title">A little practice.<br /><em>A sharper mind.</em></h1>
        <p className="hero-intro">Turn a topic into an AI-powered quiz. Work through questions at your level, understand your mistakes, and see what sticks.</p>
        <div className="hero-actions">
          <Link className="study-button" href="/quiz"><PencilLine size={17} aria-hidden="true" />Start a quiz</Link>
          <a className="study-text-link" href="#how-it-works">How it works</a>
        </div>
      </div>
      <HeroProductPreview />
    </section>
  );
}
