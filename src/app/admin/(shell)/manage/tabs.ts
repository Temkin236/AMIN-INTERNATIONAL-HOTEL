import type { Permission } from "@/lib/permissions";
import { RESOURCES } from "@/lib/resources";
/** The lists that sit next to each other, with the hand-built pages of the same area. */
export function siblings(group: string, can: (p: Permission) => boolean): [string, string][] {
  const own = RESOURCES.filter((r) => r.group === group && (r.view.some(can) || can(r.edit))).map((r) => [`/admin/manage/${r.key}`, r.title] as [string, string]);
  const extra: Record<string, [string, string, Permission][]> = { Restaurant: [["/admin/recipes", "Recipes and sales", "restaurant.manage"]], Inventory: [["/admin/inventory", "Stock", "inventory.view"], ["/admin/inventory?tab=orders", "Purchase orders", "inventory.view"], ["/admin/inventory?tab=moves", "Movements", "inventory.view"]], Finance: [["/admin/finance", "Summary", "finance.view"], ["/admin/finance?tab=cash", "Cash day", "finance.view"], ["/admin/finance?tab=ledger", "Ledger", "finance.view"]], Marketing: [["/admin/marketing", "Content calendar", "marketing.manage"]], Staff: [["/admin/staff", "Today", "staff.view"]] };
  const more = (extra[group] ?? []).filter((x) => can(x[2])).map(([a, b]) => [a, b] as [string, string]);
  return group === "Restaurant" ? [...own, ...more] : [...more, ...own];
}
