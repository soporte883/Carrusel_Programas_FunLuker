import { useEffect, type ReactNode } from "react";
import { createPortal } from "react-dom";

interface ModalOverlayProps {
  onClose: () => void;
  children: ReactNode;
}

/**
 * Fondo oscuro de las ventanas emergentes. Se dibuja en <body> (portal) para quedar por encima
 * del encabezado fijo, bloquea el scroll de la página y cierra al hacer clic fuera.
 */
export function ModalOverlay({ onClose, children }: ModalOverlayProps) {
  useEffect(() => {
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previous;
    };
  }, []);

  return createPortal(
    <div className="ov" onClick={onClose}>
      {children}
    </div>,
    document.body,
  );
}
