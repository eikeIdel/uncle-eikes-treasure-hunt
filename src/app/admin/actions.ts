"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { login, logout, requireUser } from "@/lib/auth";
import {
  createHint,
  createHunt,
  deleteHint,
  deleteHunt,
  getHunt,
  getOwnedHint,
  renameHunt,
  setNeedsReprint,
} from "@/lib/hunts";

export type FormState = { error?: string; email?: string } | undefined;

export async function loginAction(_prev: FormState, form: FormData): Promise<FormState> {
  const email = String(form.get("email") ?? "");
  const password = String(form.get("password") ?? "");
  if (!email || !password) return { error: "Bitte E-Mail und Passwort eingeben.", email };
  const ok = await login(email, password);
  if (!ok) return { error: "E-Mail oder Passwort stimmt nicht.", email };
  redirect("/admin");
}

export async function logoutAction() {
  await logout();
  redirect("/admin/login");
}

export async function createHuntAction(form: FormData) {
  const user = await requireUser();
  const hunt = createHunt(user.id, String(form.get("title") ?? ""));
  redirect(`/admin/hunts/${hunt.id}`);
}

export async function renameHuntAction(form: FormData) {
  const user = await requireUser();
  const id = Number(form.get("huntId"));
  if (!getHunt(user.id, id)) return;
  renameHunt(id, String(form.get("title") ?? ""));
  revalidatePath(`/admin/hunts/${id}`);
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
