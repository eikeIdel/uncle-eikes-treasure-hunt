"use client";

import { useActionState } from "react";
import { useT } from "@/i18n/client";
import { deleteAccountAction } from "../actions";

/** Konto-Bereich: Löschen nur nach erneuter Eingabe des Passworts. */
export default function AccountBox({ email }: { email: string }) {
  const t = useT();
  const [state, action, pending] = useActionState(deleteAccountAction, undefined);
  return (
    <section className="grid gap-2 border-t border-line pt-6">
      <h2 className="label-caps m-0">{t.account.heading}</h2>
      <p className="m-0 text-sm text-muted">{t.account.loggedInAs(email)}</p>
      <details open={!!state?.error}>
        <summary className="cursor-pointer text-sm text-muted">{t.account.delete}</summary>
        <form action={action} className="mt-3 grid max-w-md gap-3">
          <p className="m-0 text-sm">{t.account.deleteText}</p>
          <label className="grid gap-1 text-sm font-semibold">
            {t.account.passwordLabel}
            <input className="field" type="password" name="password" autoComplete="current-password" required />
          </label>
          {state?.error && (
            <p role="alert" className="m-0 rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger">
              {state.error}
            </p>
          )}
          <button className="btn btn-danger justify-self-start" disabled={pending}>
            {pending ? t.account.deleting : t.account.deleteButton}
          </button>
        </form>
      </details>
    </section>
  );
}
