/** Soft green and amber background glows. */
export function Glows() {
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0">
      <div className="absolute -left-32 top-10 h-80 w-80 rounded-full bg-drawlead-mint blur-3xl" />
      <div className="absolute -right-32 bottom-0 h-96 w-96 rounded-full bg-amber-100/50 blur-3xl" />
    </div>
  );
}

/** Heading words in green with a hand-drawn amber underline. */
export function Underlined({ children }: { children: React.ReactNode }) {
  return (
    <span className="relative inline-block whitespace-nowrap text-drawlead">
      {children}
      <svg
        aria-hidden
        viewBox="0 0 300 16"
        preserveAspectRatio="none"
        className="absolute -bottom-3 left-0 h-3.5 w-full text-amber-400"
        fill="none"
      >
        <path d="M4 11C70 4 160 2 296 8" stroke="currentColor" strokeWidth="5" strokeLinecap="round" />
        <path d="M40 14c60-4 130-5 220-2" stroke="currentColor" strokeWidth="3" strokeLinecap="round" opacity=".7" />
      </svg>
    </span>
  );
}
