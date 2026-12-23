import type { ReactNode } from "react";
import { cn } from "cn";
import { Badge } from "../../../components/ui/badge.js";
import { buttonVariants } from "../../../components/ui/button.js";

export function Tag({ children, tone = "plain" }: { children: ReactNode; tone?: "plain" | "warn" | "soft" }) {
  return <Badge variant={tone === "warn" ? "warning" : tone === "soft" ? "soft" : "outline"}>{children}</Badge>;
}

// Tautan yang tampil seperti Button outline; tombol biasa memakai <Button>.
export const linkButtonClass = cn(buttonVariants({ variant: "outline", size: "sm" }), "bg-card max-lg:min-h-11");

export const subtleText = "text-radar-ink/70";
