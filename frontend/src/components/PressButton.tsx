import { useReducedMotion } from "../lib/a11y";

// type removed - see signature below

export function PressButton({ prominent = false, className = "", children, ...rest }: React.ButtonHTMLAttributes<HTMLButtonElement> & { prominent?: boolean }) {
  const reduceMotion = useReducedMotion();
  return (
    <button
      type="button"
      className={`btn ${prominent ? "prominent" : ""} ${className}`.trim()}
      style={{ transition: reduceMotion ? "none" : undefined }}
      {...rest}
    >
      {children}
    </button>
  );
}
