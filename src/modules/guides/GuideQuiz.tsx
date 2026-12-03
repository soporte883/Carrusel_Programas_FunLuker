import { useState } from "react";
import { CheckCircle as CheckCircleIcon } from "@phosphor-icons/react/dist/csr/CheckCircle";
import { XCircle as XCircleIcon } from "@phosphor-icons/react/dist/csr/XCircle";
import type { GuideQuizQuestion } from "../../types";
import { requireSupabase } from "../../services/supabase";
import { COMPLETION_THRESHOLD } from "../progress/constants";

interface QuizFeedback {
  correct: boolean;
  explanation: string;
}

interface QuizResult {
  passed: boolean;
  correctCount: number;
  total: number;
  feedback: QuizFeedback[];
}

interface GuideQuizProps {
  guideId: string;
  questions: readonly GuideQuizQuestion[];
  percent: number;
  completed: boolean;
  beforeSubmit: () => Promise<void>;
  onPassed: () => void;
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

function parseQuizResult(value: unknown): QuizResult {
  if (
    !isRecord(value) ||
    typeof value.passed !== "boolean" ||
    typeof value.correct_count !== "number" ||
    !Number.isInteger(value.correct_count) ||
    typeof value.total !== "number" ||
    !Number.isInteger(value.total) ||
    !Array.isArray(value.feedback)
  ) {
    throw new Error("La respuesta de la comprobación tiene un formato inválido.");
  }
  const feedback: QuizFeedback[] = [];
  for (const item of value.feedback) {
    if (!isRecord(item) || typeof item.correct !== "boolean" || typeof item.explanation !== "string") {
      throw new Error("La respuesta de la comprobación tiene un formato inválido.");
    }
    feedback.push({ correct: item.correct, explanation: item.explanation });
  }
  if (feedback.length !== value.total || value.correct_count < 0 || value.correct_count > value.total) {
    throw new Error("La respuesta de la comprobación no coincide con sus preguntas.");
  }
  return {
    passed: value.passed,
    correctCount: value.correct_count,
    total: value.total,
    feedback,
  };
}

export function GuideQuiz({ guideId, questions, percent, completed, beforeSubmit, onPassed }: GuideQuizProps) {
  const [selectedOptions, setSelectedOptions] = useState<Array<number | null>>(
    () => questions.map(() => null),
  );
  const [result, setResult] = useState<QuizResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  if (questions.length === 0) return null;

  const submit = async () => {
    if (selectedOptions.some((option) => option === null)) {
      setError("Responde todas las preguntas antes de enviar.");
      return;
    }

    setBusy(true);
    setError("");
    try {
      await beforeSubmit();
      const { data, error: submitError } = await requireSupabase().rpc("submit_guide_quiz", {
        target_guide_id: guideId,
        selected_options: selectedOptions,
      });
      if (submitError) throw new Error(submitError.message || "No se pudo enviar la comprobación.");
      const parsed = parseQuizResult(data);
      if (parsed.total !== questions.length) {
        throw new Error("La cantidad de respuestas del servidor no coincide con esta evaluación.");
      }
      setResult(parsed);
      if (parsed.passed) onPassed();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "No se pudo enviar la comprobación.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="guide-quiz" aria-labelledby={`${guideId}-quiz-title`}>
      <div className="guide-quiz-heading">
        <div>
          <h3 id={`${guideId}-quiz-title`}>Comprueba lo que entendiste</h3>
          <p>Responde {questions.length === 1 ? "la pregunta" : "las preguntas"}. Necesitas al menos una correcta y puedes volver a intentarlo.</p>
        </div>
        <span>{questions.length} {questions.length === 1 ? "pregunta" : "preguntas"}</span>
      </div>

      {completed ? (
        <p className="guide-quiz-complete" role="status">
          <CheckCircleIcon size={20} weight="fill" aria-hidden="true" />
          Comprobación aprobada. Guía completada.
        </p>
      ) : percent < COMPLETION_THRESHOLD ? (
        <p className="hint" role="status">
          La comprobación se habilita cuando hayas visto al menos el {COMPLETION_THRESHOLD} % del video.
        </p>
      ) : (
        <>
          <div className="guide-quiz-questions">
            {questions.map((question, questionIndex) => (
              <fieldset className="guide-quiz-question" key={`${guideId}-quiz-${questionIndex}`}>
                <legend>{questionIndex + 1}. {question.prompt}</legend>
                {question.options.map((option, optionIndex) => (
                  <label className="guide-quiz-option" key={`${guideId}-quiz-${questionIndex}-${optionIndex}`}>
                    <input
                      type="radio"
                      name={`${guideId}-quiz-${questionIndex}`}
                      value={optionIndex}
                      checked={selectedOptions[questionIndex] === optionIndex}
                      disabled={busy}
                      onChange={() => {
                        setSelectedOptions((current) => current.map((selected, index) =>
                          index === questionIndex ? optionIndex : selected,
                        ));
                        setResult(null);
                        setError("");
                      }}
                    />
                    <span>{option}</span>
                  </label>
                ))}
                {result && (
                  <p className={result.feedback[questionIndex]?.correct ? "quiz-feedback correct" : "quiz-feedback incorrect"}>
                    {result.feedback[questionIndex]?.correct
                      ? <CheckCircleIcon size={18} weight="fill" aria-hidden="true" />
                      : <XCircleIcon size={18} weight="fill" aria-hidden="true" />}
                    {result.feedback[questionIndex]?.explanation}
                  </p>
                )}
              </fieldset>
            ))}
          </div>
          {error && <p className="msg err" role="alert">{error}</p>}
          {result && (
            <p className={result.passed ? "msg quiz-score passed" : "msg quiz-score"} role="status">
              {result.correctCount} de {result.total} correctas. {result.passed
                ? "¡Bien hecho! La guía quedó completada."
                : "Necesitas al menos una respuesta correcta. Revisa el video y vuelve a intentarlo."}
            </p>
          )}
          <button type="button" className="btn pri" onClick={() => void submit()} disabled={busy}>
            {busy ? "Revisando respuestas…" : "Enviar respuestas"}
          </button>
        </>
      )}
    </section>
  );
}
