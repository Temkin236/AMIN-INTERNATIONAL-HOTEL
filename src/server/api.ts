import { revalidatePath } from "next/cache";
import { z } from "zod";
import { sql, tx, type Json } from "./db";
import { endpoint, endpoints } from "./endpoint";
import { AppError, conflict, invalid, notFound } from "./errors";
import { can, checkPasswordStrength, cookie, createSession, hashPassword, login, rateLimit, sha256, token, verifyPassword, type SessionUser } from "./auth";
import { audit } from "./audit";
import * as B from "./booking";
import { openBooking } from "./access";
import * as P from "./payments";
import { sandboxSign } from "./payments/sandbox";
import * as F from "./frontdesk";
import * as O from "./operations";
import * as C from "./crud";
import { dailyReport, kpis } from "./analytics";
import { writtenSummary } from "./insights";
import { defaults, loadSettings, saveSetting, type SettingKey } from "./settings";
import { notifyStaff, queueRaw } from "./notify";
import { store } from "./storage";
import { publishDue } from "./social";
import { JOBS, runJobs } from "./jobs";
import { addDays, isDate, today } from "@/lib/dates";
import { round2 } from "@/lib/money";
import { PERMISSIONS } from "@/lib/permissions";
import { RESOURCES } from "@/lib/resources";

/** Public pages are cached for a minute. After staff edit something, show it at once. */
const freshen = <T,>(v: T) => { try { revalidatePath("/", "layout"); } catch { /* outside a running site, such as in tests */ } return v; };

// ───────────── shared shapes
const date = z.string().refine(isDate, "Choose a valid date");
const money = z.union([z.string(), z.number()]).transform(String).refine((v) => /^\d{1,12}(\.\d{1,2})?$/.test(v), "Enter a valid amount");
const phone = z.string().trim().regex(/^\+?[\d\s()-]{7,20}$/, "Enter a valid phone number");
const text = (max = 1000) => z.string().trim().max(max).default("");
const uuid = z.uuid();
const locale = z.enum(["en", "am", "om"]).default("en");
const stay = { checkIn: date, checkOut: date, adults: z.coerce.number().int().min(1).max(40), children: z.coerce.number().int().min(0).max(20).default(0) };
const person = z.object({ fullName: z.string().trim().min(2, "Enter your full name").max(120), email: z.email("Enter a valid email"), phone, nationality: text(60) });
const contactable = <T extends z.ZodRawShape>(s: T) => z.object(s).refine((v: any) => v.email || v.phone, { message: "Leave an email or a phone number", path: ["email"] });
const optEmail = z.union([z.literal(""), z.email("Enter a valid email")]).default("");
const optPhone = z.union([z.literal(""), phone]).default("");

// ───────────── accounts
endpoint({ method: "POST", path: "/auth/login", tag: "Accounts", summary: "Sign in", auth: "public", rate: [20, 300], body: z.object({ email: z.email(), password: z.string().min(1).max(200) }),
  handler: async ({ body, ip, req }) => {
    const u = await login(body.email, body.password);
    const c = await createSession(u, ip, req.headers.get("user-agent") ?? "");
    await audit({ id: u.id, label: body.email, ip }, "sign_in", "user", u.id);
    return Response.json({ ok: true, kind: u.kind }, { headers: { "set-cookie": c } });
  } });
endpoint({ method: "POST", path: "/auth/logout", tag: "Accounts", summary: "Sign out", auth: "public",
  handler: async ({ req }) => { const t = /aih_session=([^;]+)/.exec(req.headers.get("cookie") ?? "")?.[1]; if (t) await sql`delete from sessions where token_hash = ${sha256(t)}`; return Response.json({ ok: true }, { headers: { "set-cookie": cookie("", 0) } }); } });
endpoint({ method: "POST", path: "/auth/register", tag: "Accounts", summary: "Create a guest account", auth: "public", rate: [8, 3600], body: z.object({ fullName: z.string().trim().min(2, "Enter your full name").max(120), email: z.email("Enter a valid email"), phone: optPhone, password: z.string().max(200), locale }),
  handler: async ({ body, ip, req }) => {
    checkPasswordStrength(body.password);
    if ((await sql`select 1 from users where email = ${body.email}`).length) throw new AppError(409, "email_taken", "An account with this email already exists. Sign in instead.", { email: "Already registered." });
    const hash = await hashPassword(body.password);
    const id = await tx(async (t) => {
      const [u] = await t`insert into users (email, full_name, phone, password_hash, kind, locale) values (${body.email}, ${body.fullName}, ${body.phone || null}, ${hash}, 'guest', ${body.locale}) returning id`;
      // Earlier bookings are not attached by email alone, because nobody has proved they own that address yet.
      await t`insert into guests (user_id, full_name, email, phone) values (${u.id}, ${body.fullName}, ${body.email}, ${body.phone || null})`;
      return u.id as string;
    });
    return Response.json({ ok: true }, { headers: { "set-cookie": await createSession({ id, kind: "guest" }, ip, req.headers.get("user-agent") ?? "") } });
  } });
endpoint({ method: "POST", path: "/auth/forgot", tag: "Accounts", summary: "Ask for a password reset link", auth: "public", rate: [5, 900], body: z.object({ email: z.email() }),
  handler: async ({ body }) => {
    const [u] = await sql`select id, full_name from users where email = ${body.email} and is_active`;
    if (u) { const t = token(); await sql`insert into password_resets (token_hash, user_id, expires_at) values (${sha256(t)}, ${u.id}, now() + interval '1 hour')`;
      await queueRaw(`reset:${sha256(t)}`, "email", body.email, "Reset your password", `Dear ${u.full_name},\n\nUse this link within one hour to choose a new password. If you did not ask for it, you can ignore this message.\n\n${process.env.APP_URL ?? "http://localhost:3000"}/account/reset?token=${t}`); }
    return { ok: true }; // the same answer either way
  } });
endpoint({ method: "POST", path: "/auth/reset", tag: "Accounts", summary: "Set a new password from a reset link", auth: "public", rate: [10, 900], body: z.object({ token: z.string().max(200), password: z.string().max(200) }),
  handler: async ({ body }) => {
    checkPasswordStrength(body.password);
    const hash = await hashPassword(body.password);
    await tx(async (t) => {
      const [r] = await t`update password_resets set used_at = now() where token_hash = ${sha256(body.token)} and used_at is null and expires_at > now() returning user_id`;
      if (!r) throw invalid("This link has expired. Ask for a new one.");
      await t`update users set password_hash = ${hash}, must_change_password = false, failed_logins = 0, locked_until = null where id = ${r.user_id}`;
      await t`delete from sessions where user_id = ${r.user_id}`;
    });
  } });
