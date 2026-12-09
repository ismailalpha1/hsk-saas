import assert from "node:assert/strict";
import { test } from "node:test";
import {
  assessmentUnlocked,
  buildCourse,
  isLessonComplete,
  lessonPassed,
  lessonAvailability,
  nextRecommendedLesson,
  type LessonCompletion,
} from "./course.ts";
import type { Word } from "./words.ts";

const words = (count: number, level = 1): Word[] => Array.from({ length: count }, (_, index) => ({
  id: index + 1,
  hanzi: `词${index + 1}`,
  pinyin: `cí${index + 1}`,
  level,
  tr: { en: `word ${index + 1}`, ar: `كلمة ${index + 1}`, fr: `mot ${index + 1}` },
}));

test("lesson checks pass at 60 percent and reject lower or invalid scores", () => {
  assert.equal(lessonPassed(3, 5), true);
  assert.equal(lessonPassed(2, 5), false);
  assert.equal(lessonPassed(0, 0), false);
  assert.equal(lessonPassed(6, 5), false);
  assert.equal(isLessonComplete({ completedAt: 1 }), false);
  assert.equal(isLessonComplete({ completedAt: 1, score: 2, total: 5 }), false);
  assert.equal(isLessonComplete({ completedAt: 1, score: 3, total: 5 }), true);
});

test("course groups only existing words into stable, numbered units and lessons", () => {
  const course = buildCourse(1, [...words(42), ...words(3, 2)]);

  assert.equal(course.length, 2);
  assert.equal(course[0].lessons.length, 4);
  assert.equal(course[0].lessons[0].wordIds.length, 10);
  assert.equal(course[1].lessons.length, 1);
  assert.deepEqual(course[1].wordIds, [41, 42]);
});

test("lessons and unit assessments unlock only after prerequisite completion", () => {
  const [unit] = buildCourse(1, words(40));
  const progress: Record<string, LessonCompletion> = {};

  assert.equal(lessonAvailability(unit, 0, true, progress), "available");
  assert.equal(lessonAvailability(unit, 1, true, progress), "locked");
  assert.equal(assessmentUnlocked(unit, true, progress), false);
  const completedFirstLesson = {
    [unit.lessons[0].id]: { completedAt: 1, score: 3, total: 5 },
  };
  assert.equal(lessonAvailability(unit, 0, false, completedFirstLesson), "complete");
  assert.equal(lessonAvailability(unit, 1, false, completedFirstLesson), "locked");

  progress[unit.lessons[0].id] = { completedAt: 1, score: 2, total: 5 };
  assert.equal(lessonAvailability(unit, 0, true, progress), "available");
  assert.equal(lessonAvailability(unit, 1, true, progress), "locked");
  assert.equal(assessmentUnlocked(unit, true, progress), false);

  for (let index = 0; index < unit.lessons.length; index++) {
    progress[unit.lessons[index].id] = { completedAt: index + 1, score: 6, total: 10 };
  }
  assert.equal(assessmentUnlocked(unit, true, progress), true);
  assert.equal(lessonAvailability(unit, 0, true, progress), "complete");
  assert.equal(lessonAvailability(unit, 0, false, progress), "complete");
});

test("recommended lesson stops at locked units and advances after assessment", () => {
  const units = buildCourse(1, words(50));
  const progress: Record<string, LessonCompletion> = {};

  assert.equal(nextRecommendedLesson(units, progress)?.id, units[0].lessons[0].id);
  for (const lesson of units[0].lessons) progress[lesson.id] = { completedAt: 1, score: 6, total: 10 };
  assert.equal(nextRecommendedLesson(units, progress), null);
  progress[units[0].assessmentId] = { completedAt: 2, score: 8, total: 10 };
  assert.equal(nextRecommendedLesson(units, progress)?.id, units[1].lessons[0].id);
});
