import { COURSE_MAP } from "../data/course-map.ts";
import type { Word } from "./words";

export type LessonCompletion = {
  completedAt: number;
  score?: number;
  total?: number;
};

export type CourseLesson = {
  id: string;
  number: number;
  wordIds: number[];
  assessmentId: string;
};

export type CourseUnit = {
  id: string;
  number: number;
  wordIds: number[];
  lessons: CourseLesson[];
  assessmentId: string;
};

export type LessonAvailability = "locked" | "available" | "complete";
export const LESSON_PASS_THRESHOLD = 0.6;

export function lessonPassed(score: number, total: number): boolean {
  return Number.isFinite(score) && Number.isFinite(total)
    && total > 0 && score >= 0 && score <= total
    && score / total >= LESSON_PASS_THRESHOLD;
}

export function isLessonComplete(progress?: LessonCompletion): boolean {
  return Boolean(progress && lessonPassed(progress.score ?? Number.NaN, progress.total ?? Number.NaN));
}

export function buildCourse(level: number, words: Word[]): CourseUnit[] {
  const levelWords = words
    .filter(word => word.level === level)
    .sort((a, b) => a.id - b.id);
  const lessonSize = COURSE_MAP.wordsPerLesson;
  const lessonsPerUnit = COURSE_MAP.lessonsPerUnit;
  const unitSize = lessonSize * lessonsPerUnit;

  return chunk(levelWords, unitSize).map((unitWords, unitIndex) => {
    const unitNumber = unitIndex + 1;
    const unitId = `hsk-${level}-v${COURSE_MAP.version}-unit-${unitNumber}`;
    const lessons = chunk(unitWords, lessonSize).map((lessonWords, lessonIndex) => {
      const lessonNumber = lessonIndex + 1;
      return {
        id: `${unitId}-lesson-${lessonNumber}`,
        number: lessonNumber,
        wordIds: lessonWords.map(word => word.id),
        assessmentId: `${unitId}-assessment`,
      };
    });

    return {
      id: unitId,
      number: unitNumber,
      wordIds: unitWords.map(word => word.id),
      lessons,
      assessmentId: `${unitId}-assessment`,
    };
  });
}

export function lessonAvailability(
  unit: CourseUnit,
  lessonIndex: number,
  unitUnlocked: boolean,
  progress: Record<string, LessonCompletion>,
): LessonAvailability {
  const lesson = unit.lessons[lessonIndex];
  if (!lesson) return "locked";
  if (isLessonComplete(progress[lesson.id])) return "complete";
  if (!unitUnlocked) return "locked";
  if (lessonIndex === 0 || isLessonComplete(progress[unit.lessons[lessonIndex - 1].id])) return "available";
  return "locked";
}

export function assessmentUnlocked(
  unit: CourseUnit,
  unitUnlocked: boolean,
  progress: Record<string, LessonCompletion>,
): boolean {
  return unitUnlocked && unit.lessons.length > 0
    && unit.lessons.every(lesson => isLessonComplete(progress[lesson.id]));
}

export function nextRecommendedLesson(
  units: CourseUnit[],
  progress: Record<string, LessonCompletion>,
): CourseLesson | null {
  for (const [unitIndex, unit] of units.entries()) {
    const unitUnlocked = unitIndex === 0 || Boolean(progress[units[unitIndex - 1].assessmentId]);
    if (!unitUnlocked) return null;
    const lesson = unit.lessons.find((_, lessonIndex) =>
      lessonAvailability(unit, lessonIndex, unitUnlocked, progress) === "available");
    if (lesson) return lesson;
    if (!progress[unit.assessmentId]) return null;
  }
  return null;
}

function chunk<T>(items: T[], size: number): T[][] {
  const result: T[][] = [];
  for (let index = 0; index < items.length; index += size) {
    result.push(items.slice(index, index + size));
  }
  return result;
}
