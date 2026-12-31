import { createHmac, timingSafeEqual } from "node:crypto";
import type { Provider } from "./types";
import { sql } from "../db";

/**
 * A stand-in payment page for demonstrations and tests. No money moves. It uses the same create, signed
 * webhook, verify and settle path as real providers, and refuses to load unless PAYMENTS_SANDBOX=1.
 */
const key = () => process.env.SANDBOX_SECRET ?? "sandbox-only";
export const sandboxSign = (raw: string) => createHmac("sha256", key()).update(raw).digest("hex");
export const sandbox: Provider = {
  id: "sandbox", currencies: ["ETB", "USD"],
  configured: () => process.env.PAYMENTS_SANDBOX === "1",
  create: async (i) => ({ checkoutUrl: `/pay/sandbox/${i.txRef}` }),
  async verify(txRef) {
    const [t] = await sql`select t.outcome, p.amount, p.currency from payments p left join lateral (select outcome from payment_transactions where payment_id = p.id and kind = 'sandbox_decision' order by id desc limit 1) t on true where p.tx_ref = ${txRef}`;
    if (t?.outcome === "success") return { state: "succeeded", amount: t.amount, currency: t.currency, providerRef: `SBX-${txRef}`, raw: { sandbox: true } };
    if (t?.outcome === "failed") return { state: "failed", reason: "Declined in the test page.", raw: { sandbox: true } };
    return { state: "pending", raw: { sandbox: true } };
  },
  authenticateWebhook(raw, h) {
    const a = Buffer.from(sandboxSign(raw)), b = Buffer.from(h.get("x-sandbox-signature") ?? "");
    if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
    try { return { txRef: JSON.parse(raw).tx_ref }; } catch { return null; }
  },
  refund: async ({ reference }) => ({ providerRef: `SBX-R-${reference}`, state: "completed" }),
};
