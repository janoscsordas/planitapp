import { useId } from "react";

/** Planie, the lost task card, looking for something with a magnifying glass. Decorative; the animations are in styles.css. */
export function Mascot({ mood = "puzzled", className }: { mood?: "puzzled" | "happy"; className?: string }) {
  const id = useId(); // gradient ids are global to the page
  const ink = "oklch(0.25 0.03 165)";
  const limb = { fill: "none", stroke: "var(--mascot-limb)", strokeWidth: 9, strokeLinecap: "round", strokeLinejoin: "round" } as const;

  return (
    <svg
      viewBox="18 20 194 248"
      aria-hidden
      className={className}
      style={{ ["--mascot-limb" as string]: "color-mix(in oklab, var(--brand) 80%, black)" }}
    >
      <defs>
        <linearGradient id={`${id}body`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="oklch(0.87 0.13 160)" />
          <stop offset="1" stopColor="oklch(0.62 0.14 158)" />
        </linearGradient>
        <linearGradient id={`${id}back`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="oklch(0.6 0.13 160)" />
          <stop offset="1" stopColor="oklch(0.45 0.1 160)" />
        </linearGradient>
      </defs>

      <ellipse className="mascot-shadow" cx="118" cy="257" rx="62" ry="7" fill="black" opacity="0.14" />

      <path {...limb} d="M93 205v40h-11M143 205v40h11" />

      <g className="mascot-body">
        {/* A second card peeking out from behind */}
        <rect x="54" y="38" width="132" height="168" rx="28" fill={`url(#${id}back)`} transform="rotate(7 120 122)" />
        <path {...limb} d="M54 150C34 148 24 132 27 112" />
        <rect x="50" y="36" width="136" height="172" rx="30" fill={`url(#${id}body)`} transform="rotate(-4 118 122)" />

        {/* What's written on the card */}
        <g stroke={ink} strokeWidth="7" strokeLinecap="round" opacity="0.18" transform="rotate(-4 118 122)">
          <path d="M78 176h62M78 192h36" />
        </g>

        <ellipse cx="76" cy="133" rx="10" ry="6.5" fill="oklch(0.75 0.14 20)" opacity="0.65" />
        <path d={mood === "happy" ? "M101 139q13 14 26 0" : "M103 143q6 -7 12 0t12 0"} fill="none" stroke={ink} strokeWidth="4.5" strokeLinecap="round" />
        <path d="M74 80q9 -8 19 -5" fill="none" stroke={ink} strokeWidth="4.5" strokeLinecap="round" />

        <g className="mascot-blink">
          <circle cx="88" cy="107" r="15" fill="white" />
          <g className="mascot-look">
            <circle cx="90" cy="108" r="8" fill={ink} />
            <circle cx="93" cy="105" r="2.6" fill="white" />
          </g>
        </g>

        {/* The other eye, huge behind the lens */}
        <path d="M171 126l25 31" stroke={ink} strokeWidth="11" strokeLinecap="round" />
        <circle cx="150" cy="101" r="32" fill="white" stroke={ink} strokeWidth="8" />
        <g className="mascot-blink">
          <g className="mascot-look">
            <circle cx="152" cy="103" r="15" fill={ink} />
            <circle cx="158" cy="97" r="5" fill="white" />
          </g>
        </g>
        <path d="M131 92q5 -10 15 -13" fill="none" stroke="oklch(0.87 0.08 200)" strokeWidth="4" strokeLinecap="round" />

        <path {...limb} d="M182 178C200 180 206 168 196 157" />
      </g>
    </svg>
  );
}
