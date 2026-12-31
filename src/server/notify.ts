import nodemailer from "nodemailer";
import { createHash } from "node:crypto";
import { sql, type Tx } from "./db";
import { loadSettings } from "./settings";
import { fmtDate, type Loc } from "@/lib/dates";
import { fmtMoney } from "@/lib/money";
import { templates } from "./templates";
import type { Permission } from "@/lib/permissions";

export async function notifyStaff(permission: Permission, kind: string, title: string, body = "", link: string | null = null, t: Tx = sql) {
  await t`insert into notifications (permission_key, kind, title, body, link) values (${permission}, ${kind}, ${title}, ${body}, ${link})`;
}

const fill = (s: string, v: Record<string, string>) => s.replace(/\{\{\s*(\w+)\s*\}\}/g, (_, k) => v[k] ?? "");
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

/** Puts guest messages in the outbox. Each (event, booking, channel) can only ever be queued once. */
export async function queueGuest(key: string, reservationId: string, o: { key?: string; dedupe?: string; vars?: Record<string, string> } = {}) {
  const [r] = await sql`select r.*, g.full_name, g.email::text as email, g.phone, b.balance, b.due, (select string_agg(distinct t.name->>'en', ', ') from reservation_rooms rr join room_types t on t.id = rr.room_type_id where rr.reservation_id = r.id) as rooms
    from reservations r join guests g on g.id = r.guest_id join reservation_balances b on b.reservation_id = r.id where r.id = ${reservationId}`;
  if (!r) return;
  const s = await loadSettings();
  const loc = r.locale as Loc, base = process.env.APP_URL ?? "http://localhost:3000";
  // Only the first message carries the secret link. The link itself is not stored anywhere we could read it back from.
  const vars: Record<string, string> = {
    guest: r.full_name, ref: r.ref, check_in: fmtDate(r.check_in, undefined, loc), check_out: fmtDate(r.check_out, undefined, loc), nights: String(r.nights), rooms: r.rooms ?? "",
    total: fmtMoney(r.due), balance: fmtMoney(r.balance), hotel: s.hotel.name, hotel_phone: s.hotel.phone, check_in_time: s.hotel.checkInTime,
    link: o.key ? `${base}/booking/${r.ref}?key=${o.key}` : `${base}/booking/find`, hold_until: r.hold_expires_at ? `${fmtDate(r.hold_expires_at, undefined, loc)}` : "", ...o.vars,
  };
  const rows = await sql`select channel, locale, subject, body, is_reviewed from notification_templates where key = ${key}`;
  const pick = (ch: string) => rows.find((x) => x.channel === ch && x.locale === loc && x.is_reviewed && loc !== "en") ?? rows.find((x) => x.channel === ch && x.locale === "en") ?? templates.find((x) => x.key === key && x.channel === ch);
  for (const channel of ["email", "sms", "whatsapp"] as const) {
    const to = channel === "email" ? r.email : r.phone, tpl = pick(channel);
    if (!to || !tpl) continue;
    await sql`insert into outbound_messages (dedupe_key, channel, recipient, subject, body, reservation_id) values (${`${key}:${reservationId}:${channel}:${o.dedupe ?? ""}`}, ${channel}, ${to}, ${fill(tpl.subject ?? "", vars)}, ${fill(tpl.body, vars)}, ${reservationId}) on conflict (dedupe_key) do nothing`;
  }
}
export async function queueRaw(dedupe: string, channel: "email" | "sms", to: string, subject: string, body: string) {
  await sql`insert into outbound_messages (dedupe_key, channel, recipient, subject, body) values (${dedupe}, ${channel}, ${to}, ${subject}, ${body}) on conflict (dedupe_key) do nothing`;
}

export function emailHtml(subject: string, body: string, hotel: { name: string; address: string; phone: string }) {
  const p = body.split(/\n{2,}/).map((x) => `<p style="margin:0 0 16px">${esc(x).replace(/\n/g, "<br>").replace(/(https?:\/\/[^\s<]+)/g, '<a href="$1" style="display:inline-block;margin-top:8px;padding:12px 22px;background:#12382d;color:#f7f1e3;text-decoration:none">Open your booking</a>')}</p>`).join("");
  return `<!doctype html><html><body style="margin:0;background:#efe7d6;font:16px/1.6 Georgia,serif;color:#23302b"><table role="presentation" width="100%"><tr><td align="center" style="padding:32px 12px">
<table role="presentation" width="100%" style="max-width:560px;background:#fbf7ee"><tr><td style="background:#0d2b22;color:#e2c581;padding:28px 32px;font-size:20px">${esc(hotel.name)}</td></tr>
<tr><td style="padding:32px"><h1 style="font-size:24px;line-height:1.25;font-weight:400;margin:0 0 20px;color:#0d2b22">${esc(subject)}</h1>${p}</td></tr>
<tr><td style="padding:20px 32px;border-top:1px solid #ddd0b3;font-size:13px;color:#5d655f">${esc(hotel.address)}${hotel.phone ? `<br>${esc(hotel.phone)}` : ""}</td></tr></table></td></tr></table></body></html>`;
}

