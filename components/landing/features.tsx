import { ChartNoAxesColumnIncreasing, Layers, SlidersHorizontal } from "lucide-react";

const features = [
  { icon: Layers, title: "Practice by topic", description: "Pick a subject you want to explore and generate a fresh set of questions.", color: "amber" },
  { icon: SlidersHorizontal, title: "Adapt the difficulty", description: "Practice at a level that reflects how you performed in earlier quizzes.", color: "sage" },
  { icon: ChartNoAxesColumnIncreasing, title: "See your progress", description: "Compare scores over time and revisit the questions that tripped you up.", color: "blue" },
];

export function Features() {
  return (
    <section className="feature-band" id="features" aria-labelledby="features-title">
      <div className="study-wrap">
        <h2 id="features-title" className="study-heading">Inside your practice session</h2>
        <div className="feature-list">
          {features.map(({ icon: Icon, title, description, color }) => (
            <article key={title}><div className={`feature-icon ${color}`}><Icon size={23} aria-hidden="true" /></div>
              <h3>{title}</h3><p>{description}</p>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
