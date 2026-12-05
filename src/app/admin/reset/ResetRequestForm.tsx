"use client";

import { useActionState } from "react";
import { useT } from "@/i18n/client";
import { requestResetAction } from "../actions";

export default function ResetRequestForm() {
  const t = useT();
  const [state, action, pending] = useActionState(requestResetAction, undefined);

  if (state?.sentTo) {
    return (
      <div role="status" className="mt-6 grid gap-2 rounded-lg bg-ok-soft px-4 py-4 text-ok">
        <p className="m-0 font-title text-2xl font-bold leading-tight">{t.reset.sentTitle}</p>
        <p className="m-0 text-sm text-ink">{t.reset.sent(state.sentTo)}</p>
      </div>
    );
  }

  return (
    <form action={action} className="mt-6 grid gap-4">
      <label className="grid gap-1 text-sm font-semibold">
        {t.auth.email}
        <input className="field" type="email" name="email" autoComplete="username" defaultValue={state?.email} maxLength={254} required />
      </label>
      {state?.error && (
        <p role="alert" className="rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger">
          {state.error}
        </p>
      )}
      <button className="btn btn-primary" disabled={pending}>
        {pending ? t.reset.submitting : t.reset.submit}
      </button>
    </form>
  );
}
