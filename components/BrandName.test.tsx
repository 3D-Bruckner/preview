import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { BrandName } from "./BrandName";

const brand = { name: "Test Studio", accentColor: "#1d4ed8" };

describe("BrandName", () => {
  it("is the plain name when no part of it is accented", () => {
    expect(renderToStaticMarkup(<BrandName brand={brand} />)).toBe("<span>Test Studio</span>");
  });

  it("sets the accented part in the accent colour over a dimension line, and still reads as the name", () => {
    const html = renderToStaticMarkup(<BrandName brand={{ ...brand, accent: "Test", url: "https://studio.example.com" }} />);
    expect(html).toMatch(/^<a href="https:\/\/studio.example.com"/);
    expect(html).toMatch(/text-accent[^>]*>Test<svg[^>]*aria-hidden="true"/);
    expect(html.replace(/<[^>]+>/g, "")).toBe("Test Studio");
  });
});
