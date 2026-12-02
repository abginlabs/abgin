// Design-token compiler for the subset of the Design Tokens Community Group format (2025.10) that Abgin uses
// (D-22: in-repository, no token-tool dependency). Groups may set `$type` for their tokens, `$root` names
// the group's own token, `{path}` values are aliases, and every token resolves to one CSS value.

import { readFileSync } from "node:fs";

export type TokenType =
  "color" | "dimension" | "duration" | "number" | "fontFamily" | "fontWeight" | "shadow" | "cubicBezier";

const TYPES = new Set<string>([
  "color",
  "dimension",
  "duration",
  "number",
  "fontFamily",
  "fontWeight",
  "shadow",
  "cubicBezier",
]);
const SEGMENT = /^[a-z0-9][a-z0-9-]*$/;

export interface ColorValue {
  colorSpace: "oklch";
  components: [number, number, number];
  alpha?: number;
}
export interface DimensionValue {
  value: number;
  unit: "px" | "rem";
}
export interface DurationValue {
  value: number;
  unit: "ms" | "s";
}
export interface ShadowLayer {
  color: ColorValue;
  offsetX: DimensionValue;
  offsetY: DimensionValue;
  blur: DimensionValue;
  spread: DimensionValue;
  inset?: boolean;
}

export interface Token {
  /** Dot path without `$root`, for example `border-width` or `color.primary`. */
  readonly path: string;
  readonly type: TokenType;
  /** Resolved value (aliases replaced). */
  readonly value: unknown;
  readonly description?: string;
}

export type TokenSet = Map<string, Token>;

interface Raw {
  path: string;
  type: TokenType | undefined;
  value: unknown;
  description: string | undefined;
}

