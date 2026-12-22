import { useEffect, useMemo, useState } from "react";
import { TbAlertCircle, TbCheck, TbRefresh, TbSettings } from "react-icons/tb";
import { useSettingsList, useUpdateSettings } from "../hooks/useSettings.js";
import type { AdminSettingsKey } from "../types/settings.js";
import { Button } from "../../../components/ui/button.js";
import {
  SettingsGroupSection,
  type SettingGroup,
} from "./SettingsGroupSection.js";
import {
  useTransientMutationFeedback,
  useTransientState,
} from "../../../hooks/useTransientFeedback.js";

const GROUPS: SettingGroup[] = [
  {
    title: "Kuota penggunaan",
    description: "Batas penggunaan data dan ekspor untuk akun yang disetujui.",
    settings: [
      {
        key: "quota.data_request.concurrent",
        label: "Permintaan aktif bersamaan",
        description:
          "Jumlah permintaan data yang dapat diproses bersamaan per akun.",
        min: 1,
        max: 50,
        unit: "permintaan",
      },
      {
        key: "quota.data_request.monthly",
        label: "Permintaan data per bulan",
        description:
          "Permintaan data baru per akun per bulan. Satu permintaan berarti satu kategori di satu kecamatan.",
        min: 0,
        max: 10000,
        unit: "permintaan / bulan",
      },
      {
        key: "quota.export.monthly_rows",
        label: "Baris ekspor per bulan",
        description:
          "Jumlah maksimum baris yang dapat diekspor satu akun per bulan.",
        min: 0,
        max: 1000000,
        unit: "baris / bulan",
      },
      {
        key: "quota.global.jobs_daily",
        label: "Job scrape global per hari",
        description:
          "Batas jumlah job scrape yang dapat dijalankan seluruh sistem setiap hari.",
        min: 0,
        max: 100000,
        unit: "job / hari",
      },
    ],
  },
  {
    title: "Pembaruan data",
    description:
      "Lama data dianggap masih baru sebelum perlu dikumpulkan kembali.",
    settings: [
      {
        key: "stale_days.default",
        label: "Masa berlaku kategori lainnya",
        description:
          "Data kategori yang tidak masuk kategori cepat berubah atau stabil.",
        min: 1,
        max: 365,
        unit: "hari",
      },
      {
        key: "stale_days.fast",
        label: "Masa berlaku kategori cepat berubah",
        description: "Data kategori yang cenderung berubah lebih cepat.",
        min: 1,
        max: 365,
        unit: "hari",
      },
      {
        key: "stale_days.stable",
        label: "Masa berlaku kategori relatif stabil",
        description: "Data kategori yang cenderung jarang berubah.",
        min: 1,
        max: 365,
        unit: "hari",
      },
    ],
  },
  {
    title: "Operasional runner",
    description: "Waktu kerja job dan ambang untuk mendeteksi runner offline.",
    settings: [
      {
        key: "job.lease_seconds",
        label: "Batas waktu satu job",
        description:
          "Job yang melewati batas waktu ini dapat dikembalikan ke antrean.",
        min: 60,
        max: 86400,
        unit: "detik",
      },
      {
        key: "runner.offline_after_seconds",
        label: "Ambang runner offline",
        description:
          "Runner dianggap offline jika tidak mengirim heartbeat selama waktu ini.",
        min: 15,
        max: 3600,
        unit: "detik",
      },
    ],
  },
];

type Values = Partial<Record<AdminSettingsKey, string>>;

function getErrorMessage(error: unknown) {
  return error instanceof Error
    ? error.message
    : "Pengaturan gagal dimuat. Silakan coba lagi.";
}

