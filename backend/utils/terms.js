/**
 * School terms. Attendance and marks are not tagged with a term: a record belongs
 * to the term whose dates contain it, so correcting a date is always enough.
 */
export const termLabel = (term) => `${term.name} ${term.academicYear}`;

export const currentTerm = (db) => (db.terms || []).find((t) => t.id === db.currentTermId) || null;

export const sortedTerms = (db) =>
  [...(db.terms || [])].sort((a, b) => a.startDate.localeCompare(b.startDate));

export const termOf = (db, date) =>
  (db.terms || []).find((t) => isInTerm(t, date)) || null;

/** With no term set up, every record counts. */
export const isInTerm = (term, date) => {
  if (!term) return true;
  const day = String(date || "").slice(0, 10);
  return day >= term.startDate && day <= term.endDate;
};

const isDate = (value) =>
  /^\d{4}-\d{2}-\d{2}$/.test(value) &&
  !Number.isNaN(Date.parse(value)) &&
  new Date(value).toISOString().slice(0, 10) === value;

/** Returns { term } or { error }. */
export const validateTerm = (db, input = {}, id = null) => {
  const term = {
    name: String(input.name || "").trim().slice(0, 40),
    academicYear: String(input.academicYear || "").trim(),
    startDate: String(input.startDate || ""),
    endDate: String(input.endDate || ""),
  };
  if (!term.name) return { error: "Please enter the term name." };
  if (!/^\d{4}(-\d{4})?$/.test(term.academicYear)) return { error: "Academic year must look like 2026-2027." };
  if (!isDate(term.startDate) || !isDate(term.endDate)) return { error: "Please choose valid start and end dates." };
  if (term.startDate >= term.endDate) return { error: "The end date must be after the start date." };
  const clash = (db.terms || []).find(
    (t) => t.id !== id && t.startDate <= term.endDate && term.startDate <= t.endDate
  );
  if (clash) return { error: `These dates overlap with ${termLabel(clash)}.` };
  return { term };
};
