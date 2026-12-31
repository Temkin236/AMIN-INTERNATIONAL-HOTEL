/* Original artwork, drawn in code for this site. It is an illustration and is always captioned as one. */
const seq = (n: number) => Array.from({ length: n }, (_, i) => i);
/** The same "random" every time, so the server and the browser draw the same picture. */
const pick = (a: number, b: number) => ((a * 73 + b * 151 + a * b * 37) % 101) / 101;

/** The street front at dusk: ground floor, six floors above, gold crown, balconies up the middle. Lamps come on when it scrolls into view. */
export function House({ label, className }: { label: string; className?: string }) {
  const top = 150, h = 92, floors = seq(5);
  const Lamp = ({ x, y, w, hh, n, dim }: { x: number; y: number; w: number; hh: number; n: number; dim?: boolean }) => <rect className="lamp" x={x} y={y} width={w} height={hh} fill={dim ? "url(#h-lampdim)" : "url(#h-lamp)"} style={{ transitionDelay: `${300 + n * 2400}ms` }} />;
  const Bay = ({ x, f }: { x: number; f: number }) => { const y = top + f * h; return <g><rect x={x} y={y + 10} width={132} height={66} fill="url(#h-glass)" />{seq(4).map((i) => { const p = pick(x + i, f + 3); return p > .42 && <Lamp key={i} x={x + i * 33} y={y + 10} w={33} hh={66} n={p} dim={p < .66} />; })}<path d={`M${x} ${y + 10}h132v66h-132zM${x + 33} ${y + 10}v66m33-66v66m33-66v66M${x} ${y + 30}h132`} fill="none" stroke="#0b2620" strokeWidth="2" /><path d={`M${x} ${y + 76}L${x + 58} ${y + 10}h26L${x + 26} ${y + 76}z`} fill="#dff0ea" opacity=".07" /></g>; };
  return <svg viewBox="0 0 760 900" role="img" aria-label={label} className={className} preserveAspectRatio="xMidYMax meet">
    <defs>
      <linearGradient id="h-wall" x1="0" x2="1"><stop offset="0" stopColor="#d9cfb4" /><stop offset=".5" stopColor="#bdb498" /><stop offset="1" stopColor="#8d8a74" /></linearGradient>
      <linearGradient id="h-shade" y1="0" y2="1" x2="0"><stop offset="0" stopColor="#06170f" stopOpacity="0" /><stop offset="1" stopColor="#06170f" stopOpacity=".5" /></linearGradient>
      <linearGradient id="h-glass" x2=".6" y2="1"><stop offset="0" stopColor="#5d8f97" /><stop offset=".45" stopColor="#23525a" /><stop offset="1" stopColor="#11343a" /></linearGradient>
      <linearGradient id="h-gold" x2="1"><stop offset="0" stopColor="#e9c878" /><stop offset=".5" stopColor="#c8a35a" /><stop offset="1" stopColor="#8f6c2b" /></linearGradient>
      <linearGradient id="h-lamp" x2="0" y2="1"><stop offset="0" stopColor="#ffe7ae" /><stop offset="1" stopColor="#e9a94e" /></linearGradient>
      <linearGradient id="h-lampdim" x2="0" y2="1"><stop offset="0" stopColor="#e3b868" stopOpacity=".8" /><stop offset="1" stopColor="#a96f2f" stopOpacity=".75" /></linearGradient>
      <radialGradient id="h-glow"><stop offset="0" stopColor="#ffd98d" stopOpacity=".85" /><stop offset=".35" stopColor="#f0b658" stopOpacity=".28" /><stop offset="1" stopColor="#f0b658" stopOpacity="0" /></radialGradient>
      <linearGradient id="h-steps" x2="0" y2="1"><stop offset="0" stopColor="#f2c877" stopOpacity=".55" /><stop offset="1" stopColor="#f2c877" stopOpacity="0" /></linearGradient>
    </defs>
    <ellipse className="lamp" cx="380" cy="770" rx="372" ry="128" fill="url(#h-glow)" style={{ transitionDelay: "500ms" }} />
    {/* walls */}
    <path d="M92 118h576v504H92z" fill="url(#h-wall)" /><path d="M92 118h576v504H92z" fill="url(#h-shade)" />
    {/* side balconies */}
    {floors.map((f) => [70, 640].map((x) => <g key={`${f}${x}`}><rect x={x + (x < 300 ? 28 : 2)} y={top + f * h + 14} width="20" height="62" fill="#23423a" /><Lamp x={x + (x < 300 ? 28 : 2)} y={top + f * h + 14} w={20} hh={62} n={pick(x, f)} dim /><path d={`M${x} ${top + f * h + 76}h50v7h-50z`} fill="#e6dcc0" /><path d={`M${x + 2} ${top + f * h + 50}h46M${x + 2} ${top + f * h + 50}v26m9-26v26m9-26v26m9-26v26m9-26v26m9-26v26`} stroke="#12281f" strokeWidth="1.6" fill="none" /></g>))}
    {/* glass bays and the middle */}
    {floors.map((f) => <g key={f}><Bay x={150} f={f} /><Bay x={478} f={f} /></g>)}
    <path d="M302 132h156v490H302z" fill="#102d25" />
    {floors.map((f) => { const y = top + f * h, on = pick(f, 9) > .2; return <g key={f}>
      <rect x="318" y={y + 6} width="124" height="72" fill="#1c4038" />{on && <Lamp x={318} y={y + 6} w={124} hh={72} n={pick(f, 5)} />}
      <path d={`M349 ${y + 6}v72m31-72v72m31-72v72`} stroke="#0b2620" strokeWidth="3" /><circle className="lamp" cx="380" cy={y + 8} r="30" fill="url(#h-glow)" style={{ transitionDelay: `${900 + f * 260}ms` }} />
      <path d={`M300 ${y + 72}q80 30 160 0v12q-80 30-160 0z`} fill="#eee4c9" /><path d={`M300 ${y + 72}q80 30 160 0`} stroke="#fff8e4" strokeWidth="1.5" fill="none" />
      <path d={`M300 ${y + 46}q80 30 160 0`} stroke="#d9c28a" strokeWidth="2.2" fill="none" />{seq(15).map((i) => { const x = 304 + i * 10.85, u = (x - 300) / 160, d = 60 * u * (1 - u); return <path key={i} d={`M${x.toFixed(1)} ${(y + 46 + d).toFixed(1)}v26`} stroke="#d9c28a" strokeWidth="1.1" />; })}
    </g>; })}
    {/* gold lines and crown */}
    <path d="M136 118h12v504h-12zM612 118h12v504h-12zM288 132h10v490h-10zM462 132h10v490h-10z" fill="url(#h-gold)" />
    <path d="M76 62h608v66H76z" fill="url(#h-gold)" /><path d="M76 62h608v8H76z" fill="#f6dfa4" /><path d="M76 122h608v10H76z" fill="#5b431a" />
    {seq(19).map((i) => <circle key={i} className="lamp" cx={101 + i * 31} cy="96" r="13" fill="url(#h-glow)" style={{ transitionDelay: `${200 + i * 70}ms` }} />)}
    {/* gold band and lamps under every floor, and the name on the roof */}
    {floors.map((f) => <g key={f}>{[148, 472].map((x) => <g key={x}><path d={`M${x} ${top + f * h + 79}h140v16h-140z`} fill="url(#h-gold)" opacity=".92" />{seq(3).map((i) => <circle key={i} className="lamp" cx={x + 26 + i * 44} cy={top + f * h + 87} r="15" fill="url(#h-glow)" style={{ transitionDelay: `${600 + f * 160}ms` }} />)}</g>)}</g>)}
    <text className="display lamp" x="380" y="48" textAnchor="middle" fontSize="40" letterSpacing="5" fill="#f6dfa4" style={{ transitionDelay: "150ms" }}>AMIN INT. HOTEL</text>
    {/* terrace floor */}
    <path d="M56 612h648v14H56z" fill="url(#h-gold)" /><rect x="84" y="626" width="592" height="74" fill="url(#h-glass)" />{seq(16).map((i) => pick(i, 7) > .16 && <Lamp key={i} x={84 + i * 37} y={626} w={37} hh={74} n={pick(i, 2)} dim={pick(i, 7) < .5} />)}
    <path d={"M84 626v74" + seq(16).map(() => "m37-74v74").join("")} stroke="#0b2620" strokeWidth="2.4" fill="none" />
    <path d="M44 672h672" stroke="#e9d9a8" strokeWidth="3" /><path d={"M48 672v30" + seq(48).map(() => "m13.9-30v30").join("")} stroke="#e9d9a8" strokeWidth="1.1" opacity=".8" /><path d="M36 700h688v16H36z" fill="#e6dcc0" /><path d="M36 716h688v5H36z" fill="#8f6c2b" />
    {/* entrance */}
    <rect x="84" y="721" width="592" height="98" fill="#15382f" />{seq(8).map((i) => <Lamp key={i} x={90 + i * 74} y={727} w={62} hh={92} n={pick(i, 4) * .5} dim={i !== 3 && i !== 4} />)}
    {seq(9).map((i) => <path key={i} d={`M${78 + i * 74} 721h12v98h-12z`} fill="#cfc4a6" />)}<path d="M349 819v-78h62v78M380 741v78" stroke="#5b431a" strokeWidth="3" fill="none" />
    {seq(8).map((i) => <circle key={i} className="lamp" cx={121 + i * 74} cy="728" r="26" fill="url(#h-glow)" style={{ transitionDelay: `${700 + i * 90}ms` }} />)}
    {seq(4).map((i) => <path key={i} d={`M${240 - i * 20} ${819 + i * 10}h${280 + i * 40}v10h-${280 + i * 40}z`} fill={["#d8cdaf", "#c5ba9c", "#b2a88b", "#9f967b"][i]} />)}
    <ellipse cx="380" cy="868" rx="372" ry="30" fill="#06170f" opacity=".75" /><path className="lamp" d="M180 859h400l80 41H100z" fill="url(#h-steps)" style={{ transitionDelay: "900ms" }} />
    {/* planting */}
    {[[40, 862, 1], [716, 862, 1.12], [176, 860, .62], [588, 860, .62]].map(([x, y, s], k) => <g key={k} transform={`translate(${x} ${y}) scale(${s})`} fill="none" stroke="#06170f" strokeLinecap="round"><path d="M0 0C-3-40 4-80 0-120" strokeWidth="8" />{seq(9).map((i) => { const a = Math.PI * (i / 8), dx = Math.cos(a) * 62, dy = -Math.sin(a) * 44; return <path key={i} d={`M0-120Q${(dx * .55).toFixed(1)} ${(-132 + dy).toFixed(1)} ${dx.toFixed(1)} ${(-112 + dy * .35).toFixed(1)}`} strokeWidth="6" />; })}</g>)}
  </svg>;
}

/** A fine line drawing for a room type with no photograph. The beds come from the room's own description. */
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
