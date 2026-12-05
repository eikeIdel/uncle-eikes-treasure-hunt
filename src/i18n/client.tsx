"use client";

import { createContext, useContext } from "react";
import { DEFAULT_LOCALE, dictionaries, type Locale } from ".";

const LocaleContext = createContext<Locale>(DEFAULT_LOCALE);

export function I18nProvider({ locale, children }: { locale: Locale; children: React.ReactNode }) {
  return <LocaleContext value={locale}>{children}</LocaleContext>;
}

export function useLocale(): Locale {
  return useContext(LocaleContext);
}

/** Texte der aktuellen Sprache für Client-Komponenten. */
export function useT() {
  return dictionaries[useContext(LocaleContext)];
}
