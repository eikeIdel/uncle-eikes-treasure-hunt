import "server-only";
import { headers } from "next/headers";
import QRCode from "qrcode";

/** Öffentliche Adresse der App. In Coolify am besten PUBLIC_URL setzen. */
export async function baseUrl(): Promise<string> {
  const fromEnv = process.env.PUBLIC_URL?.replace(/\/+$/, "");
  if (fromEnv) return fromEnv;
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3000";
  const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
  return `${proto}://${host}`;
}

export function hintUrl(base: string, token: string) {
  return `${base}/h/${token}`;
}

export function qrSvg(text: string) {
  return QRCode.toString(text, { type: "svg", errorCorrectionLevel: "M", margin: 2, color: { dark: "#2b2a27", light: "#ffffff" } });
}

export function qrPng(text: string) {
  return QRCode.toBuffer(text, { type: "png", errorCorrectionLevel: "M", margin: 2, width: 1024, color: { dark: "#2b2a27", light: "#ffffff" } });
}
