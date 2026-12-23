"use client";

// On-screen attendance report used by the Single Employee, Team and Master
// summaries. Layout mirrors the "Report" tab of the downloaded Excel file:
// header band → KPI tiles → key observations → where the working days went
// → time & punctuality → leave types. Extra sections (employee / team tables)
// are passed in as children.
import type { ReactNode } from "react";
import { PieChart, Pie, Cell, Tooltip, ResponsiveContainer } from "recharts";
import { SYMBOL_META } from "@/lib/attendanceSymbols";
import { percentColor } from "@/lib/percentColor";

export interface ReportViewSummary {
  present: number;
  wfh: number;
  absent: number;
  halfDay: number;
  leaves: Record<string, number> & { total: number };
  weekOff: number;
  holiday: number;
  workingDays: number;
  absentPercent: number;
  attendancePercent: number;
  wfhPercent: number;
}

export interface ReportViewTime {
  totalHours: string;
  avgHoursPerDay: string;
  avgClockIn: string | null;
  avgClockOut: string | null;
  lateArrivals: number;
  earlyDepartures: number;
  overtimeHours: string;
  punctualityPercent: number;
  daysWithData: number;
}

const LEAVE_CODES = Object.values(SYMBOL_META).filter(m => m.category === "leave").map(m => m.code);

// One colour per meaning (same roles as the Excel palette)
const C = {
  present: "#4ade80",
  wfh:     "#60a5fa",
  half:    "#2dd4bf",
  leave:   "#f59e0b",
  absent:  "#f87171",
  neutral: "#94a3b8",
  text:    "#F5F5F5",
  muted:   "#888888",
};

const MONTHS = ["January","February","March","April","May","June","July","August","September","October","November","December"];

function periodLabel(from: string, to: string): string {
  const [fy, fm, fd] = from.split("-").map(Number);
  const [ty, tm, td] = to.split("-").map(Number);
  return fy === ty && fm === tm
    ? `${MONTHS[fm - 1]} ${fd} – ${td}, ${ty}`
    : `${MONTHS[fm - 1].slice(0, 3)} ${fd}, ${fy} – ${MONTHS[tm - 1].slice(0, 3)} ${td}, ${ty}`;
}

function calendarDays(from: string, to: string): number {
  const [fy, fm, fd] = from.split("-").map(Number);
  const [ty, tm, td] = to.split("-").map(Number);
  return Math.round((Date.UTC(ty, tm - 1, td) - Date.UTC(fy, fm - 1, fd)) / 86400000) + 1;
}

const pct1 = (n: number, d: number) => (d > 0 ? Math.round((n / d) * 1000) / 10 : 0);

export const reportCardStyle = { background: "#181818", border: "1px solid rgba(255,77,0,0.15)" };

// ── Building blocks ──────────────────────────────────────────────────────────
export function ReportSection({ title, right, children }: { title: string; right?: ReactNode; children: ReactNode }) {
  return (
    <section className="rounded-xl overflow-hidden" style={reportCardStyle}>
      <div
        className="flex items-center justify-between gap-3 px-4 py-2"
        style={{ background: "rgba(255,77,0,0.12)", borderBottom: "1px solid rgba(255,77,0,0.2)" }}
      >
        <h3 className="text-[11px] font-bold tracking-wider text-[#F5F5F5] uppercase">{title}</h3>
        {right}
      </div>
      <div className="p-4">{children}</div>
    </section>
  );
}

function Tile({ label, value, caption, color, size = "lg" }: {
  label: string; value: ReactNode; caption: ReactNode; color: string; size?: "lg" | "md";
}) {
  return (
    <div className="rounded-lg px-3 py-3 text-center" style={{ background: "#222222", borderTop: `3px solid ${color}` }}>
      <p className="text-[10px] font-bold tracking-wider text-[#888888] uppercase">{label}</p>
      <p className={`${size === "lg" ? "text-2xl" : "text-xl"} font-bold mt-1`} style={{ color }}>{value}</p>
      <p className="text-[10px] text-[#888888] mt-0.5">{caption}</p>
    </div>
  );
}

