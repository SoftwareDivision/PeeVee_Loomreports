/**
 * AdminDashboard.tsx
 * Place at: src/pages/AdminDashboard.tsx
 *
 * Mirrors the PPC dashboard (Index.cshtml) layout.
 * Fetches real data from the AdminDashboard API.
 */

import { useState, useEffect } from "react";
import {
  PieChart, Pie, Cell, Tooltip,
  BarChart, Bar, XAxis, YAxis, CartesianGrid, ResponsiveContainer,
} from "recharts";
import { Wallet, Users, Binoculars } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import * as adminService from "@/services/adminDashboardService";

// ─── TYPES ────────────────────────────────────────────────────────────────────

type DailyRow =
  | { divider: true }
  | { label: string; value: string | number; label2?: string; value2?: string | number };

// ─── COLORS ───────────────────────────────────────────────────────────────────

const C_GLM   = ["#008FFB","#00E396","#FEB019","#FF4560","#775DD0","#546E7A","#26a69a","#D10CE8"];
const C_GSM   = ["#FF4560","#775DD0","#546E7A","#26a69a","#D10CE8","#008FFB","#00E396","#FEB019"];
const C_COUNT = ["#26a69a","#D10CE8","#008FFB","#FF4560","#775DD0","#546E7A","#00E396","#FEB019"];
const C_BAR   = ["#008FFB","#00E396","#FEB019","#FF4560","#775DD0"];

const formatChartValue = (value: number) =>
  Number.isInteger(value) ? `${value}` : value.toFixed(2);

// ─── SUB-COMPONENTS ───────────────────────────────────────────────────────────

