"use client";

import dynamic from "next/dynamic";
const Formula = dynamic(() => import("./formula"), { ssr: false });

export function QuestionText({ text }: { text: string }) {
  const parts = text.split(/(\x60\x60\x60[\s\S]*?\x60\x60\x60|\x60[^\x60\n]+\x60|\$\$[\s\S]+?\$\$|\$[^$\n]+\$|\\\([\s\S]+?\\\)|\\\[[\s\S]+?\\\])/g);
  return <>{parts.map((s, i) => {
    if (i % 2 === 0) return s;
    if (s.startsWith("\x60\x60\x60")) return <code key={i} className="code-block">{s.slice(3,-3).replace(/^[\w+#-]*\n/, "")}</code>;
    if (s[0] === "\x60") return <code key={i} className="rounded px-1 bg-muted">{s.slice(1,-1)}</code>;
    const block = s.startsWith("$$") || s.startsWith("\\[");
    const n = block || s[0] === "\\" ? 2 : 1;
    return <Formula key={i} source={s.slice(n,-n)} block={block}/>;
  })}</>;
}
