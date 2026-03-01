import Link from "next/link";

import { AppShellHeader } from "@/components/app-shell-header";
import { isAdminUser, requireUser } from "@/lib/auth";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";

type TableCount = {
  count: number | null;
};

export default async function AdminPage() {
  const user = await requireUser();

  if (!isAdminUser(user)) {
    return (
      <main className="mx-auto min-h-screen w-full max-w-4xl px-6 py-10">
        <AppShellHeader email={user.email} isAdmin={false} />
        <section className="rounded-2xl border border-rose-200 bg-rose-50 p-6 text-rose-800">
          <h1 className="text-xl font-semibold">Admin Access Required</h1>
          <p className="mt-2 text-sm">
            This page is restricted to admin users. Add your email to `ADMIN_EMAILS` or set
            `app_metadata.role = &quot;admin&quot;` in Supabase.
          </p>
          <Link href="/dashboard" className="mt-4 inline-flex text-sm font-medium underline underline-offset-4">
            Return to dashboard
          </Link>
        </section>
      </main>
    );
  }

  const admin = createAdminSupabaseClient();

  if (!admin) {
    return (
      <main className="mx-auto min-h-screen w-full max-w-4xl px-6 py-10">
        <AppShellHeader email={user.email} isAdmin />
        <section className="rounded-2xl border border-amber-200 bg-amber-50 p-6 text-amber-900">
          <h1 className="text-xl font-semibold">Service Role Key Missing</h1>
          <p className="mt-2 text-sm">
            Set `SUPABASE_SERVICE_ROLE_KEY` to enable the admin dashboard data overview.
          </p>
        </section>
      </main>
    );
  }

  const [plansCountResult, spendCountResult, reportsCountResult, recentPlansResult, recentReportsResult, usersResult] =
    await Promise.all([
      admin.from("plans").select("id", { count: "exact", head: true }),
      admin.from("spend_entries").select("id", { count: "exact", head: true }),
      admin.from("reports").select("id", { count: "exact", head: true }),
      admin.from("plans").select("id, original_name, user_id, created_at").order("created_at", { ascending: false }).limit(6),
      admin.from("reports").select("id, plan_id, user_id, created_at").order("created_at", { ascending: false }).limit(6),
      admin.auth.admin.listUsers({ page: 1, perPage: 20 }),
    ]);

  const plansCount = (plansCountResult as TableCount).count ?? 0;
  const spendCount = (spendCountResult as TableCount).count ?? 0;
  const reportsCount = (reportsCountResult as TableCount).count ?? 0;

  const usersResponse = usersResult as {
    data?: { users?: Array<{ id: string; email?: string | null; created_at?: string | null }>; total?: number };
  };
  const users = usersResponse.data?.users ?? [];
  const userCount = usersResponse.data?.total ?? users.length;

  const recentPlans = Array.isArray(recentPlansResult.data)
    ? recentPlansResult.data.map((row) => ({
        id: String(row.id ?? ""),
        original_name: String(row.original_name ?? "Untitled"),
        user_id: String(row.user_id ?? ""),
        created_at: String(row.created_at ?? ""),
      }))
    : [];

  const recentReports = Array.isArray(recentReportsResult.data)
    ? recentReportsResult.data.map((row) => ({
        id: String(row.id ?? ""),
        plan_id: String(row.plan_id ?? ""),
        user_id: String(row.user_id ?? ""),
        created_at: String(row.created_at ?? ""),
      }))
    : [];

  return (
    <main className="mx-auto min-h-screen w-full max-w-6xl px-6 py-8">
      <AppShellHeader email={user.email} isAdmin />

      <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <article className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <p className="text-xs uppercase tracking-[0.2em] text-slate-500">Users</p>
          <p className="mt-2 text-3xl font-semibold text-slate-900">{userCount}</p>
        </article>
        <article className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <p className="text-xs uppercase tracking-[0.2em] text-slate-500">Plans</p>
          <p className="mt-2 text-3xl font-semibold text-slate-900">{plansCount}</p>
        </article>
        <article className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <p className="text-xs uppercase tracking-[0.2em] text-slate-500">Spend Entries</p>
          <p className="mt-2 text-3xl font-semibold text-slate-900">{spendCount}</p>
        </article>
        <article className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <p className="text-xs uppercase tracking-[0.2em] text-slate-500">Reports</p>
          <p className="mt-2 text-3xl font-semibold text-slate-900">{reportsCount}</p>
        </article>
      </section>

      <section className="mt-6 grid gap-5 lg:grid-cols-2">
        <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <h2 className="text-lg font-semibold text-slate-900">Recent Users</h2>
          <ul className="mt-3 grid gap-2 text-sm text-slate-700">
            {users.map((item) => (
              <li key={item.id} className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2">
                <p className="font-medium">{item.email ?? "No email"}</p>
                <p className="text-xs text-slate-500">{item.created_at ? new Date(item.created_at).toLocaleString("en-AU") : "Unknown"}</p>
              </li>
            ))}
            {users.length === 0 ? <li className="text-slate-500">No users available.</li> : null}
          </ul>
        </article>

        <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <h2 className="text-lg font-semibold text-slate-900">Recent Plans</h2>
          <ul className="mt-3 grid gap-2 text-sm text-slate-700">
            {recentPlans.map((item) => (
              <li key={item.id} className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2">
                <p className="font-medium">{item.original_name}</p>
                <p className="text-xs text-slate-500">User: {item.user_id}</p>
                <p className="text-xs text-slate-500">{new Date(item.created_at).toLocaleString("en-AU")}</p>
              </li>
            ))}
            {recentPlans.length === 0 ? <li className="text-slate-500">No plans available.</li> : null}
          </ul>
        </article>
      </section>

      <section className="mt-5 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <h2 className="text-lg font-semibold text-slate-900">Recent Reports</h2>
        <ul className="mt-3 grid gap-2 text-sm text-slate-700">
          {recentReports.map((item) => (
            <li key={item.id} className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2">
              <p className="font-medium">Report {item.id}</p>
              <p className="text-xs text-slate-500">Plan: {item.plan_id}</p>
              <p className="text-xs text-slate-500">User: {item.user_id}</p>
              <p className="text-xs text-slate-500">{new Date(item.created_at).toLocaleString("en-AU")}</p>
            </li>
          ))}
          {recentReports.length === 0 ? <li className="text-slate-500">No reports available.</li> : null}
        </ul>
      </section>
    </main>
  );
}
