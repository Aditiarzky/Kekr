import type { ReactNode } from "react";

export function Tag({ children, tone = "plain" }: { children: ReactNode; tone?: "plain" | "warn" | "soft" }) {
  const tones = {
    plain: "border border-radar-border text-radar-ink",
    soft: "bg-radar-soft text-radar-primary",
    warn: "bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-200",
  };
  return <span className={`inline-block px-1.5 py-0.5 text-xs leading-4 ${tones[tone]}`}>{children}</span>;
}

// Target sentuh 44px di layar kecil, lebih rapat di desktop.
export const controlClass =
  "inline-flex min-h-11 cursor-pointer items-center justify-center gap-1.5 border border-radar-border bg-radar-surface px-3 text-xs font-medium text-radar-ink transition-colors hover:border-radar-primary hover:bg-radar-soft focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-radar-primary disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:border-radar-border disabled:hover:bg-radar-surface lg:min-h-9";

export const activeClass =
  "border-radar-primary! bg-radar-primary! text-radar-primary-foreground!";

export const subtleText = "text-radar-ink/70";
