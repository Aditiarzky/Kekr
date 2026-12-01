import { TbLogout } from "react-icons/tb";
import {
  Avatar,
  AvatarFallback,
  AvatarImage,
} from "../../../components/ui/avatar.js";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "../../../components/ui/popover.js";

export type UserInfo = {
  name: string;
  roleLabel: string;
  avatarUrl?: string | null;
  initials: string;
};

function UserAvatar({ user }: { user: UserInfo }) {
  return (
    <Avatar className="size-9 shrink-0 rounded-none border-0 after:rounded-none after:border-0 md:size-8">
      <AvatarImage
        src={user.avatarUrl ?? undefined}
        alt=""
        className="rounded-none"
        referrerPolicy="no-referrer"
      />
      <AvatarFallback className="rounded-none text-xs font-semibold">
        {user.initials}
      </AvatarFallback>
    </Avatar>
  );
}

export function UserMenu({
  user,
  onLogout,
  isLoggingOut,
}: {
  user: UserInfo;
  onLogout: () => void;
  isLoggingOut: boolean;
}) {
  return (
    <Popover>
      <PopoverTrigger
        aria-label={`Menu akun ${user.name}`}
        className="shrink-0 rounded-none outline-none focus-visible:ring-2 focus-visible:ring-radar-primary/40 aria-expanded:ring-2 aria-expanded:ring-radar-border"
      >
        <UserAvatar user={user} />
      </PopoverTrigger>

      <PopoverContent
        align="end"
        className="w-64 gap-0 rounded-none border border-radar-border p-0"
      >
        <div className="flex items-center gap-3 border-b border-radar-border p-3">
          <UserAvatar user={user} />
          <div className="min-w-0 leading-tight">
            <p className="truncate text-sm font-semibold text-radar-ink">
              {user.name}
            </p>
            <p className="mt-0.5 text-xs text-radar-muted">{user.roleLabel}</p>
          </div>
        </div>

        <div className="p-1.5">
          <button
            type="button"
            onClick={onLogout}
            disabled={isLoggingOut}
            className="flex min-h-11 w-full items-center gap-2.5 px-2.5 text-sm font-medium text-radar-ink outline-none transition-colors hover:bg-radar-soft focus-visible:bg-radar-soft disabled:opacity-60"
          >
            <TbLogout className="size-4" />
            {isLoggingOut ? "Keluar…" : "Keluar"}
          </button>
        </div>
      </PopoverContent>
    </Popover>
  );
}