export function SettingsForm() {
  const { settings, isLoading, isError, error, refetch } = useSettingsList();
  const updateSettings = useUpdateSettings({});
  const [values, setValues] = useState<Values>({});
  const [confirmSave, setConfirmSave] = useState(false);
  const [saved, setSaved] = useTransientState(false, 4000);
  useTransientMutationFeedback(updateSettings);

  useEffect(() => {
    if (!isLoading && !isError) {
      setValues(
        Object.fromEntries(
          settings.map(({ key, value }) => [key, String(value)]),
        ),
      );
    }
  }, [settings, isLoading, isError]);

  useEffect(() => {
    if (!updateSettings.isError) return;
    const timeout = window.setTimeout(() => setConfirmSave(false), 7000);
    return () => window.clearTimeout(timeout);
  }, [updateSettings.isError]);

  const changedValues = useMemo(() => {
    const current = new Map(
      settings.map(({ key, value }) => [key, String(value)]),
    );
    return Object.fromEntries(
      Object.entries(values).filter(
        ([key, value]) => current.get(key as AdminSettingsKey) !== value,
      ),
    ) as Partial<Record<AdminSettingsKey, number | string>>;
  }, [settings, values]);

  const errors = useMemo(() => {
    const result: Partial<Record<AdminSettingsKey, string>> = {};
    for (const group of GROUPS)
      for (const setting of group.settings) {
        const raw = values[setting.key as keyof Values] ?? "";
        if (raw.trim() === "")
          result[setting.key as keyof Values] = "Nilai wajib diisi.";
        else if (!/^\d+$/.test(raw))
          result[setting.key as keyof Values] =
            "Masukkan bilangan bulat positif atau nol.";
        else {
          const number = Number(raw);
          if (!Number.isSafeInteger(number))
            result[setting.key as keyof Values] = "Angka melebihi batas aman.";
          else if (number < setting.min || number > setting.max)
            result[setting.key as keyof Values] =
              `Masukkan nilai ${setting.min.toLocaleString("id-ID")}–${setting.max.toLocaleString("id-ID")} ${setting.unit}.`;
        }
      }
    return result;
  }, [values]);

  const hasErrors = Object.keys(errors).length > 0;
  const canSave = Object.keys(changedValues).length > 0 && !hasErrors;

  const saveChanges = () => {
    if (!canSave) return;
    updateSettings.mutate(changedValues, {
      onSuccess: () => {
        setConfirmSave(false);
        setSaved(true);
      },
    });
  };

  return (
    <div className="mx-auto max-w-5xl">
      <div className="mb-6 flex items-start gap-3">
        <span className="flex size-10 shrink-0 items-center justify-center border border-radar-border bg-radar-surface text-radar-primary">
          <TbSettings aria-hidden="true" className="size-5" />
        </span>
        <div>
          <h2 className="text-xl font-semibold text-radar-ink">
            Pengaturan operasional
          </h2>
          <p className="mt-1 max-w-2xl text-sm leading-6 text-radar-muted">
            Kelola kuota penggunaan, masa berlaku data, serta batas waktu
            runner.
          </p>
        </div>
      </div>

      {isLoading ? (
        <div role="status" aria-live="polite" className="space-y-4">
          <span className="sr-only">Memuat pengaturan…</span>
          {[0, 1, 2].map((item) => (
            <div
              key={item}
              className="h-40 animate-pulse border border-radar-border bg-radar-surface"
            />
          ))}
        </div>
      ) : isError ? (
        <div
          role="alert"
          className="border border-destructive/30 bg-radar-surface p-5"
        >
          <div className="flex items-start gap-3">
            <TbAlertCircle
              aria-hidden="true"
              className="mt-0.5 size-5 shrink-0 text-destructive"
            />
            <div className="min-w-0 flex-1">
              <h3 className="font-semibold text-radar-ink">
                Pengaturan tidak dapat dimuat
              </h3>
              <p className="mt-1 text-sm text-radar-muted">
                {getErrorMessage(error)}
              </p>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="mt-4 min-h-11 normal-case tracking-normal"
                onClick={() => void refetch()}
              >
                <TbRefresh aria-hidden="true" /> Coba lagi
              </Button>
            </div>
          </div>
        </div>
      ) : settings.length === 0 ? (
        <div className="border border-radar-border bg-radar-surface px-5 py-10 text-center">
          <p className="font-medium text-radar-ink">
            Pengaturan belum tersedia
          </p>
          <p className="mt-1 text-sm text-radar-muted">
            Belum ada pengaturan operasional yang dapat ditampilkan.
          </p>
        </div>
      ) : (
        <>
          <div className="space-y-4">
            {GROUPS.map((group) => (
              <SettingsGroupSection
                key={group.title}
                group={group}
                values={values}
                errors={errors}
                disabled={updateSettings.isPending}
                onValueChange={(key, value) => {
                  setSaved(false);
                  setValues((previous) => ({ ...previous, [key]: value }));
                }}
              />
            ))}
          </div>

          <div className="sticky bottom-20 z-10 mt-4 border border-radar-border bg-radar-surface/95 p-3 shadow-sm backdrop-blur md:bottom-4 sm:flex sm:items-center sm:justify-between sm:px-5">
            <p className="text-sm text-radar-muted" aria-live="polite">
              {saved && updateSettings.isSuccess ? (
                <span className="inline-flex items-center gap-1.5 text-radar-success">
                  <TbCheck aria-hidden="true" /> Perubahan berhasil disimpan.
                </span>
              ) : canSave ? (
                `${Object.keys(changedValues).length} pengaturan berubah.`
              ) : (
                "Semua pengaturan sudah tersimpan."
              )}
            </p>
            <Button
              type="button"
              className="mt-3 min-h-11 w-full normal-case tracking-normal sm:mt-0 sm:w-auto"
              disabled={!canSave || updateSettings.isPending}
              onClick={() => {
                updateSettings.reset();
                setConfirmSave(true);
              }}
            >
              {updateSettings.isPending ? "Menyimpan…" : "Simpan perubahan"}
            </Button>
          </div>

          {confirmSave && (
            <div
              role="group"
              aria-label="Konfirmasi simpan pengaturan"
              className="fixed inset-x-4 bottom-[calc(6rem+env(safe-area-inset-bottom))] z-40 mx-auto max-w-xl border border-radar-secondary/50 bg-radar-surface p-4 shadow-xl md:bottom-6"
            >
              <h3 className="font-semibold text-radar-ink">
                Konfirmasi perubahan
              </h3>
              <p className="mt-1 text-sm leading-5 text-radar-muted">
                Simpan {Object.keys(changedValues).length} perubahan pengaturan?
                Nilai baru akan berlaku untuk request berikutnya.
              </p>
              {updateSettings.isError && (
                <p role="alert" className="mt-2 text-sm text-destructive">
                  {getErrorMessage(updateSettings.error)}
                </p>
              )}
              <div className="mt-4 grid grid-cols-2 gap-2">
                <Button
                  type="button"
                  variant="outline"
                  className="min-h-11 normal-case tracking-normal"
                  disabled={updateSettings.isPending}
                  onClick={() => setConfirmSave(false)}
                >
                  Batal
                </Button>
                <Button
                  type="button"
                  className="min-h-11 normal-case tracking-normal"
                  disabled={updateSettings.isPending}
                  onClick={saveChanges}
                >
                  {updateSettings.isPending ? "Menyimpan…" : "Ya, simpan"}
                </Button>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
