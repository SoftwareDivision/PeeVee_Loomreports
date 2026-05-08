/**
 * AdminDashboard.tsx
 * Place at: src/pages/AdminDashboard.tsx
 *
 * Mirrors the PPC dashboard (Index.cshtml) layout.
 * Fetches real data from the AdminDashboard API.
 */

import { useState, useEffect } from "react";
import { PieChart, Pie, Cell, Tooltip, ResponsiveContainer } from "recharts";
import { Wallet, Users, Binoculars } from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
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
    <motion.div
      whileHover={{ y: -5 }}
      transition={{ type: "spring", stiffness: 300 }}
    >
      <Card className="border-none shadow-[0_8px_30px_rgb(0,0,0,0.04)] hover:shadow-[0_8px_30px_rgb(0,0,0,0.08)] transition-all duration-300 overflow-hidden relative group">
        <div className={`absolute top-0 right-0 w-24 h-24 -mr-8 -mt-8 rounded-full opacity-[0.03] transition-transform duration-500 group-hover:scale-110 ${colorClass.split(' ')[0]}`} />
        <CardContent className="pt-6 pb-6">
          <div className="flex items-center justify-between">
            <div className="space-y-1">
              <p className="text-sm font-medium text-slate-500 uppercase tracking-wider">{label}</p>
              {isLoading ? (
                <Skeleton className="h-9 w-24" />
              ) : (
                <h4 className="text-3xl font-bold text-slate-900 tracking-tight">{value}</h4>
              )}
            </div>
            <div className={`w-14 h-14 rounded-2xl flex items-center justify-center shadow-sm ${colorClass}`}>
              {icon}
            </div>
          </div>
        </CardContent>
      </Card>
    </motion.div>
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
    <Card className="h-full border-none shadow-[0_8px_30px_rgb(0,0,0,0.04)] overflow-hidden">
      <CardHeader className="pb-4 border-b border-slate-50">
        <div className="flex items-center justify-between gap-3">
          <div>
            <CardTitle className="text-lg font-bold text-slate-800">{title}</CardTitle>
            <p className="text-xs text-slate-400 font-medium">Real-time Metrics</p>
          </div>
          <div className="rounded-xl bg-slate-100/80 px-3 py-1.5 text-xs font-bold text-slate-600 shadow-sm">
            Total {formatChartValue(total)}
          </div>
        </div>
      </CardHeader>
      <CardContent className="pt-6">
        {isLoading ? (
          <div className="flex flex-col items-center justify-center h-[300px] space-y-4">
            <Skeleton className="h-48 w-48 rounded-full" />
            <Skeleton className="h-4 w-3/4" />
          </div>
        ) : (
          <div className="space-y-6">
            <div className="relative h-[240px] flex items-center justify-center">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={data}
                    cx="50%"
                    cy="50%"
                    innerRadius={70}
                    outerRadius={100}
                    dataKey="value"
                    paddingAngle={4}
                    stroke="none"
                    isAnimationActive
                  >
                    {data.map((_, i) => (
                      <Cell key={i} fill={colors[i % colors.length]} className="outline-none" />
                    ))}
                  </Pie>
                  <Tooltip
                    contentStyle={{
                      borderRadius: "16px",
                      border: "none",
                      boxShadow: "0 10px 25px rgba(0,0,0,0.1)",
                      padding: "10px 14px"
                    }}
                    itemStyle={{ fontWeight: 600 }}
                  />
                </PieChart>
              </ResponsiveContainer>

              <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                <div className="text-center">
                  <p className="text-[10px] font-bold uppercase tracking-widest text-slate-400">Total</p>
                  <p className="text-2xl font-black text-slate-800 tracking-tight">{formatChartValue(total)}</p>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 lg:grid-cols-1">
              {data.map((item, index) => {
                const percentage = total > 0 ? (item.value / total) * 100 : 0;
                const color = colors[index % colors.length];

                return (
                  <motion.div
                    key={item.name}
                    initial={{ opacity: 0, x: -10 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ delay: index * 0.1 }}
                    className="group rounded-2xl border border-slate-100 bg-white p-3 hover:border-slate-200 hover:shadow-md transition-all duration-300"
                  >
                    <div className="flex items-center justify-between mb-2">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div 
                          className="h-3 w-3 rounded-full shadow-[0_0_8px_rgba(0,0,0,0.1)]"
                          style={{ backgroundColor: color }}
                        />
                        <span className="truncate text-xs font-bold text-slate-600 uppercase tracking-tight">{item.name}</span>
                      </div>
                      <span className="text-sm font-black text-slate-800">
                        {formatChartValue(item.value)}
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <div className="flex-1 h-1.5 bg-slate-100 rounded-full overflow-hidden">
                        <motion.div 
                          initial={{ width: 0 }}
                          animate={{ width: `${percentage}%` }}
                          transition={{ duration: 1, ease: "easeOut" }}
                          className="h-full rounded-full"
                          style={{ backgroundColor: color }}
                        />
                      </div>
                      <span className="text-[10px] font-bold text-slate-400 w-8 text-right">{percentage.toFixed(0)}%</span>
                    </div>
                  </motion.div>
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
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
        <StatWidget
          label="Advices"
          value={stats.advices}
          icon={<Wallet className="w-6 h-6" />}
          colorClass="bg-emerald-50 text-emerald-600 border-emerald-100"
          isLoading={isLoading}
        />
        <StatWidget
          label="Yarn Requirements"
          value={stats.yarnReqNo}
          icon={<Users className="w-6 h-6" />}
          colorClass="bg-amber-50 text-amber-600 border-amber-100"
          isLoading={isLoading}
        />
        <StatWidget
          label="Warp Program"
          value={stats.warpNo}
          icon={<Binoculars className="w-6 h-6" />}
          colorClass="bg-rose-50 text-rose-600 border-rose-100"
          isLoading={isLoading}
        />
      </div>

      {/* ── Row 2: 3 Donut charts ── */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        <DonutCard title="AVG GLM"   data={glmData}   colors={C_GLM}   isLoading={isLoading} />
        <DonutCard title="AVG GSM"   data={gsmData}   colors={C_GSM}   isLoading={isLoading} />
        <DonutCard title="AVG Count" data={countData} colors={C_COUNT} isLoading={isLoading} />
      </div>

      {/* ── Row 3: AVG Reed Space Percentage table ── */}
      <Card className="border-none shadow-[0_8px_30px_rgb(0,0,0,0.04)] overflow-hidden">
        <CardHeader className="pb-4 border-b border-slate-50 bg-slate-50/50">
          <CardTitle className="text-base font-bold text-slate-800">AVG Reed Space Percentage</CardTitle>
        </CardHeader>
        <CardContent className="pt-6">
          {isLoading ? (
            <Skeleton className="h-24 w-full rounded-2xl" />
          ) : (
            <div className="overflow-x-auto rounded-2xl border border-slate-100">
              <table className="w-full text-center text-sm">
                <thead>
                  <tr className="bg-slate-900 text-white">
                    {(reedSpace ?? []).map((r) => (
                      <th key={r.range} className="px-6 py-4 font-bold text-xs uppercase tracking-widest">
                        {r.range}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-50">
                  <tr className="bg-white hover:bg-slate-50 transition-colors">
                    {(reedSpace ?? []).map((r) => (
                      <td key={r.range} className="px-6 py-6 font-black text-lg text-slate-800">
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


      {/* ── Row 4: Daily Report & Yarn Requirement ── */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-stretch">
        
        {/* Daily Report */}
        <Card className="border-none shadow-[0_8px_30px_rgb(0,0,0,0.04)] overflow-hidden flex flex-col h-[520px]">
          <CardHeader className="pb-4 border-b border-slate-50 bg-slate-50/50">
            <CardTitle className="text-base font-bold text-slate-800">Daily Report Summary</CardTitle>
          </CardHeader>
          <CardContent className="pt-6 flex-1 overflow-y-auto custom-scrollbar">
            {isLoading ? (
              <div className="space-y-4">
                {[1, 2, 3, 4, 5].map(i => <Skeleton key={i} className="h-6 w-full" />)}
              </div>
            ) : (
              <div className="text-sm space-y-0">
                {(dailyReport ?? []).map((row, i) => {
                  if (!row) return null;
                  if ("divider" in row) return <hr key={i} className="my-2 border-border/30" />;

                  const dataRow = row as { label: string; value: string | number; label2?: string; value2?: string | number };

                  if (!dataRow.label2) {
                    return (
                      <div key={i} className="grid grid-cols-4 py-2 border-b border-border/30 last:border-0">
                        <div className="col-span-1 text-xs font-bold text-slate-400 uppercase tracking-tight">{dataRow.label}</div>
                        <div className="col-span-3 text-sm font-black text-slate-800">{dataRow.value ?? "-"}</div>
                      </div>
                    );
                  }

                  return (
                    <div
                      key={i}
                      className="grid grid-cols-2 sm:grid-cols-4 gap-2 py-3 border-b border-slate-50 last:border-0 hover:bg-slate-50/50 transition-colors px-2 rounded-lg"
                    >
                      <div className="text-xs font-bold text-slate-400 uppercase tracking-tight">{dataRow.label}</div>
                      <div className="text-sm font-black text-slate-800">{dataRow.value ?? "-"}</div>
                      <div className="text-xs font-bold text-slate-400 uppercase tracking-tight">{dataRow.label2}</div>
                      <div className="text-sm font-black text-slate-800">{dataRow.value2 ?? "-"}</div>
                    </div>
                  );
                })}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Yarn Requirement */}
        <Card className="border-none shadow-[0_8px_30px_rgb(0,0_0,0.04)] overflow-hidden flex flex-col h-[520px]">
          <CardHeader className="pb-4 border-b border-slate-50 bg-slate-50/50">
            <CardTitle className="text-base font-bold text-slate-800">Yarn Requirement</CardTitle>
          </CardHeader>
          <CardContent className="pt-4 flex-1 overflow-y-auto space-y-3 custom-scrollbar">
            {isLoading ? (
              [1, 2, 3].map(i => <Skeleton key={i} className="h-16 w-full" />)
            ) : (
              (yarnReqList ?? []).map((item, i) => (
                <motion.div
                  key={i}
                  initial={{ opacity: 0, x: 20 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: i * 0.1 }}
                  className="flex items-center gap-4 rounded-xl px-4 py-3 border text-sm text-white shadow-sm"
                  style={{ backgroundColor: i % 2 === 0 ? "#00BCD4" : "#FEB019" }}
                >
                  <div className="flex-1">
                    <p className="text-[10px] uppercase font-bold opacity-80">Yarn Count</p>
                    <p className="font-black text-base">{item?.count}</p>
                  </div>
                  <div className="flex-1">
                    <p className="text-[10px] uppercase font-bold opacity-80">Warp Material</p>
                    <p className="font-black truncate">{item?.material}</p>
                  </div>
                  <div className="text-right">
                    <p className="text-[10px] uppercase font-bold opacity-80">Req.</p>
                    <p className="font-black text-base">{item?.qty}</p>
                  </div>
                </motion.div>
              ))
            )}
            {(!yarnReqList || yarnReqList.length === 0) && !isLoading && (
              <div className="text-center py-10 text-slate-400 italic">No yarn requirements</div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
