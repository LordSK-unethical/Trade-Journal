import { useRef, type CSSProperties, type ReactNode } from "react";
import { useRefraction } from "../lib/refraction";
import { useReducedTransparency } from "../lib/a11y";

type GlassPanelProps = {
  variant?: "regular" | "clear";
  refract?: boolean;
  radius?: number | string;
  className?: string;
  style?: CSSProperties;
  children?: ReactNode;
  tint?: number; // 0..1 liquid-glass slider
};

export function GlassPanel({
  variant = "regular",
  refract = false,
  radius = 16,
  className = "",
  style,
  children,
  tint = 0.3,
}: GlassPanelProps) {
  const ref = useRef<HTMLDivElement>(null);
  const reduceTransparency = useReducedTransparency();
  useRefraction(ref, refract && !reduceTransparency);

  const tintAlpha = variant === "clear" ? 0.06 + 0.06 * tint : 0.14 + 0.28 * tint;
  const blur = variant === "clear" ? 6 + 4 * tint : 14 + 8 * tint;

  return (
    <div
      ref={ref}
      className={["glass", variant === "clear" ? "glass--clear" : "", className].join(" ").trim()}
      style={{ borderRadius: radius, ...style }}
      onPointerMove={(e) => {
        const el = e.currentTarget;
        const r = el.getBoundingClientRect();
        el.style.setProperty("--gx", `${e.clientX - r.left}px`);
        el.style.setProperty("--gy", `${e.clientY - r.top}px`);
      }}
      data-tint={tint.toFixed(2)}
    >
      <style>{`
        [data-tint="${tint.toFixed(2)}"] { --tint-alpha: ${tintAlpha.toFixed(3)}; --blur: ${blur.toFixed(1)}px; }
      `}</style>
      {children}
    </div>
  );
}
