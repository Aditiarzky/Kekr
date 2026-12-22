import { useState } from "react";
import { TbChevronDown } from "react-icons/tb";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "../../../components/ui/popover.js";
import { Button } from "../../../components/ui/button.js";
import { useChangeAdminUserRole } from "../hooks/useUsers.js";
import type { AdminUserRolePayload, UserItem } from "../types/users.js";
import { useTransientMutationFeedback } from "../../../hooks/useTransientFeedback.js";

const ROLE_OPTIONS: {
  value: AdminUserRolePayload["role"];
  label: string;
}[] = [
  { value: "user", label: "Pengguna" },
  { value: "admin", label: "Administrator" },
];

export function UserRoleControl({
  user,
  currentAccountId,
}: {
  user: UserItem;
  currentAccountId: number | undefined;
}) {
  const [pendingRole, setPendingRole] = useState<
    AdminUserRolePayload["role"] | null
  >(null);
  const [open, setOpen] = useState(false);
  const roleMutation = useChangeAdminUserRole({});
  useTransientMutationFeedback(roleMutation);
  const isCurrentAccount = currentAccountId === user.id;
  const selectedRole = pendingRole ?? user.role;

  const handleRoleChange = () => {
    if (!pendingRole) return;
    roleMutation.mutate(
      { userId: user.id, role: pendingRole },
      {
        onSuccess: () => setPendingRole(null),
      },
    );
  };

  return (
    <div className="w-full min-w-0 sm:w-48 sm:shrink-0">
      <p className="mb-1.5 text-xs font-medium text-radar-muted">Peran akun</p>
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger
          aria-label={`Pilih peran akun: ${
            selectedRole === "admin" ? "Administrator" : "Pengguna"
          }`}
          disabled={isCurrentAccount || roleMutation.isPending}
          className="flex h-10 w-full items-center justify-between gap-2 border border-radar-border bg-radar-canvas px-3 text-left text-sm font-medium text-radar-ink outline-none transition-colors hover:bg-radar-soft focus-visible:ring-2 focus-visible:ring-radar-secondary disabled:cursor-not-allowed disabled:opacity-60"
        >
          <span>{selectedRole === "admin" ? "Administrator" : "Pengguna"}</span>
          <TbChevronDown aria-hidden="true" className="size-4 shrink-0" />
        </PopoverTrigger>
        <PopoverContent
          align="end"
          className="w-[min(18rem,calc(100vw-2rem))] gap-0 border border-radar-border p-1.5"
        >
          <fieldset>
            <legend className="px-2 py-1 text-xs font-medium text-radar-muted">
              Pilih peran
            </legend>
            <div className="space-y-0.5">
              {ROLE_OPTIONS.map((option) => {
                const disabled =
                  isCurrentAccount ||
                  roleMutation.isPending ||
                  (option.value === "admin" && user.status !== "approved");

                return (
                  <label
                    key={option.value}
                    className={`flex min-h-11 items-center justify-between gap-3 px-2.5 text-sm transition-colors focus-within:bg-radar-soft ${
                      disabled
                        ? "cursor-not-allowed opacity-50"
                        : "cursor-pointer hover:bg-radar-soft"
                    }`}
                  >
                    <input
                      type="radio"
                      name={`user-role-${user.id}`}
                      value={option.value}
                      checked={selectedRole === option.value}
                      disabled={disabled}
                      onChange={() => {
                        setPendingRole(option.value);
                        setOpen(false);
                      }}
                      className="peer sr-only"
                    />
                    <span className="text-radar-ink">{option.label}</span>
                    <span
                      aria-hidden="true"
                      className="size-4 shrink-0 border border-radar-border peer-checked:border-radar-primary peer-checked:bg-radar-primary peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-radar-secondary"
                    />
                  </label>
                );
              })}
            </div>
          </fieldset>
        </PopoverContent>
      </Popover>

      {isCurrentAccount && (
        <p className="mt-1.5 text-xs leading-5 text-radar-muted">
          Peran akun sendiri tidak dapat diubah.
        </p>
      )}
      {user.status !== "approved" && pendingRole === "admin" && (
        <p className="mt-1.5 text-xs leading-5 text-destructive">
          Hanya akun approved yang dapat menjadi administrator.
        </p>
      )}

      {pendingRole && pendingRole !== user.role && (
        <div className="mt-2 border border-radar-secondary/40 bg-radar-blue-soft/60 p-3">
          <p className="text-sm leading-5 text-radar-ink">
            {pendingRole === "admin"
              ? "Perubahan ini memberi akses administrator."
              : "Perubahan ini mencabut akses administrator."}
          </p>
          <div className="mt-3 grid grid-cols-2 gap-2 sm:flex sm:justify-end">
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="min-h-11 w-full normal-case tracking-normal sm:min-h-0 sm:w-auto"
              disabled={roleMutation.isPending}
              onClick={() => setPendingRole(null)}
            >
              Batal
            </Button>
            <Button
              type="button"
              size="sm"
              className="min-h-11 w-full normal-case tracking-normal sm:min-h-0 sm:w-auto"
              disabled={
                roleMutation.isPending ||
                (pendingRole === "admin" && user.status !== "approved")
              }
              onClick={handleRoleChange}
            >
              {roleMutation.isPending ? "Menyimpan..." : "Konfirmasi"}
            </Button>
          </div>
        </div>
      )}
      {roleMutation.error && (
        <p role="alert" className="mt-2 text-xs leading-5 text-destructive">
          {roleMutation.error instanceof Error
            ? roleMutation.error.message
            : "Gagal mengubah peran pengguna."}
        </p>
      )}
      {roleMutation.isSuccess && (
        <p role="status" className="mt-2 text-xs leading-5 text-radar-success">
          Peran berhasil diperbarui.
        </p>
      )}
    </div>
  );
}