endpoint({ method: "POST", path: "/auth/password", tag: "Accounts", summary: "Change your own password", auth: "public", rate: [10, 900], body: z.object({ current: z.string().max(200), password: z.string().max(200) }),
  handler: async ({ body, user, ip, req, actor }) => {
    if (!user) throw new AppError(401, "signed_out", "Please sign in.");
    const [u] = await sql`select password_hash from users where id = ${user.id}`;
    if (!(await verifyPassword(body.current, u.password_hash))) throw invalid("Your current password is not right.", { current: "Not right." });
    checkPasswordStrength(body.password);
    if (body.current === body.password) throw invalid("Choose a different password.", { password: "Choose a different password." });
    await sql`update users set password_hash = ${await hashPassword(body.password)}, must_change_password = false where id = ${user.id}`;
    await sql`delete from sessions where user_id = ${user.id}`;
    await audit(actor, "change_password", "user", user.id);
    return Response.json({ ok: true }, { headers: { "set-cookie": await createSession(user, ip, req.headers.get("user-agent") ?? "") } });
  } });
endpoint({ method: "PATCH", path: "/account", tag: "Accounts", summary: "Update your guest profile", auth: "guest", body: z.object({ fullName: z.string().trim().min(2).max(120), phone: optPhone, nationality: text(60), preferences: text(500), marketingOptIn: z.boolean().default(false), locale }),
  handler: async ({ body, user }) => {
    await sql`update users set full_name = ${body.fullName}, phone = ${body.phone || null}, locale = ${body.locale} where id = ${user.id}`;
    await sql`update guests set full_name = ${body.fullName}, phone = ${body.phone || null}, nationality = ${body.nationality || null}, preferences = ${body.preferences}, marketing_opt_in = ${body.marketingOptIn} where id = ${user.guestId}`;
  } });

// ───────────── booking, for guests
endpoint({ method: "GET", path: "/availability", tag: "Booking", summary: "Free rooms and prices for a stay (checkIn, checkOut, adults, children, rooms, promo)", auth: "public", rate: [120, 60],
  handler: async ({ query }) => {
    const q = z.object({ ...stay, rooms: z.coerce.number().int().min(1).max(10).default(1), promo: z.string().max(40).optional() }).parse(Object.fromEntries(query));
    const r = await B.searchAvailability(q);
    return { ...r, results: r.results.map(({ type, ...x }) => ({ ...x, left: Math.min(x.left, 5), roomType: { id: type.id, slug: type.slug, name: type.name, maxOccupancy: type.max_occupancy, sample: type.is_sample } })) };
  } });
endpoint({ method: "POST", path: "/bookings", tag: "Booking", summary: "Reserve rooms and hold them while payment completes", auth: "public", rate: [10, 600],
  body: z.object({ ...stay, roomTypeId: uuid, rooms: z.coerce.number().int().min(1).max(10).default(1), promo: z.string().max(40).optional(), guest: person, paymentMethod: z.string().max(20), currency: z.enum(["ETB", "USD"]).default("ETB"), specialRequests: text(), eta: text(40), locale, acceptTerms: z.literal(true, "Please accept the booking terms") }),
  handler: async ({ body, user, actor }) => {
    const m = (await P.availableMethods()).find((x) => x.id === body.paymentMethod);
    if (!m) throw invalid("Choose an available payment method.", { paymentMethod: "Not available." });
    const guest = user?.kind === "guest" ? user : null;
    const r = await B.createReservation({ ...body, source: "web", guestId: guest?.guestId, displayCurrency: body.currency }, { ...actor, id: guest?.id ?? null, label: body.guest.fullName });
    const link = `/booking/${r.ref}?key=${r.key}`;
    if (!m.online) return { ref: r.ref, link };
    try { return { ref: r.ref, link, checkoutUrl: (await P.startOnlinePayment(r.id, body.paymentMethod, r.key, body.currency)).checkoutUrl }; }
    catch (e) { return { ref: r.ref, link, paymentError: e instanceof AppError ? e.message : "Payment could not be started. You can try again from your booking page." }; }
  } });
async function access(ref: string, key: string | undefined, user: SessionUser | null) { const id = await openBooking(ref, key, user); if (!id) throw notFound("Booking"); return id; }
const keyed = { key: z.string().max(100).optional() };
endpoint({ method: "POST", path: "/bookings/:ref/pay", tag: "Booking", summary: "Start or retry an online payment", auth: "public", rate: [15, 600], body: z.object({ ...keyed, method: z.string().max(20), currency: z.enum(["ETB", "USD"]).default("ETB") }),
  handler: async ({ body, params, user }) => P.startOnlinePayment(await access(params.ref, body.key, user), body.method, body.key ?? null, body.currency) });
endpoint({ method: "POST", path: "/bookings/:ref/transfer", tag: "Booking", summary: "Tell the hotel a bank or CBE Birr transfer was sent. Finance checks it before the booking is confirmed", auth: "public", rate: [8, 600], body: z.object({ ...keyed, method: z.enum(["bank_transfer", "cbe_birr"]), reference: z.string().trim().min(4, "Enter the reference on your receipt").max(60), amount: money }),
  handler: async ({ body, params, user, actor }) => {
    const id = await access(params.ref, body.key, user);
    if ((await sql`select 1 from payments where payer_reference = ${body.reference} and method = ${body.method} and status in ('pending','succeeded')`).length) throw conflict("reference_used", "That reference has already been sent to us.");
    await P.recordManualPayment({ reservationId: id, method: body.method, amount: body.amount, currency: "ETB", reference: body.reference, succeeded: false }, { ...actor, id: null });
  } });
endpoint({ method: "POST", path: "/bookings/:ref/requests", tag: "Booking", summary: "Ask for a change, cancellation, early check-in, late check-out, pickup and so on", auth: "public", rate: [15, 600], body: z.object({ ...keyed, kind: z.enum(["change", "cancel", "early_checkin", "late_checkout", "airport_pickup", "room_service", "housekeeping", "other"]), details: text() }),
  handler: async ({ body, params, user }) => {
    const id = await access(params.ref, body.key, user);
    const [r] = await sql`select ref, status from reservations where id = ${id}`;
    if (!["pending", "confirmed", "checked_in"].includes(r.status)) throw conflict("closed", "This booking is closed.");
    await sql`insert into guest_requests (reservation_id, kind, details) values (${id}, ${body.kind}, ${body.details})`;
    await notifyStaff("frontdesk.use", "request", `Guest request on ${r.ref}`, `${body.kind.replace(/_/g, " ")}: ${body.details}`.slice(0, 200), `/admin/reservations/${id}`);
  } });
endpoint({ method: "POST", path: "/bookings/:ref/review", tag: "Booking", summary: "Review a completed stay", auth: "public", rate: [5, 600], body: z.object({ ...keyed, rating: z.coerce.number().int().min(1).max(5), title: text(100), body: text(2000) }),
  handler: async ({ body, params, user }) => {
    const id = await access(params.ref, body.key, user);
    if ((await sql`select status from reservations where id = ${id}`)[0].status !== "checked_out") throw conflict("not_yet", "You can review your stay after check-out.");
    await sql`insert into reviews (reservation_id, rating, title, body) values (${id}, ${body.rating}, ${body.title}, ${body.body})`;
    await notifyStaff("inquiries.manage", "review", `New review: ${body.rating} of 5`, body.title, "/admin/manage/reviews");
  } });
