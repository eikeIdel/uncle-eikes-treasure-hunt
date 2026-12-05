"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { currentUser, login, logout, requireUser, startSession } from "@/lib/auth";
import { getDict } from "@/i18n/server";
import { baseUrl } from "@/lib/qr";
import { mailAvailable } from "@/lib/mail";
import { confirmSignup, isValidEmail, normalizeEmail, startSignup } from "@/lib/signup";
import { inviterFor, regenerateInviteCode } from "@/lib/invites";
import { checkPassword, deleteAccount } from "@/lib/account";
import { completePasswordReset, requestPasswordReset } from "@/lib/reset";
import {
  createHint,
  createHunt,
  deleteHint,
  deleteHunt,
  getHunt,
  getOwnedHint,
  renameHunt,
  setHintTitle,
  setNeedsReprint,
} from "@/lib/hunts";

export type FormState = { error?: string; email?: string; sentTo?: string } | undefined;

export async function loginAction(_prev: FormState, form: FormData): Promise<FormState> {
  const t = await getDict();
  const email = String(form.get("email") ?? "");
  const password = String(form.get("password") ?? "");
  if (!email || !password) return { error: t.auth.missing, email };
  const ok = await login(email, password);
  if (!ok) return { error: t.auth.wrong, email };
  redirect("/admin");
}

/** Registrierung mit Double-Opt-in: Erst nach dem Klick in der Mail entsteht das Konto. */
export async function registerAction(_prev: FormState, form: FormData): Promise<FormState> {
  const t = await getDict();
  if (await currentUser()) redirect("/admin");
  if (!mailAvailable()) return { error: t.register.disabled };
  // Registrieren nur mit gültigem Einladungslink; geprüft wird hier noch einmal, nicht nur auf der Seite.
  const invitedBy = inviterFor(String(form.get("invite") ?? ""));
  if (invitedBy === null) return { error: t.register.inviteInvalid };
  const email = normalizeEmail(String(form.get("email") ?? ""));
  const password = String(form.get("password") ?? "");
  const repeat = String(form.get("passwordRepeat") ?? "");
  if (!isValidEmail(email)) return { error: t.register.invalidEmail, email };
  if (password.length < 10 || password.length > 200) return { error: t.register.passwordTooShort, email };
  if (password !== repeat) return { error: t.register.passwordMismatch, email };
  if (form.get("consent") !== "on") return { error: t.register.consentMissing, email };
  try {
    await startSignup(email, password, invitedBy, await baseUrl(), t);
  } catch (e) {
    console.error("Registrierungs-Mail fehlgeschlagen:", e);
    return { error: t.register.sendFailed, email };
  }
  return { sentTo: email };
}

export async function deleteAccountAction(_prev: FormState, form: FormData): Promise<FormState> {
  const user = await requireUser();
  const t = await getDict();
  if (!checkPassword(user.id, String(form.get("password") ?? ""))) return { error: t.account.wrongPassword };
  deleteAccount(user.id);
  await logout();
  redirect("/admin/login?deleted=1");
}

export async function requestResetAction(_prev: FormState, form: FormData): Promise<FormState> {
  const t = await getDict();
  if (!mailAvailable()) return { error: t.register.disabled };
  const email = normalizeEmail(String(form.get("email") ?? ""));
  if (!isValidEmail(email)) return { error: t.register.invalidEmail, email };
  try {
    await requestPasswordReset(email, await baseUrl(), t);
  } catch (e) {
    console.error("Passwort-Mail fehlgeschlagen:", e);
    return { error: t.register.sendFailed, email };
  }
  return { sentTo: email };
}

export async function completeResetAction(_prev: FormState, form: FormData): Promise<FormState> {
  const t = await getDict();
  const password = String(form.get("password") ?? "");
  if (password.length < 10 || password.length > 200) return { error: t.register.passwordTooShort };
  if (password !== String(form.get("passwordRepeat") ?? "")) return { error: t.register.passwordMismatch };
  const userId = completePasswordReset(String(form.get("token") ?? ""), password);
  if (userId === null) return { error: t.reset.invalid };
  await startSession(userId);
  redirect("/admin");
}

export async function regenerateInviteAction() {
  const user = await requireUser();
  regenerateInviteCode(user.id);
  revalidatePath("/admin");
}

export async function confirmSignupAction(form: FormData) {
  const userId = confirmSignup(String(form.get("token") ?? ""));
  if (userId === null) redirect("/register/confirm?invalid=1");
  await startSession(userId);
  redirect("/admin");
}

export async function logoutAction() {
  await logout();
  redirect("/admin/login");
}

export async function createHuntAction(form: FormData) {
  const user = await requireUser();
  const t = await getDict();
  const hunt = createHunt(user.id, String(form.get("title") ?? ""), t.admin.defaultHuntTitle);
  redirect(`/admin/hunts/${hunt.id}`);
}

export async function renameHuntAction(form: FormData) {
  const user = await requireUser();
  const id = Number(form.get("huntId"));
  if (!getHunt(user.id, id)) return;
  renameHunt(id, String(form.get("title") ?? ""), (await getDict()).admin.fallbackHuntTitle);
  revalidatePath(`/admin/hunts/${id}`);
}

export async function setHintTitleAction(form: FormData) {
  const user = await requireUser();
  const owned = getOwnedHint(user.id, Number(form.get("hintId")));
  if (!owned) return;
  setHintTitle(owned.hint.id, String(form.get("title") ?? ""));
  revalidatePath(`/admin/hunts/${owned.hunt.id}`, "layout");
}

export async function deleteHuntAction(form: FormData) {
  const user = await requireUser();
  const id = Number(form.get("huntId"));
  if (!getHunt(user.id, id)) return;
  deleteHunt(id);
  redirect("/admin");
}

export async function createHintAction(form: FormData) {
  const user = await requireUser();
  const huntId = Number(form.get("huntId"));
  if (!getHunt(user.id, huntId)) return;
  const hint = createHint(huntId);
  redirect(`/admin/hunts/${huntId}/hints/${hint.id}`);
}

export async function deleteHintAction(form: FormData) {
  const user = await requireUser();
  const hintId = Number(form.get("hintId"));
  const owned = getOwnedHint(user.id, hintId);
  if (!owned) return;
  deleteHint(owned.hunt.id, hintId);
  redirect(`/admin/hunts/${owned.hunt.id}`);
}

export async function markPrintedAction(form: FormData) {
  const user = await requireUser();
  const huntId = Number(form.get("huntId"));
  if (!getHunt(user.id, huntId)) return;
  setNeedsReprint(huntId, false);
  revalidatePath(`/admin/hunts/${huntId}`);
  revalidatePath(`/admin/hunts/${huntId}/qr`);
}
