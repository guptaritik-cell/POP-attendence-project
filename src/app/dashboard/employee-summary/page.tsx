"use client";

import { useState, useMemo } from "react";
import { useSession } from "next-auth/react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Search, CalendarDays, ClipboardList, Loader2, AlertCircle, Download,
  Users, UserRound, Building2,
} from "lucide-react";
import { GroupSummary } from "@/components/GroupSummary";
import { SummaryReport } from "@/components/SummaryReport";
import { calculationRows } from "@/lib/summaryCalc";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { useAttendanceStore } from "@/lib/store";
import { SYMBOL_META } from "@/lib/attendanceSymbols";

// ── Constants ────────────────────────────────────────────────────────────────
const TEAM_COLORS: Record<string, string> = {
  "Founder":     "#FF4D00",
  "Credit Card": "#FF7A35",
  "Marketplace": "#06b6d4",
  "Design":      "#f59e0b",
  "Analytics":   "#10b981",
  "HR":          "#ef4444",
  "CX":          "#8b5cf6",
  "Finance":     "#f97316",
};

const LEAVE_CODES = Object.values(SYMBOL_META)
  .filter(m => m.category === "leave")
  .map(m => m.code);

// ── API response shape ─────────────────────────────────────────────────────────
interface SummaryResponse {
  success: boolean;
  message?: string;
  employee: { employeeId: string; name: string; team: string; buLead: string };
  range: { from: string; to: string; label: string };
  summary: {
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
  };
  timeMetrics: {
    totalHours: string;
    totalMinutes: number;
    avgHoursPerDay: string;
    avgClockIn: string | null;
    avgClockOut: string | null;
    lateArrivals: number;
    earlyDepartures: number;
    overtimeHours: string;
    overtimeMinutes: number;
    punctualityPercent: number;
    daysWithData: number;
  } | null;
}

