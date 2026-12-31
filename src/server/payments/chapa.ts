import { createHmac, timingSafeEqual } from "node:crypto";
import type { Provider } from "./types";
import { AppError } from "../errors";

// Docs: https://developer.chapa.co/docs/accept-payments, /docs/verify-payments, /integrations/webhooks, /refund
const base = () => process.env.CHAPA_BASE_URL ?? "https://api.chapa.co/v1";
const secret = () => process.env.CHAPA_SECRET_KEY ?? "";

async function call(method: string, path: string, body?: object) {
  const res = await fetch(base() + path, { method, headers: { authorization: `Bearer ${secret()}`, "content-type": "application/json" }, body: body && JSON.stringify(body), signal: AbortSignal.timeout(20_000), cache: "no-store" })
    .catch(() => { throw new AppError(502, "provider_down", "The payment provider did not answer. Please try again."); });
  const data: any = await res.json().catch(() => ({}));
  return { ok: res.ok && data.status === "success", http: res.status, data };
}
const same = (a: string, b: string) => { const x = Buffer.from(a), y = Buffer.from(b); return x.length === y.length && timingSafeEqual(x, y); };

export const chapa: Provider = {
  id: "chapa",
  currencies: ["ETB", "USD"],
  configured: () => !!process.env.CHAPA_SECRET_KEY && !!process.env.CHAPA_WEBHOOK_SECRET,
  async create(i) {
    const phone = i.phone?.replace(/\D/g, "").replace(/^251/, "0");
    const r = await call("POST", "/transaction/initialize", {
      amount: i.amount, currency: i.currency, tx_ref: i.txRef, callback_url: i.callbackUrl, return_url: i.returnUrl,
      first_name: i.firstName, last_name: i.lastName, ...(i.email && { email: i.email }), ...(phone && /^0[79]\d{8}$/.test(phone) && { phone_number: phone }),
      customization: { title: "Amin Hotel", description: i.title.replace(/[^\w .-]/g, " ").slice(0, 50) },
    });
    if (!r.ok || !r.data?.data?.checkout_url) throw new AppError(502, "provider_refused", "The payment provider could not start this payment. Please try another method.");
    return { checkoutUrl: r.data.data.checkout_url };
  },
  async verify(txRef) {
    const r = await call("GET", `/transaction/verify/${encodeURIComponent(txRef)}`);
    const d = r.data?.data, s = String(d?.status ?? "").toLowerCase();
    if (r.ok && s === "success" && d.tx_ref === txRef) return { state: "succeeded", amount: String(d.amount), currency: d.currency, providerRef: d.reference, raw: r.data };
    if (s.startsWith("fail") || s.includes("cancel")) return { state: "failed", reason: "The payment was not completed.", raw: r.data };
    return { state: "pending", raw: r.data };
  },
  authenticateWebhook(raw, headers) {
    const key = process.env.CHAPA_WEBHOOK_SECRET;
    // Only the payload signature is accepted. Chapa's second header signs a constant, so it proves nothing about the body.
    const sig = headers.get("x-chapa-signature");
    if (!key || !sig) return null;
    let body: any; try { body = JSON.parse(raw); } catch { return null; }
    const h = (s: string) => createHmac("sha256", key).update(s).digest("hex");
    if (!same(h(raw), sig) && !same(h(JSON.stringify(body)), sig)) return null;
    return typeof body.tx_ref === "string" ? { txRef: body.tx_ref } : null;
  },
  async refund({ txRef, amount, reason, reference }) {
    const r = await call("POST", `/refund/${encodeURIComponent(txRef)}`, { amount, reason, reference });
    if (!r.ok) throw new AppError(502, "refund_refused", "Chapa did not accept this refund. Nothing was changed.");
    return { providerRef: String(r.data?.data?.ref_id ?? reference), state: "processing" };
  },
};
