type DashboardIconName =
  | "home"
  | "store"
  | "requests"
  | "map"
  | "settings"
  | "activity"
  | "refresh"
  | "logout"
  | "database"
  | "arrow";

type DashboardIconProps = {
  name: DashboardIconName;
  size?: number;
};

export function DashboardIcon({ name, size = 20 }: DashboardIconProps) {
  return (
    <svg
      aria-hidden="true"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {name === "home" && (
        <>
          <path d="m3.5 10 8.5-7 8.5 7" />
          <path d="M5.5 9.5V21h13V9.5M9.5 21v-7h5v7" />
        </>
      )}
      {name === "store" && (
        <>
          <path d="M4 10v10h16V10" />
          <path d="m3 8 2-5h14l2 5" />
          <path d="M3 8a2.5 2.5 0 0 0 5 0 2.5 2.5 0 0 0 5 0 2.5 2.5 0 0 0 5 0 2.5 2.5 0 0 0 5 0" />
          <path d="M9 20v-6h6v6" />
        </>
      )}
      {name === "requests" && (
        <>
          <path d="M5 4h14v16H5z" />
          <path d="M8 8h8M8 12h8M8 16h5" />
        </>
      )}
      {name === "map" && (
        <>
          <path d="m3 6 6-3 6 3 6-3v15l-6 3-6-3-6 3z" />
          <path d="M9 3v15M15 6v15" />
        </>
      )}
      {name === "settings" && (
        <>
          <circle cx="12" cy="12" r="3" />
          <path d="m19.4 15 .1.1a1.8 1.8 0 0 1-2.5 2.5l-.1-.1a1.8 1.8 0 0 0-3 .9v.2a1.8 1.8 0 0 1-3.6 0v-.2a1.8 1.8 0 0 0-3-.9l-.1.1a1.8 1.8 0 0 1-2.5-2.5l.1-.1a1.8 1.8 0 0 0-.9-3h-.2a1.8 1.8 0 0 1 0-3.6h.2a1.8 1.8 0 0 0 .9-3l-.1-.1a1.8 1.8 0 0 1 2.5-2.5l.1.1a1.8 1.8 0 0 0 3-.9v-.2a1.8 1.8 0 0 1 3.6 0v.2a1.8 1.8 0 0 0 3 .9l.1-.1a1.8 1.8 0 0 1 2.5 2.5l-.1.1a1.8 1.8 0 0 0 .9 3h.2a1.8 1.8 0 0 1 0 3.6h-.2a1.8 1.8 0 0 0-.9 3Z" />
        </>
      )}
      {name === "activity" && (
        <>
          <path d="M3 12h4l3-8 4 16 3-8h4" />
        </>
      )}
      {name === "refresh" && (
        <>
          <path d="M20 7v5h-5" />
          <path d="M4.7 9A8 8 0 0 1 19 6l1 1M4 17v-5h5" />
          <path d="M19.3 15A8 8 0 0 1 5 18l-1-1" />
        </>
      )}
      {name === "logout" && (
        <>
          <path d="M10 17l5-5-5-5M15 12H3" />
          <path d="M12 3h7a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-7" />
        </>
      )}
      {name === "database" && (
        <>
          <ellipse cx="12" cy="5" rx="8" ry="3" />
          <path d="M4 5v14c0 1.7 3.6 3 8 3s8-1.3 8-3V5M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3" />
        </>
      )}
      {name === "arrow" && (
        <>
          <path d="M7 17 17 7M7 7h10v10" />
        </>
      )}
    </svg>
  );
}
