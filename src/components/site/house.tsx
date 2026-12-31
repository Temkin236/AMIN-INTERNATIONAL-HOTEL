/* Original artwork, drawn in code for this site. It is an illustration and is always captioned as one. */
const seq = (n: number) => Array.from({ length: n }, (_, i) => i);
/** A fine line drawing for a room type with neither a photograph nor a 3D design. The beds come from the room's own description. */
export function RoomArt({ beds, tone }: { beds: string; tone: number }) {
  const xs = [...beds.toLowerCase().matchAll(/(\d+)\s+(king|queen|double|twin|single)?/g)].flatMap(([, n, k]) => seq(Math.min(4, +n)).map(() => ({ king: 176, queen: 160, double: 146 } as Record<string, number>)[k!] ?? 88));
  const list = xs.length ? xs : [146], wide = list.reduce((a, b) => a + b, 0) + (list.length - 1) * 26; let x = 300 - wide / 2;
  const g = "#e4c987";
  return <svg viewBox="0 0 600 450" className="absolute inset-0 size-full" preserveAspectRatio="xMidYMid slice" aria-hidden>
    <defs><linearGradient id={`r-sky${tone}`} x2="0" y2="1"><stop offset="0" stopColor={["#2b5b52", "#6d5a34", "#38524f", "#7a4a2f"][tone]} /><stop offset="1" stopColor={["#c9a766", "#e0b569", "#d8b67c", "#e8ac6c"][tone]} /></linearGradient><radialGradient id={`r-glow${tone}`}><stop offset="0" stopColor="#ffd98d" stopOpacity=".5" /><stop offset="1" stopColor="#ffd98d" stopOpacity="0" /></radialGradient></defs>
    <rect width="600" height="450" fill={["#0f3227", "#123a2e", "#0d2b22", "#143528"][tone]} /><path d="M0 350h600v100H0z" fill="#0a211a" />
    <rect x="130" y="52" width="340" height="150" fill={`url(#r-sky${tone})`} />
    <path d="M130 168l46-34 34 20 52-52 44 40 30-22 48 44 36-30 50 36v32H130z" fill="#2f5b4b" opacity=".85" /><path d="M130 190l60-26 58 18 70-34 62 30 90-22v46H130z" fill="#153d31" />
    <path d="M100 42q-8 170-4 308h40q-2-190 4-308zM500 42q8 170 4 308h-40q2-190-4-308z" fill="#1d6a66" /><path d={`M${300 - wide / 2 - 26} 366h${wide + 52}l22 24H${300 - wide / 2 - 48}z`} fill="#7d2a22" stroke={g} strokeWidth="1.6" />
    <g fill="none" stroke={g} strokeWidth="1.6"><path d="M130 52h340v150H130zM243 52v150M357 52v150M112 40h376" /><path d="M0 350h600" opacity=".7" />{seq(5).map((i) => <path key={i} opacity=".55" d={`M${104 + i * 7} 42q-${8 - i} 90 ${-4 + i * 2} 300M${496 - i * 7} 42q${8 - i} 90 ${4 - i * 2} 300`} />)}</g>
    {list.map((w, i) => { const a = x; x += w + 26; const pil = w > 100 ? 2 : 1, pw = (w - 20 - (pil - 1) * 8) / pil; return <g key={i} stroke={g} strokeWidth="1.8" strokeLinejoin="round">
      <path d={`M${a - 4} 348v-104q0-14 14-14h${w - 20}q14 0 14 14v104z`} fill="#1b4d3d" /><path d={seq(Math.floor(w / 22)).map((k) => `M${a + 16 + k * 22} 234v32`).join("")} opacity=".45" />
      {seq(pil).map((k) => <path key={k} d={`M${a + 10 + k * (pw + 8)} 292q-3-28 6-28h${pw - 12}q9 0 6 28z`} fill="#f8f3e6" />)}
      <path d={`M${a - 8} 372v-66q0-18 18-18h${w - 20}q18 0 18 18v66z`} fill="#ece1c8" /><path d={`M${a - 8} 326h${w + 16}v24h-${w + 16}z`} fill="#23786f" /><path d={`M${a - 8} 332h${w + 16}M${a - 8} 344h${w + 16}`} strokeDasharray="7 5" /><path d={`M${a - 2} 372v14M${a + w + 2} 372v14`} />
    </g>; })}
    {[300 - wide / 2 - 46, 300 + wide / 2 + 46].map((c) => c > 24 && <g key={c}><circle cx={c} cy="270" r="92" fill={`url(#r-glow${tone})`} /><g stroke={g} strokeWidth="1.8" fill="none"><path d={`M${c - 20} 386v-62h40v62M${c - 20} 344h40`} fill="#143c30" /><path d={`M${c} 324v-30`} /><path d={`M${c - 17} 294l7-28h20l7 28z`} fill="#f6dfa4" /></g></g>)}
  </svg>;
}
