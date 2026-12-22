import { useState } from "react";
import { TbBan, TbCheck, TbX } from "react-icons/tb";
import { Button } from "../../../components/ui/button.js";
import { useAdminReviewUser } from "../hooks/useUsers.js";
import type { AdminReviewPayload, UserItem } from "../types/users.js";
import { formatDateTime } from "../utils/users-formatters.js";
import { useTransientMutationFeedback } from "../../../hooks/useTransientFeedback.js";

const REVIEW_ACTIONS: {
  label: string;
  decision: AdminReviewPayload["decision"];
  icon: typeof TbCheck;
  variant: "default" | "outline" | "destructive";
}[] = [
  { label: "Tolak", decision: "rejected", icon: TbX, variant: "outline" },
  {
    label: "Tangguhkan",
    decision: "suspended",
    icon: TbBan,
    variant: "outline",
  },
  { label: "Setujui", decision: "approved", icon: TbCheck, variant: "default" },
];

const REVIEW_CONFIRMATION_COPY: Record<AdminReviewPayload["decision"], string> =
  {
    approved: "menyetujui",
    rejected: "menolak",
    suspended: "menangguhkan",
  };

export function UserReviewSection({ user }: { user: UserItem }) {
  const [reviewNote, setReviewNote] = useState(user.reviewNote ?? "");
  const [confirmDecision, setConfirmDecision] = useState<
    AdminReviewPayload["decision"] | null
  >(null);
  const reviewMutation = useAdminReviewUser({});
  useTransientMutationFeedback(reviewMutation);

  const handleReview = () => {
    if (!confirmDecision) return;
    reviewMutation.mutate(
      {
        userId: user.id,
        decision: confirmDecision,
        note: reviewNote.trim() || null,
      },
      {
        onSuccess: () => {
          setConfirmDecision(null);
          setReviewNote("");
        },
      },
    );
  };

  return (
    <section
      aria-labelledby="review-title"
      className="border-t border-radar-border pt-4"
    >
      <div>
        <h4 id="review-title" className="text-sm font-semibold text-radar-ink">
          Keputusan & catatan admin
        </h4>
      </div>
      <div className="mt-2 flex flex-col">
        <label
          htmlFor="review-note"
          className="mt-3 block text-xs font-medium text-radar-ink"
        >
          Catatan review (opsional)
        </label>
        <textarea
          id="review-note"
          value={reviewNote}
          onChange={(event) => setReviewNote(event.target.value)}
          maxLength={500}
          disabled={user.role === "admin" || reviewMutation.isPending}
          rows={3}
          placeholder="Tulis alasan approve/reject atau catatan internal..."
          className="mt-1 w-full resize-y border border-radar-border bg-radar-canvas/60 px-3 py-2 text-sm leading-6 text-radar-ink outline-none placeholder:text-radar-muted focus-visible:ring-2 focus-visible:ring-radar-secondary disabled:cursor-not-allowed disabled:opacity-60"
        />
        <div className="mt-1 flex justify-end text-[11px] text-radar-muted">
          {reviewNote.length}/500
        </div>

        <p className="text-xs text-radar-muted">
          {user.reviewedBy === null
            ? "Belum ada review."
            : `Terakhir direview Admin #${user.reviewedBy} · ${formatDateTime(user.reviewedAt)}`}
        </p>
      </div>
      {user.role === "admin" ? (
        <p className="mt-2 border border-radar-border bg-radar-canvas/60 px-3 py-2 text-xs text-radar-muted">
          Akun administrator tidak dapat direview dari panel ini.
        </p>
      ) : (
        <>
          {confirmDecision && (
            <div className="mt-2 border border-radar-secondary/40 bg-radar-blue-soft/60 p-3">
              <p className="text-sm leading-5 text-radar-ink">
                Anda akan {REVIEW_CONFIRMATION_COPY[confirmDecision]} akun{" "}
                <span className="font-semibold">{user.name}</span>. Lanjutkan?
              </p>
              <div className="mt-3 grid grid-cols-2 gap-2 sm:flex sm:justify-end">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="min-h-11 w-full normal-case tracking-normal sm:min-h-0 sm:w-auto"
                  disabled={reviewMutation.isPending}
                  onClick={() => setConfirmDecision(null)}
                >
                  Batal
                </Button>
                <Button
                  type="button"
                  variant={
                    confirmDecision === "approved" ? "default" : "outline"
                  }
                  size="sm"
                  className={`min-h-11 w-full normal-case tracking-normal sm:min-h-0 sm:w-auto ${
                    confirmDecision === "approved"
                      ? ""
                      : "border-destructive/50 text-destructive hover:bg-destructive/10 hover:text-destructive"
                  }`}
                  disabled={reviewMutation.isPending}
                  onClick={handleReview}
                >
                  {reviewMutation.isPending ? "Memproses..." : "Ya, lanjutkan"}
                </Button>
              </div>
            </div>
          )}
          {reviewMutation.error && (
            <p role="alert" className="mt-2 text-sm text-destructive">
              {reviewMutation.error instanceof Error
                ? reviewMutation.error.message
                : "Keputusan review gagal disimpan."}
            </p>
          )}
          {reviewMutation.isSuccess && (
            <p role="status" className="mt-2 text-sm text-radar-success">
              Keputusan berhasil disimpan.
            </p>
          )}
          <div className="mt-4 grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:justify-end">
            {REVIEW_ACTIONS.map((action) => {
              const Icon = action.icon;
              const isSuspend = action.decision === "suspended";
              return (
                <Button
                  key={action.decision}
                  type="button"
                  variant={action.variant}
                  size="sm"
                  className={`min-h-11 w-full normal-case tracking-normal sm:min-h-0 sm:w-auto ${
                    action.decision === "approved"
                      ? "col-span-2 sm:col-span-1"
                      : ""
                  } ${
                    isSuspend
                      ? "text-destructive hover:bg-destructive/10 hover:text-destructive"
                      : ""
                  }`}
                  disabled={
                    user.status === action.decision || reviewMutation.isPending
                  }
                  onClick={() => setConfirmDecision(action.decision)}
                >
                  <Icon aria-hidden="true" />
                  {action.label}
                </Button>
              );
            })}
          </div>
        </>
      )}
    </section>
  );
}
