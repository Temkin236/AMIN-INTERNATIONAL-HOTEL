import { createHash, randomUUID } from "node:crypto";
import { sql, tx, type Json, type Tx } from "../db";
import { AppError, conflict, invalid, notFound } from "../errors";
import { audit, reportError, SYSTEM, type Actor } from "../audit";
import { fxRate, loadSettings } from "../settings";
import { confirmReservation, lockReservation } from "../booking";
import { notifyStaff, queueGuest } from "../notify";
import { D, round2 } from "@/lib/money";
import { chapa } from "./chapa";
import { telebirr } from "./telebirr";
import { sandbox } from "./sandbox";
import type { Provider, VerifyResult } from "./types";

export const providers: Record<string, Provider> = { chapa, telebirr, sandbox };
const appUrl = () => process.env.APP_URL ?? "http://localhost:3000";
const log = (t: Tx, paymentId: string | null, kind: string, provider: string, outcome: string, payload: unknown = {}) =>
  t`insert into payment_transactions (payment_id, kind, provider, outcome, payload) values (${paymentId}, ${kind}, ${provider}, ${outcome}, ${t.json((payload ?? {}) as Json)})`;

/** What a guest may choose right now. Unconfigured providers are simply not offered. */
export async function availableMethods() {
  const s = await loadSettings();
  return [
    chapa.configured() && { id: "chapa", online: true }, telebirr.configured() && { id: "telebirr", online: true }, sandbox.configured() && { id: "sandbox", online: true },
    s.bank.cbeBirrShortCode && { id: "cbe_birr", online: false }, s.bank.accounts.length > 0 && { id: "bank_transfer", online: false }, { id: "cash", online: false },
  ].filter(Boolean) as { id: string; online: boolean }[];
}

export async function balanceOf(reservationId: string, t: Tx = sql) {
  const [b] = await t`select * from reservation_balances where reservation_id = ${reservationId}`;
  return b as unknown as { room_total: string; extras: string; due: string; paid: string; balance: string; payment_status: string };
}

export async function startOnlinePayment(reservationId: string, method: string, key: string | null, currency = "ETB") {
  const p = providers[method];
  if (!p?.configured()) throw new AppError(422, "method_unavailable", "That payment method is not available right now.");
  if (!p.currencies.includes(currency)) throw invalid("That provider does not take this currency.");
  const [r] = await sql`select r.*, g.full_name, g.email, g.phone from reservations r join guests g on g.id = r.guest_id where r.id = ${reservationId}`;
  if (!r) throw notFound("Reservation");
  if (!["pending", "confirmed", "checked_in"].includes(r.status)) throw conflict("closed", "This booking is no longer open for payment.");
  const { balance } = await balanceOf(reservationId);
  if (D(balance).lte(0)) throw conflict("paid", "This booking is already fully paid.");
  const rate = await fxRate(currency);
  if (!rate) throw invalid("The hotel has not set an exchange rate for that currency.");
  const amount = currency === "ETB" ? round2(balance) : D(balance).div(rate).toDecimalPlaces(2, 0 /* up, never short */).toFixed(2);
  const txRef = `AIH-${randomUUID().replace(/-/g, "").slice(0, 20)}`;
  const [pay] = await sql`insert into payments (tx_ref, reservation_id, method, currency, amount, fx_rate, amount_etb) values (${txRef}, ${reservationId}, ${method}, ${currency}, ${amount}, ${rate}, ${round2(balance)}) returning id`;
  const [firstName, ...rest] = r.full_name.split(" ");
  try {
    const out = await p.create({ txRef, amount, currency, title: `Booking ${r.ref}`, email: r.email, phone: r.phone, firstName, lastName: rest.join(" ") || firstName,
      callbackUrl: `${appUrl()}/api/v1/payments/webhooks/${method}`, returnUrl: `${appUrl()}/booking/${r.ref}?${key ? `key=${key}&` : ""}tx=${txRef}` });
    await sql`update payments set checkout_url = ${out.checkoutUrl} where id = ${pay.id}`;
    await log(sql, pay.id, "initialize", method, "ok", { amount, currency });
    return { txRef, checkoutUrl: out.checkoutUrl };
  } catch (e) {
    await sql`update payments set status = 'failed', failure_reason = 'Could not start' where id = ${pay.id}`;
    await log(sql, pay.id, "initialize", method, "error", { message: (e as Error).message });
    throw e;
  }
}