endpoint({ method: "POST", path: "/bookings/find", tag: "Booking", summary: "Open a booking with its reference and the lead guest's email. Sends a fresh private link", auth: "public", rate: [8, 900], body: z.object({ ref: z.string().trim().max(20), email: z.email("Enter the email used for the booking") }),
  handler: async ({ body }) => {
    const [r] = await sql`select r.id, r.ref from reservations r join guests g on g.id = r.guest_id where r.ref = ${body.ref.toUpperCase()} and g.email = ${body.email}`;
    if (r) { const key = token(24); await sql`update reservations set access_hash = ${sha256(key)} where id = ${r.id}`; await queueRaw(`link:${r.id}:${sha256(key)}`, "email", body.email, `Your booking ${r.ref}`, `Here is your private link to booking ${r.ref}. Older links no longer work.\n\n${B.publicLink(r.ref, key)}`); }
  } });
endpoint({ method: "POST", path: "/inquiries", tag: "Guests", summary: "Contact the hotel", auth: "public", rate: [6, 900], body: contactable({ name: z.string().trim().min(2, "Enter your name").max(120), email: optEmail, phone: optPhone, subject: text(160), message: z.string().trim().min(5, "Write a short message").max(4000), website: z.string().max(200).optional() }),
  handler: async ({ body }) => { if (body.website) return; await sql`insert into inquiries (name, email, phone, subject, message) values (${body.name}, ${body.email || null}, ${body.phone || null}, ${body.subject}, ${body.message})`; await notifyStaff("inquiries.manage", "inquiry", `Message from ${body.name}`, body.subject || body.message.slice(0, 120), "/admin/manage/inquiries"); } });
endpoint({ method: "POST", path: "/experience-requests", tag: "Guests", summary: "Ask about a regional experience", auth: "public", rate: [6, 900], body: contactable({ destinationId: uuid.nullish(), experienceId: uuid.nullish(), name: z.string().trim().min(2, "Enter your name").max(120), email: optEmail, phone: optPhone, wantedOn: z.union([z.literal(""), date]).default(""), party: z.coerce.number().int().min(1).max(60).default(1), message: text(2000) }),
  handler: async ({ body }) => { await sql`insert into experience_requests (destination_id, experience_id, name, email, phone, wanted_on, party, message) values (${body.destinationId ?? null}, ${body.experienceId ?? null}, ${body.name}, ${body.email || null}, ${body.phone || null}, ${body.wantedOn || null}, ${body.party}, ${body.message})`; await notifyStaff("inquiries.manage", "inquiry", `Experience request from ${body.name}`, "", "/admin/manage/experience-requests"); } });
endpoint({ method: "POST", path: "/event-requests", tag: "Guests", summary: "Ask about an event or conference", auth: "public", rate: [6, 900], body: contactable({ title: z.string().trim().min(2, "Describe the event").max(160), name: z.string().trim().min(2, "Enter your name").max(120), email: optEmail, phone: optPhone, date, attendees: z.coerce.number().int().min(1).max(5000), needs: text(2000) }),
  handler: async ({ body }) => { await sql`insert into event_bookings (title, contact_name, email, phone, starts_at, ends_at, attendees, needs) values (${body.title}, ${body.name}, ${body.email || null}, ${body.phone || null}, ${body.date + "T09:00:00+03:00"}, ${body.date + "T17:00:00+03:00"}, ${body.attendees}, ${body.needs})`; await notifyStaff("inquiries.manage", "inquiry", `Event request: ${body.title}`, "", "/admin/manage/event-bookings"); } });
endpoint({ method: "POST", path: "/newsletter", tag: "Guests", summary: "Subscribe to news", auth: "public", rate: [6, 900], body: z.object({ email: z.email("Enter a valid email"), locale }), handler: async ({ body }) => { await sql`insert into newsletter_subscribers (email, locale) values (${body.email}, ${body.locale}) on conflict (email) do update set unsubscribed_at = null, locale = excluded.locale`; } });

// ───────────── payments
endpoint({ method: "POST", path: "/payments/webhooks/:provider", tag: "Payments", summary: "Signed notification from a payment provider", auth: "public", external: true, handler: async ({ req, params }) => P.handleWebhook(params.provider, await req.text(), req.headers) });
endpoint({ method: "GET", path: "/payments/webhooks/chapa", tag: "Payments", summary: "Chapa's unsigned callback. It only prompts a check with Chapa; its contents are not trusted", auth: "public", rate: [60, 60],
  handler: async ({ query }) => { const ref = query.get("trx_ref") ?? query.get("tx_ref") ?? ""; if ((await sql`select 1 from payments where tx_ref = ${ref} and method = 'chapa'`).length) await P.settle(ref, "return"); } });
endpoint({ method: "POST", path: "/payments/sandbox/:ref", tag: "Payments", summary: "Test page only: choose the outcome of a pretend payment", auth: "public", body: z.object({ outcome: z.enum(["success", "failed"]) }),
  handler: async ({ body, params }) => {
    if (!P.providers.sandbox.configured()) throw notFound();
    const [p] = await sql`select id from payments where tx_ref = ${params.ref} and method = 'sandbox' and status = 'pending'`;
    if (!p) throw conflict("done", "This test payment is already finished.");
    await sql`insert into payment_transactions (payment_id, kind, provider, outcome) values (${p.id}, 'sandbox_decision', 'sandbox', ${body.outcome})`;
    const raw = JSON.stringify({ event: `charge.${body.outcome}`, tx_ref: params.ref });
    return P.handleWebhook("sandbox", raw, new Headers({ "x-sandbox-signature": sandboxSign(raw) }));
  } });
endpoint({ method: "POST", path: "/payments/:id/check", tag: "Payments", summary: "Ask the provider again about a waiting payment", auth: ["payments.collect", "payments.manage"], handler: async ({ params }) => { const [p] = await sql`select tx_ref from payments where id = ${params.id}`; if (!p) throw notFound("Payment"); return P.settle(p.tx_ref, "staff"); } });
endpoint({ method: "POST", path: "/payments/:id/review", tag: "Payments", summary: "Approve or decline a transfer after checking the bank statement", auth: "payments.manage", body: z.object({ approve: z.boolean(), note: text(300) }), handler: ({ body, params, actor }) => P.reviewTransfer(params.id, body.approve, body.note, actor) });
endpoint({ method: "POST", path: "/payments/:id/refund", tag: "Payments", summary: "Request a refund", auth: ["payments.collect", "payments.manage"], body: z.object({ amount: money, reason: z.string().trim().min(3, "Give a reason").max(300) }), handler: ({ body, params, actor }) => P.requestRefund(params.id, body.amount, body.reason, actor) });
endpoint({ method: "POST", path: "/refunds/:id/decide", tag: "Payments", summary: "Approve or decline a refund", auth: "payments.manage", body: z.object({ approve: z.boolean() }), handler: ({ body, params, actor }) => P.decideRefund(params.id, body.approve, actor) });
endpoint({ method: "POST", path: "/refunds/:id/complete", tag: "Payments", summary: "Mark a refund as paid out", auth: "payments.manage", handler: ({ params, actor }) => P.completeRefund(params.id, actor) });

