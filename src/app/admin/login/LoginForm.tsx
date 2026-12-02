"use client";

import { useActionState } from "react";
import { loginAction } from "../actions";

export default function LoginForm() {
  const [state, action, pending] = useActionState(loginAction, undefined);
  return (
    <form action={action} className="mt-6 grid gap-4">
      <label className="grid gap-1 text-sm font-semibold">
        E-Mail
        <input className="field" type="email" name="email" autoComplete="username" defaultValue={state?.email} required />
      </label>
      <label className="grid gap-1 text-sm font-semibold">
        Passwort
        <input className="field" type="password" name="password" autoComplete="current-password" required />
      </label>
      {state?.error && (
        <p role="alert" className="rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger">
          {state.error}
        </p>
      )}
      <button className="btn btn-primary" disabled={pending}>
        {pending ? "Anmelden …" : "Anmelden"}
      </button>
    </form>
  );
}
