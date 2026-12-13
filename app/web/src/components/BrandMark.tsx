import { cn } from "../lib/utils";

export interface BrandMarkProps {
  readonly size?: number;
  readonly showWordmark?: boolean;
  readonly subtitle?: string;
  readonly className?: string;
}

export function BrandMark({
  size = 24,
  showWordmark = false,
  subtitle,
  className,
}: Readonly<BrandMarkProps>) {
  return (
    <span className={cn("inline-flex items-center gap-2.5 select-none", className)}>
      <svg
        aria-hidden="true"
        width={size}
        height={size}
        viewBox="0 0 32 32"
        fill="none"
        className="shrink-0 text-fg"
      >
        {/* Outer precision hexagon harness */}
        <path
          d="M16 2.5 L27.6 9.2 V22.8 L16 29.5 L4.4 22.8 V9.2 Z"
          fill="var(--color-surface-2)"
          stroke="currentColor"
          strokeOpacity="0.32"
          strokeWidth="1.25"
          strokeLinejoin="round"
        />

        {/* Subtle inner surface facet */}
        <path
          d="M16 4.8 L25.6 10.35 V21.65 L16 27.2 L6.4 21.65 V10.35 Z"
          fill="currentColor"
          fillOpacity="0.035"
        />

        {/* Highlighted upper chevron ridge */}
        <path
          d="M6.4 10.35 L16 4.8 L25.6 10.35"
          stroke="currentColor"
          strokeOpacity="0.52"
          strokeWidth="1.15"
          strokeLinecap="round"
          strokeLinejoin="round"
        />

        {/* Directed implication edges: foundation premises -> synthesis bridge */}
        <path
          d="M10.6 20.6 L16 15.2 L21.4 20.6"
          stroke="currentColor"
          strokeOpacity="0.58"
          strokeWidth="1.4"
          strokeLinecap="round"
          strokeLinejoin="round"
        />

        {/* Ascending synthesis vector -> amber mastery apex */}
        <path
          d="M16 15.2 L16 10.2"
          stroke="var(--color-amber)"
          strokeOpacity="0.88"
          strokeWidth="1.5"
          strokeLinecap="round"
        />

        {/* Grounded foundation premise nodes */}
        <circle cx="10.6" cy="20.6" r="1.95" fill="currentColor" fillOpacity="0.82" />
        <circle cx="21.4" cy="20.6" r="1.95" fill="currentColor" fillOpacity="0.82" />

        {/* Synthesis bridge junction */}
        <circle cx="16" cy="15.2" r="1.35" fill="currentColor" fillOpacity="0.72" />

        {/* Luminous Warm Studio Amber apex mastery node */}
        <circle cx="16" cy="9.4" r="2.8" fill="var(--color-amber)" />
        <circle cx="16" cy="9.4" r="0.95" fill="var(--color-surface-1)" />
      </svg>

      {showWordmark ? (
        <span className="flex min-w-0 flex-col leading-none">
          <span className="truncate text-[14px] font-semibold tracking-[-0.02em] text-fg">
            LearnHarness
          </span>
          {subtitle ? (
            <span className="mt-0.5 truncate text-[11px] font-normal text-fg-muted">
              {subtitle}
            </span>
          ) : null}
        </span>
      ) : null}
    </span>
  );
}
