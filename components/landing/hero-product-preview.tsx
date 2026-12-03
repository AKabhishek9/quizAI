"use client";

import { useRef, useState } from "react";
import { Layers, RotateCcw } from "lucide-react";

const questions = [
  { topic: "Data structures", prompt: "Which data structure follows the last-in, first-out rule?", options: ["Queue", "Stack", "Linked list"], answer: 1, explanation: "A stack removes the most recently added item first." },
  { topic: "Astronomy", prompt: "Which planet has the shortest year in our solar system?", options: ["Venus", "Mars", "Mercury"], answer: 2, explanation: "Mercury orbits the Sun in about 88 Earth days." },
  { topic: "Art history", prompt: "Which artist painted The Starry Night?", options: ["Vincent van Gogh", "Claude Monet", "Paul Cézanne"], answer: 0, explanation: "Van Gogh painted The Starry Night in 1889." },
];

export function HeroProductPreview() {
  const [index, setIndex] = useState(0);
  const [choice, setChoice] = useState<number | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const q = questions[index];
  const answered = choice !== null;

  function nextQuestion() {
    setIndex((index + 1) % questions.length);
    setChoice(null);
    requestAnimationFrame(() => heading.current?.focus({ preventScroll: true }));
  }

  return (
    <section className="practice-board" aria-label="Interactive sample quiz">
      <div className="board-legend"><Layers size={16} aria-hidden="true" /> Sample deck <span>{String(index + 1).padStart(2, "0")} / 03</span></div>
      <div className="deck-stack">
        <div className="sample-card">
          <p className="sample-topic">{q.topic}</p>
          <h2 tabIndex={-1} ref={heading}>{q.prompt}</h2>
          <div className="sample-options" role="group" aria-label={q.prompt}>
            {q.options.map((option, i) => (
              <button key={option} type="button" aria-disabled={answered}
                data-state={answered && i === q.answer ? "correct" : i === choice ? "incorrect" : undefined}
                onClick={() => { if (!answered) setChoice(i); }}>
                <span aria-hidden="true">{String.fromCharCode(65 + i)}</span>{option}
              </button>
            ))}
          </div>
          <div aria-live="polite" aria-atomic="true" className="sample-feedback">
            {answered ? <><strong>{choice === q.answer ? "Correct." : "Answer: " + q.options[q.answer] + "."}</strong> {q.explanation}</> : "Choose an answer to check your understanding."}
          </div>
          {answered && <button type="button" className="next-sample" onClick={nextQuestion}>
            {index === questions.length - 1 ? <><RotateCcw size={14} /> Restart sample</> : "Next question"}
          </button>}
        </div>
      </div>
    </section>
  );
}
