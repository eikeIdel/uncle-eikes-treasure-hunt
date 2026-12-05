import "server-only";
import nodemailer, { type Transporter } from "nodemailer";

// Mail-Versand über SMTP, z. B. SMTP_URL=smtps://user:passwort@smtp.example.com:465
const SMTP_URL = process.env.SMTP_URL?.trim();
const MAIL_FROM = process.env.MAIL_FROM?.trim();

/** In der Entwicklung reicht die Konsole, im Betrieb braucht es SMTP. */
export function mailAvailable(): boolean {
  return (!!SMTP_URL && !!MAIL_FROM) || process.env.NODE_ENV !== "production";
}

let transport: Transporter | null = null;

export async function sendMail(to: string, subject: string, text: string) {
  if (!SMTP_URL || !MAIL_FROM) {
    if (process.env.NODE_ENV === "production") throw new Error("SMTP_URL/MAIL_FROM fehlen");
    console.info(`\n[mail] an ${to}: ${subject}\n${text}`);
    return;
  }
  transport ??= nodemailer.createTransport(SMTP_URL);
  await transport.sendMail({ from: MAIL_FROM, to, subject, text });
}
