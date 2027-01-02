import type { DemoProfile } from "./voiceDemoData";
const pulse = [
  11, 24, 17, 36, 19, 43, 29, 53, 22, 44, 31, 53, 26, 38, 12, 30, 17, 39, 23,
  10, 19, 31, 12, 20, 35, 13, 28, 8,
];
export function Wave({ playing = false }: { playing?: boolean }) {
  return (
    <div aria-hidden className={"v5-wave " + (playing ? "playing" : "")}>
      {pulse.map((h, i) => (
        <i key={i} style={{ height: h, animationDelay: `${(i % 8) * 57}ms` }} />
      ))}
    </div>
  );
}
export function IconButton({
  label,
  onClick,
  children,
  kind = "",
}: {
  label: string;
  onClick: () => void;
  children: React.ReactNode;
  kind?: string;
}) {
  return (
    <button
      type="button"
      className={"v5-icon " + kind}
      aria-label={label}
      title={label}
      onClick={onClick}
    >
      {children}
    </button>
  );
}
export function HeaderTitle({
  tag,
  title,
  sub,
}: {
  tag: string;
  title: string;
  sub?: string;
}) {
  return (
    <div className="v5-title">
      <small>{tag}</small>
      <h1>{title}</h1>
      {sub && <p>{sub}</p>}
    </div>
  );
}
export function Portrait({
  p,
  stage = 0,
  children,
  className = "",
}: {
  p: DemoProfile;
  stage?: number;
  children?: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={"v5-portrait " + className}>
      <img
        key={p.id + stage}
        src={`/demo-photos/${p.id}-${stage}.webp`}
        alt={
          stage === 5
            ? `Portrait fictif de ${p.name}`
            : "Portrait de démonstration flouté"
        }
      />
      {children}
    </div>
  );
}
