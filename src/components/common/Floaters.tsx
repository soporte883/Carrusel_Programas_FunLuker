import { useMemo } from "react";
import { withCssVars } from "../../utils/cssVars";

interface Floater {
  top: string;
  left: string;
  width: number;
  opacity: number;
  duration: number;
  delay: number;
  rotation: number;
}

/** Logos decorativos que flotan suavemente en el fondo. */
export function Floaters() {
  const items = useMemo<Floater[]>(
    () =>
      Array.from({ length: 12 }, (_, i) => ({
        top: `${(i * 29 + 7) % 92}%`,
        left: `${(i * 37 + 3) % 94}%`,
        width: 44 + (i % 4) * 16,
        opacity: 0.1 + (i % 3) * 0.04,
        duration: 16 + i * 1.7,
        delay: -i * 1.5,
        rotation: (i * 45) % 360,
      })),
    [],
  );

  return (
    <div className="bgl" aria-hidden="true">
      {items.map((item, i) => (
        <img
          key={i}
          src="/img/luker.png"
          alt=""
          style={withCssVars(
            { "--r": `${item.rotation}deg` },
            {
              top: item.top,
              left: item.left,
              width: item.width,
              opacity: item.opacity,
              animationDuration: `${item.duration}s`,
              animationDelay: `${item.delay}s`,
            },
          )}
        />
      ))}
    </div>
  );
}
