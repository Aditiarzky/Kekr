import { useState } from "react";
import { Button } from "./ui/button.js";
import { Combobox, ComboboxContent, ComboboxInput, ComboboxItem, ComboboxList } from "./ui/combobox.js";
import type { SelectOption } from "./app-select.js";

// Untuk daftar panjang atau yang bisa bertambah: wilayah se-Indonesia dan kategori.
export function AppCombobox({
  value, onChange, options, placeholder, disabled, id, className, createLabel, onCreate,
  "aria-label": ariaLabel,
}: {
  value: SelectOption | null;
  onChange: (option: SelectOption | null) => void;
  options: SelectOption[];
  placeholder: string;
  disabled?: boolean;
  id?: string;
  className?: string;
  createLabel?: (input: string) => string;
  onCreate?: (input: string) => void;
  "aria-label"?: string;
}) {
  const [input, setInput] = useState("");
  const name = input.trim();
  const canCreate = Boolean(onCreate && name) &&
    !options.some((option) => option.label.toLowerCase() === name.toLowerCase()) &&
    name !== value?.label;

  return (
    <Combobox
      items={options}
      value={value}
      onValueChange={(next: SelectOption | null) => onChange(next)}
      onInputValueChange={setInput}
      isItemEqualToValue={(a: SelectOption, b: SelectOption) => a.value === b.value}
      limit={50}
      disabled={disabled}
    >
      <ComboboxInput id={id} aria-label={ariaLabel} className={`w-full max-lg:h-11 ${className ?? ""}`} placeholder={placeholder} disabled={disabled} />
      <ComboboxContent>
        <ComboboxList>
          {(option: SelectOption) => <ComboboxItem key={option.value} value={option}>{option.label}</ComboboxItem>}
        </ComboboxList>
        {canCreate ? (
          <Button type="button" variant="ghost" size="sm" className="w-full justify-start" onClick={() => onCreate!(name)}>
            {createLabel?.(name) ?? `Tambah "${name}"`}
          </Button>
        ) : (
          <p className="hidden px-3 py-2 text-sm text-muted-foreground group-data-empty/combobox-content:block">Tidak ada yang cocok</p>
        )}
      </ComboboxContent>
    </Combobox>
  );
}
