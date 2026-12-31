"use client";
import { useState } from "react";
import { api } from "@/components/ui/form";
export function Outcome({ tx, done, booking }: { tx: string; done: boolean; booking: string }) {
  const [busy, setBusy] = useState(false), [msg, setMsg] = useState(done ? "This test payment is finished." : "");
  // The private key stays in the tab the guest came from, never on the payment page.
  const back = () => { const u = sessionStorage.getItem("aih:" + booking); location.assign(u ? `${u}${u.includes("?") ? "&" : "?"}tx=${tx}` : "/booking/find"); };
  const go = async (outcome: string) => { setBusy(true); const r = await api(`/payments/sandbox/${tx}`, "POST", { outcome }); if (r.ok) back(); else { setMsg(r.message); setBusy(false); } };
  return <div className="mt-8 grid gap-3">{msg && <p role="status">{msg}</p>}{!done && <><button className="btn btn-forest" disabled={busy} onClick={() => go("success")}>Approve payment</button><button className="btn btn-line" disabled={busy} onClick={() => go("failed")}>Decline payment</button></>}<button className="link py-2" onClick={back}>Return to the booking without paying</button></div>;
}
