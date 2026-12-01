import { useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { CaretLeft as CaretLeftIcon } from "@phosphor-icons/react/dist/csr/CaretLeft";
import { CaretRight as CaretRightIcon } from "@phosphor-icons/react/dist/csr/CaretRight";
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
  const startX = useRef<number | null>(null);
  const moved = useRef(false);
  const active = n ? mod(cursor, n) : 0;

  const step = (delta: number) => setCursor((c) => c + delta);
  const goTo = (index: number) => {
    let delta = mod(index - active, n);
    if (delta > n / 2) delta -= n;
    setCursor((c) => c + delta);
  };

  if (!n) return <p className="hint">{emptyMessage}</p>;

  const handleStageKey = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === "ArrowLeft") step(-1);
    if (event.key === "ArrowRight") step(1);
  };

  return (
    <div className={"car" + (home ? " home" : "")}>
      <div
        className="stage"
        role="group"
        aria-label={label}
        aria-roledescription="carrusel"
        tabIndex={0}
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
              tabIndex={distance <= 1 ? 0 : -1}
              aria-hidden={distance > 1}
              style={withCssVars(
                { "--c": getColor?.(item) },
                {
                  transform: `translateX(calc(-50% + ${d * 82}%)) translateZ(${-distance * 90}px) rotateY(${-d * 9}deg) scale(${1 - Math.min(distance, 2) * 0.06})`,
                  opacity: distance > 1 ? 0 : isActive ? 1 : 0.48,
                  filter: isActive ? "none" : "grayscale(.55) blur(.8px)",
                  zIndex: 60 - distance * 10,
                  pointerEvents: distance > 1 ? "none" : "auto",
                },
              )}
              onClick={() => {
                if (moved.current) return;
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
    </div>
  );
}