// ───────────── reservations and front desk
endpoint({ method: "GET", path: "/reservations", tag: "Reservations", summary: "Search reservations (q, status, payment, from, to, page)", auth: "reservations.view", handler: ({ query }) => searchReservations(Object.fromEntries(query)) });
endpoint({ method: "POST", path: "/reservations", tag: "Reservations", summary: "Create a walk-in, phone, corporate or group reservation", auth: "reservations.manage",
  body: z.object({ ...stay, roomTypeId: uuid, rooms: z.coerce.number().int().min(1).max(20).default(1), roomIds: z.array(uuid).optional(), promo: z.string().max(40).optional(), source: z.enum(["walk_in", "phone", "email", "corporate", "agent"]), guestId: uuid.nullish(), guest: z.object({ fullName: z.string().trim().min(2, "Enter the guest's name").max(120), email: optEmail, phone: optPhone, nationality: text(60) }), paymentMethod: z.string().max(20).default("cash"), specialRequests: text(), eta: text(40), corporateId: uuid.nullish(), groupName: text(120), confirm: z.boolean().default(true) }),
  handler: async ({ body, actor }) => { const { key: _k, ...r } = await B.createReservation(body, actor); return r; } });
endpoint({ method: "PATCH", path: "/reservations/:id", tag: "Reservations", summary: "Change dates, category, guests or notes", auth: "reservations.manage", body: z.object({ checkIn: date.optional(), checkOut: date.optional(), adults: z.coerce.number().int().min(1).optional(), children: z.coerce.number().int().min(0).optional(), roomTypeId: uuid.optional(), specialRequests: z.string().max(1000).optional(), internalNotes: z.string().max(4000).optional(), eta: z.string().max(40).optional() }), handler: ({ body, params, actor }) => B.modifyReservation(params.id, body, actor) });
endpoint({ method: "POST", path: "/reservations/:id/confirm", tag: "Reservations", summary: "Approve a pending reservation without online payment", auth: "reservations.manage", handler: async ({ params, actor }) => { if (!(await B.confirmReservation(params.id, actor))) throw conflict("not_pending", "This reservation is not pending."); } });
endpoint({ method: "POST", path: "/reservations/:id/cancel", tag: "Reservations", summary: "Cancel and release the rooms", auth: "reservations.manage", body: z.object({ reason: z.string().trim().min(3, "Give a reason").max(300) }), handler: ({ body, params, actor }) => B.cancelReservation(params.id, body.reason, actor) });
endpoint({ method: "POST", path: "/reservations/:id/no-show", tag: "Reservations", summary: "Mark as a no-show", auth: "reservations.manage", handler: ({ params, actor }) => B.markNoShow(params.id, actor) });
endpoint({ method: "GET", path: "/reservations/:id/free-rooms", tag: "Reservations", summary: "Rooms this booking could move to", auth: "reservations.view", handler: async ({ params, query }) => { const [r] = await sql`select check_in, check_out from reservations where id = ${params.id}`; if (!r) throw notFound("Reservation"); return B.freeRoomsFor(null, query.get("from") ?? (r.check_in < today() ? today() : r.check_in), r.check_out, params.id); } });
endpoint({ method: "POST", path: "/reservation-rooms/:id/assign", tag: "Reservations", summary: "Move to another room", auth: ["reservations.manage", "frontdesk.use"], body: z.object({ roomId: uuid }), handler: ({ body, params, actor }) => B.assignRoom(params.id, body.roomId, actor) });
endpoint({ method: "POST", path: "/reservations/:id/check-in", tag: "Front desk", summary: "Check a guest in", auth: "frontdesk.use", body: z.object({ idType: z.enum(["passport", "national_id", "kebele_id", "driving_licence", "other"]).optional(), idNumber: z.string().trim().max(60).optional(), nationality: z.string().trim().max(60).optional(), idVerified: z.boolean(), note: z.string().max(500).optional(), allowDirty: z.boolean().optional() }), handler: ({ body, params, actor }) => F.checkIn(params.id, body, actor) });
endpoint({ method: "POST", path: "/reservations/:id/check-out", tag: "Front desk", summary: "Check a guest out and issue the invoice", auth: "frontdesk.use", body: z.object({ note: z.string().max(500).optional(), allowBalance: z.boolean().optional() }), handler: ({ body, params, actor, user }) => { if (body.allowBalance && !can(user, "payments.manage")) throw new AppError(403, "forbidden", "Only finance or a manager can let a guest leave with a balance."); return F.checkOut(params.id, body, actor); } });
endpoint({ method: "POST", path: "/reservations/:id/payments", tag: "Front desk", summary: "Record cash, card terminal or a checked transfer", auth: "payments.collect", body: z.object({ method: z.enum(["cash", "card_terminal", "bank_transfer", "cbe_birr"]), amount: money, currency: z.enum(["ETB", "USD", "EUR", "GBP"]).default("ETB"), reference: text(60) }),
  handler: ({ body, params, actor, user }) => P.recordManualPayment({ ...body, reservationId: params.id, succeeded: ["cash", "card_terminal"].includes(body.method) || can(user, "payments.manage") }, actor) });
endpoint({ method: "POST", path: "/reservations/:id/charges", tag: "Front desk", summary: "Add a charge to the guest's bill", auth: "frontdesk.use", body: z.object({ kind: z.enum(["service", "laundry", "transport", "event", "adjustment", "other"]), description: z.string().trim().min(2, "Describe the charge").max(160), amount: z.union([z.string(), z.number()]).transform(String).refine((v) => /^-?\d{1,10}(\.\d{1,2})?$/.test(v), "Enter a valid amount") }),
  handler: ({ body, params, actor, user }) => { if (body.kind === "adjustment" && !can(user, "payments.manage")) throw new AppError(403, "forbidden", "Adjustments need finance or a manager."); return F.postCharge(params.id, body, actor); } });
