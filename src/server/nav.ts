import type { Permission } from "@/lib/permissions";
import type { Nav } from "@/components/admin/shell";
import { RESOURCES } from "@/lib/resources";
type I = [href: string, label: string, icon: string, any: Permission[], match?: string[]];
const groupLinks = (...g: string[]) => RESOURCES.filter((r) => g.includes(r.group)).map((r) => "/admin/manage/" + r.key);
const menu: [string, I[]][] = [
  ["Today", [["/admin", "Overview", "LayoutDashboard", ["dashboard.view"]], ["/admin/frontdesk", "Front desk", "DoorOpen", ["frontdesk.use"]], ["/admin/reservations", "Reservations", "BookOpen", ["reservations.view"]], ["/admin/calendar", "Room calendar", "CalendarDays", ["reservations.view"]], ["/admin/guests", "Guests", "Users", ["guests.view"]], ["/admin/manage/inquiries", "Messages, events", "MessageSquare", ["inquiries.manage"], groupLinks("Guests")]]],
  ["House", [["/admin/housekeeping", "Housekeeping", "BrushCleaning", ["housekeeping.view"], ["/admin/manage/lost-and-found"]], ["/admin/maintenance", "Maintenance", "Wrench", ["maintenance.manage", "housekeeping.work", "frontdesk.use"]], ["/admin/manage/room-types", "Rooms and rates", "BedDouble", ["rooms.manage"], groupLinks("Rooms")]]],
  ["Restaurant", [["/admin/restaurant", "Till", "Utensils", ["restaurant.order"]], ["/admin/kitchen", "Kitchen", "ChefHat", ["restaurant.order"]], ["/admin/manage/menu-items", "Menu and tables", "BookOpen", ["restaurant.manage"], [...groupLinks("Restaurant"), "/admin/recipes"]], ["/admin/inventory", "Stock", "Boxes", ["inventory.view"], groupLinks("Inventory")]]],
  ["Money", [["/admin/payments", "Payments", "CreditCard", ["payments.collect", "payments.manage"]], ["/admin/finance", "Finance", "Wallet", ["finance.view"], groupLinks("Finance")], ["/admin/reports", "Reports", "BarChart3", ["reports.view"]], ["/admin/insights", "Insights", "Lightbulb", ["finance.view"]]]],
  ["Growth", [["/admin/marketing", "Marketing", "Megaphone", ["marketing.manage"], groupLinks("Marketing")], ["/admin/media", "Photo library", "Img", ["marketing.manage", "content.manage"]], ["/admin/manage/destinations", "Website content", "MapPin", ["content.manage"], groupLinks("Content")]]],
  ["Hotel", [["/admin/staff", "Staff", "UserRound", ["staff.view"], groupLinks("Staff")], ["/admin/users", "Logins and roles", "KeyRound", ["users.manage"]], ["/admin/settings", "Settings", "Settings", ["settings.manage"]], ["/admin/audit", "Activity log", "ScrollText", ["audit.view"]]]],
];
export function navFor(can: (p: Permission) => boolean, counts: Record<string, number> = {}): Nav {
  return menu.map(([title, items]) => ({ title, items: items.filter((i) => i[3].some(can)).map(([href, label, icon, , match]) => ({ href, label, icon, match: match?.filter((m) => m !== href), count: counts[href] })) })).filter((g) => g.items.length);
}
