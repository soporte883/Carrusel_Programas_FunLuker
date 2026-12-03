import { useEffect, useRef, useState, type FocusEvent, type KeyboardEvent, type ReactNode } from "react";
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
  /** Color de acento de cada tarjeta (variable CSS --c). */
  getColor?: (item: T) => string | undefined;
  renderCard: (item: T, index: number) => ReactNode;
  onPick: (index: number) => void;
  /** Etiqueta accesible del carrusel. */
  label: string;
  /** Variante grande usada en la portada con las tarjetas de programa. */
  home?: boolean;
  emptyMessage?: string;
}

const SWIPE_THRESHOLD_PX = 45;
const AUTO_ADVANCE_MS = 5000;

/** Carrusel 3D con flechas, puntos, teclado y gesto de arrastre. */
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
  const startX = useRef<number | null>(null);
  const moved = useRef(false);
  const active = n ? mod(cursor, n) : 0;

  const step = (delta: number) => setCursor((c) => c + delta);
  const goTo = (index: number) => {
    let delta = mod(index - active, n);
    if (delta > n / 2) delta -= n;
    setCursor((c) => c + delta);
  };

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

  useEffect(() => {
    if (n < 2 || !autoPlay || hovered || focused || (reducedMotion && !motionOverride)) return;
    const timer = window.setInterval(() => setCursor((current) => current + 1), AUTO_ADVANCE_MS);
    return () => window.clearInterval(timer);
  }, [autoPlay, focused, hovered, motionOverride, n, reducedMotion]);

  if (!n) return <p className="hint">{emptyMessage}</p>;

  const handleStageKey = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === "ArrowLeft") step(-1);
    if (event.key === "ArrowRight") step(1);
  };

  const handleStageBlur = (event: FocusEvent<HTMLDivElement>) => {
    setFocused(event.currentTarget.contains(event.relatedTarget as Node | null));
  };

  return (
    <div className={"car" + (home ? " home" : "")}>
      <div
        className="stage"
        role="group"
        aria-label={label}
        aria-roledescription="carrusel"
        tabIndex={0}
        onPointerEnter={() => setHovered(true)}
        onPointerLeave={() => setHovered(false)}
        onFocusCapture={() => setFocused(true)}
        onBlurCapture={handleStageBlur}
        onPointerDown={(event) => {
          startX.current = event.clientX;
          moved.current = false;
        }}
        onPointerUp={(event) => {
          if (startX.current === null) return;
          const dx = event.clientX - startX.current;
          startX.current = null;
          if (Math.abs(dx) > SWIPE_THRESHOLD_PX) {
            moved.current = true;
            step(dx < 0 ? 1 : -1);
            setTimeout(() => {
              moved.current = false;
            }, 60);
          }
        }}
        onPointerCancel={() => {
          startX.current = null;
        }}
        onKeyDown={handleStageKey}
      >
        <button type="button" className="arr l" onClick={() => step(-1)} aria-label="Anterior">
          <CaretLeftIcon size={22} aria-hidden="true" />
        </button>
        {items.map((item, i) => {
          let d = mod(i - cursor, n);
          if (d > n / 2) d -= n;
          const distance = Math.abs(d);
          const isActive = i === active;
          const pick = () => (isActive ? onPick(i) : goTo(i));
          return (
            <div
              key={getId(item)}
              className={"vc" + (isActive ? " on" : "") + (home ? " pw" : "")}
              role="button"
              aria-label={`${getLabel(item)}${isActive ? ", seleccionado" : ""}`}
              tabIndex={distance <= 1 ? 0 : -1}
              aria-hidden={distance > 1}
              style={withCssVars(
                { "--c": getColor?.(item) },
                {
                  transform: `translateX(calc(-50% + ${d * (home ? 76 : 82)}%)) translateZ(${-distance * (home ? 150 : 100)}px) rotateY(${-d * (home ? 22 : 14)}deg) rotateZ(${d * (home ? -1.5 : -0.5)}deg) scale(${1 - Math.min(distance, 2) * (home ? 0.12 : 0.08)})`,
                  opacity: distance > 1 ? 0 : isActive ? 1 : 0.48,
                  filter: isActive ? "none" : "grayscale(.25) blur(.5px)",
                  zIndex: 60 - distance * 10,
                  pointerEvents: distance > 1 ? "none" : "auto",
                },
              )}
              onClick={() => {
                if (moved.current) return;
                if (isActive) setAutoPlay(false);
                pick();
              }}
              onKeyDown={(event) => {
                if (event.key === "Enter" || event.key === " ") {
                  event.preventDefault();
                  pick();
                }
              }}
            >
              {renderCard(item, i)}
            </div>
          );
        })}
        <button type="button" className="arr r" onClick={() => step(1)} aria-label="Siguiente">
          <CaretRightIcon size={22} aria-hidden="true" />
        </button>
      </div>
      <div className="dots">
        {items.map((item, i) => (
          <button
            type="button"
            key={getId(item)}
            className={i === active ? "on" : ""}
            onClick={() => goTo(i)}
            aria-label={"Ir a " + getLabel(item)}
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
        >
          {autoPlay
            ? <PauseIcon size={16} weight="fill" aria-hidden="true" />
            : <PlayIcon size={16} weight="fill" aria-hidden="true" />}
          {autoPlay ? "Pausar" : "Reproducir"}
        </button>
        <span aria-live="polite">
          {reducedMotion && !motionOverride
            ? "Movimiento reducido · pulsa reproducir para activarlo"
            : autoPlay
              ? "Avance automático"
              : "Avance pausado"}
        </span>
      </div>
    </div>
  );
}
