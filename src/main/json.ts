/** Reads values of an unknown shape: an export of the CLI, whose version the user chooses. */

export type JsonObject = Record<string, unknown>;

/**
 * net-benchmark up to 0.6.2 writes a bare NaN, which is not JSON, for each
 * number a target that never answered does not have.
 */
export function parseExport(json: string): JsonObject {
  try {
    return asObject(JSON.parse(json));
  } catch {
    throw new Error("The report of net-benchmark cannot be read. Version 0.6.3 or newer is needed.");
  }
}

export function asObject(value: unknown): JsonObject {
  return typeof value === "object" && value !== null && !Array.isArray(value) ? (value as JsonObject) : {};
}

export function asArray(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

export function asNumber(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

export function asString(value: unknown): string | null {
  return typeof value === "string" && value !== "" ? value : null;
}
