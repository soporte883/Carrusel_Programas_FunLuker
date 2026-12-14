import { useCallback, useEffect, useRef, useState } from "react";
import type { ProgressMap, ProgressReporter, VideoProgress } from "../../types";
import { isSupabaseConfigured, requireSupabase } from "../../services/supabase";
import { COMPLETION_THRESHOLD } from "./constants";

const storageKey = (userId: string) => `plataforma-formacion:progress:v2:${userId}`;

function notifyCompletion(title: string): void {
  void import("../../components/ui/alerts").then(({ showToast }) => showToast(title));
}

interface StoredProgress {
  progress: ProgressMap;
  error: string | null;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function parseProgressRow(value: unknown): VideoProgress {
  if (!isRecord(value)) throw new Error("Se encontró un registro de avance con formato inválido.");
  const { seconds, duration, percent, completed } = value;
  if (
    typeof seconds !== "number" ||
    typeof duration !== "number" ||
    typeof percent !== "number" ||
    typeof completed !== "boolean" ||
    !Number.isFinite(seconds) ||
    !Number.isFinite(duration) ||
    !Number.isFinite(percent)
  ) {
    throw new Error("Se encontró un registro de avance incompleto.");
  }
  return { seconds, duration, percent, completed };
}

function readStoredProgress(userId: string): StoredProgress {
  try {
    const raw = window.localStorage.getItem(storageKey(userId));
    if (!raw) return { progress: {}, error: null };
    const parsed: unknown = JSON.parse(raw);
    if (!isRecord(parsed)) throw new Error("El formato del avance guardado no es válido.");
    const progress: ProgressMap = {};
    for (const [guideId, row] of Object.entries(parsed)) progress[guideId] = parseProgressRow(row);
    return { progress, error: null };
  } catch {
    return { progress: {}, error: "No se pudo leer el avance guardado en este dispositivo." };
  }
}

function readServerProgress(value: unknown): ProgressMap {
  if (!Array.isArray(value)) throw new Error("Supabase devolvió el avance en un formato inválido.");
  const progress: ProgressMap = {};
  for (const row of value) {
    if (!isRecord(row) || typeof row.slide_id !== "string" || !row.slide_id) {
      throw new Error("Supabase devolvió un registro de avance sin identificador de guía.");
    }
    progress[row.slide_id] = parseProgressRow(row);
  }
  return progress;
}

function persistLocalProgress(userId: string, progress: ProgressMap): string | null {
  try {
    window.localStorage.setItem(storageKey(userId), JSON.stringify(progress));
    return null;
  } catch {
    return "El avance se conserva solo mientras esta página permanezca abierta; no se pudo guardar en este dispositivo.";
  }
}

/** Avance por persona, sincronizado con Supabase cuando está configurado. */
export function useProgress(
  userId: string,
  email: string,
): {
  progress: ProgressMap;
  report: ProgressReporter;
  verifyQuizEligibility: (guideId: string) => Promise<void>;
  markQuizCompleted: (guideId: string) => void;
  loading: boolean;
  error: string | null;
} {
  const [initial] = useState<StoredProgress>(() =>
    isSupabaseConfigured ? { progress: {}, error: null } : readStoredProgress(userId),
  );
  const [progress, setProgress] = useState<ProgressMap>(initial.progress);
  const [loading, setLoading] = useState(isSupabaseConfigured);
  const [error, setError] = useState<string | null>(initial.error);
  const latest = useRef<ProgressMap>(progress);
  const saveQueue = useRef<Promise<void>>(Promise.resolve());

  useEffect(() => {
    if (!isSupabaseConfigured) return;

    let active = true;
    setLoading(true);
    setError(null);

    void Promise.resolve(
      requireSupabase()
        .from("progress")
        .select("slide_id, seconds, duration, percent, completed")
        .eq("user_id", userId),
    )
      .then(({ data, error: queryError }) => {
        if (queryError) throw new Error("No se pudo cargar tu avance guardado.");
        const restored = readServerProgress(data);
        if (active) {
          latest.current = restored;
          setProgress(restored);
        }
      })
      .catch((cause: unknown) => {
        if (active) setError(cause instanceof Error ? cause.message : "No se pudo cargar tu avance.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [userId]);

  const report = useCallback<ProgressReporter>(
    (guide, seconds, duration) => {
      if (!Number.isFinite(seconds) || !Number.isFinite(duration) || seconds < 0 || duration <= 0) {
        setError("El reproductor envió un tiempo de video inválido; el avance no se guardó.");
        return;
      }

      const previous = latest.current[guide.id];
      const percent = Math.max(
        previous?.percent ?? 0,
        Math.min(100, Math.round((Math.min(seconds, duration) / duration) * 100)),
      );
      const row: VideoProgress = {
        seconds: previous?.completed || (!guide.quizQuestions.length && percent >= COMPLETION_THRESHOLD)
          ? 0
          : Math.min(seconds, duration),
        duration,
        percent,
        completed: previous?.completed === true || (!guide.quizQuestions.length && percent >= COMPLETION_THRESHOLD),
      };
      const completedNow = !previous?.completed && row.completed;
      const next = { ...latest.current, [guide.id]: row };
      latest.current = next;
      setProgress(next);

      if (!isSupabaseConfigured) {
        const persistenceError = persistLocalProgress(userId, next);
        setError(persistenceError);
        if (completedNow && !persistenceError) notifyCompletion(`Completaste: ${guide.title}`);
        return;
      }

      saveQueue.current = saveQueue.current
        .then(async () => {
          const { error: saveError } = await requireSupabase()
            .from("progress")
            .upsert(
              {
                user_id: userId,
                email,
                program_id: guide.programId,
                slide_id: guide.id,
                slide_title: guide.title,
                seconds: row.seconds,
                duration: row.duration,
                percent: row.percent,
                completed: row.completed,
              },
              { onConflict: "user_id,slide_id" },
            );
          if (saveError) throw new Error("No se pudo guardar el avance en el servidor.");
          setError(null);
          if (completedNow) notifyCompletion(`Completaste: ${guide.title}`);
        })
        .catch((cause: unknown) => {
          setError(cause instanceof Error ? cause.message : "No se pudo guardar el avance.");
        });
    },
    [email, userId],
  );

  const markQuizCompleted = useCallback((guideId: string) => {
    const previous = latest.current[guideId];
    if (!previous || previous.percent < COMPLETION_THRESHOLD) {
      setError("La guía no tiene el avance de video necesario para aprobar la comprobación.");
      return;
    }
    const next = {
      ...latest.current,
      [guideId]: { ...previous, seconds: 0, completed: true },
    };
    latest.current = next;
    setProgress(next);
    if (!isSupabaseConfigured) {
      const persistenceError = persistLocalProgress(userId, next);
      setError(persistenceError);
      if (!persistenceError) notifyCompletion("¡Comprobación aprobada! Guía completada.");
    } else {
      notifyCompletion("¡Comprobación aprobada! Guía completada.");
    }
  }, [userId]);

  const verifyQuizEligibility = useCallback(async (guideId: string) => {
    if (!isSupabaseConfigured) return;
    await saveQueue.current;
    const { data, error: queryError } = await requireSupabase()
      .from("progress")
      .select("percent")
      .eq("user_id", userId)
      .eq("slide_id", guideId)
      .maybeSingle();
    if (queryError) throw new Error("No se pudo confirmar el avance del video en el servidor.");
    if (!data || typeof data.percent !== "number" || data.percent < COMPLETION_THRESHOLD) {
      throw new Error("Espera a que se guarde el avance del video y vuelve a enviar la comprobación.");
    }
  }, [userId]);

  return { progress, report, verifyQuizEligibility, markQuizCompleted, loading, error };
}