function SplitBar({ label, good, bad, goodLabel, badLabel }: {
  label: string; good: number; bad: number; goodLabel: string; badLabel: string;
}) {
  const total = good + bad;
  const gp = total > 0 ? (good / total) * 100 : 0;
  return (
    <div className="flex items-center gap-3">
      <span className="w-20 text-xs text-[#aaaaaa] flex-shrink-0">{label}</span>
      <div className="flex-1 flex h-6 rounded overflow-hidden text-[11px] font-semibold text-[#0D0D0D]" style={{ background: "#222222" }}>
        {good > 0 && (
          <div className="flex items-center justify-center" style={{ width: `${gp}%`, background: C.present }} title={`${goodLabel}: ${good}`}>
            {good}
          </div>
        )}
        {bad > 0 && (
          <div className="flex items-center justify-center" style={{ width: `${100 - gp}%`, background: C.absent }} title={`${badLabel}: ${bad}`}>
            {bad}
          </div>
        )}
      </div>
    </div>
  );
}

// ── Main view ────────────────────────────────────────────────────────────────
export function SummaryReport({
  kind, title, infoLine, range, summary: s, timeMetrics: t, headcount = 1, actions, children,
}: {
  kind: "employee" | "team" | "master";
  title: string;
  infoLine: string;
  range: { from: string; to: string };
  summary: ReportViewSummary;
  timeMetrics: ReportViewTime | null;
  /** Employees in a team / master report (calendar = days × headcount). */
  headcount?: number;
  actions?: ReactNode;
  children?: ReactNode;
}) {
  const isGroup  = kind !== "employee";
  const wd       = s.workingDays;
  const clocked  = t?.daysWithData ?? 0;
  const late     = t?.lateArrivals ?? 0;
  const early    = t?.earlyDepartures ?? 0;
  const punct    = t?.punctualityPercent ?? 0;
  const leavePct = pct1(s.leaves.total, wd);
  const days     = calendarDays(range.from, range.to);
  const calTotal = isGroup ? days * headcount : days;
  const other    = calTotal - wd - s.weekOff - s.holiday;

  const cats = [
    { label: "Present",        v: s.present,      color: C.present, pctColor: undefined as string | undefined },
    { label: "Work from home", v: s.wfh,          color: C.wfh,     pctColor: undefined },
    { label: "Half days",      v: s.halfDay,      color: C.half,    pctColor: undefined },
    { label: "Leave",          v: s.leaves.total, color: C.leave,   pctColor: percentColor(leavePct, { invert: true }) },
    { label: "Absent",         v: s.absent,       color: C.absent,  pctColor: percentColor(s.absentPercent, { invert: true }) },
  ];
  const catSum = cats.reduce((a, c) => a + c.v, 0);
  const pieData = cats.filter(c => c.v > 0);

  return (
    <div className="space-y-5">
      {/* Header band */}
      <div
        className="rounded-xl px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
        style={{ background: "linear-gradient(135deg, rgba(255,77,0,0.18), rgba(255,122,53,0.06))", border: "1px solid rgba(255,77,0,0.25)" }}
      >
        <div className="min-w-0">
          <div className="flex items-baseline gap-3 flex-wrap">
            <h2 className="text-2xl font-bold text-[#F5F5F5]">{title}</h2>
            <span className="text-sm font-semibold text-[#FF7A35]">{periodLabel(range.from, range.to)}</span>
          </div>
          <p className="text-xs text-[#aaaaaa] mt-1">{infoLine}</p>
        </div>
        {actions && <div className="flex items-center gap-2 flex-shrink-0">{actions}</div>}
      </div>

      {/* KPI tiles */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        <Tile label="Attendance %" value={`${s.attendancePercent}%`} caption={`of ${wd} working days`} color={percentColor(s.attendancePercent)} />
        <Tile label="Days Present" value={s.present} caption={`+ ${s.halfDay} half days`} color={C.present} />
        <Tile label="Work From Home" value={s.wfh} caption={`${s.wfhPercent.toFixed(1)}% of working days`} color={C.wfh} />
        <Tile label="Leave Taken" value={s.leaves.total} caption="approved leave days" color={C.leave} />
        <Tile
          label="Absent" value={s.absent}
          caption={<span style={{ color: percentColor(s.absentPercent, { invert: true }) }}>{s.absentPercent.toFixed(1)}% of working days</span>}
          color={C.absent}
        />
        <Tile
          label="Punctuality %" value={clocked > 0 ? `${punct}%` : "—"}
          caption={`${late} late of ${clocked} clocked days`}
          color={clocked > 0 ? percentColor(punct) : C.neutral}
        />
      </div>

      {/* Key observations */}
      <ReportSection title="Key Observations">
        <ul className="space-y-2 text-sm text-[#d4d4d4]">
          <li>
            •&nbsp; Attendance was <b style={{ color: percentColor(s.attendancePercent) }}>{s.attendancePercent}%</b> across {wd} working days:{" "}
            {s.present} present, {s.wfh} WFH, {s.halfDay} half day(s), {s.leaves.total} on leave and {s.absent} absent.
          </li>
          <li>
            {clocked === 0
              ? "•  No clock-in data was recorded in this period, so punctuality can't be measured."
              : <>•&nbsp; Arrived late on {late} of {clocked} clocked days (average clock-in {t?.avgClockIn ?? "—"}), giving punctuality of{" "}
                  <b style={{ color: percentColor(punct) }}>{punct}%</b>.</>}
          </li>
          <li>
            {clocked === 0
              ? "•  No working hours were recorded in this period."
              : `•  Average day was ${t?.avgHoursPerDay} (${t?.avgClockIn ?? "—"} to ${t?.avgClockOut ?? "—"}), with ${t?.overtimeHours} overtime and ${early} early departure(s) in the period.`}
          </li>
        </ul>
      </ReportSection>

      {/* Where the working days went */}
      <ReportSection title="Where the Working Days Went">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-center">
          <div className="h-60">
            {pieData.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie data={pieData} dataKey="v" nameKey="label" innerRadius="55%" outerRadius="85%" stroke="#181818" strokeWidth={2} isAnimationActive>
                    {pieData.map(c => <Cell key={c.label} fill={c.color} />)}
                  </Pie>
                  <Tooltip
                    contentStyle={{ background: "#181818", border: "1px solid rgba(255,77,0,0.3)", borderRadius: 8, fontSize: 12 }}
                    itemStyle={{ color: "#F5F5F5" }}
                    formatter={(v, n) => [`${v} days`, n]}
                  />
                </PieChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-full flex items-center justify-center text-sm text-[#555]">No working days in this period</div>
            )}
          </div>

          <div className="space-y-4">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-[11px] text-[#888888]" style={{ borderBottom: "1px solid rgba(255,77,0,0.2)" }}>
                  <th className="text-left font-medium py-2 px-3">Category</th>
                  <th className="text-right font-medium py-2 px-3">Days</th>
                  <th className="text-right font-medium py-2 px-3">% of working days</th>
                </tr>
              </thead>
              <tbody>
                {cats.map(c => (
                  <tr key={c.label} style={{ borderBottom: "1px solid rgba(255,255,255,0.04)" }}>
                    <td className="py-1.5 px-3 text-[#F5F5F5]" style={{ borderLeft: `3px solid ${c.color}` }}>{c.label}</td>
                    <td className="py-1.5 px-3 text-right text-[#F5F5F5]">{c.v}</td>
                    <td className="py-1.5 px-3 text-right font-medium" style={{ color: c.pctColor ?? "#aaaaaa" }}>{pct1(c.v, wd).toFixed(1)}%</td>
                  </tr>
                ))}
                <tr style={{ background: "rgba(255,255,255,0.04)" }}>
                  <td className="py-1.5 px-3 font-semibold text-[#F5F5F5]">Total</td>
                  <td className="py-1.5 px-3 text-right font-semibold text-[#F5F5F5]">{catSum}</td>
                  <td className="py-1.5 px-3 text-right text-[11px] italic" style={{ color: catSum === wd ? C.muted : C.absent }}>
                    {catSum === wd ? "matches working days" : "CHECK"}
                  </td>
                </tr>
              </tbody>
            </table>

            <table className="w-full text-sm">
              <thead>
                <tr style={{ borderBottom: "1px solid rgba(255,77,0,0.2)" }}>
                  <th colSpan={3} className="text-left text-[11px] font-semibold text-[#FF7A35] py-2 px-3">
                    {isGroup ? `Calendar for the period (${days} days × ${headcount} employees)` : "Calendar for the period"}
                  </th>
                </tr>
              </thead>
              <tbody className="text-[#d4d4d4]">
                {([
                  ["Working days", wd],
                  ["+ Week offs", s.weekOff],
                  ["+ Holidays", s.holiday],
                  ["+ Not counted (blank / inactive)", other],
                ] as [string, number][]).map(([l, v]) => (
                  <tr key={l} style={{ borderBottom: "1px solid rgba(255,255,255,0.04)" }}>
                    <td className="py-1.5 px-3">{l}</td>
                    <td className="py-1.5 px-3 text-right">{v}</td>
                    <td />
                  </tr>
                ))}
                <tr style={{ background: "rgba(255,255,255,0.04)" }}>
                  <td className="py-1.5 px-3 font-semibold text-[#F5F5F5]">{isGroup ? "= Calendar days × employees" : "= Calendar days"}</td>
                  <td className="py-1.5 px-3 text-right font-semibold text-[#F5F5F5]">{calTotal}</td>
                  <td className="py-1.5 px-3 text-right text-[11px] italic text-[#888888]">
                    {other === 0 ? "all days accounted for" : `${other} day(s) with no data`}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </ReportSection>

      {/* Time & punctuality */}
      <ReportSection title={`Time & Punctuality   (based on ${clocked} days with clock data)`}>
        {t ? (
          <div className="space-y-4">
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              <Tile size="md" label="Avg Clock-In"    value={t.avgClockIn ?? "—"}  caption="average first punch" color={C.neutral} />
              <Tile size="md" label="Avg Clock-Out"   value={t.avgClockOut ?? "—"} caption="average last punch"  color={C.neutral} />
              <Tile size="md" label="Avg Hours / Day" value={t.avgHoursPerDay}     caption="per clocked day"     color={C.neutral} />
              <Tile size="md" label="Total Hours"     value={t.totalHours}         caption="for the period"      color={C.neutral} />
              <Tile size="md" label="Late Arrivals"    value={late}  caption={`of ${clocked} clocked days`} color={C.absent} />
              <Tile size="md" label="Early Departures" value={early} caption={`of ${clocked} clocked days`} color={C.leave} />
              <Tile size="md" label="Punctuality %" value={`${punct}%`} caption="on-time arrivals (by 10:00)" color={percentColor(punct)} />
              <Tile size="md" label="Overtime" value={t.overtimeHours} caption="beyond 9h per day" color={C.present} />
            </div>
            <div className="rounded-lg p-4 space-y-2" style={{ background: "#141414" }}>
              <p className="text-xs font-semibold text-[#aaaaaa] mb-2">Arrivals and departures: on time vs late / early (days)</p>
              <SplitBar label="Arrivals"   good={clocked - late}  bad={late}  goodLabel="On time" badLabel="Late" />
              <SplitBar label="Departures" good={clocked - early} bad={early} goodLabel="Normal"  badLabel="Early" />
              <div className="flex gap-4 pt-1 text-[11px] text-[#888888]">
                <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-sm" style={{ background: C.present }} /> On time / Normal</span>
                <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-sm" style={{ background: C.absent }} /> Late / Early</span>
              </div>
            </div>
          </div>
        ) : (
          <p className="text-sm text-[#888888]">No clock-in data was recorded in this period.</p>
        )}
      </ReportSection>

      {/* Leave types */}
      <ReportSection title="Leave Types (highlighted when used)">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-1.5">
          {LEAVE_CODES.map(code => {
            const n = s.leaves[code] ?? 0;
            return (
              <div
                key={code}
                className="flex items-center justify-between px-3 py-1.5 rounded text-sm"
                style={{ background: n > 0 ? "rgba(245,158,11,0.12)" : "#1f1f1f", border: `1px solid ${n > 0 ? "rgba(245,158,11,0.4)" : "rgba(255,255,255,0.05)"}` }}
              >
                <span className="text-[#d4d4d4]">{SYMBOL_META[code].fullName} ({code})</span>
                <span className="font-semibold" style={{ color: n > 0 ? C.leave : "#555" }}>{n > 0 ? n : "–"}</span>
              </div>
            );
          })}
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2 mt-3">
          <span className="text-sm font-semibold text-[#F5F5F5]">Total leaves: {s.leaves.total}</span>
          <span className="text-[11px] italic text-[#888888]">Late / early cut-offs: in after 10:00, out before 19:00</span>
        </div>
      </ReportSection>

      {children}
    </div>
  );
}
