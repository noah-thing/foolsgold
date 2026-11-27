// A technical-plate annotation: two short lines of small mono type and a hairline leader that
// ends on the exact point it describes. Positions are percentages of the parent frame.

interface Props {
  /** Where the text block sits (its top-left corner, or top-right when align is 'end'). */
  at: [number, number];
  /** The point the leader lands on. */
  to: [number, number];
  label: string;
  value: string;
  align?: 'start' | 'end';
  tone?: 'light' | 'dark';
}

export function Anno({ at, to, label, value, align = 'start', tone = 'light' }: Props) {
  // The leader leaves from the text block's outer edge at its first line.
  const from: [number, number] = [at[0], at[1] + 1.6];
  return (
    <>
      <svg className={`anno-line anno-${tone}`} viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
        <line x1={from[0]} y1={from[1]} x2={to[0]} y2={to[1]} />
      </svg>
      <i className={`anno-tick anno-${tone}`} style={{ left: `${to[0]}%`, top: `${to[1]}%` }} aria-hidden="true" />
      <span
        className={`anno anno-${tone} anno-${align}`}
        style={align === 'end' ? { right: `${100 - at[0]}%`, top: `${at[1]}%` } : { left: `${at[0]}%`, top: `${at[1]}%` }}
      >
        <b>{label}</b>
        <span>{value}</span>
      </span>
    </>
  );
}
