"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  LayoutDashboard,
  MessagesSquare,
  ClipboardCheck,
  BookOpen,
  Sparkles,
  ShieldCheck,
  X,
} from "lucide-react";

import LogoutButton from "@/components/logout-button";

interface SidebarProps {
  mobileOpen: boolean;
  onClose: () => void;
}

const navigation = [
  {
    name: "Overview",
    href: "/dashboard",
    icon: LayoutDashboard,
  },
  {
    name: "Conversations",
    href: "/dashboard/conversations",
    icon: MessagesSquare,
  },
  {
    name: "Evaluations",
    href: "/dashboard/evaluations",
    icon: ClipboardCheck,
  },
  {
    name: "Knowledge Base",
    href: "/dashboard/knowledge",
    icon: BookOpen,
  },
  {
    name: "Regression Testing",
    href: "/dashboard/regression",
    icon: ShieldCheck,
  },
];

export default function Sidebar({ mobileOpen, onClose }: SidebarProps) {
  const pathname = usePathname();

  return (
    <>
      {/* Mobile Overlay */}
      {mobileOpen && (
        <button
          type="button"
          aria-label="Close navigation"
          onClick={onClose}
          className="fixed inset-0 z-40 bg-black/60 md:hidden"
        />
      )}

      {/* Fixed Sidebar */}
      <aside
        id="dashboard-sidebar"
        aria-label="Main navigation"
        className={`fixed inset-y-0 left-0 z-50 flex h-dvh w-[280px] flex-col overflow-hidden border-r border-slate-800 bg-[#101827] text-white transition-transform duration-300 ease-in-out ${
          mobileOpen ? "translate-x-0" : "-translate-x-full"
        } md:translate-x-0`}
      >
        {/* Brand */}
        <div className="flex h-20 shrink-0 items-center justify-between border-b border-slate-800 px-6">
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-violet-500 to-indigo-600">
              <Sparkles className="h-5 w-5 text-white" />
            </div>

            <div className="min-w-0">
              <h1 className="text-lg font-bold">
                QualiMind <span className="text-violet-400">AI</span>
              </h1>

              <p className="text-[10px] uppercase tracking-[2px] text-slate-500">
                Support Quality Intelligence
              </p>
            </div>
          </div>

          {/* Mobile Close Button */}
          <button
            type="button"
            onClick={onClose}
            aria-label="Close sidebar"
            className="shrink-0 rounded-lg p-2 text-slate-400 transition hover:bg-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-400 md:hidden"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Independently Scrollable Navigation */}
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-7">
          <p className="mb-5 px-3 text-[10px] font-semibold uppercase tracking-[1.8px] text-slate-500">
            Workspace
          </p>

          <nav aria-label="Workspace navigation" className="space-y-3">
            {navigation.map((item) => {
              const Icon = item.icon;

              const isActive =
                item.href === "/dashboard"
                  ? pathname === "/dashboard"
                  : pathname === item.href ||
                    pathname.startsWith(`${item.href}/`);

              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={onClose}
                  aria-current={isActive ? "page" : undefined}
                  className={`flex min-h-12 items-center gap-3 rounded-xl px-3 py-3.5 text-sm font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-400 ${
                    isActive
                      ? "bg-violet-500/15 text-violet-300"
                      : "text-slate-400 hover:bg-slate-800 hover:text-white"
                  }`}
                >
                  <Icon
                    className={`h-5 w-5 shrink-0 ${
                      isActive ? "text-violet-400" : "text-slate-500"
                    }`}
                  />

                  <span>{item.name}</span>

                  {isActive && (
                    <span className="ml-auto h-1.5 w-1.5 shrink-0 rounded-full bg-violet-400" />
                  )}
                </Link>
              );
            })}
          </nav>

          {/* Information Card */}
          <div className="mt-auto pt-10">
            <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-4">
              <div className="mb-3 flex items-center gap-2">
                <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-400" />

                <span className="text-xs font-semibold text-slate-200">
                  Quality Intelligence
                </span>
              </div>

              <p className="text-xs leading-5 text-slate-500">
                Monitor conversations, evaluate support quality, and verify
                compliance with AI-powered insights.
              </p>
            </div>
          </div>
        </div>

        {/* Always Visible Footer */}
        <div className="shrink-0 border-t border-slate-800 bg-[#101827] p-4">
          <div className="mb-3 flex items-center gap-2 px-2">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-violet-500/15">
              <Sparkles className="h-4 w-4 text-violet-400" />
            </div>

            <div className="min-w-0">
              <p className="text-xs font-semibold text-slate-200">
                QualiMind AI
              </p>

              <p className="text-[10px] text-slate-500">
                Support Quality Platform
              </p>
            </div>
          </div>

          <LogoutButton />
        </div>
      </aside>
    </>
  );
}
