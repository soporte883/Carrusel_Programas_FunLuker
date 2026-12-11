import {
  useEffect,
  useRef,
  useState,
  type FocusEvent,
  type KeyboardEvent,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from "react";
import { CaretLeft as CaretLeftIcon } from "@phosphor-icons/react/dist/csr/CaretLeft";
import { CaretRight as CaretRightIcon } from "@phosphor-icons/react/dist/csr/CaretRight";
import { Pause as PauseIcon } from "@phosphor-icons/react/dist/csr/Pause";
import { Play as PlayIcon } from "@phosphor-icons/react/dist/csr/Play";
import { mod } from "../../utils/math";
import { withCssVars } from "../../utils/cssVars";

interface CarouselProps<T> {
  items: readonly T[];
  getId: (item: T) => string;
  getLabel: (item: T) => string;
  getColor?: (item: T) => string | undefined;
  renderCard: (item: T, index: number) => ReactNode;
  onPick: (index: number) => void;
  label: string;
  home?: boolean;
  emptyMessage?: string;
}

const SWIPE_THRESHOLD_PX = 40;
const DRAG_VISUAL_LIMIT_PX = 180;
const AUTO_ADVANCE_MS = 5000;
const SNAP_BACK_MS = 220;

export function Carousel<T>({
  items,
  getId,
  getLabel,
  getColor,
  renderCard,
  onPick,
  label,
  home = false,
  emptyMessage = "Aún no hay elementos.",
}: CarouselProps<T>) {
  const n = items.length;
  const [cursor, setCursor] = useState(0);
  const [autoPlay, setAutoPlay] = useState(true);
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);
  const [motionOverride, setMotionOverride] = useState(false);

  const [dragOffset, setDragOffset] = useState(0);
  const [dragging, setDragging] = useState(false);

  const stageRef = useRef<HTMLDivElement>(null);
  const startX = useRef<number | null>(null);
  const startY = useRef<number | null>(null);
  const isHorizontal = useRef<boolean | null>(null);
  const moved = useRef(false);
  const movedResetTimer = useRef<number | null>(null);

  const active = n ? mod(cursor, n) : 0;

  const step = (delta: number) => setCursor((c) => c + delta);

  const goTo = (index: number) => {
    let delta = mod(index - active, n);
    if (delta > n / 2) delta -= n;
    setCursor((c) => c + delta);
  };

  // Preferencia de movimiento reducido
  useEffect(() => {
    const mediaQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
    const updatePreference = () => {
      setReducedMotion(mediaQuery.matches);
      setAutoPlay(!mediaQuery.matches);
      setMotionOverride(false);
    };
    updatePreference();
    mediaQuery.addEventListener("change", updatePreference);
    return () => mediaQuery.removeEventListener("change", updatePreference);
  }, []);

  // Limpiar timer
  useEffect(() => {
    return () => {
      if (movedResetTimer.current) window.clearTimeout(movedResetTimer.current);
    };
  }, []);

  // Autoplay
  useEffect(() => {
    if (n < 2 || !autoPlay || hovered || focused || dragging || (reducedMotion && !motionOverride)) return;
    const timer = window.setInterval(() => setCursor((c) => c + 1), AUTO_ADVANCE_MS);
    return () => window.clearInterval(timer);
  }, [autoPlay, focused, hovered, motionOverride, n, reducedMotion, dragging]);

  // ¡MAGIA PARA LA TABLET! Escuchamos el evento touchmove nativo
  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;

    // Función que evita el scroll si estamos moviendo horizontalmente
    const handleTouchMove = (e: TouchEvent) => {
      if (isHorizontal.current) {
        // Si ya decidimos que es horizontal, bloqueamos el scroll
        e.preventDefault();
      }
    };

    // passive: false es OBLIGATORIO para que preventDefault funcione
    el.addEventListener("touchmove", handleTouchMove, { passive: false });

    return () => {
      el.removeEventListener("touchmove", handleTouchMove);
    };
  }, []);

  if (!n) return <p className="hint">{emptyMessage}</p>;

  const handleStageKey = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === "ArrowLeft") { event.preventDefault(); step(-1); }
    if (event.key === "ArrowRight") { event.preventDefault(); step(1); }
  };

  const handleStageBlur = (event: FocusEvent<HTMLDivElement>) => {
    setFocused(event.currentTarget.contains(event.relatedTarget as Node | null));
  };

  const onPointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if ((event.target as HTMLElement).closest("button")) return;
    if (event.pointerType === "mouse" && event.button !== 0) return;

    startX.current = event.clientX;
    startY.current = event.clientY;
    isHorizontal.current = null;
    moved.current = false;
    setDragging(true);
    event.currentTarget.setPointerCapture?.(event.pointerId);
  };

  const onPointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (startX.current === null || startY.current === null) return;

    const dx = event.clientX - startX.current;
    const dy = event.clientY - startY.current;

    if (isHorizontal.current === null) {
      if (Math.abs(dx) < 6 && Math.abs(dy) < 6) return;
      isHorizontal.current = Math.abs(dx) > Math.abs(dy);
      if (!isHorizontal.current) {
        startX.current = null;
        startY.current = null;
        setDragging(false);
        setDragOffset(0);
        return;
      }
    }

    if (!isHorizontal.current) return;

    // Para navegadores de escritorio
    if (event.cancelable) event.preventDefault();

    const limited = Math.max(-DRAG_VISUAL_LIMIT_PX, Math.min(DRAG_VISUAL_LIMIT_PX, dx));
    setDragOffset(limited);
  };

  const finishDrag = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (startX.current === null) {
      setDragging(false);
      return;
    }

    const dx = event.clientX - startX.current;
    startX.current = null;
    startY.current = null;

    const wasHorizontal = isHorizontal.current;
    isHorizontal.current = null;
    setDragging(false);
    setDragOffset(0);

    if (wasHorizontal && Math.abs(dx) > SWIPE_THRESHOLD_PX) {
      moved.current = true;
      setAutoPlay(false);
      step(dx < 0 ? 1 : -1);
      if (movedResetTimer.current) window.clearTimeout(movedResetTimer.current);
      movedResetTimer.current = window.setTimeout(() => {
        moved.current = false;
      }, SNAP_BACK_MS);
    }
  };

  const cancelDrag = () => {
    startX.current = null;
    startY.current = null;
    isHorizontal.current = null;
    setDragging(false);
    setDragOffset(0);
  };

  return (
    <div className={"car" + (home ? " home" : "")}>
      <div
        ref={stageRef} // <-- Asignamos la referencia
        className={"stage" + (dragging ? " dragging" : "")}
        role="region"
        aria-label={label}
        aria-roledescription="carrusel"
        tabIndex={0}
        onPointerEnter={() => setHovered(true)}
        onPointerLeave={() => setHovered(false)}
        onFocusCapture={() => setFocused(true)}
        onBlurCapture={handleStageBlur}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={finishDrag}
        onPointerCancel={cancelDrag}
        onKeyDown={handleStageKey}
      >
        <button type="button" className="arr l" onClick={() => { setAutoPlay(false); step(-1); }} aria-label="Anterior">
          <CaretLeftIcon size={22} aria-hidden="true" />
        </button>

        {items.map((item, i) => {
          let d = mod(i - cursor, n);
          if (d > n / 2) d -= n;
          const distance = Math.abs(d);
          const isActive = i === active;
          const pick = () => (isActive ? onPick(i) : goTo(i));

          const dragTranslate = isActive ? dragOffset : 0;

          return (
            <div
              key={getId(item)}
              className={"vc" + (isActive ? " on" : "") + (home ? " pw" : "")}
              aria-hidden={distance > 1}
              style={withCssVars(
                { "--c": getColor?.(item) },
                {
                  transform: `translateX(calc(-50% + ${d * (home ? 76 : 82)}% + ${dragTranslate}px)) translateZ(${-distance * (home ? 150 : 100)}px) rotateY(${-d * (home ? 22 : 14)}deg) rotateZ(${d * (home ? -1.5 : -0.5)}deg) scale(${1 - Math.min(distance, 2) * (home ? 0.12 : 0.08)})`,
                  opacity: distance > 1 ? 0 : isActive ? 1 : 0.48,
                  filter: isActive ? "none" : "grayscale(.25) blur(.5px)",
                  zIndex: 60 - distance * 10,
                  pointerEvents: distance > 1 ? "none" : "auto",
                },
              )}
            >
              <button
                type="button"
                className="vc-btn"
                tabIndex={distance <= 1 ? 0 : -1}
                aria-label={`${getLabel(item)}${isActive ? ", seleccionado" : ""}`}
                aria-current={isActive ? "true" : undefined}
                onClick={() => {
                  if (moved.current) return;
                  if (isActive) setAutoPlay(false);
                  pick();
                }}
              >
                {renderCard(item, i)}
              </button>
            </div>
          );
        })}

        <button type="button" className="arr r" onClick={() => { setAutoPlay(false); step(1); }} aria-label="Siguiente">
          <CaretRightIcon size={22} aria-hidden="true" />
        </button>
      </div>

      <div className="dots">
        {items.map((item, i) => (
          <button
            type="button"
            key={getId(item)}
            className={i === active ? "on" : ""}
            onClick={() => {
              setAutoPlay(false);
              goTo(i);
            }}
            aria-label={"Ir a " + getLabel(item)}
            aria-current={i === active ? "true" : undefined}
          />
        ))}
      </div>

      <div className="carousel-controls">
        <button
          type="button"
          className="carousel-play"
          onClick={() => {
            setAutoPlay((playing) => {
              const next = !playing;
              if (next && reducedMotion) setMotionOverride(true);
              return next;
            });
          }}
          aria-pressed={autoPlay}
          aria-label={autoPlay ? "Pausar carrusel automático" : "Reanudar carrusel automático"}
          title={autoPlay ? "Pausar" : "Reproducir"}
        >
          {autoPlay ? (
            <PauseIcon size={18} weight="fill" aria-hidden="true" />
          ) : (
            <PlayIcon size={18} weight="fill" aria-hidden="true" />
          )}
        </button>
      </div>
    </div>
  );
}