endpoint({ method: "POST", path: "/charges/:id/void", tag: "Front desk", summary: "Void a charge", auth: "payments.manage", body: z.object({ reason: z.string().trim().min(3, "Give a reason").max(300) }), handler: ({ body, params, actor }) => F.voidCharge(params.id, body.reason, actor) });
endpoint({ method: "POST", path: "/reservations/:id/invoice", tag: "Front desk", summary: "Issue an invoice", auth: ["frontdesk.use", "payments.manage"], handler: ({ params, actor }) => F.issueInvoice(params.id, actor) });
endpoint({ method: "POST", path: "/requests/:id", tag: "Front desk", summary: "Answer a guest request", auth: "frontdesk.use", body: z.object({ status: z.enum(["approved", "declined", "done"]), response: text(500) }), handler: ({ body, params, actor }) => F.handleRequest(params.id, body.status, body.response, actor) });
endpoint({ method: "PATCH", path: "/guests/:id", tag: "Guests", summary: "Update a guest record", auth: "reservations.manage", body: z.object({ fullName: z.string().trim().min(2).max(120), email: optEmail, phone: optPhone, nationality: text(60), isVip: z.boolean(), preferences: text(1000), notes: z.string().max(2000).optional() }),
  handler: async ({ body, params, actor, user }) => { await sql`update guests set full_name = ${body.fullName}, email = ${body.email || null}, phone = ${body.phone || null}, nationality = ${body.nationality || null}, is_vip = ${body.isVip}, preferences = ${body.preferences}, notes = ${can(user, "guests.sensitive") && body.notes !== undefined ? body.notes : sql`notes`} where id = ${params.id}`; await audit(actor, "update", "guest", params.id); } });

export async function searchReservations(q: Record<string, string | undefined>) {
  const like = q.q ? `%${q.q.replace(/[%_\\]/g, "\\$&")}%` : null, page = Math.max(1, Number(q.page) || 1), size = 25;
  const ok = (d?: string) => (d && isDate(d) ? d : null);
  const from = ok(q.from), to = ok(q.to), status = q.status || null, pay = q.payment || null;
  const where = sql`(${like}::text is null or g.full_name ilike ${like} or r.ref ilike ${like} or g.phone ilike ${like} or g.email::text ilike ${like}) and (${status}::text is null or r.status = ${status}) and (${from}::date is null or r.check_out > ${from}) and (${to}::date is null or r.check_in <= ${to})
    and (${pay}::text is null or (${pay} = 'due' and b.balance > 0 and r.status in ('confirmed','checked_in','checked_out')) or b.payment_status = ${pay})`;
  const rows = await sql`select r.id, r.ref, r.status, r.source, r.check_in, r.check_out, r.nights, r.adults, r.children, r.created_at, r.group_name, g.full_name, g.is_vip, b.due, b.balance, b.payment_status, count(*) over()::int as n,
      (select string_agg(rm.number, ', ' order by rm.number) from reservation_rooms rr join rooms rm on rm.id = rr.room_id where rr.reservation_id = r.id and (rr.active or r.status in ('cancelled','no_show'))) as rooms
    from reservations r join guests g on g.id = r.guest_id join reservation_balances b on b.reservation_id = r.id where ${where} order by r.created_at desc limit ${size} offset ${(page - 1) * size}`;
  return { rows: rows.map(({ n: _n, ...x }) => x) as any[], total: (rows[0]?.n as number) ?? 0, page, size };
}

// ───────────── housekeeping and maintenance
endpoint({ method: "POST", path: "/rooms/:id/status", tag: "Housekeeping", summary: "Set a room's housekeeping status", auth: "housekeeping.manage", body: z.object({ status: z.enum(["clean", "dirty", "in_progress", "inspected", "maintenance", "out_of_service"]) }), handler: ({ body, params, actor }) => O.setRoomStatus(params.id, body.status, actor) });
endpoint({ method: "POST", path: "/housekeeping/tasks", tag: "Housekeeping", summary: "Create a cleaning task", auth: "housekeeping.manage", body: z.object({ roomId: uuid, kind: z.enum(["checkout_clean", "stayover", "deep_clean", "inspection", "turndown"]), priority: z.enum(["low", "normal", "high", "urgent"]).default("normal"), assignedTo: z.union([uuid, z.literal("")]).nullish(), notes: text(500) }),
  handler: async ({ body, actor }) => { const [t] = await sql`insert into housekeeping_tasks (room_id, kind, priority, assigned_to, notes, created_by) values (${body.roomId}, ${body.kind}, ${body.priority}, ${body.assignedTo || null}, ${body.notes}, ${actor.id}) returning id`; return t; } });
endpoint({ method: "PATCH", path: "/housekeeping/tasks/:id", tag: "Housekeeping", summary: "Start, finish, inspect or cancel a task", auth: "housekeeping.work", body: z.object({ status: z.enum(["in_progress", "done", "inspected", "cancelled"]), notes: z.string().max(500).optional() }),
  handler: ({ body, params, actor, user }) => { const mgr = can(user, "housekeeping.manage"); if (!mgr && ["inspected", "cancelled"].includes(body.status)) throw new AppError(403, "forbidden", "A manager inspects or cancels tasks."); return O.updateTask(params.id, body.status, body.notes, actor, mgr ? null : user.employeeId ?? "none"); } });
endpoint({ method: "POST", path: "/housekeeping/tasks/:id/assign", tag: "Housekeeping", summary: "Assign a task", auth: "housekeeping.manage", body: z.object({ employeeId: z.union([uuid, z.literal("")]), priority: z.enum(["low", "normal", "high", "urgent"]).optional() }), handler: async ({ body, params }) => { await sql`update housekeeping_tasks set assigned_to = ${body.employeeId || null}, priority = coalesce(${body.priority ?? null}, priority) where id = ${params.id}`; } });
endpoint({ method: "POST", path: "/maintenance", tag: "Housekeeping", summary: "Report a maintenance issue, and optionally close the room", auth: ["housekeeping.work", "maintenance.manage", "frontdesk.use"], body: z.object({ roomId: z.union([uuid, z.literal("")]).nullish(), area: text(120), title: z.string().trim().min(3, "Describe the problem").max(160), description: text(2000), priority: z.enum(["low", "normal", "high", "urgent"]).default("normal"), scheduledFor: z.union([date, z.literal("")]).nullish(), closeRoomDays: z.coerce.number().int().min(0).max(180).default(0) }),
  handler: ({ body, actor, user }) => O.reportMaintenance({ ...body, roomId: body.roomId || null, scheduledFor: body.scheduledFor || null, closeRoomDays: can(user, "maintenance.manage") ? body.closeRoomDays : 0 }, actor) });
endpoint({ method: "PATCH", path: "/maintenance/:id", tag: "Housekeeping", summary: "Move a maintenance request along", auth: "maintenance.manage", body: z.object({ status: z.enum(["in_progress", "resolved", "cancelled"]), cost: z.union([money, z.literal("")]).optional() }), handler: ({ body, params, actor }) => O.resolveMaintenance(params.id, body.status, body.cost || undefined, actor) });