function StatWidget({
  label,
  value,
  icon,
  colorClass,
  isLoading,
}: {
  label: string;
  value: number | string;
  icon: React.ReactNode;
  colorClass: string;
  isLoading: boolean;
}) {
  return (
    <Card>
      <CardContent className="pt-5">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-sm text-muted-foreground mb-1">{label}</p>
            {isLoading ? (
              <Skeleton className="h-8 w-20" />
            ) : (
              <h4 className="text-2xl font-bold">{value}</h4>
            )}
          </div>
          <div className={`w-12 h-12 rounded-xl flex items-center justify-center ${colorClass}`}>
            {icon}
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

function DonutCard({
  title,
  data,
  colors,
  isLoading,
}: {
  title: string;
  data: { name: string; value: number }[];
  colors: string[];
  isLoading: boolean;
}) {
  const total = data.reduce((sum, item) => sum + item.value, 0);

  return (
    <Card className="h-full overflow-hidden border-slate-200/80 shadow-[0_14px_40px_rgba(15,23,42,0.06)]">
      <CardHeader className="pb-2">
        <div className="flex items-start justify-between gap-3">
          <div>
            <CardTitle className="text-base">{title}</CardTitle>
            <p className="mt-1 text-xs text-slate-500">Live PPC composition</p>
          </div>
          <div className="rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-xs font-semibold text-slate-700">
            Total {formatChartValue(total)}
          </div>
        </div>
      </CardHeader>
      <CardContent className="pt-2">
        {isLoading ? (
          <div className="flex items-center justify-center h-[220px]">
            <Skeleton className="h-40 w-40 rounded-full" />
          </div>
        ) : (
          <div className="grid grid-cols-1 items-center gap-3 xl:grid-cols-[1.05fr_0.95fr]">
            <div className="relative h-[220px]">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <defs>
                    <filter id={`donut-shadow-${title.replace(/\s+/g, "-")}`} x="-20%" y="-20%" width="140%" height="140%">
                      <feDropShadow dx="0" dy="10" stdDeviation="10" floodColor="#0f172a" floodOpacity="0.10" />
                    </filter>
                  </defs>
                  <Pie
                    data={data}
                    cx="50%"
                    cy="50%"
                    innerRadius={58}
                    outerRadius={86}
                    dataKey="value"
                    paddingAngle={2}
                    stroke="#ffffff"
                    strokeWidth={5}
                    isAnimationActive
                    filter={`url(#donut-shadow-${title.replace(/\s+/g, "-")})`}
                  >
                    {data.map((_, i) => (
                      <Cell key={i} fill={colors[i % colors.length]} />
                    ))}
                  </Pie>
                  <Tooltip
                    formatter={(value: number) => formatChartValue(Number(value))}
                    contentStyle={{
                      borderRadius: "14px",
                      border: "1px solid #e2e8f0",
                      boxShadow: "0 14px 30px rgba(15, 23, 42, 0.10)",
                    }}
                  />
                </PieChart>
              </ResponsiveContainer>

              <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                <div className="flex h-[88px] w-[88px] flex-col items-center justify-center rounded-full border border-slate-200/80 bg-white/95 shadow-[0_10px_30px_rgba(15,23,42,0.08)] backdrop-blur">
                  <span className="text-[10px] font-semibold uppercase tracking-[0.18em] text-slate-400">Total</span>
                  <span className="mt-1 text-lg font-bold text-slate-900">{formatChartValue(total)}</span>
                </div>
              </div>
            </div>

            <div className="space-y-3">
              {data.map((item, index) => {
                const percentage = total > 0 ? (item.value / total) * 100 : 0;

                return (
                  <div
                    key={item.name}
                    className="rounded-2xl border border-slate-200/80 bg-slate-50/70 px-3 py-2 shadow-[inset_0_1px_0_rgba(255,255,255,0.8)]"
                  >
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex min-w-0 items-center gap-2">
                        <span
                          className="h-3 w-3 shrink-0 rounded-full ring-4 ring-white"
                          style={{ backgroundColor: colors[index % colors.length] }}
                        />
                        <span className="truncate text-sm font-medium text-slate-700">{item.name}</span>
                      </div>
                      <span className="shrink-0 text-sm font-bold text-slate-900">
                        {formatChartValue(item.value)}
                      </span>
                    </div>
                    <div className="mt-2 flex items-center justify-between text-xs text-slate-500">
                      <span>{percentage.toFixed(1)}% share</span>
                      <span>{title.replace("AVG ", "")}</span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

// ─── MAIN PAGE ────────────────────────────────────────────────────────────────

export default function AdminDashboard() {
  const [isLoading, setIsLoading] = useState(true);
  const [stats, setStats] = useState({ advices: 0, yarnReqNo: 0, warpNo: 0 });
  const [glmData, setGlmData] = useState<{ name: string; value: number }[]>([]);
  const [gsmData, setGsmData] = useState<{ name: string; value: number }[]>([]);
  const [countData, setCountData] = useState<{ name: string; value: number }[]>([]);
  const [reedSpace, setReedSpace] = useState<{ range: string; pct: number }[]>([]);
  const DEFAULT_DAILY_ROWS: DailyRow[] = [
    { label: "Avg EPI", value: "-", label2: "Upto date EPI", value2: "-" },
    { label: "Avg PPI", value: "-", label2: "Upto date PPI", value2: "-" },
    { label: "Avg RPM", value: "-", label2: "Upto date Avg RPM", value2: "-" },
    { label: "Avg Efficiency", value: "-", label2: "Upto date Avg Efficiency", value2: "-" },
    { divider: true },
    { label: "Weaving Prod", value: "-", label2: "Upto date Wvg Prod", value2: "-" },
    { label: "Prod Sq. mtr", value: "-", label2: "Upto date Prod sq. mtr", value2: "-" },
    { label: "Sizing Prod", value: "-", label2: "Sizing Avg Prod", value2: "-" },
    { label: "Warping set length", value: "-", label2: "Avg Warp set length", value2: "-" },
    { label: "Pick n Pick Lycra Running Looms", value: "-", label2: "Full Lycra Running Looms", value2: "-" },
    { label: "Jaquard Running Looms", value: "-", label2: "Non-Jaquard Running Looms", value2: "-" },
    { label: "Running Export Looms", value: "-" }
  ];

  const [dailyReport, setDailyReport] = useState<DailyRow[]>(DEFAULT_DAILY_ROWS);
  const [yarnReqList, setYarnReqList] = useState<{ count: string; material: string; qty: string }[]>([]);

  useEffect(() => {
    async function fetchData() {
      try {
        adminService.clearDashboardSummaryCache();

        const [
          advices,
          yarnReqNo,
          warpNo,
          glm,
          gsm,
          count,
          reed,
          daily,
          yarnList
        ] = await Promise.all([
          adminService.getAdvicesCount(),
          adminService.getYarnRequirementsCount(),
          adminService.getWarpProgramCount(),
          adminService.getGLMData(),
          adminService.getGSMData(),
          adminService.getCountData(),
          adminService.getReedSpacePercentage(),
          adminService.getDailyReport(),
          adminService.getYarnRequirementList()
        ]);

        console.log("Daily Report API response:", daily);

        setStats({ advices, yarnReqNo, warpNo });
        setGlmData(glm);
        setGsmData(gsm);
        setCountData(count);
        setReedSpace(reed);
        setYarnReqList(yarnList);

        // Map daily report object to rows
        const dailyRows: DailyRow[] = [
          { label: "Avg EPI", value: daily?.avgepi ?? "-", label2: "Upto date EPI", value2: daily?.uptodateepi ?? "-" },
          { label: "Avg PPI", value: daily?.avgppi ?? "-", label2: "Upto date PPI", value2: daily?.uptodateppi ?? "-" },
          { label: "Avg RPM", value: daily?.avgrpm ?? "-", label2: "Upto date Avg RPM", value2: daily?.uptodaterpm ?? "-" },
          { label: "Avg Efficiency", value: daily?.avgeff ?? "-", label2: "Upto date Avg Efficiency", value2: daily?.uptodateeff ?? "-" },
          { divider: true },
          { label: "Weaving Prod", value: daily?.wrgprod ?? "-", label2: "Upto date Wvg Prod", value2: daily?.uptodatewrgprod ?? "-" },
          { label: "Prod Sq. mtr", value: daily?.prodsqmtr ?? "-", label2: "Upto date Prod sq. mtr", value2: daily?.uptodateprodsqmtr ?? "-" },
          { label: "Sizing Prod", value: daily?.sizingprod ?? "-", label2: "Sizing Avg Prod", value2: daily?.sizingavgprod ?? "-" },
          { label: "Warping set length", value: daily?.warpsetlength ?? "-", label2: "Avg Warp set length", value2: daily?.avgwarpsetlength ?? "-" },
          { label: "Pick n Pick Lycra Running Looms", value: daily?.pnplrlooom ?? "-", label2: "Full Lycra Running Looms", value2: daily?.flrloom ?? "-" },
          { label: "Jaquard Running Looms", value: daily?.jrlloom ?? "-", label2: "Non-Jaquard Running Looms", value2: daily?.njrloom ?? "-" },
          { label: "Running Export Looms", value: daily?.rel ?? "-" }
        ];
        setDailyReport(dailyRows);
      } catch (error) {
        console.error("Error fetching dashboard data:", error);
      } finally {
        setIsLoading(false);
      }
    }
    fetchData();
  }, []);

  const today = new Date().toLocaleDateString("en-IN", {
    weekday: "long",
    year: "numeric",
    month: "long",
    day: "numeric",
  });

  // Prepare bar chart data from yarnReqList if needed, 
  // or use a separate endpoint. For now, we'll derive it from the list
  const yarnBarData = (yarnReqList ?? []).map(item => ({
    name: `${item.material} ${item.count}`,
    req: parseFloat(item.qty.replace(/[^\d.]/g, '')) || 0
  }));

  return (
    <div className="p-6 space-y-6">

      {/* Page header */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold tracking-tight">Admin Dashboard</h2>
          <p className="text-sm text-muted-foreground">{today}</p>
        </div>
        <span className="text-xs bg-blue-50 text-blue-600 border border-blue-200 px-3 py-1 rounded-full font-medium">
          Live · PPC Data
        </span>
      </div>

      {/* ── Row 1: Top 3 stat widgets ── */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <StatWidget
          label="Advices"
          value={stats.advices}
          icon={<Wallet className="w-5 h-5" />}
          colorClass="bg-green-100 text-green-600"
          isLoading={isLoading}
        />
        <StatWidget
          label="Yarn Requirements"
          value={stats.yarnReqNo}
          icon={<Users className="w-5 h-5" />}
          colorClass="bg-yellow-100 text-yellow-600"
          isLoading={isLoading}
        />
        <StatWidget
          label="Warp Program"
          value={stats.warpNo}
          icon={<Binoculars className="w-5 h-5" />}
          colorClass="bg-red-100 text-red-600"
          isLoading={isLoading}
        />
      </div>

      {/* ── Row 2: 3 Donut charts ── */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <DonutCard title="AVG GLM"   data={glmData}   colors={C_GLM}   isLoading={isLoading} />
        <DonutCard title="AVG GSM"   data={gsmData}   colors={C_GSM}   isLoading={isLoading} />
        <DonutCard title="AVG Count" data={countData} colors={C_COUNT} isLoading={isLoading} />
      </div>

      {/* ── Row 3: AVG Reed Space Percentage table ── */}
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-base">AVG Reed Space Percentage</CardTitle>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <Skeleton className="h-20 w-full" />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-center text-sm border border-border rounded-lg overflow-hidden">
                <thead>
                  <tr
                    className="text-white"
                    style={{ backgroundColor: "rgba(0, 143, 251, 0.85)" }}
                  >
                    {(reedSpace ?? []).map((r) => (
                      <th key={r.range} className="px-6 py-3 font-medium">
                        {r.range}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  <tr className="border-t">
                    {(reedSpace ?? []).map((r) => (
                      <td key={r.range} className="px-6 py-4 font-bold">
                        {r.pct.toFixed(2)}%
                      </td>
                    ))}
                  </tr>
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      {/* ── Row 4: Daily Report + Yarn Requirement ── */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">

        {/* Daily Report */}
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base">Daily Report</CardTitle>
          </CardHeader>
          <CardContent>
            {isLoading ? (
              <div className="space-y-4">
                {[1, 2, 3, 4, 5].map(i => <Skeleton key={i} className="h-6 w-full" />)}
              </div>
            ) : (
              <div className="text-sm space-y-0">
                {(dailyReport ?? []).map((row, i) => {
                  if (!row) return null;
                  
                  if ("divider" in row) {
                    return <hr key={i} className="my-2 border-border/30" />;
                  }

                  // At this point, row must be the data row type
                  const dataRow = row as { label: string; value: string | number; label2?: string; value2?: string | number };

                  // Handle single field rows (like Running Export Looms)
                  if (!dataRow.label2) {
                    return (
                      <div
                        key={i}
                        className="grid grid-cols-4 py-2 border-b border-border/30 last:border-0"
                      >
                        <div className="col-span-1 text-sm text-muted-foreground">{dataRow.label}</div>
                        <div className="col-span-3 text-sm font-normal text-foreground">{dataRow.value ?? "-"}</div>
                      </div>
                    );
                  }

                  return (
                    <div
                      key={i}
                      className="grid grid-cols-4 gap-x-2 py-2 border-b border-border/30 last:border-0"
                    >
                      <div className="col-span-1 text-sm text-muted-foreground">{dataRow.label}</div>
                      <div className="col-span-1 text-sm font-normal text-foreground">{dataRow.value ?? "-"}</div>
                      <div className="col-span-1 text-sm text-muted-foreground">{dataRow.label2}</div>
                      <div className="col-span-1 text-sm font-normal text-foreground">{dataRow.value2 ?? "-"}</div>
                    </div>
                  );
                })}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Yarn Requirement */}
        <Card className="flex flex-col">
          <CardHeader className="pb-2 border-b">
            <CardTitle className="text-base">Yarn Requirement</CardTitle>
          </CardHeader>

          {/* Alternating info/warning cards */}
          <CardContent
            className="pt-4 flex-1 overflow-y-auto space-y-3"
            style={{ maxHeight: 280 }}
          >
            {isLoading ? (
              [1, 2, 3].map(i => <Skeleton key={i} className="h-16 w-full" />)
            ) : (
              (yarnReqList ?? []).map((item, i) => (
                <div
                  key={i}
                  className="flex items-center gap-4 rounded-xl px-4 py-3 border text-sm text-white"
                  style={{ backgroundColor: i % 2 === 0 ? "#00BCD4" : "#FEB019" }}
                >
                  <div className="flex-1">
                    <p className="text-xs opacity-80">Yarn Count</p>
                    <p className="font-semibold">{item?.count}</p>
                  </div>
                  <div className="flex-1">
                    <p className="text-xs opacity-80">Warp Material</p>
                    <p className="font-semibold">{item?.material}</p>
                  </div>
                  <div className="flex-1 text-right">
                    <p className="text-xs opacity-80">Yarn Requirement</p>
                    <p className="font-semibold">{item?.qty}</p>
                  </div>
                </div>
              ))
            )}
          </CardContent>

        </Card>

      </div>
    </div>
  );
}
