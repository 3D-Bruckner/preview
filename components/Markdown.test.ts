import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { Markdown } from "./Markdown";

const html = (text: string) => renderToStaticMarkup(createElement(Markdown, { text }));

describe("Markdown", () => {
  it("shows emphasis, lists, tables, and keeps line breaks", () => {
    const out = html("**fett** *kursiv*\nzweite Zeile\n\n- a\n- b\n\n| A | B |\n|---|---|\n| 1 | 2 |");
    for (const part of ["<strong>fett</strong>", "<em>kursiv</em>", "<br/>", "<li>a</li>", "<td>1</td>"]) expect(out).toContain(part);
  });

  it("shows HTML as text and runs none of it", () => {
    const out = html('<script>alert(1)</script>\n\n<img src=x onerror="alert(1)">');
    expect(out).not.toMatch(/<script|<img/);
    expect(out).toContain("&lt;script&gt;");
  });

  it("loads no picture, and shows its description", () => {
    const out = html("![Seite](https://elsewhere.example/a.png)");
    expect(out).not.toMatch(/<img|elsewhere/);
    expect(out).toContain("Seite");
  });

  it("links leave no referrer, and an address that runs script is dropped", () => {
    expect(html("[x](https://example.com)")).toMatch(/<a href="https:\/\/example\.com" target="_blank" rel="noreferrer nofollow"/);
    for (const bad of ["javascript:alert(1)", "JaVaScRiPt:alert(1)", "data:text/html,x", "vbscript:x"])
      expect(html(`[x](${bad})`)).not.toMatch(/script:|data:/i);
  });

  it("adds no heading and no id to the page's outline", () => {
    const out = html("# Groß\n\nText[^1]\n\n[^1]: Fuß zwei");
    expect(out).not.toMatch(/<h[1-6]|\sid=/);
    expect(out).toContain("Groß");
    expect(out).toContain("[^1]");
  });
});
