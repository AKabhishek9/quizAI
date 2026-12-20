import katex from "katex";
import "katex/dist/katex.min.css";

export default function Formula({ source, block }: { source: string; block: boolean }) {
  try {
    const html = katex.renderToString(source, { displayMode: block, trust: false, maxSize: 10, maxExpand: 300 });
    return <span dangerouslySetInnerHTML={{ __html: html }}/>;
  } catch { return <code>{source}</code>; }
}
