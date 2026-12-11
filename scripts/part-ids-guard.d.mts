// Types for scripts/part-ids-guard.mjs, so check-presets.ts, part-ids.ts and unit.test.ts can import it under tsc.
export function partIdProblems(catalogIds: Iterable<string>, list: unknown, retired: Record<string, string>): string[];
export function withNewIds(list: unknown, catalogIds: Iterable<string>, retired: Record<string, string>): string[];
