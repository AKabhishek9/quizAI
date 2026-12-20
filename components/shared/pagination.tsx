import { Button } from "@/components/ui/button";

interface PaginationProps {
  data: { page: number; pageSize: number; total: number };
  onChange: (page: number) => void;
  label: string;
}

export function Pagination({ data: { page, pageSize, total }, onChange, label }: PaginationProps) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  if (pages === 1 && page === 1) return null;
  return (
    <nav aria-label={label} className="flex flex-wrap items-center justify-between gap-2 border-t border-border px-4 py-3">
      <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => onChange(page - 1)}>Previous</Button>
      <span className="text-xs text-muted-foreground tabular-nums" aria-live="polite">
        Page {page} of {pages} · {total} total
      </span>
      <Button variant="outline" size="sm" disabled={page >= pages} onClick={() => onChange(page + 1)}>Next</Button>
    </nav>
  );
}
