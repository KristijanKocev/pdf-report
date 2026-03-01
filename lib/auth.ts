import type { User } from "@supabase/supabase-js";
import { redirect } from "next/navigation";

import { getAdminEmails } from "@/lib/env";
import { createServerSupabaseClient } from "@/lib/supabase/server";

export async function getCurrentUser() {
  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  return user;
}

export async function requireUser() {
  const user = await getCurrentUser();

  if (!user) {
    redirect("/auth/login");
  }

  return user;
}

export function isAdminUser(user: User | null) {
  if (!user) {
    return false;
  }

  const email = user.email?.toLowerCase();
  const byEmail = email ? getAdminEmails().includes(email) : false;
  const role = String(user.app_metadata?.role ?? user.user_metadata?.role ?? "").toLowerCase();

  return byEmail || role === "admin";
}
