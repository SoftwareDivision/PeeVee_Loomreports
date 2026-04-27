const fs = require('fs');
const path = require('path');

const filePath = path.join(__dirname, 'src', 'pages', 'reports', 'GroupWiseReport.tsx');
let content = fs.readFileSync(filePath, 'utf8');

const startMarker = '{/* PRINT VIEW - Compact 4-Table Row Layout */}';
const endMarker = ') : null;\n\n  return (';

const startIndex = content.indexOf(startMarker);
const endIndex = content.indexOf(endMarker, startIndex);

if (startIndex === -1 || endIndex === -1) {
  console.error("Could not find markers.");
  process.exit(1);
}

const newPrintView = `{/* PRINT VIEW - 2 Column Layout (Groups Left, Summaries Right) */}
      <div className="hidden print:flex print:flex-row print:gap-4 print:overflow-visible">
        <style dangerouslySetInnerHTML={{
          __html: \`
          @media print {
            * { overflow: visible !important; -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; box-sizing: border-box !important; }
            body, html { height: auto !important; overflow: visible !important; margin: 0 !important; padding: 0 !important; }
            .print\\\\:flex { display: flex !important; }
            .break-inside-avoid { break-inside: avoid !important; }
            @page { size: landscape !important; margin: 0.1cm !important; }
            .print-text { font-size: 5.5pt !important; }
            .print-table { border-collapse: collapse; width: 100%; border: 0.5pt solid black; }
            .print-table th, .print-table td { border: 0.5pt solid black; padding: 1px 2px; line-height: 1.1; }
            .space-y-6 > * + * { margin-top: 0 !important; }
            [class*="ReportContainer"] div.print\\\\:block, [class*="ReportContainer"] div.print\\\\:flex { margin-top: 0.1cm !important; }
          }
        \`}} />

        {/* Left Column: Global Remarks + Groups Grid */}
        <div className="flex-1 flex flex-col gap-2">
          {/* Global Remarks Row */}
          {data?.remarks && (
            <div className="border border-black px-2 py-1 print-text leading-tight w-full bg-gray-50/50 flex gap-2">
              <span className="font-bold uppercase text-[6.5pt]">Remarks:</span> 
              <span className="text-[6.5pt] italic">{data.remarks}</span>
            </div>
          )}

          {/* Groups Grid - 2 Groups per row to fit the left column */}
          <div className="grid grid-cols-2 gap-x-1 gap-y-1">
            {data?.groups.map((group, idx) => (
              <div key={group.groupId || idx} className="grid grid-cols-2 gap-0.5 border border-black/20 p-0.5 relative break-inside-avoid">
                <div className="absolute top-[-4px] left-1 bg-white px-1 print-text font-bold z-10 border border-black leading-none">
                  {group.groupName} ({group.loomRanges})
                </div>

                {/* Table 1: Shift Matrix */}
                <table className="print-table print-text mt-1.5">
                  <thead>
                    <tr className="bg-gray-50">
                      <th className="w-12"></th>
                      <th className="text-center">A</th>
                      <th className="text-center">B</th>
                      <th className="text-center">C</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td className="font-medium bg-gray-50">Total Mtrs</td>
                      <td className="text-right">{group.shiftA.production.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                      <td className="text-right">{group.shiftB.production.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                      <td className="text-right">{group.shiftC.production.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                    </tr>
                    <tr>
                      <td className="font-medium bg-gray-50">Efficiency</td>
                      <td className="text-right">{group.shiftA.efficiency.toFixed(2)}</td>
                      <td className="text-right">{group.shiftB.efficiency.toFixed(2)}</td>
                      <td className="text-right">{group.shiftC.efficiency.toFixed(2)}</td>
                    </tr>
                    <tr>
                      <td className="font-medium bg-gray-50">Loss Eff</td>
                      <td className="text-right">{group.shiftA.lossEfficiency.toFixed(2)}</td>
                      <td className="text-right">{group.shiftB.lossEfficiency.toFixed(2)}</td>
                      <td className="text-right">{group.shiftC.lossEfficiency.toFixed(2)}</td>
                    </tr>
                    <tr className="bg-gray-100 font-bold">
                      <td>Total</td>
                      <td className="text-right">{group.shiftA.totalEfficiency.toFixed(2)}</td>
                      <td className="text-right">{group.shiftB.totalEfficiency.toFixed(2)}</td>
                      <td className="text-right">{group.shiftC.totalEfficiency.toFixed(2)}</td>
                    </tr>
                  </tbody>
                </table>

                {/* Table 2: Group Summary Metrics */}
                <table className="print-table print-text mt-1.5">
                  <thead>
                    <tr className="bg-gray-50">
                      <th className="text-left w-14">Metric</th>
                      <th className="text-right">Today</th>
                      <th className="text-right">Upto Date</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td className="font-medium">Total Mtr</td>
                      <td className="text-right font-bold">{group.totalMeters.today.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                      <td className="text-right">{group.totalMeters.upToDate.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                    </tr>
                    <tr>
                      <td className="font-medium">Avg Effi</td>
                      <td className="text-right font-bold">{group.averageEfficiency.today.toFixed(2)}</td>
                      <td className="text-right">{group.averageEfficiency.upToDate.toFixed(2)}</td>
                    </tr>
                    <tr>
                      <td className="font-medium">Avg EPI</td>
                      <td className="text-right font-bold">{group.avgEPI.today.toFixed(2)}</td>
                      <td className="text-right">{group.avgEPI.upToDate.toFixed(2)}</td>
                    </tr>
                    <tr>
                      <td className="font-medium">Avg Pick</td>
                      <td className="text-right font-bold">{group.avgPick.today.toFixed(2)}</td>
                      <td className="text-right">{group.avgPick.upToDate.toFixed(2)}</td>
                    </tr>
                    <tr>
                      <td className="font-medium">Avg RPM</td>
                      <td className="text-right font-bold">{group.avgRPM.today.toFixed(2)}</td>
                      <td className="text-right">{group.avgRPM.upToDate.toFixed(2)}</td>
                    </tr>
                  </tbody>
                </table>
              </div>
            ))}
          </div>
        </div>

        {/* Right Column: Summaries Vertical Stack */}
        <div className="w-[30%] min-w-[250px] flex flex-col gap-1.5 break-inside-avoid">
          {/* 1. Shift Summary */}
          <table className="print-table print-text">
            <thead>
              <tr className="bg-gray-200">
                <th className="text-left w-6">Shift</th>
                <th className="text-right">Today's Prod</th>
                <th className="text-right">Upto Date Prod</th>
                <th className="text-right">Today Effi</th>
                <th className="text-right">Upto Dt Effi</th>
              </tr>
            </thead>
            <tbody>
              {data?.shiftSummary.map(s => (
                <tr key={s}>
                  <td className="font-bold text-center bg-gray-50">{s.shift}</td>
                  <td className="text-right">{s.production.today.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                  <td className="text-right">{s.production.upToDate.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                  <td className="text-right font-bold">{s.efficiency.today.toFixed(2)}</td>
                  <td className="text-right">{s.efficiency.upToDate.toFixed(2)}</td>
                </tr>
              ))}
              <tr className="bg-gray-100 font-bold">
                <td className="text-center">Total</td>
                <td className="text-right">{(data?.shiftSummary.reduce((acc, s) => acc + s.production.today, 0) || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                <td className="text-right">{(data?.shiftSummary.reduce((acc, s) => acc + s.production.upToDate, 0) || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                <td className="text-right">{(data?.shiftSummary.reduce((acc, s) => acc + s.efficiency.today, 0) / (data?.shiftSummary.length || 1) || 0).toFixed(2)}</td>
                <td className="text-right">{(data?.shiftSummary.reduce((acc, s) => acc + s.efficiency.upToDate, 0) / (data?.shiftSummary.length || 1) || 0).toFixed(2)}</td>
              </tr>
            </tbody>
          </table>

          {/* 2. Plant Averages */}
          <table className="print-table print-text">
            <thead>
              <tr className="bg-gray-200">
                <th className="text-left">Plant Averages</th>
                <th className="text-right">Today's</th>
                <th className="text-right">Upto Date</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td className="font-medium bg-gray-50">Avg Pick</td>
                <td className="text-right font-bold">{data?.plantAvg.avgPick.today.toFixed(2)}</td>
                <td className="text-right">{data?.plantAvg.avgPick.upToDate.toFixed(2)}</td>
              </tr>
              <tr>
                <td className="font-medium bg-gray-50">Avg EPI</td>
                <td className="text-right font-bold">{data?.plantAvg.avgEPI.today.toFixed(2)}</td>
                <td className="text-right">{data?.plantAvg.avgEPI.upToDate.toFixed(2)}</td>
              </tr>
              <tr>
                <td className="font-medium bg-gray-50">Avg RPM</td>
                <td className="text-right font-bold">{data?.plantAvg.avgRPM.today.toFixed(2)}</td>
                <td className="text-right">{data?.plantAvg.avgRPM.upToDate.toFixed(2)}</td>
              </tr>
              <tr className="bg-gray-100 font-bold">
                <td>Total Pick</td>
                <td className="text-right">{data?.plantAvg.totalPick.today.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                <td className="text-right">{data?.plantAvg.totalPick.upToDate.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
              </tr>
            </tbody>
          </table>

          {/* 3. Major Detentions */}
          <table className="print-table print-text">
            <thead>
              <tr className="bg-gray-200">
                <th className="text-left">Major Detentions</th>
                <th className="text-right">Today</th>
                <th className="text-right">Upto Date</th>
              </tr>
            </thead>
            <tbody>
              {data?.majorDetentions.filter(m => !m.excludeFromTotal).map((m, i) => (
                <tr key={i}>
                  <td className="">{m.reason}</td>
                  <td className="text-right">{formatMinsToTime(m.today)}</td>
                  <td className="text-right">{formatMinsToTime(m.upToDate)}</td>
                </tr>
              ))}
              <tr className="bg-gray-100 font-bold">
                <td className="">Total</td>
                <td className="text-right">
                  {formatMinsToTime(data?.majorDetentions.filter(m => !m.excludeFromTotal).reduce((acc, curr) => acc + (parseInt(curr.today) || 0), 0) || 0)}
                </td>
                <td className="text-right">
                  {formatMinsToTime(data?.majorDetentions.filter(m => !m.excludeFromTotal).reduce((acc, curr) => acc + (parseInt(curr.upToDate) || 0), 0) || 0)}
                </td>
              </tr>
            </tbody>
          </table>

          {/* 4. Units & Excluded Detentions */}
          <table className="print-table print-text">
            <thead>
              <tr className="bg-gray-200">
                <th className="text-left w-1/2">UNITS</th>
                <th className="text-center">WVG PLANT</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td className="font-medium bg-gray-50 uppercase">TDSY</td>
                <td className="text-center font-bold">{data?.plantUnitToday?.toLocaleString() || '0'}</td>
              </tr>
              <tr>
                <td className="font-medium bg-gray-50 uppercase">UPDT</td>
                <td className="text-center font-bold">{data?.plantUnitUpToDate?.toLocaleString() || '0'}</td>
              </tr>
            </tbody>
          </table>
          {/* Non-total detention metrics like No of Power Failures */}
          {data?.majorDetentions.some(m => m.excludeFromTotal) && (
            <table className="print-table print-text mt-auto">
              <tbody>
                {data.majorDetentions.filter(m => m.excludeFromTotal).map((m, i) => (
                  <tr key={\`exc-\${i}\`} className="italic text-gray-700">
                    <td>{m.reason}</td>
                    <td className="text-right">{m.today}</td>
                    <td className="text-right">{m.upToDate}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  `;

const newContent = content.substring(0, startIndex) + newPrintView + content.substring(endIndex);
fs.writeFileSync(filePath, newContent);
console.log("Successfully replaced print layout.");
