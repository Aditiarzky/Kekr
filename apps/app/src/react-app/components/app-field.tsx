import type { ReactNode } from "react";

export function AppField({ label, hint, className = "", children }: { label: string; hint?: string; className?: string; children: ReactNode }) {
  return (
    <div className={`min-w-0 ${className}`}>
      <p className="mb-1 text-xs font-medium text-radar-ink">
        {label} {hint && <span className="font-normal text-radar-ink/70">{hint}</span>}
      </p>
      {children}
    </div>
  );
}
