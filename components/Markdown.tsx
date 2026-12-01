import ReactMarkdown, { type Components, type Options } from "react-markdown";
import remarkBreaks from "remark-breaks";
import remarkGfm from "remark-gfm";

// Footnotes stay text: their anchors would need ids, and a page shows several texts.
const NO_FOOTNOTES = { disable: { null: ["gfmFootnoteDefinition", "gfmFootnoteCall", "gfmPotentialFootnoteCall"] } };
function noFootnotes(this: { data: () => unknown }) {
  const data = this.data() as { micromarkExtensions?: unknown[] };
  (data.micromarkExtensions ??= []).push(NO_FOOTNOTES);
}

const PLUGINS: Options["remarkPlugins"] = [remarkGfm, remarkBreaks, noFootnotes];

// A heading is bold text, whatever its level: the page's own outline stays right wherever the text stands.
const heading: Components["h1"] = ({ children }) => <p className="font-semibold text-ink">{children}</p>;
const components: Components = {
  h1: heading,
  h2: heading,
  h3: heading,
  h4: heading,
  h5: heading,
  h6: heading,
  // The page's address is the customer's secret link, so no link passes it on.
  a: ({ href, children }) => (
    <a href={href} target="_blank" rel="noreferrer nofollow" className="underline underline-offset-3">
      {children}
    </a>
  ),
  // A picture from elsewhere would tell its server who looks, so only its description is shown.
  img: ({ alt }) => <>{alt}</>,
  table: ({ children }) => (
    // Focusable, so the keyboard reaches what doesn't fit.
    <div tabIndex={0} className="overflow-x-auto">
      <table className="text-left [&_:is(th,td)]:border [&_:is(th,td)]:border-border [&_:is(th,td)]:px-2 [&_:is(th,td)]:py-1">{children}</table>
    </div>
  ),
};

const LOOK =
  "space-y-2 break-words [&_blockquote]:border-l-2 [&_blockquote]:border-line [&_blockquote]:pl-3 [&_code]:font-mono [&_code]:text-[0.9em] [&_ol]:list-decimal [&_ol]:pl-5 [&_pre]:overflow-x-auto [&_pre]:whitespace-pre-wrap [&_strong]:font-semibold [&_ul]:list-disc [&_ul]:pl-5 [&_ul.contains-task-list]:list-none [&_ul.contains-task-list]:pl-0";

/**
 * A text the operator wrote in Markdown. HTML in it is shown as text, and react-markdown drops an address that isn't http(s), mail or
 * relative. A line break stays one. For server components only: the parser isn't sent to the browser.
 */
export function Markdown({ text, className = "" }: { text: string; className?: string }) {
  return (
    <div className={`${LOOK} ${className}`}>
      <ReactMarkdown remarkPlugins={PLUGINS} components={components}>
        {text}
      </ReactMarkdown>
    </div>
  );
}
