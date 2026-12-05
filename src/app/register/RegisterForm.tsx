"use client";

import { useActionState } from "react";
import { useT } from "@/i18n/client";
import { registerAction } from "../admin/actions";

export default function RegisterForm({ invite }: { invite: string }) {
  const t = useT();
  const [state, action, pending] = useActionState(registerAction, undefined);

  if (state?.sentTo) {
    return (
      <div role="status" className="mt-6 grid gap-2 rounded-lg bg-ok-soft px-4 py-4 text-ok">
        <p className="m-0 font-title text-2xl font-bold leading-tight">{t.register.checkMailTitle}</p>
        <p className="m-0 text-sm text-ink">{t.register.checkMail(state.sentTo)}</p>
      </div>
    );
  }

  return (
    <form action={action} className="mt-6 grid gap-4">
      <input type="hidden" name="invite" value={invite} />
      <label className="grid gap-1 text-sm font-semibold">
        {t.auth.email}
        <input className="field" type="email" name="email" autoComplete="email" defaultValue={state?.email} maxLength={254} required />
      </label>
      <label className="grid gap-1 text-sm font-semibold">
        {t.auth.password}
        <input className="field" type="password" name="password" autoComplete="new-password" minLength={10} maxLength={200} required />
        <small className="font-normal text-muted">{t.register.passwordHint}</small>
      </label>
      <label className="grid gap-1 text-sm font-semibold">
        {t.register.passwordRepeat}
        <input className="field" type="password" name="passwordRepeat" autoComplete="new-password" minLength={10} maxLength={200} required />
      </label>
      <label className="flex items-start gap-2 text-sm">
        <input type="checkbox" name="consent" className="mt-1 accent-accent" required />
        <span>{t.register.consent}</span>
      </label>
      {state?.error && (
        <p role="alert" className="rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger">
          {state.error}
        </p>
      )}
      <button className="btn btn-primary" disabled={pending}>
        {pending ? t.register.submitting : t.register.submit}
      </button>
    </form>
  );
}
