
const fs = require("fs");

function applyReplacements(file, ops) {
  let content = fs.readFileSync(file, "utf8");
  for (let op of ops) {
    content = content.split(op[0]).join(op[1]);
  }
  fs.writeFileSync(file, content, "utf8");
}

const cOps = [
["p => sortLookup[p.SortNo!].PicksInch1 ?? 0m", "p => (sortLookup[p.SortNo!].PicksInch1 ?? 0m) + (sortLookup[p.SortNo!].PicksInch2 ?? 0m) + (sortLookup[p.SortNo!].PicksInch3 ?? 0m)"],
["(double)(sortLookup[sortNo].PicksInch1 ?? 0)", "(double)((sortLookup[sortNo].PicksInch1 ?? 0) + (sortLookup[sortNo].PicksInch2 ?? 0) + (sortLookup[sortNo].PicksInch3 ?? 0))"],
["(double)(sort.PicksInch1 ?? 0)", "(double)((sort.PicksInch1 ?? 0) + (sort.PicksInch2 ?? 0) + (sort.PicksInch3 ?? 0))"],
["s => s.PicksInch1 ?? 0m", "s => (s.PicksInch1 ?? 0m) + (s.PicksInch2 ?? 0m) + (s.PicksInch3 ?? 0m)"],
["s => s.PicksInch1 ?? 0", "s => (s.PicksInch1 ?? 0) + (s.PicksInch2 ?? 0) + (s.PicksInch3 ?? 0)"],
["{ \"PPI\", (double)(s.PicksInch1 ?? 0m) }", "{ \"PPI\", (double)((s.PicksInch1 ?? 0m) + (s.PicksInch2 ?? 0m) + (s.PicksInch3 ?? 0m)) }"],
["Value2 = (sort?.PicksInch1 ?? 0).ToString()", "Value2 = ((sort?.PicksInch1 ?? 0) + (sort?.PicksInch2 ?? 0) + (sort?.PicksInch3 ?? 0)).ToString()"],
["s.PicksInch1.HasValue && s.PicksInch1 > 0", "((s.PicksInch1 ?? 0) + (s.PicksInch2 ?? 0) + (s.PicksInch3 ?? 0)) > 0"],
["Math.Round(s.PicksInch1!.Value / 10) * 10", "Math.Round((double)((s.PicksInch1 ?? 0) + (s.PicksInch2 ?? 0) + (s.PicksInch3 ?? 0)) / 10.0) * 10.0"],
["Math.Round(g.Average(s => s.PicksInch1!.Value), 1).ToString()", "Math.Round(g.Average(s => (double)((s.PicksInch1 ?? 0) + (s.PicksInch2 ?? 0) + (s.PicksInch3 ?? 0))), 1).ToString()"]
];

applyReplacements("Controllers/ReportsController.cs", cOps);

const sOps = [
["(double)(s.PicksInch1 ?? 0)", "(double)((s.PicksInch1 ?? 0) + (s.PicksInch2 ?? 0) + (s.PicksInch3 ?? 0))"]
];

applyReplacements("Controllers/ReportsController.Shift.cs", sOps);
console.log("Done");