// ── Helpers ──────────────────────────────────────────────────────────────────
function initials(name: string) {
  return name.split(" ").slice(0, 2).map(p => p[0]).join("").toUpperCase();
}
function todayISO() {
  return new Date().toISOString().slice(0, 10);
}
function firstOfMonthISO() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-01`;
}

// ── Main page ────────────────────────────────────────────────────────────────
type SummaryMode = "employee" | "team" | "master";

const MODES: { mode: SummaryMode; label: string; Icon: typeof Users }[] = [
  { mode: "employee", label: "Single Employee", Icon: UserRound },
  { mode: "team",     label: "Team Summary",    Icon: Users },
  { mode: "master",   label: "Master Summary",  Icon: Building2 },
];

export default function EmployeeSummaryPage() {
  const [mode, setMode] = useState<SummaryMode>("employee");
  const { data: session } = useSession();
  const isManager = session?.user?.role === "manager";
  // Managers don't get the Team Summary tab.
  const modes = isManager ? MODES.filter(m => m.mode !== "team") : MODES;

  return (
    <div className="flex flex-col min-h-full pb-12">
      <div
        className="sticky top-0 z-20 px-4 sm:px-6 pt-4"
        style={{ background: "#0D0D0D", borderBottom: "1px solid rgba(255,77,0,0.12)" }}
      >
        <div className="flex items-center gap-2 mb-3">
          <ClipboardList size={18} className="text-[#FF4D00]" />
          <h1 className="text-base font-semibold text-[#F5F5F5]">Employee Summary</h1>
        </div>
        <div className="flex gap-1 overflow-x-auto" style={{ scrollbarWidth: "none" }}>
          {modes.map(m => {
            const active = m.mode === mode;
            return (
              <button
                key={m.mode}
                onClick={() => setMode(m.mode)}
                className="relative flex items-center gap-1.5 px-4 py-2.5 text-[13px] font-medium whitespace-nowrap flex-shrink-0 transition-colors"
                style={{ color: active ? "#F5F5F5" : "#666666", background: "transparent", border: "none", cursor: "pointer" }}
              >
                <m.Icon size={14} />
                {m.label}
                {active && (
                  <motion.div
                    layoutId="summary-tab-underline"
                    className="absolute bottom-0 left-0 right-0 h-[2px] rounded-t"
                    style={{ background: "linear-gradient(90deg, #FF4D00, #FF7A35)" }}
                    transition={{ type: "spring", stiffness: 500, damping: 38 }}
                  />
                )}
              </button>
            );
          })}
        </div>
      </div>

      {mode === "employee"
        ? <SingleEmployeeSummary key="employee" />
        : <GroupSummary key={mode} scope={mode} />}
    </div>
  );
}

// ── Single Employee ──────────────────────────────────────────────────────────
function SingleEmployeeSummary() {
  const { monthData } = useAttendanceStore();

  // Employee picker
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<{ employeeId: string; name: string; team: string } | null>(null);
  const [showDropdown, setShowDropdown] = useState(false);

  // Date range
  const [fromDate, setFromDate] = useState(firstOfMonthISO());
  const [toDate, setToDate]     = useState(todayISO());

  // Result state
  const [loading, setLoading] = useState(false);
  const [error, setError]     = useState("");
  const [result, setResult]   = useState<SummaryResponse | null>(null);

  // Autocomplete from the currently loaded month
  const suggestions = useMemo(() => {
    if (!monthData || query.trim().length < 1) return [];
    const q = query.toLowerCase();
    return monthData.records
      .filter(r => r.name.toLowerCase().includes(q) || r.employeeId.toLowerCase().includes(q))
      .slice(0, 8);
  }, [monthData, query]);

  function selectEmployee(r: { employeeId: string; name: string; team: string }) {
    setSelected({ employeeId: r.employeeId, name: r.name, team: r.team });
    setQuery(r.name);
    setShowDropdown(false);
  }

  function handleQueryChange(v: string) {
    setQuery(v);
    setShowDropdown(true);
    if (!v.trim()) setSelected(null);
  }

  const canGenerate = !!selected && !!fromDate && !!toDate && !loading;

  async function handleGenerate() {
    if (!selected) { setError("Please select an employee first."); return; }
    if (!fromDate || !toDate) { setError("Please choose both a from and to date."); return; }
    if (toDate < fromDate) { setError("The 'to' date cannot be earlier than the 'from' date."); return; }

    setLoading(true);
    setError("");
    setResult(null);
    try {
      const params = new URLSearchParams({
        employeeId: selected.employeeId,
        from: fromDate,
        to: toDate,
      });
      const res  = await fetch(`/api/attendance/summary?${params.toString()}`);
      const data = await res.json();
      if (!res.ok || !data.success) {
        setError(data.message ?? "Failed to generate summary.");
        return;
      }
      setResult(data as SummaryResponse);
    } catch {
      setError("Network error — please try again.");
    } finally {
      setLoading(false);
    }
  }

  async function downloadReportXlsx() {
    if (!result) return;
    const { downloadReport } = await import("@/lib/reportXlsx");
    const { employee, range, summary, timeMetrics } = result;
    const safeName = employee.name.replace(/[^a-z0-9]+/gi, "_");
    downloadReport(
      {
        kind: "employee",
        identity: { id: employee.employeeId, name: employee.name, team: employee.team, buLead: employee.buLead },
        range,
        summary,
        timeMetrics,
      },
      `${safeName}_Attendance_Report_${range.from}_to_${range.to}.xlsx`,
    );
  }

  function downloadCSV() {
    if (!result) return;
    const { employee, range, summary, timeMetrics } = result;
    const esc = (v: string | number) => {
      const s = String(v);
      return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    };
    const rows: (string | number)[][] = [
      ["Employee Summary"],
      [],
      ["Employee ID", employee.employeeId],
      ["Name",        employee.name],
      ["Team",        employee.team],
      ["BU Lead",     employee.buLead],
      ["Date Range",  range.label],
      ["From",        range.from],
      ["To",          range.to],
      [],
      ["Metric", "Value"],
      ["Present",            summary.present],
      ["WFH",                summary.wfh],
      ["WFH %",              `${summary.wfhPercent}%`],
      ["Half Days",          summary.halfDay],
      ["Absent",             summary.absent],
      ["Absent %",           `${summary.absentPercent}%`],
      ...LEAVE_CODES.map(code => [
        `${SYMBOL_META[code].fullName} (${code})`,
        summary.leaves[code] ?? 0,
      ] as [string, number]),
      ["Total Leaves",       summary.leaves.total],
      ["Week Offs",          summary.weekOff],
      ["Holidays",           summary.holiday],
      ["Working Days",       summary.workingDays],
      ["Attendance %",       `${summary.attendancePercent}%`],
    ];
    if (timeMetrics) {
      rows.push(
        [],
        ["Time & Punctuality", `(based on ${timeMetrics.daysWithData} days with clock data)`],
        ["Total Hours",       timeMetrics.totalHours],
        ["Avg Hours / Day",   timeMetrics.avgHoursPerDay],
        ["Avg Clock-In",      timeMetrics.avgClockIn ?? "—"],
        ["Avg Clock-Out",     timeMetrics.avgClockOut ?? "—"],
        ["Late Arrivals",     timeMetrics.lateArrivals],
        ["Early Departures",  timeMetrics.earlyDepartures],
        ["Punctuality %",     `${timeMetrics.punctualityPercent}%`],
        ["Overtime",          timeMetrics.overtimeHours],
      );
    }
    rows.push([], ["How it's calculated"], ["Metric", "Formula", "Calculation", "Result"], ...calculationRows(summary, timeMetrics));
    const csv  = rows.map(r => r.map(esc).join(",")).join("\n");
    const blob = new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8;" });
    const url  = URL.createObjectURL(blob);
    const a    = document.createElement("a");
    a.href     = url;
    const safeName = employee.name.replace(/[^a-z0-9]+/gi, "-").toLowerCase();
    a.download = `summary-${safeName}-${range.from}_to_${range.to}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  const dateInputClass =
    "h-9 px-3 text-sm rounded-md bg-[#181818] border border-[rgba(255,77,0,0.3)] text-[#F5F5F5] " +
    "focus:border-[#FF4D00] focus:outline-none focus:ring-1 focus:ring-[#FF4D00] [color-scheme:dark]";

  return (
    <>
      {/* ── Controls ── */}
      <div className="px-4 sm:px-6 py-4" style={{ borderBottom: "1px solid rgba(255,77,0,0.08)" }}>
        <div className="flex flex-wrap items-end gap-3">
          {/* Employee search */}
          <div className="flex flex-col gap-1.5">
            <label className="text-[11px] font-medium text-[#888888]">Employee</label>
            <div className="relative w-full sm:w-64">
              <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#888888]" />
              <Input
                value={query}
                onChange={e => handleQueryChange(e.target.value)}
                onFocus={() => setShowDropdown(true)}
                onBlur={() => setTimeout(() => setShowDropdown(false), 150)}
                placeholder="Search by name or Employee ID…"
                className="h-9 pl-9 text-sm bg-[#181818] border-[rgba(255,77,0,0.3)] text-[#F5F5F5] placeholder:text-[#555] focus:border-[#FF4D00] focus:ring-1 focus:ring-[#FF4D00]"
              />
              <AnimatePresence>
                {showDropdown && suggestions.length > 0 && (
                  <motion.div
                    initial={{ opacity: 0, y: -6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -6 }}
                    transition={{ duration: 0.15 }}
                    className="absolute top-full mt-1 left-0 right-0 rounded-xl overflow-hidden z-50"
                    style={{ background: "#181818", border: "1px solid rgba(255,77,0,0.3)", boxShadow: "0 8px 24px rgba(0,0,0,0.4)" }}
                  >
                    {suggestions.map(r => (
                      <button
                        key={r.employeeId}
                        onMouseDown={() => selectEmployee(r)}
                        className="w-full flex items-center gap-3 px-4 py-2.5 text-left hover:bg-[rgba(255,77,0,0.1)] transition-colors"
                      >
                        <div
                          className="w-7 h-7 rounded-full flex items-center justify-center text-white text-[10px] font-bold flex-shrink-0"
                          style={{ background: TEAM_COLORS[r.team] ?? "#FF4D00" }}
                        >
                          {initials(r.name)}
                        </div>
                        <div>
                          <p className="text-sm text-[#F5F5F5]">{r.name}</p>
                          <p className="text-[11px] text-[#888888]">{r.employeeId} · {r.team}</p>
                        </div>
                      </button>
                    ))}
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </div>

          {/* From date */}
          <div className="flex flex-col gap-1.5">
            <label className="text-[11px] font-medium text-[#888888]">From date</label>
            <input
              type="date"
              value={fromDate}
              max={toDate || undefined}
              onChange={e => setFromDate(e.target.value)}
              className={dateInputClass}
            />
          </div>

          {/* To date */}
          <div className="flex flex-col gap-1.5">
            <label className="text-[11px] font-medium text-[#888888]">To date</label>
            <input
              type="date"
              value={toDate}
              min={fromDate || undefined}
              onChange={e => setToDate(e.target.value)}
              className={dateInputClass}
            />
          </div>

          {/* Generate */}
          <Button
            onClick={handleGenerate}
            disabled={!canGenerate}
            className="h-9 px-5 rounded-md text-white font-semibold text-sm border-0 disabled:opacity-50"
            style={{ background: "radial-gradient(circle at 35% 35%, #FF7A35 0%, #FF4D00 55%, #CC1F00 100%)" }}
          >
            {loading ? (
              <span className="flex items-center gap-2"><Loader2 size={14} className="animate-spin" /> Generating…</span>
            ) : "Generate Summary"}
          </Button>
        </div>

        {!monthData && (
          <p className="text-[11px] text-[#888888] mt-2">
            Loading employee suggestions… you can also type an Employee ID directly.
          </p>
        )}
      </div>

      {/* ── Body ── */}
      <div className="px-4 sm:px-6 pt-6">
        {error && (
          <div
            className="flex items-center gap-2 px-4 py-3 rounded-xl mb-5"
            style={{ background: "rgba(220,38,38,0.1)", border: "1px solid rgba(220,38,38,0.3)" }}
          >
            <AlertCircle size={16} className="text-[#f87171]" />
            <span className="text-sm text-[#f87171]">{error}</span>
          </div>
        )}

        {!result && !error && !loading && (
          <div className="flex flex-col items-center justify-center py-24 gap-4">
            <div className="w-16 h-16 rounded-full flex items-center justify-center" style={{ background: "rgba(255,77,0,0.12)" }}>
              <CalendarDays size={28} className="text-[#FF4D00]" />
            </div>
            <p className="text-sm text-[#888888]">Select an employee and a date range, then generate the summary.</p>
          </div>
        )}

        {result && (
          <motion.div
            key={`${result.employee.employeeId}-${result.range.from}-${result.range.to}`}
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.25 }}
          >
            <SummaryReport
              kind="employee"
              title={result.employee.name}
              infoLine={`Employee ID: ${result.employee.employeeId}     |     Team: ${result.employee.team}     |     BU Lead: ${result.employee.buLead || "—"}     |     Attendance summary`}
              range={result.range}
              summary={result.summary}
              timeMetrics={result.timeMetrics}
              actions={
                <>
                  <Button
                    onClick={downloadCSV}
                    className="h-9 px-4 rounded-md text-sm font-medium border border-[rgba(255,77,0,0.3)] bg-[#181818] text-[#F5F5F5] hover:bg-[rgba(255,77,0,0.1)]"
                  >
                    <Download size={14} className="mr-2" />
                    CSV
                  </Button>
                  <Button
                    onClick={downloadReportXlsx}
                    className="h-9 px-4 rounded-md text-sm font-semibold text-white border-0"
                    style={{ background: "linear-gradient(135deg, #FF4D00, #FF7A35)" }}
                  >
                    <Download size={14} className="mr-2" />
                    Download Report (.xlsx)
                  </Button>
                </>
              }
            />
          </motion.div>
        )}
      </div>
    </>
  );
}
