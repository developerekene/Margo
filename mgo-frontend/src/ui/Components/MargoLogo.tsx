type MargoLogoProps = {
  /** Controls the mark size and the wordmark type scale. */
  size?: "sm" | "md" | "lg";
  /** Hide the wordmark and render the mark only. */
  showWordmark?: boolean;
  className?: string;
};

const SIZES = {
  sm: { mark: "h-7 w-7", word: "text-[15px]" },
  md: { mark: "h-9 w-9", word: "text-[19px]" },
  lg: { mark: "h-11 w-11", word: "text-[23px]" },
} as const;

/** Brand logo — the shared mark from `public/margo_logo.png`. */
export function MargoLogo({
  size = "md",
  showWordmark = true,
  className = "",
}: MargoLogoProps) {
  const scale = SIZES[size];

  return (
    <span className={`inline-flex items-center gap-2.5 ${className}`}>
      <img
        src="/margo_logo.png"
        alt="Margo"
        draggable={false}
        className={`shrink-0 object-contain ${scale.mark}`}
      />
      {showWordmark ? (
        <span
          className={`font-semibold tracking-tight text-ink-900 ${scale.word}`}
        >
          Margo
        </span>
      ) : null}
    </span>
  );
}
