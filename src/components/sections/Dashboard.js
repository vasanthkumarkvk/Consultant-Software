import Icon from "@/components/ui/Icon";
import { content, tones } from "@/data/site";

const sideItems = [
  { label: "Overview", icon: "M4 4h7v7H4V4zm9 0h7v7h-7V4zM4 13h7v7H4v-7zm9 0h7v7h-7v-7z", active: true },
  { label: "Patients", icon: "M16 21v-2a4 4 0 00-4-4H6a4 4 0 00-4 4v2M9 11a4 4 0 100-8 4 4 0 000 8z" },
  { label: "Appointments", icon: "M8 2v4M16 2v4M3 10h18M5 4h14a2 2 0 012 2v14a2 2 0 01-2 2H5a2 2 0 01-2-2V6a2 2 0 012-2z" },
  { label: "Billing", icon: "M12 1v22M17 5H9.5a3.5 3.5 0 000 7h5a3.5 3.5 0 010 7H6" },
  { label: "Pharmacy", icon: "M10.5 20.5l10-10a4.95 4.95 0 00-7-7l-10 10a4.95 4.95 0 007 7zM8.5 8.5l7 7" },
  { label: "Reports", icon: "M4 20V10M10 20V4M16 20v-7M22 20H2" },
];

const kpis = [
  { label: "Patients today", value: "1,284", delta: "+8.2%" },
  { label: "Appointments", value: "128", delta: "+12%" },
  { label: "Bed occupancy", value: "78%", delta: "+3%" },
  { label: "Revenue", value: "₹8.4L", delta: "+12%" },
];

const queue = [
  { name: "Ananya R.", doc: "Dr. Mehta", dept: "Cardiology", status: "In consult", tone: "teal" },
  { name: "Karthik S.", doc: "Dr. Iyer", dept: "Pediatrics", status: "Waiting", tone: "amber" },
  { name: "Meera P.", doc: "Dr. Rao", dept: "Orthopedics", status: "Checked in", tone: "sky" },
  { name: "Rahul V.", doc: "Dr. Nair", dept: "Radiology", status: "Completed", tone: "emerald" },
];

const depts = [
  { n: "Cardiology", v: 85 },
  { n: "Pediatrics", v: 62 },
  { n: "Orthopedics", v: 74 },
];

const bars = [38, 55, 46, 72, 60, 88, 68];

