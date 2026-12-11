# AGENTS.md — Shared Rules for OpenCode & Antigravity

## Rule 1: Legacy monolith is READ-ONLY

- `_reference/legacy-30k.html` is READ-ONLY. Never edit it. Never write to it,
  format it, or regenerate it.
- Never read the entire file into context at once. Read only targeted line
  ranges from `_reference/migration-map.md` (the line-number index), then read
  those specific ranges of `_reference/legacy-30k.html` if needed.
- `_reference/migration-map.md` is the map, not the source. When the map and
  the legacy file disagree, trust the legacy file at the cited line range.

## Rule 2: One universe per file, under 400 lines

- Keep every file in `src/` under 400 lines.
- One universe/galaxy per file, implementing `IUniverse`
  (`init`, `update`, `dispose`) from `src/universes/types.ts`.
- Universes own their scene objects and dispose them in `dispose()`.

## Rule 3: Shader precision and quality scaling

- All custom shaders must enforce `precision highp float;`.
- Scale particle counts and render targets by `QualityProfile`
  (`DESKTOP` vs `MOBILE`) from `src/core/QualityProfile.ts` — e.g. multiply
  base particle counts by `quality.particleMultiplier`.

## Rule 4: Type-check after every change

- Run `npx tsc --noEmit` after every change to verify zero TypeScript errors.
- Do not proceed on a failing type-check; fix the error first.
