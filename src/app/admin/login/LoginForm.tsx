"use client";

import { useActionState } from "react";
import { useT } from "@/i18n/client";
import { loginAction } from "../actions";

export default function LoginForm() {
  const t = useT();
  const [state, action, pending] = useActionState(loginAction, undefined);
  return (
    <form action={action} className="mt-6 grid gap-4">
      <label className="grid gap-1 text-sm font-semibold">
        {t.auth.email}
        <input className="field" type="email" name="email" autoComplete="username" defaultValue={state?.email} required />
      </label>
      <label className="grid gap-1 text-sm font-semibold">
        {t.auth.password}
        <input className="field" type="password" name="password" autoComplete="current-password" required />
      </label>
      {state?.error && (
        <p role="alert" className="rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger">
          {state.error}
        </p>
      )}
      <button className="btn btn-primary" disabled={pending}>
        {pending ? t.auth.loggingIn : t.auth.login}
      </button>
    </form>
  );
}