// ───────────── restaurant
endpoint({ method: "POST", path: "/orders", tag: "Restaurant", summary: "Open an order, or add items to one", auth: "restaurant.order", body: z.object({ orderId: uuid.optional(), type: z.enum(["dine_in", "takeaway", "room_service"]).default("dine_in"), tableId: uuid.nullish(), reservationId: uuid.nullish(), note: text(300), lines: z.array(z.object({ menuItemId: uuid, qty: z.coerce.number().int().min(1).max(99), note: text(200) })).min(1, "Add at least one item").max(60) }), handler: ({ body, actor }) => O.saveOrder(body, actor) });
endpoint({ method: "PATCH", path: "/order-items/:id", tag: "Restaurant", summary: "Move an item through the kitchen", auth: "restaurant.order", body: z.object({ status: z.enum(["preparing", "ready", "served", "cancelled"]) }), handler: ({ body, params, actor }) => O.setItemStatus(params.id, body.status, actor) });
endpoint({ method: "POST", path: "/orders/:id/pay", tag: "Restaurant", summary: "Take payment for an order", auth: "restaurant.order", body: z.object({ method: z.enum(["cash", "card_terminal", "cbe_birr", "bank_transfer"]) }), handler: ({ body, params, actor }) => O.closeOrder(params.id, { how: "pay", method: body.method }, actor) });
endpoint({ method: "POST", path: "/orders/:id/charge", tag: "Restaurant", summary: "Charge an order to a guest's room", auth: "restaurant.charge", body: z.object({ reservationId: uuid }), handler: ({ body, params, actor }) => O.closeOrder(params.id, { how: "charge_room", reservationId: body.reservationId }, actor) });
endpoint({ method: "POST", path: "/menu-items/:id/recipe", tag: "Restaurant", summary: "Set the ingredients one portion uses", auth: "restaurant.manage", body: z.object({ lines: z.array(z.object({ itemId: uuid, qty: z.coerce.number().positive().max(10000) })).max(40) }), handler: ({ body, params }) => tx(async (t) => { await t`delete from recipe_items where menu_item_id = ${params.id}`; for (const l of body.lines) await t`insert into recipe_items values (${params.id}, ${l.itemId}, ${l.qty})`; }) });

// ───────────── inventory
endpoint({ method: "POST", path: "/inventory/move", tag: "Inventory", summary: "Record stock in, out, waste or a count correction", auth: "inventory.manage", body: z.object({ itemId: uuid, kind: z.enum(["receive", "use", "waste", "adjust", "return"]), qty: z.union([z.string(), z.number()]).transform(String).refine((v) => /^-?\d{1,9}(\.\d{1,3})?$/.test(v), "Enter a quantity"), note: text(200), expiresOn: z.union([date, z.literal("")]).nullish() }), handler: ({ body, actor }) => O.moveStock({ ...body, expiresOn: body.expiresOn || null }, actor) });
endpoint({ method: "POST", path: "/purchase-orders", tag: "Inventory", summary: "Create a purchase order", auth: "inventory.manage", body: z.object({ supplierId: uuid, expectedOn: z.union([date, z.literal("")]).nullish(), note: text(500), lines: z.array(z.object({ itemId: uuid, qty: money, unitCost: money, expiresOn: z.union([date, z.literal("")]).nullish() })).min(1, "Add at least one item") }), handler: ({ body, actor }) => O.createPurchaseOrder({ ...body, expectedOn: body.expectedOn || null, lines: body.lines.map((l) => ({ ...l, expiresOn: l.expiresOn || null })) }, actor) });
endpoint({ method: "POST", path: "/purchase-orders/:id/receive", tag: "Inventory", summary: "Receive a delivery into stock", auth: "inventory.manage", handler: ({ params, actor }) => O.receivePurchaseOrder(params.id, actor) });

