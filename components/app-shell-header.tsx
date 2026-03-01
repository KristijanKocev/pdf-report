import Link from "next/link";

import { logoutAction } from "@/app/auth/actions";

export function AppShellHeader({
  email,
  isAdmin,
}: {
  email?: string | null;
  isAdmin: boolean;
}) {
  return (
    <header className="mb-8 rounded-2xl border border-slate-200 bg-white/95 p-4 shadow-sm sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-teal-700">NDIS SaaS MVP</p>
          <h1 className="text-xl font-semibold tracking-tight text-slate-900">Plan Budget & Spend Dashboard</h1>
          <p className="text-xs text-slate-500">Signed in as {email ?? "Unknown user"}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-sm">
          <Link href="/dashboard" className="rounded-lg border border-slate-300 px-3 py-2 text-slate-700 transition hover:bg-slate-50">
            Dashboard
          </Link>
          {isAdmin ? (
            <Link href="/admin" className="rounded-lg border border-slate-300 px-3 py-2 text-slate-700 transition hover:bg-slate-50">
              Admin
            </Link>
          ) : null}
          <form action={logoutAction}>
            <button className="rounded-lg bg-slate-900 px-3 py-2 font-medium text-white transition hover:bg-slate-700">
              Sign out
            </button>
          </form>
        </div>
      </div>
    </header>
  );
}
