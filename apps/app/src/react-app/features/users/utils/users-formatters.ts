export function formatNumber(value: number) {
  return new Intl.NumberFormat("id-ID").format(value);
}

export function formatDateTime(epochSeconds: number | null) {
  if (epochSeconds === null) return "Belum pernah";

  return new Intl.DateTimeFormat("id-ID", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(epochSeconds * 1000));
}

export function formatRelativeTime(epochSeconds: number | null) {
  if (epochSeconds === null) return "Belum ada aktivitas";

  const elapsedSeconds = Math.floor(Date.now() / 1000 - epochSeconds);
  const relativeTime = new Intl.RelativeTimeFormat("en", {
    numeric: "auto",
  });
  if (Math.abs(elapsedSeconds) < 60) {
    return relativeTime.format(-elapsedSeconds, "second");
  }
  if (Math.abs(elapsedSeconds) < 3600) {
    return relativeTime.format(-Math.round(elapsedSeconds / 60), "minute");
  }
  if (Math.abs(elapsedSeconds) < 86400) {
    return relativeTime.format(-Math.round(elapsedSeconds / 3600), "hour");
  }
  return relativeTime.format(-Math.round(elapsedSeconds / 86400), "day");
}

export function getInitials(name: string) {
  return (
    name
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part.charAt(0))
      .join("")
      .toUpperCase() || "?"
  );
}
