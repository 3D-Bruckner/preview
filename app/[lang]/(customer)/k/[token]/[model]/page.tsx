import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { headers } from "next/headers";
import { customerModel, customerPath, recordView } from "@/backend";
import { runtime } from "@/app/_lib/runtime";
import { copyFor } from "@/components/copy";
import { formatDay } from "@/components/format";
import { CrumbIcon, OpenIcon } from "@/components/icons";
import { Card } from "@/components/Card";
import { Clamp } from "@/components/Clamp";
import { Disclosure } from "@/components/Disclosure";
import { Drawings } from "@/components/Drawings";
import { ModelReview } from "@/components/ModelReview";
import { Feedback } from "./Feedback";
import { VersionLink } from "./VersionLink";
import { Markdown } from "@/components/Markdown";
import { ui } from "@/components/ui";

type Props = PageProps<"/[lang]/k/[token]/[model]">;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { token, model } = await params;
  const view = customerModel(runtime(), token, model);
  return view ? { title: view.model.title } : {};
}

// One model of a customer's: the 3D view of the picked version (the newest unless ?v=<number> picks another), Maße and Druck under it, the
// drawings in a tab of their own (?view=drawings), beside the view the parts with their colour pickers, and under it all the Rückmeldung card (ModelReview); under 1024 px it all stacks. One
// version picker by the title, and what is new in the shown version under it. Nothing here is a download: no download attribute, and only
// a PDF drawing is a link, which the browser opens in its own viewer. A model that is not the token's customer's is the same 404 as any
// missing page. A look by the customer is recorded (recordView); one by someone signed in to the web app is not, and the version links
// don't prefetch, which would count as a look.
export default async function CustomerModelPage({ params, searchParams }: Props) {
  const { lang, token, model } = await params;
  const rt = runtime();
  const view = customerModel(rt, token, model);
  if (!view) notFound();
  const t = copyFor(lang).customer;
  const asked = Number((await searchParams).v);
  const shown = view.versions.find((v) => v.number === asked) ?? view.versions[0]!;
  if (!(await rt.person(await headers()))) recordView(rt, token, shown.id);
  const path = `${customerPath(token)}/${view.model.id}`;
  const when = (iso: string) => <time dateTime={iso}>{formatDay(lang, iso)}</time>;
  return (
    <>
      <nav aria-label={t.breadcrumb} className="flex items-center gap-1.5 text-sm text-muted">
        <Link href={customerPath(token)} className="underline underline-offset-3 hover:text-ink">
          {t.yourModels}
        </Link>
        <CrumbIcon aria-hidden="true" className="size-3.5 shrink-0" />
        <span className="truncate">{view.model.title}</span>
      </nav>

      <div className="mt-3 mb-5 flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <h1 className={`${ui.h1} break-words md:text-[2.25rem]`}>{view.model.title}</h1>
          {view.model.description && (
            <div className="mt-2 max-w-[42rem] text-muted">
              <Clamp key={view.model.id} long={view.model.description.length > 220 || view.model.description.split("\n").length > 3}>
                <Markdown text={view.model.description} />
              </Clamp>
            </div>
          )}
          {shown.note && view.versions.length > 1 && (
            <p className="mt-2 max-w-[42rem]">
              <b className="font-semibold">{t.newIn(shown.number)}</b> {shown.note}
            </p>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {/* The card is under the 3D view and the drawings, out of sight at first. */}
          <a
            href="#feedback"
            className="inline-flex min-h-10 items-center rounded-md border border-line bg-paper px-2.5 text-sm font-medium hover:bg-surface sm:px-3"
          >
            {t.toFeedback}
          </a>
          {/* The version picker: a disclosure of links, so it works without JavaScript. */}
          <Disclosure className="relative">
            <summary className="inline-flex min-h-10 cursor-pointer list-none items-center gap-1.5 rounded-md border border-line bg-paper px-2.5 sm:px-3 text-sm tabular [&::-webkit-details-marker]:hidden">
              <span className="font-semibold">
                {t.version(shown.number)}
                {" · "}
                {when(shown.createdAt)}
              </span>
              <OpenIcon aria-hidden="true" className="size-4 shrink-0" />
            </summary>
            <ul
              aria-label={t.chooseVersion}
              className="absolute right-0 z-10 mt-1 min-w-72 overflow-hidden rounded-md border border-border bg-paper py-1 text-sm shadow-md"
            >
              {view.versions.map((v) => (
                <li key={v.number}>
                  <VersionLink
                    path={path}
                    version={v.number}
                    aria-current={v.number === shown.number ? "page" : undefined}
                    className={`block px-3 py-2 hover:bg-surface ${v.number === shown.number ? "font-semibold" : ""}`}
                  >
                    <span className="tabular">
                      {t.version(v.number)}
                      {" · "}
                      {when(v.createdAt)}
                    </span>
                    {v.note && <span className="block text-[0.8125rem] font-normal text-muted">{v.note}</span>}
                  </VersionLink>
                </li>
              ))}
            </ul>
          </Disclosure>
        </div>
      </div>

      {/* Keyed by the file: another version starts the review over (whole model, nothing picked). */}
      <ModelReview
        key={shown.threemfUrl}
        src={shown.threemfUrl}
        label={t.viewer(view.model.title)}
        facts={shown.facts}
        figures={shown.figures}
        printPending={shown.printPending}
        filaments={view.filaments}
        drawingCount={shown.drawings.length}
        drawings={
          shown.drawings.length > 0 && (
            <Card id="drawings" title={t.drawings} aside={shown.drawings.length}>
              <Drawings drawings={shown.drawings.map((d) => ({ url: d.url, kind: d.kind, text: d.text && <Markdown text={d.text} /> }))} />
            </Card>
          )
        }
      >
        <Feedback
          token={token}
          modelId={view.model.id}
          versionNumber={shown.number}
          sent={shown.feedback.map((f) => ({
            createdAt: f.createdAt,
            day: formatDay(lang, f.createdAt),
            comment: f.comment,
            wishes: f.wishes.map((w) => ({ part: w.part, partName: w.partName, name: w.filament.name, material: w.filament.material })),
          }))}
        />
      </ModelReview>
    </>
  );
}
