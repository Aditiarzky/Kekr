import { useState } from "react";
import { TbBell, TbBellOff } from "react-icons/tb";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "../../../components/ui/popover.js";

export type NotificationItem = {
  id: string;
  title: string;
  description?: string;
  /** Teks waktu siap tampil, mis. "5 menit lalu". */
  time: string;
  read: boolean;
};

type NotificationPopoverProps = {
  /** Data awal. Jika tidak diisi, contoh placeholder dipakai. Ganti dengan data API. */
  notifications?: NotificationItem[];
  onMarkAllRead?: () => void;
  onOpenItem?: (item: NotificationItem) => void;
};

// TODO: hapus setelah terhubung ke API notifikasi.
const PLACEHOLDER_NOTIFICATIONS: NotificationItem[] = [
  {
    id: "n1",
    title: "Pemindaian selesai",
    description: "128 usaha berhasil dianalisis.",
    time: "5 menit lalu",
    read: false,
  },
  {
    id: "n2",
    title: "Permintaan data baru",
    description: "Satu permintaan menunggu ditinjau.",
    time: "1 jam lalu",
    read: false,
  },
  {
    id: "n3",
    title: "Skor digital diperbarui",
    description: "Skor beberapa usaha berubah setelah pembaruan data.",
    time: "Kemarin",
    read: true,
  },
];

export function NotificationPopover({
  notifications,
  onMarkAllRead,
  onOpenItem,
}: NotificationPopoverProps) {
  const [items, setItems] = useState<NotificationItem[]>(
    notifications ?? PLACEHOLDER_NOTIFICATIONS,
  );
  const unread = items.filter((item) => !item.read).length;

  const markAllRead = () => {
    setItems((current) => current.map((item) => ({ ...item, read: true })));
    onMarkAllRead?.();
  };

  const openItem = (item: NotificationItem) => {
    setItems((current) =>
      current.map((entry) =>
        entry.id === item.id ? { ...entry, read: true } : entry,
      ),
    );
    onOpenItem?.(item);
  };

  return (
    <Popover>
      <PopoverTrigger
        aria-label={
          unread > 0 ? `Notifikasi, ${unread} belum dibaca` : "Notifikasi"
        }
        className="relative inline-flex size-11 shrink-0 items-center justify-center rounded-none border border-transparent text-radar-ink outline-none transition-colors hover:bg-radar-soft focus-visible:ring-2 focus-visible:ring-radar-primary/40 aria-expanded:bg-radar-soft md:size-9"
      >
        <TbBell className="size-4.5" />
        {unread > 0 && (
          <span
            aria-hidden
            className="absolute top-1.5 right-1.5 flex h-4 min-w-4 items-center justify-center bg-radar-primary px-1 text-[10px] leading-none font-semibold text-background md:top-0.5 md:right-0.5"
          >
            {unread > 9 ? "9+" : unread}
          </span>
        )}
      </PopoverTrigger>

      <PopoverContent
        align="end"
        className="w-[min(22rem,calc(100vw-1.5rem))] gap-0 rounded-none border border-radar-border p-0"
      >
        <div className="flex items-center justify-between gap-3 border-b border-radar-border px-3 py-2.5">
          <p className="text-sm font-semibold text-radar-ink">Notifikasi</p>
          <button
            type="button"
            onClick={markAllRead}
            disabled={unread === 0}
            className="text-xs font-medium text-radar-primary outline-none hover:underline focus-visible:underline disabled:cursor-not-allowed disabled:no-underline disabled:opacity-50"
          >
            Tandai semua dibaca
          </button>
        </div>

        {items.length === 0 ? (
          <div className="flex flex-col items-center gap-2 px-3 py-10 text-center">
            <TbBellOff className="size-6 text-radar-muted" />
            <p className="text-sm text-radar-muted">Belum ada notifikasi.</p>
          </div>
        ) : (
          <ul className="max-h-96 divide-y divide-radar-border/70 overflow-y-auto">
            {items.map((item) => (
              <li key={item.id}>
                <button
                  type="button"
                  onClick={() => openItem(item)}
                  className="flex w-full items-start gap-3 px-3 py-3 text-left outline-none transition-colors hover:bg-radar-soft focus-visible:bg-radar-soft"
                >
                  <span
                    aria-hidden
                    className={`mt-1.5 size-2 shrink-0 ${
                      item.read ? "bg-transparent" : "bg-radar-primary"
                    }`}
                  />
                  <span className="min-w-0 flex-1">
                    <span className="flex items-baseline justify-between gap-3">
                      <span
                        className={`truncate text-sm text-radar-ink ${
                          item.read ? "font-medium" : "font-semibold"
                        }`}
                      >
                        {item.title}
                      </span>
                      <span className="shrink-0 text-[11px] text-radar-muted">
                        {item.time}
                      </span>
                    </span>
                    {item.description && (
                      <span className="mt-0.5 line-clamp-2 block text-xs text-radar-muted">
                        {item.description}
                      </span>
                    )}
                    {!item.read && (
                      <span className="sr-only">Belum dibaca</span>
                    )}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </PopoverContent>
    </Popover>
  );
}
