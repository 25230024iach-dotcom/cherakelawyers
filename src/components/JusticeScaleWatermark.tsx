function MinimalistScalesEmblem() {
  return (
    <svg
      viewBox="0 0 240 240"
      fill="none"
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="w-36 h-36 sm:w-56 sm:h-56 lg:w-64 lg:h-64"
    >
      {/* Clean single architectural framing halo */}
      <circle cx="120" cy="120" r="98" strokeWidth="0.75" opacity="0.55" />

      {/* Minimalist balance pillar & understated stepped plinth */}
      <line x1="120" y1="48" x2="120" y2="184" strokeWidth="1.25" />
      <circle cx="120" cy="43" r="3.2" strokeWidth="1.15" />
      <line x1="94" y1="184" x2="146" y2="184" strokeWidth="1.25" />
      <line x1="82" y1="191" x2="158" y2="191" strokeWidth="1.1" opacity="0.75" />

      {/* Balanced beam & clean pivot */}
      <circle cx="120" cy="68" r="4" strokeWidth="1.15" />
      <path d="M52 74 C76 66, 98 66, 116 68" strokeWidth="1.35" />
      <path d="M124 68 C142 66, 164 66, 188 74" strokeWidth="1.35" />

      {/* Left scale pan (clean open lines, zero clutter) */}
      <line x1="52" y1="74" x2="34" y2="128" strokeWidth="0.95" opacity="0.85" />
      <line x1="52" y1="74" x2="70" y2="128" strokeWidth="0.95" opacity="0.85" />
      <path d="M31 128 C37 143, 67 143, 73 128" strokeWidth="1.35" />
      <line x1="31" y1="128" x2="73" y2="128" strokeWidth="1.05" opacity="0.8" />

      {/* Right scale pan (clean open lines, zero clutter) */}
      <line x1="188" y1="74" x2="170" y2="128" strokeWidth="0.95" opacity="0.85" />
      <line x1="188" y1="74" x2="206" y2="128" strokeWidth="0.95" opacity="0.85" />
      <path d="M167 128 C173 143, 203 143, 209 128" strokeWidth="1.35" />
      <line x1="167" y1="128" x2="209" y2="128" strokeWidth="1.05" opacity="0.8" />
    </svg>
  );
}

export function JusticeScaleWatermark() {
  return (
    <div
      aria-hidden="true"
      data-testid="legal-background-emblem"
      className="pointer-events-none select-none fixed inset-0 z-0 overflow-hidden no-print print:hidden motion-reduce:transition-none motion-reduce:animate-none"
    >
      {/* Subtle architectural perimeter frame integrated cleanly into surface */}
      <div className="absolute inset-3 sm:inset-5 border border-ink/[0.045] [.night-mode_&]:border-ink/[0.04]" />

      {/* Minimal corner register accents (non-intersecting) */}
      <div className="absolute top-3 left-3 sm:top-5 sm:left-5 w-4 h-4 border-t border-l border-ink/[0.08] [.night-mode_&]:border-ink/[0.07]" />
      <div className="absolute top-3 right-3 sm:top-5 sm:right-5 w-4 h-4 border-t border-r border-ink/[0.08] [.night-mode_&]:border-ink/[0.07]" />
      <div className="absolute bottom-3 left-3 sm:bottom-5 sm:left-5 w-4 h-4 border-b border-l border-ink/[0.08] [.night-mode_&]:border-ink/[0.07]" />
      <div className="absolute bottom-3 right-3 sm:bottom-5 sm:right-5 w-4 h-4 border-b border-r border-ink/[0.08] [.night-mode_&]:border-ink/[0.07]" />

      {/* Single understated scales of justice emblem anchored in lower-right margin */}
      <div className="absolute bottom-4 right-4 sm:bottom-7 sm:right-7 text-ink opacity-[0.045] [.night-mode_&]:opacity-[0.04]">
        <MinimalistScalesEmblem />
      </div>
    </div>
  );
}