const channels: Record<string, { ready: () => boolean; send: (m: any) => Promise<void> }> = {
  email: {
    ready: () => !!process.env.SMTP_URL && !!process.env.EMAIL_FROM,
    async send(m) {
      const s = await loadSettings();
      await nodemailer.createTransport(process.env.SMTP_URL).sendMail({ from: process.env.EMAIL_FROM, to: m.recipient, subject: m.subject, text: m.body, html: emailHtml(m.subject, m.body, s.hotel) });
    },
  },
  sms: {
    // AfroMessage (Ethiopia). UNVERIFIED until the hotel has an account; see docs/ENVIRONMENT.md.
    ready: () => !!process.env.AFROMESSAGE_TOKEN,
    async send(m) {
      const res = await fetch(process.env.AFROMESSAGE_URL ?? "https://api.afromessage.com/api/send", { method: "POST", headers: { authorization: `Bearer ${process.env.AFROMESSAGE_TOKEN}`, "content-type": "application/json" },
        body: JSON.stringify({ from: process.env.AFROMESSAGE_IDENTIFIER ?? "", sender: process.env.AFROMESSAGE_SENDER ?? "", to: m.recipient, message: m.body }), signal: AbortSignal.timeout(15_000) });
      const d: any = await res.json().catch(() => ({}));
      if (!res.ok || d.acknowledge !== "success") throw new Error(`SMS refused (${res.status})`);
    },
  },
  whatsapp: {
    // Meta only delivers business-initiated messages that match a template it has approved.
    ready: () => !!process.env.WHATSAPP_TOKEN && !!process.env.WHATSAPP_PHONE_ID && !!process.env.WHATSAPP_TEMPLATE,
    async send(m) {
      const res = await fetch(`https://graph.facebook.com/${process.env.META_GRAPH_VERSION ?? "v23.0"}/${process.env.WHATSAPP_PHONE_ID}/messages`, { method: "POST", headers: { authorization: `Bearer ${process.env.WHATSAPP_TOKEN}`, "content-type": "application/json" },
        body: JSON.stringify({ messaging_product: "whatsapp", to: m.recipient.replace(/\D/g, ""), type: "template", template: { name: process.env.WHATSAPP_TEMPLATE, language: { code: "en" }, components: [{ type: "body", parameters: [{ type: "text", text: m.body.replace(/\s+/g, " ").slice(0, 900) }] }] } }), signal: AbortSignal.timeout(15_000) });
      if (!res.ok) throw new Error(`WhatsApp refused (${res.status})`);
    },
  },
};
export const channelStatus = () => Object.fromEntries(Object.entries(channels).map(([k, v]) => [k, v.ready()]));

/** Sends what is waiting. Channels without credentials are marked "skipped" so nothing looks sent when it was not. */
export async function flushOutbox(limit = 40) {
  const batch = await sql`update outbound_messages set status = 'sending', attempts = attempts + 1 where id in (
    select id from outbound_messages where (status = 'queued' and next_attempt_at <= now()) or (status = 'sending' and next_attempt_at < now() - interval '10 minutes') order by created_at limit ${limit} for update skip locked) returning *`;
  const out = { sent: 0, failed: 0, skipped: 0 };
  for (const m of batch) {
    const c = channels[m.channel];
    if (!c.ready()) { await sql`update outbound_messages set status = 'skipped', error = 'Channel is not connected yet' where id = ${m.id}`; out.skipped++; continue; }
    try { await c.send(m); await sql`update outbound_messages set status = 'sent', sent_at = now(), error = null where id = ${m.id}`; out.sent++; }
    catch (e) {
      const last = m.attempts >= 5;
      await sql`update outbound_messages set status = ${last ? "failed" : "queued"}, error = ${(e as Error).message.slice(0, 300)}, next_attempt_at = now() + ${2 ** m.attempts} * interval '1 minute' where id = ${m.id}`;
      out.failed++;
    }
  }
  return out;
}
export const eventHash = (s: string) => createHash("sha256").update(s).digest("hex").slice(0, 24);
