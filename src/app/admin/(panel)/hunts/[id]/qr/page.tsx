import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { getHunt, listHints } from "@/lib/hunts";
import { baseUrl, hintUrl, qrSvg } from "@/lib/qr";
import PrintButton from "@/components/PrintButton";
import { markPrintedAction } from "../../../../actions";

function preview(text: string, n = 70) {
  const t = text.replace(/\s+/g, " ").trim();
  return t.length > n ? `${t.slice(0, n)} …` : t || "(noch kein Text)";
}

export default async function QrPage({ params }: PageProps<"/admin/hunts/[id]/qr">) {
  const user = await requireUser();
  const { id } = await params;
  const hunt = getHunt(user.id, Number(id));
  if (!hunt) notFound();
  const hints = listHints(hunt.id);
  const base = await baseUrl();
  const codes = await Promise.all(hints.map(async (h) => ({ hint: h, svg: await qrSvg(hintUrl(base, h.token)) })));

  return (
    <div className="grid gap-6">
      <div className="no-print grid gap-3">
        <Link href={`/admin/hunts/${hunt.id}`} className="text-sm text-muted hover:text-ink">
          ← {hunt.title}
        </Link>
        <h1 className="m-0 font-title text-4xl font-bold leading-none">QR-Codes</h1>
        <p className="m-0 max-w-prose text-sm text-muted">
          Der <strong>Start-Code</strong> öffnet Hinweis 1, den gibst du den Spielenden. Jeden weiteren Code hängst du an den Ort, den der
          vorige Hinweis beschreibt. Beim Drucken kommt jeder Code auf ein eigenes Kärtchen mit Beschriftung.
        </p>
        {hints.length > 0 && (
          <div className="flex flex-wrap items-center gap-2">
            <PrintButton />
            {hunt.needsReprint && (
              <form action={markPrintedAction}>
                <input type="hidden" name="huntId" value={hunt.id} />
                <button className="btn btn-ghost">Erledigt: alles neu gedruckt</button>
              </form>
            )}
          </div>
        )}
        {hunt.needsReprint && hints.length > 0 && (
          <p className="m-0 rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger">
            Die Reihenfolge hat sich geändert. Bitte alle Codes neu drucken und die alten abnehmen.
          </p>
        )}
      </div>

      {hints.length === 0 ? (
        <p className="paper p-6 text-center text-muted">Noch keine Hinweise, also auch noch keine Codes.</p>
      ) : (
        <ol className="grid gap-4 sm:grid-cols-2 print:grid-cols-2 print:gap-3">
          {codes.map(({ hint, svg }) => (
            <li key={hint.id} className="paper grid break-inside-avoid gap-2 p-4 print:rounded-none print:border print:border-dashed print:border-[#999] print:shadow-none">
              <div className="flex items-baseline justify-between gap-2">
                <span className="font-title text-3xl font-bold leading-none">
                  {hint.position === 1 ? "Start" : `Code für Hinweis ${hint.position}`}
                </span>
                <span className="text-xs text-muted">{hunt.title}</span>
              </div>
              <div className="mx-auto w-full max-w-[240px] print:max-w-[200px]" dangerouslySetInnerHTML={{ __html: svg }} />
              <p className="m-0 text-sm">
                {hint.position === 1 ? (
                  <>
                    <strong>Den Spielenden geben.</strong> Öffnet Hinweis 1.
                  </>
                ) : (
                  <>
                    <strong>Aufhängen am Ort von Hinweis {hint.position - 1}:</strong>{" "}
                    <span className="font-hand text-base">{preview(hints[hint.position - 2]?.text ?? "")}</span>
                  </>
                )}
              </p>
              <a href={`/api/hunts/${hunt.id}/qr/${hint.id}`} className="no-print text-sm text-accent underline" download>
                Als PNG herunterladen
              </a>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
