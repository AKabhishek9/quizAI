import { Navbar } from "@/components/layout/navbar";
import { Footer } from "@/components/layout/footer";
import { Hero } from "@/components/landing/hero";
import { Features } from "@/components/landing/features";
import { HowItWorks } from "@/components/landing/how-it-works";
import { publicPageMetadata } from "@/lib/public-page-metadata";

export const metadata = publicPageMetadata(
  "/", "Adaptive AI Quizzes for Smarter Practice | QuizAI",
  "Practice with AI-generated quizzes, adaptive difficulty, and answer explanations. Try a sample question, then track your progress as you learn."
);

export default function LandingPage() {
  return (
    <>
      <Navbar />
      <main id="main-content"><Hero /><Features /><HowItWorks /></main>
      <Footer />
    </>
  );
}
