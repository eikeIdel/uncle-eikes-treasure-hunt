"use client";

import { useActionState } from "react";
import { useT } from "@/i18n/client";
import { completeResetAction } from "../../actions";

export default function NewPasswordForm({ token }: { token: string }) {
  const t = useT();
  const [state, action, pending] = useActionState(completeResetAction, undefined);
  return (
    <form action={action} className="grid gap-4">
      <input type="hidden" name="token" value={token} />
      <label className="grid gap-1 text-sm font-semibold">
        {t.reset.newPassword}
        <input className="field" type="password" name="password" autoComplete="new-password" minLength={10} maxLength={200} required />
        <small className="font-normal text-muted">{t.register.passwordHint}</small>
      </label>
      <label className="grid gap-1 text-sm font-semibold">
        {t.register.passwordRepeat}
        <input className="field" type="password" name="passwordRepeat" autoComplete="new-password" minLength={10} maxLength={200} required />
      </label>
      {state?.error && (
        <p role="alert" className="m-0 rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger">
          {state.error}
        </p>
      )}
      <button className="btn btn-primary" disabled={pending}>
        {pending ? t.reset.saving : t.reset.save}
      </button>
    </form>
  );
}