// ───────────── finance and reports
endpoint({ method: "POST", path: "/expenses/:id/void", tag: "Finance", summary: "Void an expense", auth: "finance.manage", handler: async ({ params, actor }) => { const [e] = await sql`update expenses set voided_at = now() where id = ${params.id} and voided_at is null returning id`; if (!e) throw conflict("voided", "This expense is already void."); await audit(actor, "void", "expenses", params.id); } });
endpoint({ method: "POST", path: "/finance/cash-day", tag: "Finance", summary: "Count and close the cash drawer for a day", auth: "finance.manage", body: z.object({ date, counted: money, note: text(500) }), handler: ({ body, actor }) => O.closeCashDay(body.date, body.counted, body.note, actor) });
endpoint({ method: "GET", path: "/reports/daily", tag: "Reports", summary: "Daily operations report (date)", auth: "reports.view", handler: ({ query }) => { const d = query.get("date") ?? today(); if (!isDate(d)) throw invalid("Choose a valid date."); return dailyReport(d); } });
endpoint({ method: "GET", path: "/reports/performance", tag: "Reports", summary: "Occupancy, ADR and RevPAR for a period (from, to)", auth: "reports.view", handler: ({ query }) => { const from = query.get("from") ?? addDays(today(), -29), to = query.get("to") ?? today(); if (!isDate(from) || !isDate(to) || to < from) throw invalid("Choose a valid period."); return kpis(from, to); } });
const cell = (v: unknown) => { let s = v === null || v === undefined ? "" : v instanceof Date ? v.toISOString() : String(v); if (/^[=+\-@\t\r]/.test(s) && !/^-?\d+(\.\d+)?$/.test(s)) s = "'" + s; return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
const csv = (name: string, rows: readonly Record<string, unknown>[]) => new Response("\ufeff" + [Object.keys(rows[0] ?? { empty: "" }).join(","), ...rows.map((r) => Object.values(r).map(cell).join(","))].join("\n"), { headers: { "content-type": "text/csv; charset=utf-8", "content-disposition": `attachment; filename="${name}-${today()}.csv"` } });
endpoint({ method: "GET", path: "/exports/reservations", tag: "Reports", summary: "Reservations as CSV (from, to)", auth: "reports.view", handler: async ({ query }) => csv("reservations", await sql`select r.ref, r.status, g.full_name as guest, r.source, r.check_in, r.check_out, r.nights, r.adults, r.children, r.subtotal, r.discount, r.service_charge, r.tax, r.total, b.extras, b.paid, b.balance, b.payment_status, r.created_at from reservations r join guests g on g.id = r.guest_id join reservation_balances b on b.reservation_id = r.id where r.check_in between ${query.get("from") ?? "2000-01-01"} and ${query.get("to") ?? "2100-01-01"} order by r.check_in`) });
endpoint({ method: "GET", path: "/exports/ledger", tag: "Reports", summary: "Every money movement as CSV (from, to)", auth: "finance.view", handler: async ({ query }) => csv("ledger", await ledger(query.get("from") ?? "2000-01-01", query.get("to") ?? "2100-01-01")) });
export const ledger = (from: string, to: string, limit = 5000) => sql`select * from (
  select p.paid_at::date as day, case when p.order_id is null then 'Room payment' else 'Restaurant payment' end as type, coalesce(r.ref, '#' || o.number) as reference, p.method as account, p.amount_etb as money_in, null::numeric as money_out, coalesce(p.provider_ref, p.payer_reference, p.tx_ref) as note from payments p left join reservations r on r.id = p.reservation_id left join restaurant_orders o on o.id = p.order_id where p.status = 'succeeded'
  union all select f.completed_at::date, 'Refund', coalesce(r.ref, ''), p.method, null, f.amount_etb, f.reason from refunds f join payments p on p.id = f.payment_id left join reservations r on r.id = p.reservation_id where f.status = 'completed'
  union all select e.spent_on, 'Expense: ' || e.category, e.reference, e.paid_from, null, e.amount, e.description from expenses e where voided_at is null
  union all select i.received_on, 'Other income', '', i.paid_to, i.amount, null, i.description from other_income i) x where day between ${from} and ${to} order by day desc limit ${limit}`;
endpoint({ method: "GET", path: "/exports/inventory", tag: "Reports", summary: "Stock list as CSV", auth: "inventory.view", handler: async () => csv("inventory", await sql`select sku, name, category, on_hand, unit, reorder_level, unit_cost, round(on_hand * unit_cost, 2) as value, location from inventory_items order by category, name`) });
endpoint({ method: "POST", path: "/insights/summary", tag: "Reports", summary: "Written summary from verified figures", auth: "finance.view", rate: [10, 600], handler: writtenSummary });

// ───────────── staff
endpoint({ method: "POST", path: "/attendance", tag: "Staff", summary: "Clock in or out", auth: "staff", body: z.object({ employeeId: uuid.optional() }), handler: async ({ body, user, actor }) => {
  const id = body.employeeId ?? user.employeeId;
  if (!id) throw invalid("Your login is not linked to an employee record.");
  if (id !== user.employeeId && !can(user, "staff.manage")) throw new AppError(403, "forbidden", "You can only clock yourself in.");
  const [open] = await sql`update attendance set clock_out = now() where employee_id = ${id} and clock_out is null returning id`;
  if (!open) await sql`insert into attendance (employee_id) values (${id})`;
  await audit(actor, open ? "clock_out" : "clock_in", "employee", id);
  return { state: open ? "out" : "in" };
} });
endpoint({ method: "POST", path: "/users", tag: "Staff", summary: "Create a staff login with a one-time password", auth: "users.manage", body: z.object({ email: z.email("Enter a valid email"), fullName: z.string().trim().min(2, "Enter a name").max(120), role: z.string().max(40), employeeId: z.union([uuid, z.literal("")]).nullish() }),
  handler: async ({ body, actor }) => { const pw = token(9); const [u] = await sql`insert into users (email, full_name, password_hash, kind, role_key, must_change_password) values (${body.email}, ${body.fullName}, ${await hashPassword(pw)}, 'staff', ${body.role}, true) returning id`; if (body.employeeId) await sql`update employees set user_id = ${u.id} where id = ${body.employeeId}`; await audit(actor, "create", "user", u.id, { email: body.email, role: body.role }); return { id: u.id, temporaryPassword: pw }; } });
endpoint({ method: "PATCH", path: "/users/:id", tag: "Staff", summary: "Change a login's role, disable it or reset its password", auth: "users.manage", body: z.object({ role: z.string().max(40).optional(), isActive: z.boolean().optional(), resetPassword: z.boolean().optional() }),
  handler: async ({ body, params, actor, user }) => {
    if (params.id === user.id && (body.role || body.isActive === false)) throw conflict("self", "You cannot change your own role or disable yourself.");
    const pw = body.resetPassword ? token(9) : null;
    const [u] = await sql`update users set role_key = coalesce(${body.role ?? null}, role_key), is_active = coalesce(${body.isActive ?? null}, is_active), password_hash = coalesce(${pw ? await hashPassword(pw) : null}, password_hash), must_change_password = must_change_password or ${!!pw} where id = ${params.id} and kind = 'staff' returning id`;
    if (!u) throw notFound("Login");
    await sql`delete from sessions where user_id = ${params.id}`;
    await audit(actor, "update", "user", params.id, { role: body.role, isActive: body.isActive, reset: !!pw });
    return { ok: true, temporaryPassword: pw ?? undefined };
  } });
endpoint({ method: "PATCH", path: "/roles/:key", tag: "Staff", summary: "Set what a role may do", auth: "users.manage", body: z.object({ permissions: z.array(z.enum(Object.keys(PERMISSIONS) as [string, ...string[]])) }), handler: async ({ body, params, actor }) => { if (params.key === "super_admin") throw conflict("protected", "The Super Administrator always keeps every permission."); await tx(async (t) => { await t`delete from role_permissions where role_key = ${params.key}`; for (const p of new Set(body.permissions)) await t`insert into role_permissions values (${params.key}, ${p})`; await audit(actor, "update", "role", params.key, body, t); }); } });

// ───────────── marketing, content, settings
endpoint({ method: "POST", path: "/media", tag: "Marketing", summary: "Upload a photo, video or PDF (multipart: file, title, origin)", auth: ["marketing.manage", "content.manage", "rooms.manage"],
  handler: async ({ req, user, actor }) => {
    const form = await req.formData().catch(() => { throw invalid("Choose a file."); });
    const file = form.get("file"); if (!(file instanceof File)) throw invalid("Choose a file.");
    const g = (k: string) => String(form.get(k) ?? "").trim() || null, origin = g("origin") ?? "hotel";
    if (!["hotel", "regional", "illustration"].includes(origin)) throw invalid("Choose where this comes from.");
    if (origin === "regional" && !(g("author") && g("source_url") && g("license"))) throw invalid("Work by others needs its author, source and licence.", { author: "Required", source_url: "Required", license: "Required" });
    const s = await store(Buffer.from(await file.arrayBuffer()));
    const [m] = await sql`insert into media_assets (path, kind, title, bytes, mime, origin, author, source_url, license, uploaded_by) values (${s.path}, ${s.kind}, ${g("title") ?? file.name}, ${s.bytes}, ${s.mime}, ${origin}, ${g("author")}, ${g("source_url")}, ${g("license")}, ${user.id}) returning id, path`;
    await audit(actor, "upload", "media", m.id, { origin });
    return freshen(m);
  } });
endpoint({ method: "DELETE", path: "/media/:id", tag: "Marketing", summary: "Remove a file from the library", auth: ["marketing.manage", "content.manage"], handler: async ({ params, actor }) => { const [m] = await sql`delete from media_assets where id = ${params.id} returning id, title`; if (!m) throw notFound("File"); await audit(actor, "delete", "media", params.id, { title: m.title }); } });
const post = z.object({ title: z.string().trim().min(2, "Give it a title").max(160), caption: text(2200), platforms: z.array(z.enum(["instagram", "facebook", "tiktok", "youtube"])).min(1, "Choose at least one platform"), campaignId: z.union([uuid, z.literal("")]).nullish(), mediaId: z.union([uuid, z.literal("")]).nullish(), scheduledAt: z.string().nullish(), status: z.enum(["draft", "scheduled", "published"]).default("draft") });
const postCols = (b: z.output<typeof post>) => { if (b.status === "scheduled" && (!b.scheduledAt || Number.isNaN(Date.parse(b.scheduledAt)))) throw invalid("Choose when to post.", { scheduledAt: "Required" }); return { title: b.title, caption: b.caption, platforms: b.platforms, campaign_id: b.campaignId || null, media_id: b.mediaId || null, scheduled_at: b.scheduledAt || null, status: b.status }; };
endpoint({ method: "POST", path: "/marketing/posts", tag: "Marketing", summary: "Draft or schedule a post", auth: "marketing.manage", body: post, handler: async ({ body, user }) => (await sql`insert into marketing_posts ${sql({ ...postCols(body), created_by: user.id })} returning id`)[0] });
endpoint({ method: "PATCH", path: "/marketing/posts/:id", tag: "Marketing", summary: "Edit a post, or mark it as posted by hand", auth: "marketing.manage", body: post, handler: async ({ body, params }) => { await sql`update marketing_posts set ${sql(postCols(body))} where id = ${params.id}`; } });
endpoint({ method: "DELETE", path: "/marketing/posts/:id", tag: "Marketing", summary: "Delete a post", auth: "marketing.manage", handler: async ({ params }) => { await sql`delete from marketing_posts where id = ${params.id}`; } });
endpoint({ method: "POST", path: "/marketing/publish-due", tag: "Marketing", summary: "Publish anything whose time has come", auth: "marketing.manage", handler: async () => ({ handled: await publishDue() }) });
endpoint({ method: "PATCH", path: "/settings/:key", tag: "Settings", summary: "Change a group of hotel settings", auth: "settings.manage", body: z.record(z.string(), z.unknown()),
  handler: async ({ body, params, user, actor }) => {
    const key = params.key as SettingKey, base = defaults[key] as Record<string, unknown> | undefined;
    if (!base) throw notFound("Setting");
    const clean: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(body)) { if (!(k in base)) continue; const want = base[k];
      if (typeof want === "number") { const n = Number(v); if (!Number.isFinite(n) || n < 0 || (/Percent$/.test(k) && n > 100)) { if (!["lat", "lng"].includes(k)) throw invalid("Enter a valid number.", { [k]: "Enter a valid number." }); } clean[k] = n; }
      else if (Array.isArray(want) ? Array.isArray(v) : typeof v === typeof want) clean[k] = v; else throw invalid("One of the values has the wrong type.", { [k]: "Wrong type." }); }
    const before = (await loadSettings())[key];
    await saveSetting(key, clean, user.id); await audit(actor, "update", "settings", key, { before, after: clean }); freshen(null);
  } });