/**
 * The only way an online payment becomes "succeeded". It asks the provider directly and never trusts the
 * browser or the webhook body. Safe to call any number of times for the same payment.
 */
export async function settle(txRef: string, trigger: "webhook" | "return" | "job" | "staff"): Promise<{ state: string; duplicate?: boolean }> {
  const [p] = await sql`select id, method, status from payments where tx_ref = ${txRef}`;
  if (!p) throw notFound("Payment");
  if (p.status === "succeeded") return { state: "succeeded", duplicate: true };
  const provider = providers[p.method];
  if (!provider) return { state: p.status };
  const v: VerifyResult = await provider.verify(txRef);
  const result = await tx(async (t) => {
    const [pay] = await t`select * from payments where id = ${p.id} for update`;
    if (pay.status === "succeeded") return { state: "succeeded", duplicate: true };
    await log(t, pay.id, `verify:${trigger}`, pay.method, v.state, v.raw);
    if (v.state === "pending") return { state: "pending" };
    if (v.state === "failed") {
      if (pay.status === "pending") await t`update payments set status = 'failed', failure_reason = ${v.reason ?? "Declined"} where id = ${pay.id}`;
      return { state: "failed", first: pay.status === "pending", reservationId: pay.reservation_id };
    }
    if (!D(v.amount).eq(pay.amount) || v.currency !== pay.currency) {
      await t`update payments set failure_reason = ${`Provider reports ${v.currency} ${v.amount}, expected ${pay.currency} ${pay.amount}`} where id = ${pay.id}`;
      return { state: "mismatch", reservationId: pay.reservation_id };
    }
    await t`update payments set status = 'succeeded', provider_ref = ${v.providerRef ?? null}, paid_at = now(), failure_reason = null where id = ${pay.id}`;
    await audit(SYSTEM, "payment_succeeded", "payment", pay.id, { txRef, amount: pay.amount, currency: pay.currency }, t);
    return { state: "succeeded", first: true, reservationId: pay.reservation_id, ...(await afterPaid(t, pay)) };
  });
  await tell(p.id, result);
  return { state: result.state, duplicate: result.duplicate };
}

/** Confirms the booking once enough is paid, or flags the rare case of money arriving for a booking that lapsed. */
async function afterPaid(t: Tx, pay: any) {
  if (!pay.reservation_id) return {};
  const r = await lockReservation(t, pay.reservation_id);
  const s = await loadSettings(t);
  if (r.status === "pending") {
    const { paid } = await balanceOf(r.id, t);
    if (D(paid).gte(D(r.total).times(s.billing.depositPercent).div(100).toDecimalPlaces(2))) { await confirmReservation(r.id, SYSTEM, t); return { confirmed: true }; }
    return {};
  }
  return r.status === "cancelled" ? { orphan: true } : {};
}
async function tell(paymentId: string, r: any) {
  if (!r.reservationId) return;
  const [x] = await sql`select r.ref, r.id, p.amount, p.currency, p.tx_ref from payments p join reservations r on r.id = p.reservation_id where p.id = ${paymentId}`;
  const link = `/admin/reservations/${x.id}`, amt = `${x.currency} ${x.amount}`;
  if (r.state === "succeeded" && r.first) {
    await queueGuest("payment_received", x.id, { dedupe: x.tx_ref, vars: { amount: amt } });
    if (r.confirmed) await queueGuest("booking_confirmed", x.id);
    await notifyStaff("payments.collect", "payment", `Payment received for ${x.ref}`, amt, link);
    if (r.orphan) await notifyStaff("payments.manage", "payment_problem", `Paid after cancellation: ${x.ref}`, `${amt} arrived for a booking that had lapsed. Rebook the guest or refund it.`, link);
  } else if (r.state === "failed" && r.first) {
    await queueGuest("payment_failed", x.id, { dedupe: x.tx_ref });
    await notifyStaff("payments.collect", "payment_failed", `Payment failed for ${x.ref}`, amt, link);
  } else if (r.state === "mismatch") await notifyStaff("payments.manage", "payment_problem", `Payment amount mismatch for ${x.ref}`, "The provider reports a different amount. The booking was not confirmed.", link);
}

