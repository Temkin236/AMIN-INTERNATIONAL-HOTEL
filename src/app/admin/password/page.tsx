import { redirect } from "next/navigation";
import { currentUser } from "@/server/auth";
import { NewPassword } from "../gates";
export const metadata = { title: "Change password" };
export default async function Page() { const u = await currentUser(); if (u?.kind !== "staff") redirect("/admin/login"); return <main className="grid min-h-svh place-items-center p-6"><div className="w-full max-w-sm"><h1 className="text-3xl text-forest-900">{u.mustChangePassword ? "Choose your own password" : "Change password"}</h1><p className="mb-7 mt-2 leading-6 text-ink-soft">{u.mustChangePassword ? "Your current one was only for the first sign-in." : "You will stay signed in here and be signed out everywhere else."}</p><NewPassword /></div></main>; }
