import { useReducedMotion } from "../lib/a11y";

type SegmentedProps = {
  label: string;
  options: string[];
  value: string;
  onChange: (value: string) => void;
};

export function Segmented({ label, options, value, onChange }: SegmentedProps) {
  void useReducedMotion();
  return (
    <div className="segmented" role="tablist" aria-label={label}>
      {options.map((option) => {
        const selected = option === value;
        return (
          <button
            key={option}
            type="button"
            role="tab"
            aria-selected={selected}
            className="seg"
            onClick={() => onChange(option)}
          >
            {selected && <span className="thumb" />}
            <span className="seg-label">{option}</span>
          </button>
        );
      })}
    </div>
  );
}