export async function handleWebhook(providerId: string, raw: string, headers: Headers) {
  const p = providers[providerId];
  if (!p?.configured()) throw notFound("Provider");
  const auth = p.authenticateWebhook(raw, headers);
  if (!auth) { await log(sql, null, "webhook", providerId, "bad_signature", { bytes: raw.length }); throw new AppError(401, "bad_signature", "Signature check failed."); }
  const hash = createHash("sha256").update(raw).digest("hex");
  const fresh = await sql`insert into webhook_events (provider, event_hash) values (${providerId}, ${hash}) on conflict do nothing returning event_hash`;
  try {
    const r = await settle(auth.txRef, "webhook");
    await sql`update webhook_events set outcome = ${r.state} where provider = ${providerId} and event_hash = ${hash}`;
    return { received: true, duplicate: !fresh.length || !!r.duplicate, state: r.state };
  } catch (e) {
    await reportError(`webhook ${providerId}`, e); // a non-200 answer makes the provider send it again
    throw e;
  }
}

/** Money taken by a person: cash, card terminal, or a transfer that finance has checked. */
export async function recordManualPayment(i: { reservationId?: string; orderId?: string; method: string; amount: string; currency: string; reference?: string; succeeded: boolean }, actor: Actor, t0?: Tx) {
  if (D(i.amount).lte(0)) throw invalid("Enter an amount above zero.", { amount: "Enter an amount above zero." });
  const rate = await fxRate(i.currency);
  if (!rate) throw invalid("Set an exchange rate for that currency first.", { currency: "No exchange rate set." });
  const etb = round2(D(i.amount).times(rate));
  const run = async (t: Tx) => {
    if (i.reservationId) {
      const r = await lockReservation(t, i.reservationId);
      const { balance } = await balanceOf(r.id, t);
      if (D(etb).gt(D(balance).plus(i.currency === "ETB" ? 0 : D(rate)))) throw conflict("overpaid", `Only ETB ${balance} is still due.`);
    }
    const [p] = await t`insert into payments (tx_ref, reservation_id, order_id, method, status, currency, amount, fx_rate, amount_etb, payer_reference, received_by, paid_at)
      values (${`MAN-${randomUUID().slice(0, 18)}`}, ${i.reservationId ?? null}, ${i.orderId ?? null}, ${i.method}, ${i.succeeded ? "succeeded" : "pending"}, ${i.currency}, ${round2(i.amount)}, ${rate}, ${etb}, ${i.reference || null}, ${actor.id}, ${i.succeeded ? t`now()` : null}) returning *`;
    await log(t, p.id, "manual", i.method, i.succeeded ? "succeeded" : "submitted", { by: actor.label, reference: i.reference ?? null });
    await audit(actor, i.succeeded ? "payment_recorded" : "transfer_submitted", "payment", p.id, { method: i.method, amount: i.amount, currency: i.currency }, t);
    return { id: p.id as string, ...(i.succeeded ? await afterPaid(t, p) : {}) } as { id: string; confirmed?: boolean };
  };
  const r = t0 ? await run(t0) : await tx(run);
  if (i.reservationId && !t0) await tell(r.id, { state: i.succeeded ? "succeeded" : "submitted", first: true, reservationId: i.reservationId, confirmed: r.confirmed });
  if (!i.succeeded && i.reservationId) await notifyStaff("payments.manage", "payment", "Transfer waiting to be checked", `${i.currency} ${i.amount}, reference ${i.reference ?? "none"}`, "/admin/payments");
  return r;
}
export async function reviewTransfer(paymentId: string, approve: boolean, note: string, actor: Actor) {
  const r = await tx(async (t) => {
    const [p] = await t`select * from payments where id = ${paymentId} for update`;
    if (!p) throw notFound("Payment");
    if (p.status !== "pending" || providers[p.method]) throw conflict("not_reviewable", "Only a waiting transfer can be approved or declined here.");
    await t`update payments set status = ${approve ? "succeeded" : "failed"}, paid_at = ${approve ? t`now()` : null}, provider_ref = ${approve ? p.payer_reference : null}, failure_reason = ${approve ? null : note || "Not found on the bank statement"}, received_by = ${actor.id} where id = ${paymentId}`;
    await log(t, p.id, "review", p.method, approve ? "approved" : "declined", { by: actor.label, note });
    await audit(actor, approve ? "transfer_approved" : "transfer_declined", "payment", paymentId, { note }, t);
    return { state: approve ? "succeeded" : "failed", first: true, reservationId: p.reservation_id, ...(approve ? await afterPaid(t, p) : {}) };
  });
  await tell(paymentId, r);
}