export default function Dashboard() {
  return (
    <section id="features" className="relative mx-auto mt-24 w-full max-w-6xl px-5">
      <div className="mx-auto mb-10 max-w-2xl text-center">
        <span className="text-xs font-bold uppercase tracking-[0.18em] text-primary-dark">
          The workspace
        </span>
        <h2 className="mt-3 text-3xl font-extrabold tracking-tight text-slate-900 sm:text-4xl">
          Every department, one clear view.
        </h2>
        <p className="mt-3 text-slate-500">
          Live numbers for patients, beds and revenue, so your team always knows what needs attention next.
        </p>
      </div>

      <div className="relative">
        <div className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-[0_40px_90px_-40px_rgba(15,40,50,0.35)]">
          {/* window bar */}
          <div className="flex items-center justify-between border-b border-slate-100 px-5 py-3.5">
            <div className="flex gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-slate-200" />
              <span className="h-2.5 w-2.5 rounded-full bg-slate-200" />
              <span className="h-2.5 w-2.5 rounded-full bg-slate-200" />
            </div>
            <div className="hidden h-7 w-64 items-center gap-2 rounded-lg bg-slate-50 px-3 text-xs text-slate-400 sm:flex">
              <Icon d="M21 21l-4.3-4.3M11 19a8 8 0 100-16 8 8 0 000 16z" className="h-3.5 w-3.5" />
              Search patients, doctors, invoices…
            </div>
            <span className="rounded-full bg-primary-light px-3 py-1 text-xs font-semibold text-primary-dark">Live</span>
          </div>

          <div className="flex">
            {/* sidebar */}
            <aside className="hidden w-52 shrink-0 border-r border-slate-100 bg-slate-50/60 p-4 md:block">
              <p className="mb-4 flex items-center gap-2 px-2 text-sm font-bold text-slate-900">
                <span className="grid h-6 w-6 place-items-center rounded-md bg-primary text-slate-900">
                  <Icon d="M12 5v14M5 12h14" className="h-3.5 w-3.5" />
                </span>
                {content.brand}
              </p>
              <ul className="space-y-1">
                {sideItems.map((s) => (
                  <li
                    key={s.label}
                    className={`flex items-center gap-2.5 rounded-lg px-3 py-2 text-[14px] font-medium ${
                      s.active
                        ? "bg-white text-primary-dark shadow-sm ring-1 ring-slate-200"
                        : "text-slate-500"
                    }`}
                  >
                    <Icon d={s.icon} className="h-4 w-4" />
                    {s.label}
                  </li>
                ))}
              </ul>
            </aside>

            {/* main */}
            <div className="min-w-0 flex-1 space-y-5 p-5 sm:p-6">
              <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                {kpis.map((k) => (
                  <div key={k.label} className="rounded-2xl border border-slate-100 bg-white p-4">
                    <p className="text-xs font-medium text-slate-400">{k.label}</p>
                    <div className="mt-1.5 flex items-end justify-between">
                      <span className="text-2xl font-extrabold tracking-tight text-slate-900">{k.value}</span>
                      <span className="rounded-md bg-emerald-50 px-1.5 py-0.5 text-[12px] font-bold text-emerald-600">
                        {k.delta}
                      </span>
                    </div>
                  </div>
                ))}
              </div>

              <div className="grid gap-4 lg:grid-cols-5">
                {/* patient queue */}
                <div className="rounded-2xl border border-slate-100 p-5 lg:col-span-3">
                  <div className="mb-3 flex items-center justify-between">
                    <h4 className="text-sm font-bold text-slate-900">Patient queue</h4>
                    <span className="text-xs font-semibold text-primary-dark">View all</span>
                  </div>
                  <div className="divide-y divide-slate-100">
                    {queue.map((q) => (
                      <div key={q.name} className="flex items-center gap-3 py-3">
                        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-slate-100 text-xs font-bold text-slate-600">
                          {q.name[0]}
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-[14px] font-semibold text-slate-800">{q.name}</p>
                          <p className="truncate text-xs text-slate-400">
                            {q.doc} · {q.dept}
                          </p>
                        </div>
                        <span className={`rounded-full px-2.5 py-1 text-[12px] font-semibold ${tones[q.tone]}`}>
                          {q.status}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>

                {/* beds + departments */}
                <div className="rounded-2xl border border-slate-100 p-5 lg:col-span-2">
                  <h4 className="text-sm font-bold text-slate-900">Bed occupancy</h4>
                  <div className="mt-3 flex items-center gap-4">
                    <div className="relative h-24 w-24 shrink-0">
                      <svg viewBox="0 0 36 36" className="h-full w-full -rotate-90">
                        <circle cx="18" cy="18" r="15.9" fill="none" stroke="var(--color-primary-light)" strokeWidth="3.6" />
                        <circle
                          cx="18" cy="18" r="15.9" fill="none" stroke="var(--color-primary)"
                          strokeWidth="3.6" strokeLinecap="round" strokeDasharray="78 100"
                        />
                      </svg>
                      <div className="absolute inset-0 grid place-items-center text-lg font-extrabold text-slate-900">
                        78%
                      </div>
                    </div>
                    <div className="text-xs text-slate-500">
                      <p><b className="text-slate-800">156</b> occupied</p>
                      <p><b className="text-slate-800">44</b> available</p>
                    </div>
                  </div>
                  <div className="mt-4 space-y-3">
                    {depts.map((d) => (
                      <div key={d.n}>
                        <div className="mb-1 flex justify-between text-[12px] font-semibold text-slate-600">
                          <span>{d.n}</span>
                          <span className="text-slate-400">{d.v}%</span>
                        </div>
                        <div className="h-1.5 rounded-full bg-slate-100">
                          <div className="h-full rounded-full bg-primary" style={{ width: `${d.v}%` }} />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {/* revenue */}
              <div className="rounded-2xl border border-slate-100 p-5">
                <div className="mb-4 flex items-center justify-between">
                  <h4 className="text-sm font-bold text-slate-900">Weekly revenue</h4>
                  <span className="text-xs text-slate-400">Mon – Sun</span>
                </div>
                <div className="flex h-24 items-end gap-3">
                  {bars.map((h, i) => (
                    <div
                      key={i}
                      className={`flex-1 rounded-t-md ${i === 5 ? "bg-primary" : "bg-primary-light"}`}
                      style={{ height: `${h}%` }}
                    />
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* floating chips */}
        <div className="absolute -left-5 top-32 hidden animate-float items-center gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-3 shadow-xl lg:flex">
          <span className="grid h-9 w-9 place-items-center rounded-full bg-emerald-50 text-emerald-600">
            <Icon d="M5 13l4 4L19 7" />
          </span>
          <div>
            <p className="text-xs font-bold text-slate-800">Lab report ready</p>
            <p className="text-[12px] text-slate-400">Sent to patient</p>
          </div>
        </div>
        <div className="absolute -right-5 bottom-20 hidden animate-float-slow items-center gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-3 shadow-xl lg:flex">
          <span className="grid h-9 w-9 place-items-center rounded-full bg-sky-50 text-sky-600">
            <Icon d="M12 8v4l3 2M12 22a10 10 0 100-20 10 10 0 000 20z" />
          </span>
          <div>
            <p className="text-xs font-bold text-slate-800">Avg. wait time</p>
            <p className="text-[12px] text-slate-400">Down 32% this month</p>
          </div>
        </div>
      </div>
    </section>
  );
}