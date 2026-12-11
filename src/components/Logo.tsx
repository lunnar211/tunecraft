// Original TuneCraft logo: a musical note with a small spark
// (the "craft" motif), drawn in the violet -> coral gradient.
// The brand name is plain text next to it, never baked into
// an image, so renaming stays a one-line change.
import { BRAND } from "@/lib/brand";

export function LogoMark({ size = 36 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 48 48"
      fill="none"
      role="img"
      aria-label={`${BRAND.name} logo`}
    >
      <defs>
        <linearGradient id="tc-logo-grad" x1="6" y1="6" x2="42" y2="42">
          <stop offset="0%" stopColor="#7C5CFF" />
          <stop offset="100%" stopColor="#FF6B6B" />
        </linearGradient>
      </defs>
      {/* Rounded tile */}
      <rect x="2" y="2" width="44" height="44" rx="12" fill="url(#tc-logo-grad)" />
      {/* Eighth note */}
      <path
        d="M30 12v17.2a5.5 5.5 0 1 1-3-4.9V17l-8 2.2v13a5.5 5.5 0 1 1-3-4.9V14.5L30 12Z"
        fill="#fff"
      />
      {/* Craft spark */}
      <path d="M36 8l1.1 2.9L40 12l-2.9 1.1L36 16l-1.1-2.9L32 12l2.9-1.1L36 8Z" fill="#fff" opacity="0.9" />
    </svg>
  );
}

export function Logo({ size = 36 }: { size?: number }) {
  return (
    <span className="inline-flex items-center gap-2.5">
      <LogoMark size={size} />
      <span className="font-display text-xl font-bold tracking-tight">
        {BRAND.name}
      </span>
    </span>
  );
}
