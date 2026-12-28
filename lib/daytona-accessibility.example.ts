/**
 * Demonstration: screenshot-independent desktop automation via Daytona's native
 * AT-SPI Accessibility API.
 *
 * Run with:
 *   bun run lib/daytona-accessibility.example.ts
 *
 * Optionally pass a target button name:
 *   TARGET_BUTTON_NAME="Applications" bun run lib/daytona-accessibility.example.ts
 */
import { getConfiguredSharedSandboxId, getSharedSandbox } from "./daytona"
import {
  createDesktopAccessibility,
  toCompactObservation,
} from "./daytona-accessibility"

async function main() {
  const sandboxId = getConfiguredSharedSandboxId()
  console.log(`Connecting to shared Daytona sandbox: ${sandboxId}`)

  const sandbox = await getSharedSandbox(sandboxId)
  const { status } = await sandbox.computerUse.getStatus()
  if (status !== "active") {
    console.log("Starting Computer Use services...")
    await sandbox.computerUse.start()
  }

  const desktop = createDesktopAccessibility(sandbox, {
    defaultScope: "all",
    defaultMaxDepth: 4,
    logger: {
      debug: (msg, meta) => console.log(`[debug] ${msg}`, meta ?? ""),
      error: (msg, meta) => console.error(`[error] ${msg}`, meta ?? ""),
    },
  })

  // 1. Observe the desktop accessibility tree (no screenshots)
  const initialTree = await desktop.observe({ scope: "all", maxDepth: 3 })
  console.log("\n--- Initial Accessibility Tree (compact JSON) ---")
  console.log(JSON.stringify(toCompactObservation(initialTree), null, 2))

  // 2. Discover a button by accessible name
  const targetName = process.env.TARGET_BUTTON_NAME
  const matches = await desktop.findAll({
    role: "button",
    ...(targetName ? { name: targetName, match: "substring" as const } : {}),
    includeDisabled: false,
    limit: 5,
  })

  if (matches.matches.length === 0) {
    console.log("\nNo enabled button found in the current accessibility tree.")
    return
  }

  const targetButton = matches.matches[0]
  console.log("\n--- Selected Button Reference ---")
  console.log(JSON.stringify(targetButton, null, 2))

  // 3. Invoke the button via native accessibility action and verify state change
  const result = await desktop.click(targetButton)
  console.log("\n--- Action & Verification Result ---")
  console.log(JSON.stringify(result, null, 2))

  // 4. Observe again to inspect updated UI state
  const updatedTree = await desktop.observe({ scope: "all", maxDepth: 3 })
  console.log("\n--- Updated Observation Summary ---")
  console.log(
    JSON.stringify(
      {
        observationId: updatedTree.observationId,
        focusedApp: updatedTree.focusedApp,
        truncated: updatedTree.truncated,
      },
      null,
      2
    )
  )
}

main().catch((error) => {
  console.error("Accessibility demo failed:", error)
  process.exitCode = 1
})
