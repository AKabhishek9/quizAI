import Link from "next/link";

export function HowItWorks() {
  return (
    <section id="how-it-works" className="study-wrap study-process" aria-labelledby="process-title">
      <div><h2 id="process-title" className="study-heading">How QuizAI works</h2><Link className="study-text-link" href="/quiz">Start your first quiz</Link></div>
      <ol>
        <li><h3>Choose your topic</h3><p>Open the quiz builder and pick the subject you want to work on.</p></li>
        <li><h3>Test what you know</h3><p>Answer the generated questions, then check your results and explanations.</p></li>
        <li><h3>Plan your next session</h3><p>Review recent attempts in your dashboard and decide what to practice next.</p></li>
      </ol>
    </section>
  );
}
