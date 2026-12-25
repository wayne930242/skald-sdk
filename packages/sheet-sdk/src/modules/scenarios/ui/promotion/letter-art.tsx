import s from "./promotion.module.css";

// Original invitation drawing, split around the reflowable text. No shared SVG ids between previews.
function Print({ transform }: { transform: string }) {
  return (
    <g transform={transform} fill="#994730">
      <ellipse rx="9" ry="6" />
      <ellipse cx="-9" cy="-8" rx="2.5" ry="3.8" />
      <ellipse cx="-3" cy="-12" rx="2.6" ry="4" />
      <ellipse cx="4" cy="-12" rx="2.6" ry="4" />
      <ellipse cx="10" cy="-7" rx="2.5" ry="3.8" />
    </g>
  );
}

export function Stamp() {
  return (
    <svg className={s.stamp} viewBox="-40 -42 80 84" aria-hidden="true">
      <g transform="rotate(14)">
        <rect x="-31" y="-34" width="62" height="68" fill="#48715c" stroke="#fff8e5" strokeWidth="4" strokeDasharray="4 3" />
        <rect x="-25" y="-28" width="50" height="56" stroke="#fff8e5" fill="none" />
        <circle cy="-1" r="19" fill="#ffd98d" />
        <Print transform="translate(0 4)" />
      </g>
    </svg>
  );
}

const sprig = "M0 0q19 11 34-5q-21-4-34 5m14-2q-6-17-20-18q1 14 20 18m-7 4q-20 0-27 17Q0 19 7 2";

export function CatAndEnvelope() {
  return (
    <svg className={s.cat} viewBox="22 266 346 148" aria-hidden="true">
      <path d="M220 365Q196 337 222 305L223 270L258 290Q272 284 289 289L327 266L324 307Q346 333 326 369Z" fill="#ca673b" />
      <path d="M230 284l19 11-17 11ZM318 280l-19 16 17 6Z" fill="#f8b480" />
      <path d="M251 292l8 19-17-15 9-4M266 289l9 25 3-25M290 290l-6 24 18-22" fill="#934431" />
      <path d="M273 313q-10 25-24 44h48q-17-21-24-44" fill="#ffe7bb" />
      <g className={s.eyes} fill="#382f23">
        <ellipse cx="243" cy="338" rx="5" ry="8" />
        <ellipse cx="301" cy="338" rx="5" ry="8" />
      </g>
      <path d="M266 347h13l-7 6z" fill="#692e24" />
      <path d="M232 344l-32-5m33 12-30 4m108-11 34-6m-34 12 30 4" fill="none" stroke="#412f26" strokeWidth="1.7" />
      <path d={sprig} transform="translate(70 348) rotate(-10)" fill="#48715c" />
      <path d={sprig} transform="translate(109 349) scale(.75)" fill="#48715c" />
      <rect x="39" y="361" width="312" height="204" rx="6" fill="#f6e4bb" />
      <path d="M40 363l154 91 156-91" stroke="#d2a378" strokeWidth="1.8" fill="none" />
      <path d="M45 376h300v181H45Z" fill="#fff2d2" />
      <g className={s.paw}>
        <path d="M290 352q-3 7-9 22c-5 26 39 30 42 5l-1-27q-16-7-32 0" fill="#ca673b" />
        <path d="M281 373q18-9 42 1c3 31-48 27-42-1" fill="#ffdeb0" />
        <path d="M293 384v9m15-8v9" stroke="#bb774c" strokeWidth="2" />
      </g>
    </svg>
  );
}

export function WaxSeal() {
  return (
    <svg className={s.seal} viewBox="-29 -29 58 58" aria-hidden="true">
      <circle r="28" fill="#9a3a2b" />
      <circle r="22" fill="#ffd393" />
      <Print transform="translate(0 4) rotate(-20) scale(1.18)" />
    </svg>
  );
}
