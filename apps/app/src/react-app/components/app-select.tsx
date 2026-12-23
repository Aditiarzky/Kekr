import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "./ui/select.js";

export type SelectOption = { value: string; label: string };

// Untuk daftar pendek dan tetap. Daftar panjang atau bisa bertambah memakai AppCombobox.
export function AppSelect({
  value, onChange, options, placeholder, disabled, id, className, "aria-label": ariaLabel,
}: {
  value: string;
  onChange: (value: string) => void;
  options: SelectOption[];
  placeholder?: string;
  disabled?: boolean;
  id?: string;
  className?: string;
  "aria-label"?: string;
}) {
  return (
    <Select
      items={options}
      value={options.some((option) => option.value === value) ? value : null}
      onValueChange={(next) => onChange((next as string | null) ?? "")}
      disabled={disabled}
    >
      <SelectTrigger id={id} className={className} aria-label={ariaLabel}>
        <SelectValue placeholder={placeholder} />
      </SelectTrigger>
      <SelectContent>
        {options.map((option) => <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>)}
      </SelectContent>
    </Select>
  );
}
