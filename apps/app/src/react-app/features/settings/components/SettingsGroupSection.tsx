import { Input } from "../../../components/ui/input.js";
import type { AdminSettingsKey } from "../types/settings.js";

export type SettingDefinition = {
  key: AdminSettingsKey;
  label: string;
  description: string;
  min: number;
  max: number;
  unit: string;
};

export type SettingGroup = {
  title: string;
  description: string;
  settings: SettingDefinition[];
};

export function SettingsGroupSection({
  group,
  values,
  errors,
  disabled,
  onValueChange,
}: {
  group: SettingGroup;
  values: Partial<Record<AdminSettingsKey, string>>;
  errors: Partial<Record<AdminSettingsKey, string>>;
  disabled: boolean;
  onValueChange: (key: AdminSettingsKey, value: string) => void;
}) {
  return (
    <section
      aria-labelledby={`settings-${group.title}`}
      className="border border-radar-border bg-radar-surface"
    >
      <header className="border-b border-radar-border px-4 py-4 sm:px-5">
        <h3
          id={`settings-${group.title}`}
          className="font-semibold text-radar-ink"
        >
          {group.title}
        </h3>
        <p className="mt-1 text-sm text-radar-muted">{group.description}</p>
      </header>
      <div className="divide-y divide-radar-border">
        {group.settings.map((setting) => {
          const id = `setting-${setting.key.replaceAll(".", "-")}`;
          const errorId = `${id}-error`;
          return (
            <div
              key={setting.key}
              className="grid gap-3 px-4 py-4 sm:grid-cols-[minmax(0,1fr)_minmax(12rem,15rem)] sm:items-center sm:gap-6 sm:px-5"
            >
              <div>
                <label
                  htmlFor={id}
                  className="text-sm font-medium text-radar-ink"
                >
                  {setting.label}
                </label>
                <p
                  id={`${id}-description`}
                  className="mt-1 text-sm leading-5 text-radar-muted"
                >
                  {setting.description}
                </p>
              </div>
              <div>
                <div className="flex items-center gap-3">
                  <Input
                    id={id}
                    type="number"
                    inputMode="numeric"
                    min={setting.min}
                    max={setting.max}
                    step={1}
                    value={values[setting.key] ?? ""}
                    onChange={(event) =>
                      onValueChange(setting.key, event.target.value)
                    }
                    aria-invalid={Boolean(errors[setting.key])}
                    aria-describedby={`${id}-description${errors[setting.key] ? ` ${errorId}` : ""}`}
                    disabled={disabled}
                    className="h-11 border-radar-border bg-radar-canvas px-3 text-radar-ink focus-visible:ring-2 focus-visible:ring-radar-secondary"
                  />
                  <span className="w-28 shrink-0 text-xs text-radar-muted">
                    {setting.unit}
                  </span>
                </div>
                {errors[setting.key] && (
                  <p id={errorId} className="mt-1 text-xs text-destructive">
                    {errors[setting.key]}
                  </p>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
