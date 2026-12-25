# CLAUDE.md

## How to verify a change

- Install: `bun install` (bun version is pinned in `package.json`).
- Dev server: `bun run storybook` (http://localhost:6006).
- Before saying a change is done, run `bun run verify` (biome, types, unit tests). A Stop
  hook runs it for you when the tree has changes.
- For a change to behavior in the browser, also run
  `bun run build && bun run test:e2e` (`bunx playwright install` once first).
  The browser tests load `dist`, so an old build tests old code.
