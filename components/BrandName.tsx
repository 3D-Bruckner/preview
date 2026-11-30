import type { Brand } from "@/backend";

// The header's name of whoever runs the instance (PREVIEW_BRAND_NAME), a link to their site when PREVIEW_BRAND_URL is set. With
// PREVIEW_BRAND_ACCENT it is a wordmark: how the name starts in the accent colour over a dimension line, the rest after it.
export function BrandName({ brand, className }: { brand: Brand; className?: string }) {
  const { accent, name, url } = brand;
  const mark = accent ? (
    <>
      <span className="relative inline-block text-accent">
        {accent}
        <svg viewBox="0 0 34 6" preserveAspectRatio="none" aria-hidden="true" className="absolute -bottom-2.5 left-0 h-1.5 w-full stroke-current">
          <path d="M1 3H33M1 0V6M33 0V6" />
        </svg>
      </span>
      {name.slice(accent.length)}
    </>
  ) : (
    name
  );
  if (!url) return <span className={className}>{mark}</span>;
  return (
    <a href={url} className={`${className ?? ""} ${accent ? "" : "hover:underline"}`}>
      {mark}
    </a>
  );
}
