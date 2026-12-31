import { createHmac } from "node:crypto";
import { createServer, type Server } from "node:http";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { api, as, byRef, category, sql, web } from "./helpers";
import { recheckPending, settle } from "@/server/payments";

// A stand-in for Chapa that answers in the shape its documentation shows. It is not Chapa.
let server: Server; const ledger: Record<string, { status: string; amount: string; currency: string }> = {}; const seen: any[] = [];
beforeAll(async () => {
  server = createServer((q, s) => { let b = ""; q.on("data", (x) => (b += x)); q.on("end", () => {
    const send = (c: number, o: object) => { s.writeHead(c, { "content-type": "application/json" }); s.end(JSON.stringify(o)); }; const body = b ? JSON.parse(b) : null; seen.push({ url: q.url, auth: q.headers.authorization, body });
    if (q.url === "/v1/transaction/initialize") { ledger[body.tx_ref] = { status: "pending", amount: body.amount, currency: body.currency }; return send(200, { status: "success", data: { checkout_url: "https://checkout.example/" + body.tx_ref } }); }
    const v = /verify\/(.+)$/.exec(q.url!); if (v) { const l = ledger[v[1]]; return l ? send(200, { status: "success", data: { ...l, tx_ref: v[1], reference: "CH" + v[1].slice(-6) } }) : send(404, { status: "failed" }); }
    if (q.url!.includes("/refund/")) return send(200, { status: "success", data: { ref_id: "RF1" } }); send(404, {});
  }); }); await new Promise<void>((r) => server.listen(8899, "127.0.0.1", r));
});
afterAll(() => { server.close(); });
const hook = (ref: string, secret = "hook-secret", extra = {}) => { const raw = JSON.stringify({ event: "charge.success", tx_ref: ref, status: "success", ...extra }); return api("POST", "/payments/webhooks/chapa", null, { raw, origin: null, headers: { "x-chapa-signature": createHmac("sha256", secret).update(raw).digest("hex") } }); };
async function start(o: Record<string, unknown> = {}) {
  const c = await category(1), r = await api("POST", "/bookings", web(c.id, 5, 7, { paymentMethod: "chapa", ...o })); const b: any = await byRef(r.data.ref);
  const [p] = await sql`select * from payments where reservation_id = ${b.id}`; return { ...b, link: r.data.link as string, checkout: r.data.checkoutUrl, pay: p, type: c.id };
}
const paid = async () => { const b = await start(); ledger[b.pay.tx_ref].status = "success"; await hook(b.pay.tx_ref); return b; };
const rows = (id: string) => sql`select status, amount_etb from payments where reservation_id = ${id}`;

describe("online payment", () => {
  it("sends the right amount and keeps the secret on the server", async () => { const b = await start(); expect(b.checkout).toContain(b.pay.tx_ref); const s = seen.findLast((x) => x.url.endsWith("initialize")); expect(s.body.amount).toBe("2530.00"); expect(s.auth).toBe("Bearer CHASECK_TEST-not-real"); expect(JSON.stringify(b.checkout)).not.toContain("CHASECK"); });
  it("confirms after a signed message and a check with the provider", async () => { const b = await start(); expect(b.status).toBe("pending"); ledger[b.pay.tx_ref].status = "success"; const h = await hook(b.pay.tx_ref); expect(h.data.state).toBe("succeeded"); const a = await byRef(b.ref); expect([a.status, a.payment_status, a.balance]).toEqual(["confirmed", "paid", "0.00"]); });
  it("counts ten copies of one message once", async () => { const b = await start(); ledger[b.pay.tx_ref].status = "success"; const h = await Promise.all(Array.from({ length: 10 }, () => hook(b.pay.tx_ref))); expect(h.every((x) => x.status === 200)).toBe(true); expect((await byRef(b.ref)).paid).toBe("2530.00"); expect(await rows(b.id)).toHaveLength(1); expect((await sql`select count(*)::int as n from audit_logs where action = 'payment_succeeded' and entity_id = ${b.pay.id}`)[0].n).toBe(1); });
  it("ignores a success message the provider does not back up", async () => { const b = await start(); const h = await hook(b.pay.tx_ref); expect(h.data.state).toBe("pending"); expect((await byRef(b.ref)).status).toBe("pending"); });
  it("refuses unsigned, wrongly signed and altered messages", async () => { const b = await start(); ledger[b.pay.tx_ref].status = "success"; expect((await hook(b.pay.tx_ref, "guess")).status).toBe(401); expect((await api("POST", "/payments/webhooks/chapa", { tx_ref: b.pay.tx_ref }, { origin: null })).status).toBe(401);
    const good = JSON.stringify({ tx_ref: "other" }); expect((await api("POST", "/payments/webhooks/chapa", null, { origin: null, raw: JSON.stringify({ tx_ref: b.pay.tx_ref }), headers: { "x-chapa-signature": createHmac("sha256", "hook-secret").update(good).digest("hex") } })).status).toBe(401); expect((await byRef(b.ref)).status).toBe("pending"); });
  it("does not confirm when the amount or currency differs", async () => { const b = await start(); ledger[b.pay.tx_ref] = { status: "success", amount: "1.00", currency: "ETB" }; expect((await hook(b.pay.tx_ref)).data.state).toBe("mismatch"); ledger[b.pay.tx_ref] = { status: "success", amount: "2530.00", currency: "USD" }; expect((await settle(b.pay.tx_ref, "job")).state).toBe("mismatch"); expect((await byRef(b.ref)).status).toBe("pending"); });
  it("records a failure and lets the guest try again", async () => { const b = await start(); ledger[b.pay.tx_ref].status = "failed"; await hook(b.pay.tx_ref); expect((await rows(b.id))[0].status).toBe("failed"); const key = new URL("http://x" + b.link).searchParams.get("key"); const r = await api("POST", `/bookings/${b.ref}/pay`, { key, method: "chapa" }); expect(r.status).toBe(200); expect(r.data.txRef).not.toBe(b.pay.tx_ref); });
  it("finds payments whose message never came", async () => { const b = await start(); ledger[b.pay.tx_ref].status = "success"; await sql`update payments set created_at = now() - interval '5 minutes' where id = ${b.pay.id}`; await recheckPending(); expect((await byRef(b.ref)).status).toBe("confirmed"); });
  it("keeps money that arrives after the hold lapsed, and warns finance", async () => { const b = await start(), s = await as("receptionist"); await api("POST", `/reservations/${b.id}/cancel`, { reason: "Lapsed" }, { as: s }); ledger[b.pay.tx_ref].status = "success"; await hook(b.pay.tx_ref); const a = await byRef(b.ref); expect([a.status, a.paid]).toEqual(["cancelled", "2530.00"]); expect((await sql`select 1 from notifications where kind = 'payment_problem' and title like ${"%" + b.ref}`).length).toBe(1); });
  it("will not take payment twice", async () => { const b = await paid(); const key = new URL("http://x" + b.link).searchParams.get("key"); expect((await api("POST", `/bookings/${b.ref}/pay`, { key, method: "chapa" })).data.error).toBe("paid"); });
  it("charges dollars at the hotel's rate, rounded so the hotel is never short", async () => { await sql`insert into fx_rates (currency, etb_per_unit) values ('USD', 130)`; const b = await start({ currency: "USD" }); expect([b.pay.currency, b.pay.amount, b.pay.amount_etb]).toEqual(["USD", "19.47", "2530.00"]); });
});

