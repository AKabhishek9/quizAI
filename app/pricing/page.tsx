import { Navbar } from "@/components/layout/navbar";
import { Footer } from "@/components/layout/footer";
import { publicPageMetadata } from "@/lib/public-page-metadata";
import { Check } from "lucide-react";
import Link from "next/link";

export const metadata = publicPageMetadata("/pricing", "Quiz Plans and Pricing | QuizAI", "Practice with QuizAI Basic for free and preview the planned Pro tools for analytics and PDF exports.");

export default function PricingPage() {
  return (
    <>
      <Navbar />
      <main id="main-content" className="flex-1 py-16 md:py-20 bg-background">
        <div className="max-w-7xl mx-auto px-6 md:px-10">
          <div className="text-center max-w-3xl mx-auto mb-16">
            <h1 className="study-heading mb-4">
              Simple, transparent pricing
            </h1>
            <p className="text-lg text-muted-foreground">
              Start practicing for free today. Pro is still in development.
            </p>
          </div>

          <div className="grid md:grid-cols-2 gap-8 max-w-4xl mx-auto">
            {/* Free Plan */}
            <div className="card-base p-8 flex flex-col">
              <h2 className="text-2xl font-bold mb-2">Basic</h2>
              <p className="text-muted-foreground mb-6 text-sm">Perfect for casual learners.</p>
              <div className="mb-6">
                <span className="text-4xl font-bold">$0</span>
                <span className="text-muted-foreground">/month</span>
              </div>
              <ul className="space-y-3 mb-8 flex-1">
                {[
                  "AI-generated practice quizzes",
                  "Basic performance tracking",
                  "Custom topics and difficulty levels",
                  "Community leaderboard access"
                ].map((feature, i) => (
                  <li key={i} className="flex items-center gap-3 text-sm text-foreground">
                    <Check className="h-4 w-4 text-primary" />
                    {feature}
                  </li>
                ))}
              </ul>
              <Link href="/login" className="study-button mt-auto">Get started free</Link>
            </div>

            {/* Pro Plan */}
            <div className="card-base border-primary bg-primary/5 p-8 relative flex flex-col">
              <div className="absolute top-0 left-1/2 -translate-x-1/2 -translate-y-1/2 px-3 py-1 bg-primary text-primary-foreground text-xs font-bold uppercase tracking-wider rounded-full">
                Coming soon
              </div>
              <h2 className="text-2xl font-bold mb-2">Pro</h2>
              <p className="text-muted-foreground mb-6 text-sm">Planned features for deeper practice.</p>
              <div className="mb-6">
                <span className="text-2xl font-bold">Pricing to be announced</span>
              </div>
              <ul className="space-y-3 mb-8 flex-1">
                {[
                  "Advanced analytics & insights",
                  "Export results to PDF",
                  "Priority support"
                ].map((feature, i) => (
                  <li key={i} className="flex items-center gap-3 text-sm text-foreground">
                    <Check className="h-4 w-4 text-primary" />
                    {feature}
                  </li>
                ))}
              </ul>
              <p className="mt-auto rounded-xl border border-border p-3 text-center text-sm text-muted-foreground">Pro subscriptions are not available yet.</p>
            </div>
          </div>
        </div>
      </main>
      <Footer />
    </>
  );
}
