import Link from "next/link";

import { loginAction, signupAction } from "@/app/auth/actions";

type LoginPageProps = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

function getParam(params: Record<string, string | string[] | undefined>, key: string) {
  const value = params[key];
  if (Array.isArray(value)) {
    return value[0] ?? "";
  }

  return value ?? "";
}

export default async function LoginPage({ searchParams }: LoginPageProps) {
  const params = await searchParams;
  const error = getParam(params, "error");
  const success = getParam(params, "success");
  const redirectTo = getParam(params, "redirect") || "/dashboard";

  return (
    <main className="mx-auto flex min-h-screen w-full max-w-5xl items-center px-6 py-14">
      <div className="grid w-full gap-8 lg:grid-cols-[1.2fr_1fr]">
        <section className="rounded-3xl border border-slate-200 bg-white/90 p-8 shadow-sm">
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-teal-700">NDIS MVP</p>
          <h1 className="mt-3 text-4xl font-semibold tracking-tight text-slate-900">Plan Reporting Portal</h1>
          <p className="mt-4 max-w-lg text-sm leading-7 text-slate-600">
            Securely upload participant plans, extract budget data, track spend, and generate downloadable NDIS review
            reports using OpenAI.
          </p>
          <ul className="mt-8 grid gap-3 text-sm text-slate-700">
            <li className="rounded-xl border border-slate-200 bg-slate-50 p-3">Secure authentication via Supabase</li>
            <li className="rounded-xl border border-slate-200 bg-slate-50 p-3">PDF plan processing + structured budget extraction</li>
            <li className="rounded-xl border border-slate-200 bg-slate-50 p-3">AI-generated report + PDF download</li>
          </ul>
          <Link href="/" className="mt-8 inline-flex text-sm font-medium text-slate-700 underline underline-offset-4">
            Back to project overview
          </Link>
        </section>

        <section className="rounded-3xl border border-slate-200 bg-white p-8 shadow-sm">
          <h2 className="text-2xl font-semibold text-slate-900">Access Portal</h2>
          <p className="mt-1 text-sm text-slate-600">Use login for existing users or create a new test account.</p>

          {error ? <p className="mt-4 rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700">{error}</p> : null}
          {success ? <p className="mt-4 rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-700">{success}</p> : null}

          <form action={loginAction} className="mt-6 grid gap-3">
            <input type="hidden" name="redirect" value={redirectTo} />
            <label className="grid gap-1 text-sm text-slate-700">
              Email
              <input
                name="email"
                type="email"
                autoComplete="email"
                required
                className="rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none transition focus:border-teal-500"
              />
            </label>
            <label className="grid gap-1 text-sm text-slate-700">
              Password
              <input
                name="password"
                type="password"
                autoComplete="current-password"
                required
                minLength={8}
                className="rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none transition focus:border-teal-500"
              />
            </label>
            <button type="submit" className="mt-2 rounded-lg bg-teal-700 px-4 py-2 text-sm font-semibold text-white transition hover:bg-teal-800">
              Log in
            </button>
          </form>

          <div className="my-6 h-px bg-slate-200" />

          <form action={signupAction} className="grid gap-3">
            <input type="hidden" name="redirect" value={redirectTo} />
            <label className="grid gap-1 text-sm text-slate-700">
              New account email
              <input
                name="email"
                type="email"
                autoComplete="email"
                required
                className="rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none transition focus:border-teal-500"
              />
            </label>
            <label className="grid gap-1 text-sm text-slate-700">
              New account password
              <input
                name="password"
                type="password"
                autoComplete="new-password"
                required
                minLength={8}
                className="rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none transition focus:border-teal-500"
              />
            </label>
            <button type="submit" className="mt-2 rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-50">
              Create account
            </button>
          </form>
        </section>
      </div>
    </main>
  );
}
