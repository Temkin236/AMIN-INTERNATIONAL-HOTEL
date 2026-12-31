import { createSign, createVerify, constants, randomBytes } from "node:crypto";
import type { Provider } from "./types";
import { AppError } from "../errors";

// Built from Ethio telecom's published H5 C2B web checkout guide (developer.ethiotelecom.et).
// UNVERIFIED: it has never run against a live or sandbox merchant account. See docs/PAYMENTS.md.
const env = (k: string) => process.env[k] ?? "";
const pem = (k: string) => env(k).replace(/\\n/g, "\n");

export function canonical(obj: Record<string, unknown>) {
  const flat: Record<string, string> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (["sign", "sign_type", "header", "refund_info", "openType", "raw_request"].includes(k) || v === undefined || v === "") continue;
    if (k === "biz_content" && v && typeof v === "object") for (const [bk, bv] of Object.entries(v)) { if (bv !== undefined && bv !== "") flat[bk] = String(bv); }
    else flat[k] = String(v);
  }
  return Object.keys(flat).sort().map((k) => `${k}=${flat[k]}`).join("&");
}
const PSS = { padding: constants.RSA_PKCS1_PSS_PADDING, saltLength: 32 };
const sign = (s: string) => createSign("RSA-SHA256").update(s).sign({ key: pem("TELEBIRR_PRIVATE_KEY"), ...PSS }, "base64");
const verifySig = (s: string, sig: string) => { try { return createVerify("RSA-SHA256").update(s).verify({ key: pem("TELEBIRR_PUBLIC_KEY"), ...PSS }, sig, "base64"); } catch { return false; } };
const nonce = () => randomBytes(16).toString("hex");
const stamp = () => String(Math.floor(Date.now() / 1000));

async function post(path: string, body: object, auth?: string) {
  const res = await fetch(env("TELEBIRR_BASE_URL") + path, { method: "POST", headers: { "content-type": "application/json", "x-app-key": env("TELEBIRR_FABRIC_APP_ID"), ...(auth && { authorization: auth }) }, body: JSON.stringify(body), signal: AbortSignal.timeout(20_000), cache: "no-store" })
    .catch(() => { throw new AppError(502, "provider_down", "telebirr did not answer. Please try again."); });
  return res.json().catch(() => ({})) as Promise<any>;
}
const fabricToken = async () => (await post("/payment/v1/token", { appSecret: env("TELEBIRR_APP_SECRET") })).token as string;
const signed = (method: string, biz: object) => { const r = { timestamp: stamp(), nonce_str: nonce(), method, version: "1.0", biz_content: biz }; return { ...r, sign: sign(canonical(r)), sign_type: "SHA256WithRSA" }; };
// telebirr order numbers accept only letters, digits and underscores.
const orderId = (txRef: string) => txRef.replace(/-/g, "_");

export const telebirr: Provider = {
  id: "telebirr",
  currencies: ["ETB"],
  configured: () => ["TELEBIRR_BASE_URL", "TELEBIRR_CHECKOUT_URL", "TELEBIRR_FABRIC_APP_ID", "TELEBIRR_APP_SECRET", "TELEBIRR_MERCHANT_APP_ID", "TELEBIRR_SHORT_CODE", "TELEBIRR_PRIVATE_KEY", "TELEBIRR_PUBLIC_KEY"].every((k) => !!process.env[k]),
  async create(i) {
    const auth = await fabricToken();
    const r = await post("/payment/v1/merchant/preOrder", signed("payment.preorder", {
      notify_url: i.callbackUrl, redirect_url: i.returnUrl, trade_type: "Checkout", appid: env("TELEBIRR_MERCHANT_APP_ID"), merch_code: env("TELEBIRR_SHORT_CODE"), merch_order_id: orderId(i.txRef),
      title: i.title.replace(/[^\w ]/g, " "), total_amount: i.amount, trans_currency: "ETB", timeout_express: "30m", business_type: "BuyGoods",
      payee_identifier: env("TELEBIRR_SHORT_CODE"), payee_identifier_type: "04", payee_type: "3000",
    }), auth);
    const prepay = r?.biz_content?.prepay_id;
    if (!prepay) throw new AppError(502, "provider_refused", "telebirr could not start this payment. Please try another method.");
    const p = { appid: env("TELEBIRR_MERCHANT_APP_ID"), merch_code: env("TELEBIRR_SHORT_CODE"), nonce_str: nonce(), prepay_id: prepay, timestamp: stamp() };
    const q = new URLSearchParams({ ...p, sign: sign(canonical(p)), sign_type: "SHA256WithRSA", version: "1.0", trade_type: "Checkout" });
    return { checkoutUrl: `${env("TELEBIRR_CHECKOUT_URL")}?${q}`, providerRef: prepay };
  },
  async verify(txRef) {
    const r = await post("/payment/v1/merchant/queryOrder", signed("payment.queryorder", { appid: env("TELEBIRR_MERCHANT_APP_ID"), merch_code: env("TELEBIRR_SHORT_CODE"), merch_order_id: orderId(txRef) }), await fabricToken());
    const b = r?.biz_content, s = String(b?.order_status ?? b?.trade_status ?? "").toUpperCase();
    if (s === "PAY_SUCCESS" || s === "COMPLETED") return { state: "succeeded", amount: String(b.total_amount), currency: b.trans_currency, providerRef: b.payment_order_id ?? b.trans_id, raw: r };
    if (["PAY_FAILED", "ORDER_CLOSED", "FAILURE", "EXPIRED"].includes(s)) return { state: "failed", reason: "The payment was not completed.", raw: r };
    return { state: "pending", raw: r };
  },
  authenticateWebhook(raw) {
    let b: any; try { b = JSON.parse(raw); } catch { return null; }
    if (!b?.sign || !b.merch_order_id || !verifySig(canonical(b), b.sign)) return null;
    return { txRef: String(b.merch_order_id).replace(/_/g, "-") };
  },
};
