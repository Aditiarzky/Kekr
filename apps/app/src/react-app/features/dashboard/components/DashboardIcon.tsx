import type { IconType } from "react-icons";
import {
  TbActivity,
  TbArrowUpRight,
  TbBuildingStore,
  TbClipboardList,
  TbDatabase,
  TbLayoutDashboard,
  TbMap2,
  TbRefresh,
  TbSettings,
  TbLogout,
} from "react-icons/tb";

export type DashboardIconName =
  | "Ringkasan"
  | "store"
  | "requests"
  | "map"
  | "settings"
  | "activity"
  | "refresh"
  | "logout"
  | "database"
  | "arrow";

const icons: Record<DashboardIconName, IconType> = {
  Ringkasan: TbLayoutDashboard,
  store: TbBuildingStore,
  requests: TbClipboardList,
  map: TbMap2,
  settings: TbSettings,
  activity: TbActivity,
  refresh: TbRefresh,
  logout: TbLogout,
  database: TbDatabase,
  arrow: TbArrowUpRight,
};

type DashboardIconProps = {
  name: DashboardIconName;
  size?: number;
};

export function DashboardIcon({ name, size = 20 }: DashboardIconProps) {
  const Icon = icons[name];
  return <Icon aria-hidden="true" size={size} />;
}
