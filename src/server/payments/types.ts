export type VerifyResult = { state: "succeeded" | "failed" | "pending"; amount?: string; currency?: string; providerRef?: string; raw: unknown; reason?: string };
export interface CreateInput { txRef: string; amount: string; currency: string; title: string; email?: string | null; phone?: string | null; firstName: string; lastName: string; callbackUrl: string; returnUrl: string }
export interface Provider {
  id: "chapa" | "telebirr" | "sandbox";
  configured(): boolean;
  currencies: string[];
  create(i: CreateInput): Promise<{ checkoutUrl: string; providerRef?: string }>;
  verify(txRef: string): Promise<VerifyResult>;
  /** Returns the tx_ref only when the message is authentic; null means "ignore and refuse". */
  authenticateWebhook(raw: string, headers: Headers): { txRef: string } | null;
  refund?(i: { txRef: string; amount: string; reason: string; reference: string }): Promise<{ providerRef: string; state: "processing" | "completed" }>;
}
