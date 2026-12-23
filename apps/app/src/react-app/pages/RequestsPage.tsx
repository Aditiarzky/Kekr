import { useState } from "react";
import { DashboardLayout } from "../features/dashboard/components/DashboardLayout.js";
import { RequestForm } from "../features/requests/components/RequestForm.js";
import {
  RequestHistory,
  type HistoryFilter,
} from "../features/requests/components/RequestHistory.js";
import { RunnerIndicator } from "../features/requests/components/RunnerIndicator.js";
import { useRequestLists } from "../features/requests/hooks/useRequests.js";

export function RequestsPage() {
  const [filter, setFilter] = useState<HistoryFilter>({ regionCode: "" });
  const requests = useRequestLists({
    status: filter.status,
    region_code: filter.regionCode || undefined,
    category_id: filter.categoryId,
    limit: 20,
  });

  return (
    <DashboardLayout pageTitle="Permintaan data">
      <div className="min-w-0 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm text-radar-ink/70">
            Ajukan pengambilan data dan pantau prosesnya.
          </p>
          <RunnerIndicator />
        </div>
        <div className="grid min-w-0 items-start gap-3 lg:grid-cols-[22rem_minmax(0,1fr)]">
          <RequestForm quota={requests.summary?.quota} />
          <RequestHistory
            requests={requests}
            filter={filter}
            onFilter={setFilter}
          />
        </div>
      </div>
    </DashboardLayout>
  );
}
