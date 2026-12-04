import { DashboardLayout } from "../features/dashboard/components/DashboardLayout.js";
import { SettingsForm } from "../features/settings/components/SettingsForm.js";

export function SettingsPage() {
  return (
    <DashboardLayout pageTitle="Pengaturan">
      <SettingsForm />
    </DashboardLayout>
  );
}
