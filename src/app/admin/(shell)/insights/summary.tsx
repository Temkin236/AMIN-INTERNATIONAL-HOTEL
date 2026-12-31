"use client";
import { useState } from "react";
import { api } from "@/components/ui/form";
export function Summary() { const [x, set] = useState<string | null>(null), [busy, setBusy] = useState(false); return <div>{x && <p role="status" className="mb-4 max-w-3xl text-lg leading-8">{x}</p>}<button className="btn btn-line btn-sm" disabled={busy} onClick={async () => { setBusy(true); const r = await api("/insights/summary", "POST"); set(r.ok ? r.data.text ?? r.data.error : r.message); setBusy(false); }}>{busy ? "Writing" : x ? "Write it again" : "Write today's summary"}</button></div>; }
