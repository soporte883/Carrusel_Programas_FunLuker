import type { CSSProperties } from "react";

export type CssVars = Record<`--${string}`, string | number | undefined>;

/** Construye un objeto `style` de React que admite variables CSS personalizadas (--c, --r, etc.). */
export const withCssVars = (vars: CssVars, base: CSSProperties = {}): CSSProperties =>
  ({ ...base, ...vars }) as CSSProperties;
