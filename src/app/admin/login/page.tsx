import { redirect } from "next/navigation";
import { currentUser } from "@/lib/auth";
import LoginForm from "./LoginForm";

export const dynamic = "force-dynamic";

export default async function LoginPage() {
  if (await currentUser()) redirect("/admin");
  return (
    <main className="mx-auto grid min-h-dvh max-w-sm place-items-center px-4 py-10">
      <div className="paper w-full p-7">
        <h1 className="font-title text-4xl font-bold leading-none">Schatzmeister-Zugang</h1>
        <p className="mt-2 text-sm text-muted">Hier legst du Schnitzeljagden und Hinweise an.</p>
        <LoginForm />
      </div>
    </main>
  );
}
