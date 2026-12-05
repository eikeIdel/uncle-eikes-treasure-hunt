import "server-only";
import { cookies, headers } from "next/headers";
import { LOCALE_COOKIE, dictionaries, fromAcceptLanguage, isLocale, type Locale } from ".";

/** Sprache aus dem Cookie, sonst aus den Browser-Einstellungen. */
export async function getLocale(): Promise<Locale> {
  const fromCookie = (await cookies()).get(LOCALE_COOKIE)?.value;
  if (isLocale(fromCookie)) return fromCookie;
  return fromAcceptLanguage((await headers()).get("accept-language"));
}

export async function getDict() {
  return dictionaries[await getLocale()];
}
