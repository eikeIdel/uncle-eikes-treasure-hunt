import { H, W } from "@/lib/mapsketch";

let fontCss: Promise<string> | null = null;

async function toBase64(url: string) {
  const buf = await (await fetch(url)).arrayBuffer();
  let bin = "";
  const bytes = new Uint8Array(buf);
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}

/** Handschrift-Schrift als data-URL, damit sie auch im exportierten Bild erscheint. */
function embeddedFonts() {
  fontCss ??= Promise.all([toBase64("/fonts/patrick-hand.woff2"), toBase64("/fonts/patrick-hand-ext.woff2")]).then(
    ([a, b]) =>
      `@font-face{font-family:'Patrick Hand';src:url(data:font/woff2;base64,${a}) format('woff2');unicode-range:U+0000-00FF,U+2000-206F,U+20AC;}` +
      `@font-face{font-family:'Patrick Hand';src:url(data:font/woff2;base64,${b}) format('woff2');unicode-range:U+0100-02AF,U+1E00-1EFF;}`,
  );
  return fontCss;
}

/**
 * Wandelt die Zeichenfläche in ein PNG (doppelte Auflösung). Elemente mit
 * `data-export="skip"` (Auswahlrahmen, Hilfslinien) fehlen im Ergebnis.
 */
export async function exportPng(svg: SVGSVGElement, scale = 2): Promise<Blob> {
  const clone = svg.cloneNode(true) as SVGSVGElement;
  clone.querySelectorAll('[data-export="skip"]').forEach((n) => n.remove());
  clone.querySelectorAll("[data-paper]").forEach((n) => n.setAttribute("fill-opacity", "1"));
  clone.setAttribute("xmlns", "http://www.w3.org/2000/svg");
  clone.setAttribute("width", String(W * scale));
  clone.setAttribute("height", String(H * scale));
  clone.removeAttribute("class");
  clone.removeAttribute("style");
  const style = document.createElementNS("http://www.w3.org/2000/svg", "style");
  style.textContent = await embeddedFonts();
  clone.insertBefore(style, clone.firstChild);

  const xml = new XMLSerializer().serializeToString(clone);
  const url = URL.createObjectURL(new Blob([xml], { type: "image/svg+xml;charset=utf-8" }));
  try {
    const img = new Image();
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve();
      img.onerror = () => reject(new Error("Die Skizze ließ sich nicht in ein Bild umwandeln."));
      img.src = url;
    });
    // Safari braucht einen Moment, bis eingebettete Schriften im SVG-Bild bereit sind.
    await new Promise((r) => setTimeout(r, 60));
    const canvas = document.createElement("canvas");
    canvas.width = W * scale;
    canvas.height = H * scale;
    const ctx = canvas.getContext("2d")!;
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    return await new Promise<Blob>((resolve, reject) =>
      canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("PNG konnte nicht erzeugt werden."))), "image/png"),
    );
  } finally {
    URL.revokeObjectURL(url);
  }
}
