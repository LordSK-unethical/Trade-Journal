import { useLayoutEffect, type RefObject } from "react";

const SVG_NS = "http://www.w3.org/2000/svg";

function svgEl(tag: string, attrs: Record<string, string | number>): SVGElement {
  const el = document.createElementNS(SVG_NS, tag) as SVGElement;
  for (const [key, value] of Object.entries(attrs)) el.setAttribute(key, String(value));
  return el;
}

const ramp = (distance: number, bezel: number) => {
  if (distance >= bezel) return 0;
  const t = 1 - distance / bezel;
  return 1 - Math.sqrt(1 - t * t);
};

export function displacementMapURL(w: number, h: number, bezel: number): string {
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) return "";
  const img = ctx.createImageData(w, h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      const px = ramp(Math.min(x, w - 1 - x), bezel) * (x < w / 2 ? 1 : -1);
      const py = ramp(Math.min(y, h - 1 - y), bezel) * (y < h / 2 ? 1 : -1);
      img.data[i] = 128 + 127 * px;
      img.data[i + 1] = 128 + 127 * py;
      img.data[i + 2] = 128;
      img.data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return canvas.toDataURL();
}

export function isChromium(): boolean {
  const nav = navigator as Navigator & { userAgentData?: { brands: { brand: string }[] } };
  return !!nav.userAgentData?.brands.some((b) => b.brand === "Chromium");
}

function defsHost(): Element {
  let host: Element | null = document.getElementById("liquid-glass-defs");
  if (!host) {
    const svg = svgEl("svg", { width: 0, height: 0, "aria-hidden": "true", style: "position:absolute" });
    host = svgEl("defs", { id: "liquid-glass-defs" });
    svg.appendChild(host);
    document.body.appendChild(svg);
  }
  return host;
}

export function ensureRefractionFilter(el: HTMLElement, id: string, maxShift = 16): void {
  const rect = el.getBoundingClientRect();
  const w = Math.max(1, Math.round(rect.width));
  const h = Math.max(1, Math.round(rect.height));
  let filter: Element | null = document.getElementById(id);
  if (!filter) {
    filter = svgEl("filter", {
      id,
      x: 0,
      y: 0,
      width: "100%",
      height: "100%",
      "color-interpolation-filters": "sRGB",
    });
    filter.appendChild(svgEl("feImage", { x: 0, y: 0, preserveAspectRatio: "none", result: "map" }));
    filter.appendChild(
      svgEl("feDisplacementMap", { in: "SourceGraphic", in2: "map", xChannelSelector: "R", yChannelSelector: "G" })
    );
    defsHost().appendChild(filter);
  }
  const image = filter.querySelector("feImage")!;
  const displace = filter.querySelector("feDisplacementMap")!;
  image.setAttribute("width", String(w));
  image.setAttribute("height", String(h));
  image.setAttribute("href", displacementMapURL(w, h, Math.min(24, Math.min(w, h) / 2)));
  displace.setAttribute("scale", String(maxShift * 2));
  el.style.setProperty("--refract", `url(#${id})`);
}

export function useRefraction(ref: RefObject<HTMLElement | null>, enabled: boolean, maxShift = 16): void {
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || !enabled || !isChromium()) return;
    const id = `lg-${Math.random().toString(36).slice(2, 10)}`;
    ensureRefractionFilter(el, id, maxShift);
    el.classList.add("is-refracting");
    const observer = new ResizeObserver(() => ensureRefractionFilter(el, id, maxShift));
    observer.observe(el);
    return () => {
      observer.disconnect();
      el.classList.remove("is-refracting");
      el.style.removeProperty("--refract");
      document.getElementById(id)?.remove();
    };
  }, [ref, enabled, maxShift]);
}
