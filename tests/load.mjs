// node tests/load.mjs [seconds] [clients]. Point BASE_URL at a test copy of the site, never at production.
const base = process.env.BASE_URL ?? "http://localhost:3000", secs = +(process.argv[2] ?? 8), clients = +(process.argv[3] ?? 40);
const day = (n) => new Date(Date.now() + 3 * 3600e3 + n * 864e5).toISOString().slice(0, 10), ip = () => `10.${(Math.random() * 255) | 0}.${(Math.random() * 255) | 0}.${(Math.random() * 255) | 0}`;
for (const [name, url] of [["Home page", () => "/"], ["Rooms page", () => "/rooms"], ["Room search", () => { const a = 5 + ((Math.random() * 300) | 0); return `/api/v1/availability?checkIn=${day(a)}&checkOut=${day(a + 3)}&adults=2`; }]]) {
  const t = [], end = Date.now() + secs * 1000; let bad = 0;
  await Promise.all(Array.from({ length: clients }, async () => { while (Date.now() < end) { const s = performance.now(); const r = await fetch(base + url(), { headers: { "x-forwarded-for": ip() } }); await r.arrayBuffer(); if (!r.ok) bad++; t.push(performance.now() - s); } }));
  t.sort((a, b) => a - b); const q = (p) => t[Math.floor(t.length * p)].toFixed(0);
  console.log(`${name}: ${(t.length / secs).toFixed(0)} requests/s with ${clients} clients, median ${q(0.5)} ms, 95th ${q(0.95)} ms, errors ${bad}`);
}
