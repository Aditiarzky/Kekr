import { TbRefresh } from "react-icons/tb";
import { Button } from "../../../components/ui/button.js";
import { Popover, PopoverContent, PopoverTrigger } from "../../../components/ui/popover.js";
import { useRunnerStatus } from "../../dashboard/hooks/useRunnerStatus.js";

const dateTime = new Intl.DateTimeFormat("id-ID", { dateStyle: "medium", timeStyle: "short" });

export function RunnerIndicator() {
  const query = useRunnerStatus();
  const runners = query.data?.runners ?? [];
  const online = runners.filter((runner) => runner.status === "online").length;
  const label = query.isLoading ? "Memeriksa runner…"
    : query.isError ? "Status runner gagal dimuat"
    : online ? `${online} runner online` : "Runner offline";

  return (
    <Popover>
      <PopoverTrigger render={<Button type="button" variant="outline" size="sm" className="bg-card max-lg:min-h-11" />}>
        <span aria-hidden="true" className={`size-2 ${online ? "bg-radar-success" : "bg-radar-muted"}`} />
        {label}
      </PopoverTrigger>
      <PopoverContent align="end" className="gap-3">
        {runners.length === 0 && <p className="text-xs text-radar-ink/70">{query.error?.message ?? "Belum ada runner terdaftar."}</p>}
        <ul className="space-y-2">
          {runners.map((runner) => (
            <li key={runner.id} className="text-xs">
              <p className="flex justify-between gap-2 font-medium">
                <span className="truncate">{runner.id}</span>
                <span className={runner.status === "online" ? "text-radar-success" : "text-radar-ink/70"}>
                  {runner.status === "online" ? "Online" : "Offline"}
                </span>
              </p>
              <p className="text-radar-ink/70">
                Terakhir terlihat: {runner.last_seen_at === null ? "belum pernah" : dateTime.format(new Date(runner.last_seen_at * 1000))}
              </p>
            </li>
          ))}
        </ul>
        <Button type="button" variant="outline" size="sm" disabled={query.isFetching} onClick={() => void query.refetch()}>
          <TbRefresh aria-hidden="true" /> {query.isFetching ? "Memperbarui…" : "Perbarui"}
        </Button>
      </PopoverContent>
    </Popover>
  );
}