export async function requestRefund(paymentId: string, amount: string, reason: string, actor: Actor) {
  return tx(async (t) => {
    const [p] = await t`select * from payments where id = ${paymentId} for update`;
    if (!p || p.status !== "succeeded") throw conflict("not_refundable", "Only a completed payment can be refunded.");
    const [{ open }] = await t`select coalesce(sum(amount_etb),0) as open from refunds where payment_id = ${paymentId} and status in ('requested','processing')`;
    if (D(amount).lte(0) || D(amount).gt(D(p.amount_etb).minus(p.refunded_etb).minus(open))) throw invalid("That is more than what is left to refund.", { amount: "More than what is left to refund." });
    const [r] = await t`insert into refunds (payment_id, amount_etb, reason, requested_by) values (${paymentId}, ${round2(amount)}, ${reason}, ${actor.id}) returning id`;
    await audit(actor, "refund_requested", "payment", paymentId, { amount, reason }, t);
    return { id: r.id as string };
  });
}
export async function decideRefund(refundId: string, approve: boolean, actor: Actor) {
  const r = await tx(async (t) => {
    const [x] = await t`select f.*, p.tx_ref, p.method, p.currency, p.fx_rate, p.reservation_id from refunds f join payments p on p.id = f.payment_id where f.id = ${refundId} for update of f`;
    if (!x || x.status !== "requested") throw conflict("decided", "This refund has already been handled.");
    await t`update refunds set status = ${approve ? "processing" : "declined"}, approved_by = ${actor.id} where id = ${refundId}`;
    await audit(actor, approve ? "refund_approved" : "refund_declined", "payment", x.payment_id, { refundId, amount: x.amount_etb }, t);
    return x;
  });
  if (!approve) return { state: "declined" };
  const provider = providers[r.method];
  try {
    // Providers without a refund API, and all cash or transfers, are paid back by hand and closed by finance.
    const out = provider?.refund ? await provider.refund({ txRef: r.tx_ref, amount: round2(D(r.amount_etb).div(r.fx_rate)), reason: r.reason, reference: refundId }) : { providerRef: "manual", state: provider ? "processing" as const : "completed" as const };
    await sql`update refunds set provider_ref = ${out.providerRef} where id = ${refundId}`;
    if (out.state === "completed") await completeRefund(refundId, actor);
    return { state: out.state };
  } catch (e) {
    await sql`update refunds set status = 'failed' where id = ${refundId}`;
    throw e;
  }
}
export async function completeRefund(refundId: string, actor: Actor) {
  await tx(async (t) => {
    const [x] = await t`select f.*, p.method from refunds f join payments p on p.id = f.payment_id where f.id = ${refundId} for update`;
    if (!x || x.status !== "processing") throw conflict("not_processing", "This refund is not in progress.");
    await t`update payments set refunded_etb = refunded_etb + ${x.amount_etb} where id = ${x.payment_id}`;
    await t`update refunds set status = 'completed', completed_at = now() where id = ${refundId}`;
    await log(t, x.payment_id, "refund", x.method, "completed", { refundId, amount: x.amount_etb });
    await audit(actor, "refund_completed", "payment", x.payment_id, { refundId }, t);
  });
}
/** Catches payments whose webhook never arrived. */
export async function recheckPending() {
  const rows = await sql`select tx_ref from payments where status = 'pending' and method in ('chapa','telebirr','sandbox') and created_at between now() - interval '3 days' and now() - interval '2 minutes' limit 50`;
  let done = 0;
  for (const r of rows) try { if ((await settle(r.tx_ref, "job")).state === "succeeded") done++; } catch (e) { await reportError("recheckPending", e); }
  return { checked: rows.length, settled: done };
}
