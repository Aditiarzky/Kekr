import { useSettingsList } from "../features/settings/hooks/useSettings";
import { DashboardLayout } from "../features/dashboard/components/DashboardLayout";

export function SettingsPage() {
  const { settings, isLoading, isError } = useSettingsList();
  return (
    <DashboardLayout pageTitle="Pengaturan">
      <>
        {isLoading ? (
          <p>Loading...</p>
        ) : isError ? (
          <p>Error occurred while fetching settings.</p>
        ) : settings.length > 0 ? (
          settings.map((setting, index) => (
            <div key={index}>
              {setting.key}: {setting.value}
            </div>
          ))
        ) : (
          <p>No settings found.</p>
        )}
      </>
    </DashboardLayout>
  );
}
