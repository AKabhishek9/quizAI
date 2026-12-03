import Link from "next/link";
import Image from "next/image";

export function Footer() {
  return (
    <footer className="study-wrap site-footer">
      <Link className="wordmark" href="/"><Image src="/logo.png" alt="" width={28} height={28} />QuizAI</Link>
      <span>© {new Date().getFullYear()} QuizAI</span>
      <nav aria-label="Footer navigation">
        <Link href="/pricing">Pricing</Link><a href="https://github.com/AKabhishek9">GitHub</a>
        <a href="https://www.linkedin.com/in/ak-abhishek9/">LinkedIn</a>
      </nav>
    </footer>
  );
}
