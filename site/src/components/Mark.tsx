// Two identical squares, one solid and one hatched behind it: the real sandbox and its twin.
export function Mark({ size = 28, className }: { size?: number; className?: string }) {
  return (
    <svg className={className} width={size} height={size} viewBox="0 0 32 32" aria-hidden="true">
      <defs>
        <pattern id="mark-hatch" width="3" height="3" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <rect width="1.2" height="3" fill="var(--cobalt)" />
        </pattern>
      </defs>
      <rect x="11" y="11" width="18" height="18" fill="url(#mark-hatch)" stroke="var(--cobalt)" strokeWidth="1.6" />
      <rect x="3" y="3" width="18" height="18" fill="currentColor" />
    </svg>
  );
}