describe("money at the desk", () => {
  it("a guest's own transfer note never confirms anything", async () => {
    const c = await category(1), r = await api("POST", "/bookings", web(c.id, 5, 7, { paymentMethod: "cash" })); const key = new URL("http://x" + r.data.link).searchParams.get("key"); const send = () => api("POST", `/bookings/${r.data.ref}/transfer`, { key, method: "bank_transfer", reference: "FT-" + r.data.ref, amount: "2530" });
    expect((await send()).status).toBe(200); expect((await send()).data.error).toBe("reference_used"); let b = await byRef(r.data.ref); expect([b.status, b.paid]).toEqual(["pending", "0.00"]);
    const [p] = await sql`select id from payments where reservation_id = ${b.id}`; expect((await api("POST", `/payments/${p.id}/review`, { approve: true }, { as: await as("receptionist") })).status).toBe(403);
    expect((await api("POST", `/payments/${p.id}/review`, { approve: true }, { as: await as("accountant") })).status).toBe(200); b = await byRef(r.data.ref); expect([b.status, b.paid]).toEqual(["confirmed", "2530.00"]); expect((await api("POST", `/payments/${p.id}/review`, { approve: true }, { as: await as("accountant") })).status).toBe(409);
  });
  it("refuses more than is due, even from two tills at once", async () => { const c = await category(1), s = await as("receptionist"), b = await byRef((await api("POST", "/bookings", web(c.id, 5, 7, { paymentMethod: "cash" }))).data.ref); const r = await Promise.all([1, 2].map(() => api("POST", `/reservations/${b.id}/payments`, { method: "cash", amount: "2000" }, { as: s }))); expect(r.map((x) => x.status).sort()).toEqual([200, 409]); expect((await byRef(b.ref)).balance).toBe("530.00"); });
  it("needs a manager for refunds and never gives back too much", async () => {
    const b = await paid(), fin = await as("accountant"), front = await as("receptionist"); const ask = (amount: string) => api("POST", `/payments/${b.pay.id}/refund`, { amount, reason: "Left early" }, { as: front });
    expect((await ask("2530.01")).status).toBe(422); const a = await ask("1000"); expect(a.status).toBe(200); expect((await ask("1600")).status).toBe(422); expect((await api("POST", `/refunds/${a.data.id}/decide`, { approve: true }, { as: front })).status).toBe(403);
    const d = await Promise.all([1, 2].map(() => api("POST", `/refunds/${a.data.id}/decide`, { approve: true }, { as: fin }))); expect(d.map((x) => x.status).sort()).toEqual([200, 409]); expect(seen.filter((x) => x.url.includes("/refund/" + b.pay.tx_ref))).toHaveLength(1);
    expect((await byRef(b.ref)).paid).toBe("2530.00"); expect((await api("POST", `/refunds/${a.data.id}/complete`, {}, { as: fin })).status).toBe(200); expect((await byRef(b.ref)).paid).toBe("1530.00"); expect((await api("POST", `/refunds/${a.data.id}/complete`, {}, { as: fin })).status).toBe(409);
  });
});
