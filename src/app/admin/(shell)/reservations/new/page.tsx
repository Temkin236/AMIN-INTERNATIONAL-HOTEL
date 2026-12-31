import { gate } from "@/server/gate";
import { sql } from "@/server/db";
import { addDays, isDate, today } from "@/lib/dates";
import { Page, Panel } from "@/components/admin/ui";
import { NewReservation } from "./form";
export const metadata = { title: "New reservation" };
export default async function New({ searchParams }: { searchParams: Promise<{ from?: string }> }) {
  await gate("reservations.manage"); const { from } = await searchParams, a = from && isDate(from) && from >= today() ? from : today();
  const corp = await sql`select id, name || ' (' || discount_percent::float || '%)' as label from corporate_accounts where is_active order by name`;
  return <Page title="New reservation" intro="Walk-in, phone, corporate or group. Rooms are held the moment you save."><Panel><NewReservation from={a} to={addDays(a, 1)} corporate={corp.map((x) => ({ id: x.id, label: x.label }))} /></Panel></Page>;
}
