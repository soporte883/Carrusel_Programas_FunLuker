import type { Guide, ProgressMap, VideoProgress } from "../../types";
import type { UserRole } from "../auth/authTypes";

/** Porcentaje del video que se debe ver para considerar completa una guía. */
export const COMPLETION_THRESHOLD = 90;

/** Cada cuántos milisegundos el reproductor informa el avance mientras se reproduce. */
export const REPORT_INTERVAL_MS = 8000;

export const isVideoCompleted = (progress?: VideoProgress): boolean =>
  (progress?.percent ?? 0) >= COMPLETION_THRESHOLD;

export function isGuideUnlocked(
  guides: readonly Guide[],
  index: number,
  progress: ProgressMap,
  role: UserRole,
): boolean {
  if (index < 0 || index >= guides.length) return false;
  if (role === "admin" || index === 0) return true;
  return guides.slice(0, index).every((guide) => isVideoCompleted(progress[guide.id]));
}
