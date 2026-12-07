"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import {
  ShieldCheck,
  Mail,
  LockKeyhole,
  Eye,
  EyeOff,
  ArrowRight,
  Sparkles,
  CheckCircle2,
  BrainCircuit,
} from "lucide-react";

export default function LoginPage() {
  const router = useRouter();

  const [email, setEmail] = useState("admin@qualimind.demo");
  const [password, setPassword] = useState("Demo@12345");
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function handleLogin(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (loading) return;

    setError("");
    setLoading(true);

    try {
      const response = await fetch("/api/auth/login", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          email: email.trim(),
          password,
          rememberMe,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Invalid email or password.");
      }

      router.push("/dashboard");
      router.refresh();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Something went wrong. Please try again.",
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="min-h-dvh w-full overflow-x-hidden bg-[#080B18] text-white">
      <div className="grid min-h-dvh w-full lg:grid-cols-2">
        {/* LEFT BRANDING SECTION */}
        <section className="relative hidden min-w-0 overflow-hidden border-r border-white/10 bg-[#0D1024] px-12 py-10 lg:flex lg:flex-col lg:justify-between xl:px-20">
          <div className="pointer-events-none absolute -left-32 top-20 h-96 w-96 rounded-full bg-violet-600/20 blur-[110px]" />
          <div className="pointer-events-none absolute -right-20 bottom-10 h-96 w-96 rounded-full bg-blue-600/20 blur-[120px]" />

          <div className="relative z-10 flex items-center gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-violet-500 to-indigo-600 shadow-lg shadow-violet-900/30">
              <BrainCircuit size={25} />
            </div>

            <div className="min-w-0">
              <h1 className="text-xl font-bold tracking-tight">
                QualiMind<span className="text-violet-400"> AI</span>
              </h1>
              <p className="text-[10px] tracking-[0.22em] text-slate-400">
                QUALITY INTELLIGENCE PLATFORM
              </p>
            </div>
          </div>

          <div className="relative z-10 max-w-xl py-16">
            <div className="mb-7 inline-flex max-w-full items-center gap-2 rounded-full border border-violet-400/20 bg-violet-400/10 px-4 py-2 text-sm text-violet-300">
              <Sparkles size={15} className="shrink-0" />
              Intelligent quality assurance
            </div>

            <h2 className="text-4xl font-bold leading-tight tracking-tight xl:text-5xl">
              Every conversation.
              <br />
              <span className="bg-gradient-to-r from-violet-400 to-blue-400 bg-clip-text text-transparent">
                A smarter insight.
              </span>
            </h2>

            <p className="mt-6 max-w-lg text-base leading-8 text-slate-400">
              Transform customer conversations into actionable insights with
              AI-powered quality evaluations, policy compliance monitoring, and
              human review.
            </p>

            <div className="mt-12 space-y-5">
              {[
                "AI-powered conversation evaluations",
                "Knowledge-based policy verification",
                "Human review and quality analytics",
              ].map((feature) => (
                <div key={feature} className="flex items-center gap-3">
                  <div className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-emerald-400/10 text-emerald-400">
                    <CheckCircle2 size={16} />
                  </div>
                  <span className="text-sm text-slate-300">{feature}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="relative z-10 flex flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-6 text-xs text-slate-500">
            <span>© 2026 QualiMind AI</span>
            <span>Built for better customer experiences</span>
          </div>
        </section>

        {/* RIGHT LOGIN SECTION */}
        <section className="relative flex min-h-dvh min-w-0 items-center justify-center overflow-hidden px-5 py-10 sm:px-10 sm:py-12">
          <div className="pointer-events-none absolute -right-32 -top-32 h-80 w-80 rounded-full bg-violet-600/10 blur-[100px]" />
          <div className="pointer-events-none absolute -bottom-32 -left-32 h-80 w-80 rounded-full bg-blue-600/10 blur-[100px]" />

          <div className="relative z-10 my-auto w-full max-w-md">
            {/* MOBILE BRANDING */}
            <div className="mb-9 flex items-center justify-center gap-3 lg:hidden sm:mb-12">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-violet-500 to-indigo-600">
                <BrainCircuit size={25} />
              </div>
              <h1 className="text-xl font-bold">
                QualiMind<span className="text-violet-400"> AI</span>
              </h1>
            </div>

            <div className="mb-9">
              <div className="mb-5 flex h-12 w-12 items-center justify-center rounded-2xl border border-violet-400/20 bg-violet-400/10 text-violet-300">
                <ShieldCheck size={25} />
              </div>

              <p className="mb-3 text-sm font-medium text-violet-400">
                WELCOME BACK
              </p>

              <h2 className="text-3xl font-bold tracking-tight sm:text-4xl">
                Sign in to your account
              </h2>

              <p className="mt-3 text-sm leading-6 text-slate-400">
                Enter your credentials to access your quality intelligence
                dashboard.
              </p>
            </div>

            <form onSubmit={handleLogin} className="space-y-5">
              {/* EMAIL */}
              <div className="min-w-0">
                <label
                  htmlFor="email"
                  className="mb-2 block text-sm font-medium text-slate-300"
                >
                  Email address
                </label>

                <div className="relative">
                  <Mail
                    size={18}
                    className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-slate-500"
                  />

                  <input
                    id="email"
                    type="email"
                    required
                    autoComplete="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@company.com"
                    className="h-13 w-full min-w-0 rounded-xl border border-white/10 bg-[#111629] pl-12 pr-4 text-sm text-white outline-none transition placeholder:text-slate-600 focus:border-violet-500 focus:ring-2 focus:ring-violet-500/20"
                  />
                </div>
              </div>

              {/* PASSWORD */}
              <div className="min-w-0">
                <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                  <label
                    htmlFor="password"
                    className="text-sm font-medium text-slate-300"
                  >
                    Password
                  </label>

                  <span className="text-xs text-slate-500">
                    Demo environment
                  </span>
                </div>

                <div className="relative">
                  <LockKeyhole
                    size={18}
                    className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-slate-500"
                  />

                  <input
                    id="password"
                    type={showPassword ? "text" : "password"}
                    required
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter your password"
                    className="h-13 w-full min-w-0 rounded-xl border border-white/10 bg-[#111629] pl-12 pr-12 text-sm text-white outline-none transition placeholder:text-slate-600 focus:border-violet-500 focus:ring-2 focus:ring-violet-500/20"
                  />

                  <button
                    type="button"
                    onClick={() => setShowPassword((value) => !value)}
                    aria-label={
                      showPassword ? "Hide password" : "Show password"
                    }
                    aria-pressed={showPassword}
                    className="absolute right-3 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-lg text-slate-500 transition hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500"
                  >
                    {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                  </button>
                </div>
              </div>

              {/* REMEMBER ME */}
              <div className="flex flex-wrap items-center justify-between gap-3">
                <label className="flex cursor-pointer items-center gap-2 text-sm text-slate-400">
                  <input
                    type="checkbox"
                    checked={rememberMe}
                    onChange={(e) => setRememberMe(e.target.checked)}
                    className="h-4 w-4 rounded border-white/20 accent-violet-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500 focus-visible:ring-offset-2 focus-visible:ring-offset-[#080B18]"
                  />
                  Remember me
                </label>

                <span className="text-xs text-slate-500">
                  Secure demo login
                </span>
              </div>

              {/* ERROR */}
              {error && (
                <div
                  role="alert"
                  aria-live="polite"
                  className="break-words rounded-xl border border-red-500/20 bg-red-500/10 px-4 py-3 text-sm text-red-300"
                >
                  {error}
                </div>
              )}

              {/* SUBMIT */}
              <button
                type="submit"
                disabled={loading}
                className="group flex min-h-13 w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-violet-600 to-indigo-600 px-5 py-3 text-sm font-semibold text-white shadow-lg shadow-violet-900/25 transition hover:from-violet-500 hover:to-indigo-500 hover:shadow-violet-900/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-400 focus-visible:ring-offset-2 focus-visible:ring-offset-[#080B18] disabled:cursor-not-allowed disabled:opacity-60"
              >
                {loading ? "Signing in..." : "Sign in to QualiMind"}
                {!loading && (
                  <ArrowRight
                    size={18}
                    className="transition-transform group-hover:translate-x-1"
                  />
                )}
              </button>
            </form>

            {/* DEMO CREDENTIALS */}
            <div className="mt-8 rounded-xl border border-violet-400/15 bg-violet-400/[0.05] p-4">
              <div className="mb-3 flex items-center gap-2 text-sm font-semibold text-violet-300">
                <Sparkles size={15} className="shrink-0" />
                Demo account credentials
              </div>

              <div className="space-y-2 text-xs text-slate-400">
                <div className="flex flex-wrap justify-between gap-2">
                  <span>Email</span>
                  <span className="select-all break-all text-slate-200">
                    admin@qualimind.demo
                  </span>
                </div>

                <div className="flex flex-wrap justify-between gap-2">
                  <span>Password</span>
                  <span className="select-all break-all text-slate-200">
                    Demo@12345
                  </span>
                </div>
              </div>
            </div>

            <p className="mt-8 text-center text-xs leading-5 text-slate-500">
              Protected access · QualiMind AI Quality Platform
            </p>
          </div>
        </section>
      </div>
    </main>
  );
}
