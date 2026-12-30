/**
 * Moving students to their next class at the start of an academic year.
 * Decisions are per student: a class id, REPEAT, or LEAVE. Each batch can be undone.
 */
export const REPEAT = "repeat";
export const LEAVE = "leave";

const levelNumber = (level) => Number(String(level || "").match(/\d+/)?.[0] || 0);

/** Everyone the school has records for, including students who have left. */
export const allStudents = (db) => [...db.students, ...(db.formerStudents || [])];

const lastDecision = (stu) => stu.classHistory?.at(-1) || null;

/** The decision already taken for this academic year or a later one. Stops moving a student up twice. */
export const decisionThisYear = (stu, term) => {
  const last = lastDecision(stu);
  if (!last) return null;
  // The date also covers reopening an older term after a move.
  return last.academicYear === term.academicYear || last.termStart > term.startDate ? last : null;
};

/** The level a student had during a term, even after moving up. */
export const levelInTerm = (stu, term) =>
  (stu.classHistory || []).find((h) => h.termStart > term.startDate)?.fromLevel || stu.level;

export const nextClasses = (db, from) =>
  db.modules.filter((m) => m.id !== from.id && levelNumber(m.level) === levelNumber(from.level) + 1);

const inClass = (db, stu, moduleId) =>
  stu.moduleId === moduleId || db.enrollments.some((e) => e.studentId === stu.id && e.moduleId === moduleId);

export const studentsInClass = (db, moduleId) => db.students.filter((s) => inClass(db, s, moduleId));

/** Returns { batch } or { error }. Nothing changes when there is an error. */
export const moveStudents = (db, { from, term, decisions, userName }) => {
  const chosen = Object.entries(decisions || {});
  if (!chosen.length) return { error: "Choose what happens to at least one student." };
  const targets = new Map(nextClasses(db, from).map((m) => [m.id, m]));

  const moves = [];
  for (const [studentId, decision] of chosen) {
    const stu = db.students.find((s) => s.id === studentId);
    if (!stu || !inClass(db, stu, from.id)) {
      return { error: "The class list has changed. Reload the page and try again." };
    }
    if (decisionThisYear(stu, term)) {
      return { error: `${stu.name} already has a decision for ${term.academicYear}.` };
    }
    if (decision !== REPEAT && decision !== LEAVE && !targets.has(decision)) {
      return { error: `Choose a class one level above ${from.level} for ${stu.name}.` };
    }
    moves.push({ stu, decision });
  }

  const batch = {
    id: `move-${Date.now()}`,
    date: new Date().toISOString(),
    by: userName,
    academicYear: term.academicYear,
    fromId: from.id,
    fromName: from.name,
    moved: 0,
    repeated: 0,
    left: 0,
    before: [],
  };

  const levelOf = new Map(db.modules.map((m) => [m.id, m.level]));
  for (const { stu, decision } of moves) {
    const enrolled = db.enrollments.filter((e) => e.studentId === stu.id).map((e) => e.moduleId);
    batch.before.push({
      id: stu.id,
      level: stu.level,
      moduleId: stu.moduleId,
      academicYear: stu.academicYear ?? null,
      enrolled,
    });
    const target = targets.get(decision);
    stu.classHistory = [
      ...(stu.classHistory || []),
      {
        batchId: batch.id,
        academicYear: term.academicYear,
        termStart: term.startDate,
        fromLevel: stu.level,
        fromClass: from.name,
        action: target ? "moved" : decision,
        toClass: target?.name || null,
      },
    ];

    if (target) {
      batch.moved += 1;
      stu.level = target.level;
      stu.moduleId = target.id;
      stu.academicYear = term.academicYear;
      // Drop every subject of the old level, not only this class.
      db.enrollments = db.enrollments.filter(
        (e) => e.studentId !== stu.id || (e.moduleId !== from.id && levelOf.get(e.moduleId) !== from.level)
      );
      if (!db.enrollments.some((e) => e.studentId === stu.id && e.moduleId === target.id)) {
        db.enrollments.push({ studentId: stu.id, moduleId: target.id });
      }
    } else if (decision === REPEAT) {
      batch.repeated += 1;
      stu.academicYear = term.academicYear;
    } else {
      batch.left += 1;
      db.students = db.students.filter((s) => s !== stu);
      db.formerStudents = [...(db.formerStudents || []), stu];
      db.enrollments = db.enrollments.filter((e) => e.studentId !== stu.id);
    }
  }
  db.promotions = [...(db.promotions || []), batch];
  return { batch };
};

/** Returns { batch } or { error }. */
export const undoMove = (db, batchId) => {
  const batch = (db.promotions || []).find((b) => b.id === batchId);
  if (!batch) return { error: "This move was not found. It may already be undone." };
  if (!db.modules.some((m) => m.id === batch.fromId)) {
    return { error: `The class ${batch.fromName} no longer exists, so this move cannot be undone.` };
  }
  const byId = new Map(allStudents(db).map((s) => [s.id, s]));
  const present = batch.before.filter((b) => byId.has(b.id));
  if (present.some((b) => lastDecision(byId.get(b.id))?.batchId !== batch.id)) {
    return { error: "Some of these students were moved again later. Undo the later move first." };
  }

  for (const old of present) {
    const stu = byId.get(old.id);
    if (!db.students.includes(stu)) {
      db.formerStudents = db.formerStudents.filter((s) => s !== stu);
      db.students.push(stu);
    }
    stu.level = old.level;
    stu.moduleId = old.moduleId;
    stu.academicYear = old.academicYear;
    stu.classHistory = stu.classHistory.slice(0, -1);
    db.enrollments = [
      ...db.enrollments.filter((e) => e.studentId !== stu.id),
      ...old.enrolled.map((moduleId) => ({ studentId: stu.id, moduleId })),
    ];
  }
  db.promotions = db.promotions.filter((b) => b !== batch);
  return { batch };
};
