export type MascotState =
  | "idle"
  | "thinking"
  | "happy"
  | "encourage"
  | "celebrate"
  | "blocked";

const LABEL: Record<MascotState, string> = {
  idle: "Skill Day robot, idle",
  thinking: "Skill Day robot, thinking",
  happy: "Skill Day robot, happy",
  encourage: "Skill Day robot, encouraging you",
  celebrate: "Skill Day robot, celebrating",
  blocked: "Skill Day robot, blocked",
};

export function Mascot({
  state = "idle",
  className = "h-16 w-16",
}: {
  state?: MascotState;
  className?: string;
}) {
  const celebrating = state === "celebrate";
  const blocked = state === "blocked";
  const happy = state === "happy" || celebrating;

  return (
    <svg
      viewBox="0 0 96 96"
      className={`mascot-bob ${className}`}
      role="img"
      aria-label={LABEL[state]}
    >
      <line x1="48" y1="12" x2="48" y2="22" stroke="#475569" strokeWidth="3" strokeLinecap="round" />
      <circle cx="48" cy="9" r="5" fill={blocked ? "#fb7185" : "#34d399"} />
      <rect
        x="16"
        y="22"
        width="64"
        height="54"
        rx="16"
        fill={blocked ? "#fee2e2" : "#e2e8f0"}
        stroke={blocked ? "#fb7185" : "#94a3b8"}
        strokeWidth="3"
      />
      <rect x="26" y="38" width="44" height="26" rx="12" fill="#0f172a" />
      {happy ? (
        <>
          <path d="M33 49 Q38 44 43 49" stroke="#5eead4" strokeWidth="3" fill="none" strokeLinecap="round" />
          <path d="M53 49 Q58 44 63 49" stroke="#5eead4" strokeWidth="3" fill="none" strokeLinecap="round" />
        </>
      ) : (
        <>
          <circle cx="38" cy="49" r="3.5" fill="#5eead4" />
          <circle cx="58" cy="49" r="3.5" fill="#5eead4" />
        </>
      )}
      {blocked ? (
        <path d="M40 58 H56" stroke="#5eead4" strokeWidth="3" strokeLinecap="round" />
      ) : celebrating ? (
        <path d="M38 56 Q48 66 58 56" stroke="#5eead4" strokeWidth="3" fill="none" strokeLinecap="round" />
      ) : (
        <path d="M41 57 Q48 62 55 57" stroke="#5eead4" strokeWidth="3" fill="none" strokeLinecap="round" />
      )}
      <rect x="34" y="76" width="28" height="6" rx="3" fill="#94a3b8" />
      {celebrating && (
        <>
          <path d="M14 30 L20 36 L14 42 L8 36 Z" fill="#fbbf24" />
          <path d="M82 30 L88 36 L82 42 L76 36 Z" fill="#38bdf8" />
        </>
      )}
    </svg>
  );
}
