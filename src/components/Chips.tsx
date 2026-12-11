// Tappable chip pickers shared by Create, Voice and Remix.
// Multi-select for instruments/genres, single-select for mood.
"use client";

const chipBase =
  "rounded-full border px-3 py-1.5 text-sm font-medium transition-colors duration-200";
const chipOn = "border-violet-accent bg-violet-accent/15 text-foreground";
const chipOff =
  "border-border bg-background text-muted hover:border-violet-accent/60 hover:text-foreground";

export function ChipGroup({
  label,
  options,
  selected,
  onToggle,
}: {
  label: string;
  options: readonly string[];
  selected: string[];
  onToggle: (value: string) => void;
}) {
  return (
    <fieldset>
      <legend className="mb-1.5 text-sm font-medium">{label}</legend>
      <div className="flex flex-wrap gap-2">
        {options.map((option) => {
          const active = selected.includes(option);
          return (
            <button
              key={option}
              type="button"
              aria-pressed={active}
              onClick={() => onToggle(option)}
              className={`${chipBase} ${active ? chipOn : chipOff}`}
            >
              {option}
            </button>
          );
        })}
      </div>
    </fieldset>
  );
}

export function SingleChips({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: readonly string[];
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <fieldset>
      <legend className="mb-1.5 text-sm font-medium">{label}</legend>
      <div className="flex flex-wrap gap-2">
        {options.map((option) => {
          const active = value === option;
          return (
            <button
              key={option}
              type="button"
              aria-pressed={active}
              onClick={() => onChange(active ? "" : option)}
              className={`${chipBase} ${active ? chipOn : chipOff}`}
            >
              {option}
            </button>
          );
        })}
      </div>
    </fieldset>
  );
}

/** Toggle helper for multi-select state. */
export function toggleInList(list: string[], value: string): string[] {
  return list.includes(value)
    ? list.filter((item) => item !== value)
    : [...list, value];
}