endpoint({ method: "PATCH", path: "/templates", tag: "Settings", summary: "Edit a guest message", auth: "settings.manage", body: z.object({ key: z.string().max(60), channel: z.enum(["email", "sms", "whatsapp"]), locale: z.enum(["en", "am", "om"]), subject: text(200), body: z.string().trim().min(5).max(5000), isReviewed: z.boolean().default(false) }), handler: async ({ body, actor }) => { await sql`insert into notification_templates (key, channel, locale, subject, body, is_reviewed) values (${body.key}, ${body.channel}, ${body.locale}, ${body.subject}, ${body.body}, ${body.isReviewed}) on conflict (key, channel, locale) do update set subject = excluded.subject, body = excluded.body, is_reviewed = excluded.is_reviewed`; await audit(actor, "update", "template", `${body.key}/${body.channel}/${body.locale}`); } });
endpoint({ method: "POST", path: "/jobs/:name", tag: "Settings", summary: "Run a scheduled job now", auth: "settings.manage", handler: async ({ params }) => { if (params.name !== "all" && !(params.name in JOBS)) throw notFound("Job"); return runJobs(params.name === "all" ? undefined : params.name); } });

// ───────────── notifications
const mine = (u: SessionUser) => sql`(n.user_id = ${u.id} or n.permission_key = any(${u.permissions}))`;
export const inbox = (u: SessionUser, limit = 20) => sql`select n.id, n.kind, n.title, n.body, n.link, n.created_at, r.user_id is not null as read from notifications n left join notification_reads r on r.notification_id = n.id and r.user_id = ${u.id} where ${mine(u)} and n.created_at > now() - interval '30 days' order by n.created_at desc limit ${limit}`;
export const unread = async (u: SessionUser) => (await sql`select count(*)::int as n from notifications n where ${mine(u)} and n.created_at > now() - interval '30 days' and not exists (select 1 from notification_reads r where r.notification_id = n.id and r.user_id = ${u.id})`)[0].n as number;
endpoint({ method: "GET", path: "/notifications", tag: "Notifications", summary: "Your notifications", auth: "staff", handler: async ({ user }) => ({ unread: await unread(user), items: await inbox(user) }) });
endpoint({ method: "POST", path: "/notifications/read", tag: "Notifications", summary: "Mark all as read", auth: "staff", handler: async ({ user }) => { await sql`insert into notification_reads select n.id, ${user.id} from notifications n where ${mine(user)} on conflict do nothing`; } });
endpoint({ method: "GET", path: "/search", tag: "Reservations", summary: "Quick search across bookings, guests and rooms (q)", auth: "reservations.view", handler: async ({ query }) => { const q = `%${(query.get("q") ?? "").trim().replace(/[%_\\]/g, "\\$&")}%`; if (q.length < 4) return { items: [] }; return { items: await sql`(select 'booking' as kind, r.ref || ', ' || g.full_name as label, '/admin/reservations/' || r.id as href from reservations r join guests g on g.id = r.guest_id where r.ref ilike ${q} or g.full_name ilike ${q} or g.phone ilike ${q} order by r.created_at desc limit 8) union all (select 'guest', full_name, '/admin/guests/' || id from guests where full_name ilike ${q} limit 5)` }; } });

// ───────────── managed lists (rooms, menu, employees, coupons and so on)
const names = RESOURCES.map((r) => r.key).join(", ");
endpoint({ method: "GET", path: "/manage/:resource", tag: "Managed lists", summary: `List records. Resources: ${names}`, auth: "staff", handler: async ({ params, user }) => ({ rows: await C.list(C.pick(params.resource, user, "view"), user) }) });
endpoint({ method: "POST", path: "/manage/:resource", tag: "Managed lists", summary: "Add a record", auth: "staff", body: z.record(z.string(), z.unknown()), handler: async ({ body, params, user, actor }) => freshen(await C.save(C.pick(params.resource, user, "edit"), null, body, actor)) });
endpoint({ method: "PATCH", path: "/manage/:resource/:rowId", tag: "Managed lists", summary: "Edit a record", auth: "staff", body: z.record(z.string(), z.unknown()), handler: async ({ body, params, user, actor }) => freshen(await C.save(C.pick(params.resource, user, "edit"), rowId(params.rowId), body, actor)) });
endpoint({ method: "DELETE", path: "/manage/:resource/:rowId", tag: "Managed lists", summary: "Delete a record that nothing else depends on", auth: "staff", handler: async ({ params, user, actor }) => freshen(await C.remove(C.pick(params.resource, user, "edit"), rowId(params.rowId), actor)) });
const rowId = (s: string) => { if (!/^(\d{1,9}|[0-9a-f-]{36})$/.test(s)) throw notFound(); return s; };

export { endpoints, round2, rateLimit };
export type { Json };
