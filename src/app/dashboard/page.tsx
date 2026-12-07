import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Clock3,
  MessagesSquare,
  Users,
} from "lucide-react";

const metrics = [
  {
    title: "Total Conversations",
    value: "100",
    detail: "Demo conversations",
    icon: MessagesSquare,
  },
  {
    title: "Evaluated",
    value: "30",
    detail: "Completed evaluations",
    icon: CheckCircle2,
  },
  {
    title: "Pending Review",
    value: "12",
    detail: "Awaiting evaluation",
    icon: Clock3,
  },
  {
    title: "Average QA Score",
    value: "86.4%",
    detail: "Illustrative demo metric",
    icon: Activity,
  },
  {
    title: "Policy Violations",
    value: "4",
    detail: "Illustrative demo metric",
    icon: AlertTriangle,
  },
  {
    title: "Active Agents",
    value: "18",
    detail: "Demo team members",
    icon: Users,
  },
];

const workflow = [
  ["01", "Import", "Upload support conversations"],
  ["02", "Retrieve", "Find relevant company policies"],
  ["03", "Evaluate", "AI scores and checks evidence"],
  ["04", "Review", "Human reviewers verify results"],
];

export default function DashboardPage() {
  return (
    <div className="w-full min-w-0 space-y-6 p-4 sm:space-y-8 sm:p-6 lg:p-8">
      {/* PAGE HEADER */}
      <div className="min-w-0">
        <p className="text-xs font-medium tracking-wide text-indigo-600 sm:text-sm">
          SUPPORT INTELLIGENCE
        </p>

        <h2 className="mt-2 break-words text-2xl font-bold text-slate-900 sm:text-3xl">
          Dashboard Overview
        </h2>

        <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-500 sm:text-base">
          Monitor customer support quality, compliance, and AI performance.
        </p>
      </div>

      {/* METRICS */}
      <section
        aria-label="Dashboard metrics"
        className="grid min-w-0 grid-cols-1 gap-4 sm:grid-cols-2 sm:gap-5 xl:grid-cols-3"
      >
        {metrics.map(({ title, value, detail, icon: Icon }) => (
          <div
            key={title}
            className="min-w-0 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm transition-shadow hover:shadow-md sm:p-5"
          >
            <div className="flex min-w-0 items-start justify-between gap-3">
              <p className="min-w-0 break-words text-sm font-medium text-slate-500">
                {title}
              </p>

              <div className="shrink-0 rounded-xl bg-indigo-50 p-2 text-indigo-600">
                <Icon size={20} />
              </div>
            </div>

            <p className="mt-5 break-words text-3xl font-bold tabular-nums text-slate-900 sm:text-4xl">
              {value}
            </p>

            <p className="mt-2 break-words text-xs leading-5 text-slate-500">
              {detail}
            </p>
          </div>
        ))}
      </section>

      {/* EVALUATION WORKFLOW */}
      <section className="min-w-0 rounded-2xl border border-slate-200 bg-white p-4 sm:p-6">
        <h3 className="text-base font-semibold text-slate-900 sm:text-lg">
          Evaluation Workflow
        </h3>

        <div className="mt-5 grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4 xl:grid-cols-4">
          {workflow.map(([number, title, description]) => (
            <div key={number} className="min-w-0 rounded-xl bg-slate-50 p-4">
              <p className="text-sm font-bold text-indigo-600">{number}</p>

              <h4 className="mt-3 break-words font-semibold text-slate-900">
                {title}
              </h4>

              <p className="mt-1 break-words text-sm leading-5 text-slate-500">
                {description}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* DEMO DISCLAIMER */}
      <p className="break-words text-xs leading-5 text-slate-400">
        Demo dashboard values are illustrative and will be replaced with
        database-backed metrics.
      </p>
    </div>
  );
}
