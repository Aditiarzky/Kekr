import { useEffect, useMemo, useState, type ReactNode } from "react";
import type { IconType } from "react-icons";
import { TbClock, TbCornerDownLeft, TbSearch } from "react-icons/tb";
import { useNavigate } from "react-router-dom";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "../../../components/ui/popover.js";

export type SearchQuickLink = { label: string; to: string; icon: IconType };

type SearchPopoverProps = {
  /** Pintasan halaman yang ikut terfilter saat mengetik. */
  quickLinks?: readonly SearchQuickLink[];
  /** Riwayat pencarian (opsional). Bagian disembunyikan jika kosong. */
  recentSearches?: readonly string[];
  /** Dipanggil saat user menekan Enter atau memilih "Cari ...". */
  onSearch?: (query: string) => void;
};

const IS_MAC =
  typeof navigator !== "undefined" &&
  /Mac|iPhone|iPad/i.test(navigator.userAgent);

function SectionLabel({ children }: { children: ReactNode }) {
  return (
    <p className="px-3 pt-2 pb-1 text-[11px] font-semibold tracking-wide text-radar-muted uppercase">
      {children}
    </p>
  );
}

function ResultRow({
  icon: Icon,
  onClick,
  children,
  trailing,
}: {
  icon: IconType;
  onClick: () => void;
  children: ReactNode;
  trailing?: ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex min-h-11 w-full items-center gap-3 px-3 text-left text-sm text-radar-ink outline-none transition-colors hover:bg-radar-soft focus-visible:bg-radar-soft"
    >
      <Icon className="size-4 shrink-0 text-radar-muted" />
      <span className="min-w-0 flex-1 truncate">{children}</span>
      {trailing}
    </button>
  );
}

export function SearchPopover({
  quickLinks = [],
  recentSearches = [],
  onSearch,
}: SearchPopoverProps) {
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");

  // Pintasan keyboard: Ctrl/Cmd + K
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setOpen((current) => !current);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const handleOpenChange = (next: boolean) => {
    setOpen(next);
    if (!next) setQuery("");
  };

  const trimmed = query.trim();

  const visibleLinks = useMemo(() => {
    if (!trimmed) return quickLinks;
    const needle = trimmed.toLowerCase();
    return quickLinks.filter((link) =>
      link.label.toLowerCase().includes(needle),
    );
  }, [quickLinks, trimmed]);

  const submit = (value: string) => {
    const next = value.trim();
    if (!next) return;
    onSearch?.(next);
    handleOpenChange(false);
  };

  const goTo = (to: string) => {
    handleOpenChange(false);
    navigate(to);
  };

  const showRecent = !trimmed && recentSearches.length > 0;
  const isEmpty = !trimmed && !showRecent && quickLinks.length === 0;

  return (
    <Popover open={open} onOpenChange={handleOpenChange}>
      <PopoverTrigger
        aria-label="Cari"
        className="inline-flex size-11 shrink-0 items-center justify-center gap-2 rounded-none border border-transparent text-radar-ink outline-none transition-colors hover:bg-radar-soft focus-visible:ring-2 focus-visible:ring-radar-primary/40 aria-expanded:bg-radar-soft md:h-9 md:w-60 md:justify-start md:border-radar-border md:bg-background md:px-3 md:text-radar-muted lg:w-72"
      >
        <TbSearch className="size-4.5 shrink-0 md:size-4" />
        <span className="hidden flex-1 truncate text-left text-sm md:inline">
          Cari usaha, wilayah…
        </span>
        <kbd className="hidden border border-radar-border px-1.5 py-0.5 text-[10px] font-medium text-radar-muted lg:inline">
          {IS_MAC ? "⌘K" : "Ctrl K"}
        </kbd>
      </PopoverTrigger>

      <PopoverContent
        align="end"
        className="w-[min(26rem,calc(100vw-1.5rem))] gap-0 rounded-none border border-radar-border p-0"
      >
        <form
          onSubmit={(event) => {
            event.preventDefault();
            submit(query);
          }}
          className="flex items-center gap-2 border-b border-radar-border px-3"
        >
          <TbSearch className="size-4 shrink-0 text-radar-muted" />
          <input
            autoFocus
            type="text"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            enterKeyHint="search"
            autoComplete="off"
            aria-label="Kata kunci pencarian"
            placeholder="Cari usaha, wilayah, permintaan…"
            className="h-12 w-full bg-transparent text-sm text-radar-ink outline-none placeholder:text-radar-muted"
          />
        </form>

        <div className="max-h-80 overflow-y-auto py-1.5">
          {trimmed && (
            <ResultRow
              icon={TbSearch}
              onClick={() => submit(trimmed)}
              trailing={
                <TbCornerDownLeft className="size-3.5 shrink-0 text-radar-muted" />
              }
            >
              Cari “{trimmed}”
            </ResultRow>
          )}

          {showRecent && (
            <>
              <SectionLabel>Pencarian terakhir</SectionLabel>
              {recentSearches.map((item) => (
                <ResultRow key={item} icon={TbClock} onClick={() => submit(item)}>
                  {item}
                </ResultRow>
              ))}
            </>
          )}

          {visibleLinks.length > 0 && (
            <>
              <SectionLabel>Pintasan halaman</SectionLabel>
              {visibleLinks.map((link) => (
                <ResultRow
                  key={link.to}
                  icon={link.icon}
                  onClick={() => goTo(link.to)}
                >
                  {link.label}
                </ResultRow>
              ))}
            </>
          )}

          {isEmpty && (
            <p className="px-3 py-6 text-center text-sm text-radar-muted">
              Ketik untuk mulai mencari.
            </p>
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
}
