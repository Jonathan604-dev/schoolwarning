/** A result that nobody has recorded yet is null, never 0. */
export const attendanceOf = (s) => (!s || s.attendanceRecorded === false ? null : Number(s.attendance ?? 0));
export const marksOf = (s) => (!s || s.marksRecorded === false ? null : Number(s.avgGrade ?? 0));

const isEmpty = (value) => value === null || value === undefined || value === "";

/** 85 -> "85%", nothing recorded -> "Not recorded". */
export const percent = (value, empty = "Not recorded") => (isEmpty(value) ? empty : `${value}%`);

export const isBelow = (value, limit) => !isEmpty(value) && !isEmpty(limit) && Number(value) < Number(limit);

/** Rounded average of the recorded values, or null when there are none. */
export const average = (values) => {
  const known = values.filter((v) => !isEmpty(v)).map(Number);
  return known.length ? Math.round(known.reduce((sum, v) => sum + v, 0) / known.length) : null;
};

/** "CAT 20 + Exam 41", or "" when there are no marks. */
export const catAndExam = (s) => (marksOf(s) === null ? "" : `CAT ${s.cat ?? 0} + Exam ${s.exam ?? 0}`);
