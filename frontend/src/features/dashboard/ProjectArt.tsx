const marks = [
  <svg className="mark m0" aria-hidden="true" viewBox="0 0 40 40">
    <path d="M8 29V13l7-6v16l10-12 7 6v16l-7-6V17L15 33z" fill="#42eed1" />
    <path d="M15 23 25 11v6L15 33z" fill="#00a999" />
  </svg>,
  <svg className="mark m1" aria-hidden="true" viewBox="0 0 40 40">
    <path d="m7 13 13-7 13 7-13 7z" fill="#ffbc77" />
    <path d="m7 20 6-3 7 4 7-4 6 3-13 7z" fill="#ff8746" />
    <path d="m7 27 6-3 7 4 7-4 6 3-13 7z" fill="#fb5b22" />
  </svg>,
  <svg className="mark m2" aria-hidden="true" viewBox="0 0 40 40">
    <path d="M3 30 18 9l6 10 5-6 9 17z" fill="#a084fa" />
    <path d="M3 30 18 9l-3 16 9-6-6 11z" fill="#e4dafe" />
    <path d="m24 19 5-6-3 17H18z" fill="#bf9aff" />
  </svg>,
  <svg className="mark m3" aria-hidden="true" viewBox="0 0 40 40">
    <path
      d="m16 12-9 8 9 8m8-16 9 8-9 8"
      stroke="#83baff"
      strokeWidth="3.6"
      strokeLinejoin="round"
      strokeLinecap="round"
      fill="none"
    />
  </svg>,
];

const colors = ['#29e5c7', '#ff913f', '#b494ff', '#629fff'];
function lines(k: number) {
  const result = [];
  for (let i = 0; i < [29, 22, 24, 26][k]; i++) {
    if (k === 0) {
      const t = i / 28;
      result.push(
        <path
          key={i}
          opacity={0.26 + 0.6 * t}
          d={`M-12 ${60 + 40 * t} C44 ${-12 + 91 * t} 87 ${88 - 42 * t} 129 ${33 + 33 * t} S177 ${-25 + 45 * t} 246 ${-17 + 59 * t}`}
        />,
      );
    } else if (k === 1) {
      const y = 84 - 4.6 * i,
        x = 145 + 1.2 * i;
      result.push(
        <path
          key={i}
          opacity={0.79 - i * 0.021}
          strokeWidth=".88"
          d={`M-15 ${y + 12} L75 ${y - 31} Q81 ${y - 34} 87 ${y - 31} L${x - 7} ${y - 3} Q${x} ${y + 0.5} ${x + 7} ${y - 3} L250 ${y - 52}`}
        />,
      );
    } else if (k === 2) {
      const x = 146 + i * 1.85,
        y = 4 + i * 3.95;
      result.push(
        <path
          key={i}
          opacity={0.78 - i * 0.018}
          strokeWidth=".85"
          d={`M-16 ${92 + i * 1.1} L59 ${53 + i * 1.72} 84 ${65 + i * 1.28} ${x} ${y} ${x + 41} ${y + 41} 224 ${14 + i * 4.3}`}
        />,
      );
      if (i < 14)
        result.push(
          <path
            key={'ridge' + i}
            opacity=".16"
            strokeWidth=".65"
            d={`M${84 + (i / 14) * 62} ${65 - (i / 14) * 61} l42 89`}
          />,
        );
    } else {
      const t = i / 25,
        x = 108 + t * 81,
        y = 50 - t * 31;
      result.push(
        <ellipse
          key={i}
          cx={x}
          cy={y}
          rx="47"
          ry="23"
          transform={`rotate(${-55 + t * 110} ${x} ${y})`}
          opacity={0.46 + t * 0.41}
        />,
      );
    }
  }
  return result;
}
const art = colors.map((color, i) => (
  <div className="illustration" key={i} aria-hidden="true" style={{ '--art': color } as React.CSSProperties}>
    <svg
      viewBox="0 0 220 112"
      preserveAspectRatio="none"
      fill="none"
      stroke="currentColor"
      strokeWidth=".82"
      strokeLinejoin="round"
    >
      {lines(i)}
    </svg>
  </div>
));
export function ProjectArt({ index, mark = false }: { index: number; mark?: boolean }) {
  return (mark ? marks : art)[index % 4];
}
