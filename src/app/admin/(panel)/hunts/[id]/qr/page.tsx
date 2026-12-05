import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { getHunt, listHints } from "@/lib/hunts";
import { getDict } from "@/i18n/server";
import { baseUrl, hintUrl, qrSvg } from "@/lib/qr";
import { hintLabel } from "@/lib/hintLabel";
import PrintButton from "@/components/PrintButton";
import { markPrintedAction } from "../../../../actions";

export default async function QrPage({ params }: PageProps<"/admin/hunts/[id]/qr">) {
  const user = await requireUser();
  const { id } = await params;
  const hunt = getHunt(user.id, Number(id));
  if (!hunt) notFound();
  const hints = listHints(hunt.id);
  const t = await getDict();
  const base = await baseUrl();
  const codes = await Promise.all(hints.map(async (h) => ({ hint: h, svg: await qrSvg(hintUrl(base, h.token)) })));

  return (
    <div className="grid gap-6">
      <div className="no-print grid gap-3">
        <Link href={`/admin/hunts/${hunt.id}`} className="text-sm text-muted hover:text-ink">
          ← {hunt.title}
        </Link>
        <h1 className="m-0 font-title text-4xl font-bold leading-none">{t.qr.heading}</h1>
        <p className="m-0 max-w-prose text-sm text-muted">
          {t.qr.introStart}
          <strong>{t.qr.introStrong}</strong>
          {t.qr.introRest}
        </p>
        {hints.length > 0 && (
          <div className="flex flex-wrap items-center gap-2">
            <PrintButton />
            {hunt.needsReprint && (
              <form action={markPrintedAction}>
                <input type="hidden" name="huntId" value={hunt.id} />
                <button className="btn btn-ghost">{t.qr.markPrinted}</button>
              </form>
            )}
          </div>
        )}
        {hunt.needsReprint && hints.length > 0 && (
          <p className="m-0 rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger">
            {t.qr.reprintNote}
          </p>
        )}
      </div>

      {hints.length === 0 ? (
        <p className="paper p-6 text-center text-muted">{t.qr.noHints}</p>
      ) : (
        <ol className="grid gap-4 sm:grid-cols-2 print:grid-cols-2 print:gap-3">
          {codes.map(({ hint, svg }) => (
            <li key={hint.id} className="paper grid break-inside-avoid gap-2 p-4 print:rounded-none print:border print:border-dashed print:border-[#999] print:shadow-none">
              <span className="font-title text-3xl font-bold leading-none">
                {hintLabel(hint, hints.length, t)}
              </span>
              <div className="mx-auto w-full max-w-[240px] print:max-w-[200px]" dangerouslySetInnerHTML={{ __html: svg }} />
              <a href={`/api/hunts/${hunt.id}/qr/${hint.id}`} className="no-print text-sm text-accent underline" download>
                {t.qr.downloadPng}
              </a>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
