# Next.js template

This is a Next.js template with shadcn/ui.

## Adding components

To add components to your app, run the following command:

```bash
npx shadcn@latest add button
```

This will place the ui components in the `components` directory.

## Using components

To use the components in your app, import them as follows:

```tsx
import { Button } from "@/components/ui/button";
```

## Daytona Native Accessibility

This project extends the existing Daytona `computerUse` integration with screenshot-independent desktop observation and interaction via Daytona's native AT-SPI Accessibility API (`@daytona/sdk` `0.225.0`).

- Module: `lib/daytona-accessibility.ts`
  - `createDesktopAccessibility(sandbox, options)` wraps an existing `Sandbox` instance.
  - `observe(options)`: fetches and normalizes the accessibility tree into `SemanticNode` JSON (keeps `raw` for debugging; use `toCompactObservation()` for LLM context).
  - `find(query)` / `findAll(query)`: semantic element discovery with exact/substring name matching, parent context, disabled state detection, and `AMBIGUOUS_MATCH` protection.
  - `focus(ref)`, `click(ref)`, `setValue(ref, value)`: revalidates `ElementReference` against a fresh tree before acting (refuses stale/disabled targets) and returns a bounded-poll `ActionVerification` result.
  - `type`, `press`, `hotkey`, `scroll`: delegates to the existing Daytona `computerUse.keyboard` and `computerUse.mouse.scroll` methods.
- AI SDK tools: `lib/daytona-tools.ts` exposes `desktopObserve`, `desktopFind`, `desktopFocus`, `desktopClick`, and `desktopSetValue` alongside existing shell, file, keyboard, and mouse tools.

### Commands

```bash
bun test                                      # Run unit tests
bun run typecheck                             # Type-check with tsc --noEmit
bun run lib/daytona-accessibility.example.ts  # Live sandbox demo (no screenshots)
DAYTONA_INTEGRATION_TEST=1 bun test           # Include live Daytona integration test
```