export function readTokenFile(file: string): Record<string, unknown> {
  return JSON.parse(readFileSync(file, "utf8")) as Record<string, unknown>;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function flatten(
  node: Record<string, unknown>,
  path: string[],
  inherited: TokenType | undefined,
  out: Raw[],
  file: string,
): void {
  const groupType = typeof node["$type"] === "string" ? (node["$type"] as TokenType) : inherited;
  if (groupType && !TYPES.has(groupType))
    throw new Error(`${file}: unknown $type "${groupType}" at ${path.join(".") || "(root)"}`);
  if ("$value" in node) {
    out.push({
      path: path.join("."),
      type: groupType,
      value: node["$value"],
      description: node["$description"] as string | undefined,
    });
    return;
  }
  for (const [key, child] of Object.entries(node)) {
    if (key.startsWith("$") && key !== "$root") continue;
    if (!isRecord(child)) throw new Error(`${file}: ${[...path, key].join(".")} is neither a group nor a token`);
    if (key !== "$root" && !SEGMENT.test(key)) throw new Error(`${file}: invalid name segment "${key}"`);
    flatten(child, key === "$root" ? path : [...path, key], groupType, out, file);
  }
}

/** Flattens token files into raw tokens; later files may not redefine a path. */
function collect(files: Record<string, Record<string, unknown>>): Map<string, Raw> {
  const raw = new Map<string, Raw>();
  for (const [file, tree] of Object.entries(files)) {
    const out: Raw[] = [];
    flatten(tree, [], undefined, out, file);
    for (const token of out) {
      if (raw.has(token.path)) throw new Error(`${file}: duplicate token ${token.path}`);
      raw.set(token.path, token);
    }
  }
  return raw;
}

const ALIAS = /^\{([a-z0-9.-]+)\}$/;

/** Resolves aliases (with cycle detection) and checks every value against its type. */
export function resolveTokens(files: Record<string, Record<string, unknown>>): TokenSet {
  const raw = collect(files);
  const resolved: TokenSet = new Map();
  const resolving = new Set<string>();
  const resolveOne = (path: string): Token => {
    const done = resolved.get(path);
    if (done) return done;
    const token = raw.get(path);
    if (!token) throw new Error(`unknown token "${path}"`);
    if (resolving.has(path)) throw new Error(`alias cycle at ${path}`);
    resolving.add(path);
    let { type, value } = token;
    const alias = typeof value === "string" ? ALIAS.exec(value) : null;
    if (alias?.[1]) {
      const target = resolveOne(alias[1]);
      if (type && type !== target.type) throw new Error(`${path}: alias of a ${target.type} token cannot be a ${type}`);
      type = target.type;
      value = target.value;
    }
    if (!type) throw new Error(`${path}: no $type (set it on the token or a parent group)`);
    validate(path, type, value);
    const result: Token = { path, type, value, ...(token.description ? { description: token.description } : {}) };
    resolving.delete(path);
    resolved.set(path, result);
    return result;
  };
  for (const path of raw.keys()) resolveOne(path);
  return resolved;
}

function isDimension(v: unknown): v is DimensionValue {
  return isRecord(v) && typeof v["value"] === "number" && (v["unit"] === "px" || v["unit"] === "rem");
}
function isColor(v: unknown): v is ColorValue {
  return (
    isRecord(v) &&
    v["colorSpace"] === "oklch" &&
    Array.isArray(v["components"]) &&
    v["components"].length === 3 &&
    v["components"].every((n) => typeof n === "number") &&
    (v["alpha"] === undefined || typeof v["alpha"] === "number")
  );
}

function validate(path: string, type: TokenType, value: unknown): void {
  const ok =
    type === "color"
      ? isColor(value)
      : type === "dimension"
        ? isDimension(value)
        : type === "duration"
          ? isRecord(value) && typeof value["value"] === "number" && (value["unit"] === "ms" || value["unit"] === "s")
          : type === "number" || type === "fontWeight"
            ? typeof value === "number"
            : type === "fontFamily"
              ? Array.isArray(value) && value.every((f) => typeof f === "string")
              : type === "cubicBezier"
                ? Array.isArray(value) && value.length === 4 && value.every((n) => typeof n === "number")
                : Array.isArray(value) &&
                  value.every(
                    (s) =>
                      isRecord(s) &&
                      isColor(s["color"]) &&
                      isDimension(s["offsetX"]) &&
                      isDimension(s["offsetY"]) &&
                      isDimension(s["blur"]) &&
                      isDimension(s["spread"]),
                  );
  if (!ok) throw new Error(`${path}: invalid ${type} value ${JSON.stringify(value)}`);
}

/** CSS custom-property name: `--ab-` plus the path segments joined by hyphens. */
export function cssName(path: string): string {
  return `--ab-${path.split(".").join("-")}`;
}

const round = (n: number, digits = 4): number => Number(n.toFixed(digits));

export function colorCss(color: ColorValue): string {
  const [l, c, h] = color.components;
  const alpha = color.alpha ?? 1;
  return `oklch(${round(l * 100, 2)}% ${round(c)} ${round(h, 2)}${alpha < 1 ? ` / ${round(alpha, 3)}` : ""})`;
}

const GENERIC_FAMILIES = new Set([
  "serif",
  "sans-serif",
  "monospace",
  "cursive",
  "fantasy",
  "system-ui",
  "ui-serif",
  "ui-sans-serif",
  "ui-monospace",
  "ui-rounded",
  "-apple-system",
]);

export function cssValue(token: Token): string {
  const v = token.value;
  switch (token.type) {
    case "color":
      return colorCss(v as ColorValue);
    case "dimension": {
      const d = v as DimensionValue;
      return `${round(d.value)}${d.unit}`;
    }
    case "duration": {
      const d = v as DurationValue;
      return `${round(d.value)}${d.unit}`;
    }
    case "number":
    case "fontWeight":
      return String(round(v as number));
    case "fontFamily":
      return (v as string[]).map((f) => (GENERIC_FAMILIES.has(f) || /^[A-Za-z-]+$/.test(f) ? f : `"${f}"`)).join(", ");
    case "cubicBezier":
      return `cubic-bezier(${(v as number[]).join(", ")})`;
    case "shadow":
      return (v as ShadowLayer[])
        .map((s) =>
          [
            s.inset ? "inset" : "",
            ...[s.offsetX, s.offsetY, s.blur, s.spread].map((d) => `${round(d.value)}${d.unit}`),
            colorCss(s.color),
          ]
            .filter(Boolean)
            .join(" "),
        )
        .join(", ");
  }
}

/** Seconds of a duration token. */
export function seconds(token: Token): number {
  const d = token.value as DurationValue;
  return d.unit === "s" ? d.value : d.value / 1000;
}

/**
 * Step response of a damped spring (mass 1, natural frequency 2 pi / response, damping ratio 0 < damping <= 1),
 * the time after which it stays within `tolerance` of the target, and CSS `linear()` easing sampled from it.
 */
export function springEasing(
  response: number,
  damping: number,
  samples = 40,
  tolerance = 0.001,
): { easing: string; duration: number } {
  if (!(response > 0) || !(damping > 0 && damping <= 1))
    throw new Error(`spring needs response > 0 and 0 < damping <= 1 (got ${response}, ${damping})`);
  const w0 = (2 * Math.PI) / response;
  const x = (t: number): number => {
    if (damping === 1) return 1 - Math.exp(-w0 * t) * (1 + w0 * t);
    const wd = w0 * Math.sqrt(1 - damping * damping);
    return 1 - Math.exp(-damping * w0 * t) * (Math.cos(wd * t) + ((damping * w0) / wd) * Math.sin(wd * t));
  };
  let settle = 0;
  for (let t = 0; t <= 10; t += 0.0005) if (Math.abs(1 - x(t)) >= tolerance) settle = t;
  const duration = Math.ceil((settle + 0.0005) * 1000) / 1000;
  const points = Array.from({ length: samples + 1 }, (_, i) =>
    i === samples ? 1 : round(x((duration * i) / samples), 4),
  );
  return { easing: `linear(${points.join(", ")})`, duration };
}
