/** Módulo matemático que siempre devuelve un valor entre 0 y n - 1 (también con negativos). */
export const mod = (value: number, n: number): number => ((value % n) + n) % n;
