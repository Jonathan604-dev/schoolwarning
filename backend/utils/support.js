/**
 * Who may need extra support before the end of the term, from one subject's marks.
 * `marks` is { cat, avgGrade, summary } for the current term. Returns null when the student is doing fine.
 */
export const supportOutlook = (marks, { passMark, maxCat = 40, maxExam = 60 }) => {
  if (!marks) return null;
  const results = [...marks.summary].sort((a, b) => String(a.date).localeCompare(String(b.date)));
  const latest = results.at(-1);
  const earlier = results.slice(0, -1);
  const before = earlier.length ? earlier.reduce((sum, r) => sum + r.percentage, 0) / earlier.length : null;
  const reasons = [];

  const failing = marks.avgGrade < passMark;
  if (failing) reasons.push(`Average ${marks.avgGrade}% is below ${passMark}%`);
  if (latest && latest.percentage < passMark && results.length > 1) {
    reasons.push(`Got ${latest.percentage}% in ${latest.title}`);
  }
  if (before !== null && before - latest.percentage >= 15) {
    reasons.push(`Marks dropped by ${Math.round(before - latest.percentage)} points`);
  }
  if (!reasons.length) return null;

  // What the final exam must bring for the term total to reach the pass mark.
  const examDone = results.some((r) => r.type === "final_exam");
  const neededInExam = examDone || !maxExam
    ? null
    : Math.max(0, Math.ceil((((passMark / 100) * (maxCat + maxExam) - marks.cat) / maxExam) * 100));

  return { level: failing ? "support" : "watch", avgGrade: marks.avgGrade, latest: latest || null, reasons, examDone, neededInExam };
};
