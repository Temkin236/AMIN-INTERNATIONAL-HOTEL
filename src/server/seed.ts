import { sql, type Json } from "./db";
import { PERMISSIONS, ROLES } from "@/lib/permissions";
import { templates } from "./templates";
import { destinations } from "@/content/destinations";
import { regionalMedia } from "@/content/media";

const amenities: [string, string, string, string, string][] = [
  ["wifi", "Wi-Fi", "ዋይፋይ", "Wi-Fi", "wifi"], ["hot_water", "Hot shower", "ሙቅ ሻወር", "Shaawarii ho'aa", "shower-head"], ["tv", "Television", "ቴሌቪዥን", "Televiziyoonii", "tv"], ["desk", "Writing desk", "መጻፊያ ጠረጴዛ", "Minjaala barreeffamaa", "lamp-desk"],
  ["balcony", "Balcony", "በረንዳ", "Barandaa", "sun"], ["mosquito_net", "Mosquito net", "አጎበር", "Agoobara", "bug-off"], ["coffee", "Coffee in the room", "ቡና በክፍል ውስጥ", "Buna kutaa keessa", "coffee"], ["safe", "Safe", "ካዝና", "Kaazinaa", "lock"], ["fridge", "Fridge", "ማቀዝቀዣ", "Firiijii", "refrigerator"], ["towels", "Fresh towels daily", "ንጹህ ፎጣ በየቀኑ", "Fooxaa haaraa guyyaa guyyaan", "bath"],
];
const posts: [string, string, string, string][] = [
  ["room_promo", "Room promotion", "Rooms", "A quiet night in [ROOM NAME], with the green hills of Jinka outside.\n\nFrom ETB [PRICE] per night. Book at [LINK].\n\n#Jinka #SouthernEthiopia"], ["restaurant_promo", "Restaurant promotion", "Restaurant", "Today at our table: [DISH].\n\nServed from [TIME]. Come hungry.\n\n#EthiopianFood #Jinka"], ["breakfast", "Breakfast offer", "Restaurant", "Start the road south with a proper breakfast: [WHAT IS SERVED].\n\n[TIME], ETB [PRICE].\n\n#Jinka"],
  ["holiday", "Holiday promotion", "Offers", "[HOLIDAY] in Jinka.\n\nStay between [START] and [END] and use code [CODE] for [VALUE] off.\n\n[LINK]"], ["weekend", "Weekend package", "Offers", "Two nights, slow mornings, and the Saturday market a short way off.\n\n[PACKAGE DETAILS], ETB [PRICE]. Book at [LINK]."], ["corporate", "Corporate booking", "Business", "Working in South Omo? We arrange company rates, invoices and group rooms.\n\nWrite to [EMAIL]."],
  ["wedding", "Wedding or event", "Events", "Your day, looked after from the first coffee to the last dance.\n\nTell us your date and guest count at [LINK]."], ["omo", "Discover the Omo Valley", "Region", "[PLACE], a short journey from Jinka.\n\n[ONE TRUE DETAIL]\n\nAsk before you photograph, hire local guides, and stay a little longer.\n\n#OmoValley #TravelWithCare"], ["review_thanks", "Thank a guest", "Community", "\"[QUOTE, SHARED WITH THE GUEST'S PERMISSION]\"\n\nThank you, [NAME]. The coffee will be ready next time."],
];
/** Reference data only. Safe to run again: it never overwrites anything the hotel has edited. */
export async function seed() {
  for (const [key, description] of Object.entries(PERMISSIONS)) await sql`insert into permissions values (${key}, ${description}) on conflict (key) do update set description = excluded.description`;
  for (const [i, r] of ROLES.entries()) {
    const [fresh] = await sql`insert into roles (key, name, description, rank) values (${r.key}, ${r.name}, ${r.description}, ${i}) on conflict (key) do nothing returning key`;
    if (fresh || r.key === "super_admin") for (const p of r.permissions) await sql`insert into role_permissions values (${r.key}, ${p}) on conflict do nothing`;
  }
  for (const [k, n] of [["front_office", "Front office"], ["housekeeping", "Housekeeping"], ["restaurant", "Restaurant and kitchen"], ["finance", "Finance"], ["maintenance", "Maintenance"], ["security", "Security"], ["management", "Management"]]) await sql`insert into departments (key, name) values (${k}, ${n}) on conflict do nothing`;
  for (const t of templates) await sql`insert into notification_templates (key, channel, locale, subject, body, is_reviewed) values (${t.key}, ${t.channel}, ${t.locale}, ${t.subject}, ${t.body}, true) on conflict do nothing`;
  for (const [key, en, am, om, icon] of amenities) await sql`insert into room_amenities (key, name, icon) values (${key}, ${sql.json({ en, am, om })}, ${icon}) on conflict do nothing`;
  for (const [key, name, category, caption] of posts) await sql`insert into post_templates (key, name, category, caption) values (${key}, ${name}, ${category}, ${caption}) on conflict do nothing`;
  const media: Record<string, string> = {};
  for (const m of regionalMedia) {
    const [old] = await sql`select id from media_assets where path = ${m.path}`;
    media[m.key] = old?.id ?? (await sql`insert into media_assets (path, title, alt, width, height, mime, origin, author, source_url, license, license_url, tags) values (${m.path}, ${m.title}, ${sql.json(m.alt as Json)}, ${m.width}, ${m.height}, 'image/jpeg', 'regional', ${m.author}, ${m.sourceUrl}, ${m.license}, ${m.licenseUrl}, ${m.tags}) returning id`)[0].id;
  }
  const j = (v: object) => sql.json(v as Json);
  for (const [i, d] of destinations.entries()) await sql`insert into destinations (slug, title, summary, body, travel, activities, responsible, lat, lng, media_id, sources, sort) values (${d.slug}, ${j(d.title)}, ${j(d.summary)}, ${j(d.body)}, ${j(d.travel)}, ${j(d.activities)}, ${j(d.responsible)}, ${d.lat}, ${d.lng}, ${(d.photo && media[d.photo]) || null}, ${d.sources}, ${i}) on conflict (slug) do nothing`;
}
