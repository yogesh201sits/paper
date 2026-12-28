import assert from "node:assert/strict"
import { describe, it } from "node:test"

import {
  AccessibilityError,
  createDesktopAccessibility,
  DesktopAccessibility,
  findElementsInObservation,
  normalizeAccessibilityNode,
  normalizeAccessibilityTree,
  normalizeRole,
  toCompactObservation,
  type ComputerUseAccessibilityClient,
  type RawAccessibilityTreeResponse,
} from "./daytona-accessibility"
import { getConfiguredSharedSandboxId, getSharedSandbox } from "./daytona"

function createSpy<Args extends unknown[], Result>(
  impl: (...args: Args) => Promise<Result>
) {
  const calls: Args[] = []
  let override: ((...args: Args) => Promise<Result>) | undefined
  const fn = async (...args: Args): Promise<Result> => {
    calls.push(args)
    if (override) {
      const current = override
      override = undefined
      return current(...args)
    }
    return impl(...args)
  }
  return Object.assign(fn, {
    calls,
    mockOnce: (next: (...args: Args) => Promise<Result>) => {
      override = next
    },
  })
}

function createMockClient(trees: RawAccessibilityTreeResponse[]) {
  let index = 0
  const getTree = createSpy(async () => {
    const value = trees[Math.min(index, trees.length - 1)]
    index += 1
    return value
  })
  const findNodes = createSpy(async () => ({ matches: [], truncated: false }))
  const focusNode = createSpy(async (_id: string) => {})
  const invokeNode = createSpy(async (_id: string, _action?: string) => {})
  const setNodeValue = createSpy(async (_id: string, _value: string) => {})
  const keyboardType = createSpy(async (_text: string, _delay?: number) => {})
  const keyboardPress = createSpy(
    async (_key: string, _modifiers?: string[]) => {}
  )
  const keyboardHotkey = createSpy(async (_keys: string) => {})
  const mouseScroll = createSpy(
    async (
      _x: number,
      _y: number,
      _direction: "up" | "down" | "left" | "right",
      _amount?: number,
      _modifiers?: string[]
    ) => true
  )

  const client: ComputerUseAccessibilityClient = {
    accessibility: {
      getTree,
      findNodes,
      focusNode,
      invokeNode,
      setNodeValue,
    },
    keyboard: {
      type: keyboardType,
      press: keyboardPress,
      hotkey: keyboardHotkey,
    },
    mouse: {
      scroll: mouseScroll,
    },
  }

  return {
    client,
    getTree,
    findNodes,
    focusNode,
    invokeNode,
    setNodeValue,
    keyboardType,
    keyboardPress,
    keyboardHotkey,
    mouseScroll,
  }
}

const sampleTree: RawAccessibilityTreeResponse = {
  truncated: false,
  root: {
    id: "root-1",
    role: "desktop frame",
    name: "Desktop",
    children: [
      {
        id: "win-1",
        role: "frame",
        name: "Login Window",
        children: [
          {
            id: "panel-1",
            role: "panel",
            name: "Credentials",
            children: [
              {
                id: "email-1",
                role: "entry",
                name: "Email",
                states: ["enabled", "focused"],
                actions: ["activate"],
              },
              {
                id: "btn-sign-in",
                role: "push-button",
                name: "Sign in",
                description: "Submit credentials",
                states: ["enabled"],
                actions: ["click"],
              },
              {
                id: "btn-disabled",
                role: "push button",
                name: "Reset",
                states: ["disabled"],
                actions: ["click"],
              },
              {
                id: "btn-dup-1",
                role: "button",
                name: "Cancel",
                states: ["sensitive"],
              },
              {
                id: "btn-dup-2",
                role: "button",
                name: "Cancel Dialog",
                states: ["sensitive"],
              },
            ],
          },
        ],
      },
    ],
  },
}

describe("normalizeRole", () => {
  it("normalizes common AT-SPI aliases", () => {
    assert.equal(normalizeRole("push-button"), "button")
    assert.equal(normalizeRole("Push Button"), "button")
    assert.equal(normalizeRole("check box"), "checkbox")
    assert.equal(normalizeRole("menu item"), "menuitem")
    assert.equal(normalizeRole(undefined), "unknown")
    assert.equal(normalizeRole("   "), "unknown")
  })
})

describe("normalizeAccessibilityTree", () => {
  it("normalizes hierarchy, roles, states, actions, and focused app while keeping raw", () => {
    const obs = normalizeAccessibilityTree(sampleTree, {
      observationId: "obs-1",
    })

    assert.equal(obs.observationId, "obs-1")
    assert.equal(obs.truncated, false)
    assert.equal(obs.raw, sampleTree)
    assert.deepEqual(obs.focusedApp, {
      id: "win-1",
      role: "frame",
      name: "Login Window",
    })

    const panel = obs.root?.children[0]?.children[0]
    assert.deepEqual(panel?.children[0], {
      id: "email-1",
      role: "entry",
      name: "Email",
      enabled: true,
      focused: true,
      actions: ["activate"],
      children: [],
    })
    assert.deepEqual(panel?.children[1], {
      id: "btn-sign-in",
      role: "button",
      name: "Sign in",
      description: "Submit credentials",
      enabled: true,
      actions: ["click"],
      children: [],
    })
    assert.equal(panel?.children[2]?.enabled, false)
    // Never invent unavailable fields
    assert.equal("value" in (panel?.children[0] ?? {}), false)

    const compact = toCompactObservation(obs)
    assert.equal("raw" in compact, false)
    assert.equal(compact.root?.id, "root-1")
  })

  it("handles empty accessibility trees", () => {
    const obs = normalizeAccessibilityTree({})
    assert.equal(obs.root, null)
    assert.equal(obs.focusedApp, undefined)
    assert.equal(obs.truncated, false)
  })

  it("handles missing node properties gracefully", () => {
    const node = normalizeAccessibilityNode({})
    assert.deepEqual(node, {
      id: "",
      role: "unknown",
      children: [],
    })
  })

  it("handles null fields returned by Daytona AT-SPI backend", () => {
    const obs = normalizeAccessibilityTree({
      truncated: null,
      root: {
        id: ":1.7:/org/a11y/atspi/accessible/root",
        role: "application",
        name: "Thunar",
        description: null,
        states: null,
        actions: null,
        bounds: { x: 0, y: 0, width: 0, height: 0 },
        children: null,
      },
    })
    assert.equal(obs.truncated, false)
    assert.deepEqual(obs.root, {
      id: ":1.7:/org/a11y/atspi/accessible/root",
      role: "application",
      name: "Thunar",
      children: [],
    })
  })

  it("enforces maxDepth on deeply nested trees", () => {
    const deep: RawAccessibilityTreeResponse = {
      root: {
        id: "n0",
        role: "frame",
        children: [
          {
            id: "n1",
            role: "panel",
            children: [
              {
                id: "n2",
                role: "panel",
                children: [
                  {
                    id: "n3",
                    role: "button",
                    name: "Deep Button",
                  },
                ],
              },
            ],
          },
        ],
      },
    }

    const obs = normalizeAccessibilityTree(deep, { maxDepth: 2 })
    assert.equal(obs.root?.id, "n0")
    assert.equal(obs.root?.children[0]?.id, "n1")
    assert.equal(obs.root?.children[0]?.children[0]?.id, "n2")
    assert.deepEqual(obs.root?.children[0]?.children[0]?.children, [])
  })

  it("filters tree by role while preserving ancestors", () => {
    const obs = normalizeAccessibilityTree(sampleTree, { role: "button" })
    const buttons = findElementsInObservation(obs, { role: "button" })
    assert.equal(buttons.matches.length, 4)
    assert.equal(obs.root?.id, "root-1")
  })
})

describe("element discovery", () => {
  it("supports exact matching and includes parent context", () => {
    const obs = normalizeAccessibilityTree(sampleTree, {
      observationId: "obs-find",
    })
    const result = findElementsInObservation(obs, {
      role: "button",
      name: "Sign in",
    })

    assert.equal(result.matches.length, 1)
    assert.equal(result.matches[0]?.id, "btn-sign-in")
    assert.equal(result.matches[0]?.role, "button")
    assert.equal(result.matches[0]?.name, "Sign in")
    assert.equal(result.matches[0]?.observationId, "obs-find")
    assert.equal(result.matches[0]?.enabled, true)
    assert.equal(
      result.matches[0]?.parentContext,
      "desktop frame: Desktop > frame: Login Window > panel: Credentials"
    )
  })

  it("supports substring matching and detects multiple matches", () => {
    const obs = normalizeAccessibilityTree(sampleTree, {
      observationId: "obs-sub",
    })
    const result = findElementsInObservation(obs, {
      role: "button",
      name: "Cancel",
      match: "substring",
    })

    assert.deepEqual(
      result.matches.map((m) => m.id),
      ["btn-dup-1", "btn-dup-2"]
    )
  })

  it("throws AMBIGUOUS_MATCH instead of choosing silently", async () => {
    const { client } = createMockClient([sampleTree])
    const desktop = new DesktopAccessibility(client)

    await assert.rejects(
      () =>
        desktop.find({ role: "button", name: "Cancel", match: "substring" }),
      (error: unknown) =>
        error instanceof AccessibilityError && error.code === "AMBIGUOUS_MATCH"
    )
  })

  it("throws NOT_FOUND when no element matches", async () => {
    const { client } = createMockClient([sampleTree])
    const desktop = new DesktopAccessibility(client)

    await assert.rejects(
      () => desktop.find({ role: "button", name: "Does Not Exist" }),
      (error: unknown) =>
        error instanceof AccessibilityError && error.code === "NOT_FOUND"
    )
  })

  it("detects disabled elements and refuses to click them", async () => {
    const { client, invokeNode } = createMockClient([sampleTree, sampleTree])
    const desktop = new DesktopAccessibility(client)

    const disabled = await desktop.find({ role: "button", name: "Reset" })
    assert.equal(disabled.enabled, false)

    await assert.rejects(
      () => desktop.click(disabled),
      (error: unknown) =>
        error instanceof AccessibilityError && error.code === "ELEMENT_DISABLED"
    )
    assert.equal(invokeNode.calls.length, 0)
  })
})

describe("stale reference protection", () => {
  it("rejects an unknown observationId", async () => {
    const { client, invokeNode } = createMockClient([sampleTree])
    const desktop = new DesktopAccessibility(client)

    await assert.rejects(
      () =>
        desktop.click({
          id: "btn-sign-in",
          role: "button",
          name: "Sign in",
          observationId: "missing-obs",
        }),
      (error: unknown) =>
        error instanceof AccessibilityError && error.code === "STALE_REFERENCE"
    )
    assert.equal(invokeNode.calls.length, 0)
  })

  it("rejects a reference whose node disappeared before action", async () => {
    const emptyAfter: RawAccessibilityTreeResponse = {
      root: { id: "root-1", role: "frame" },
    }
    const { client, invokeNode } = createMockClient([sampleTree, emptyAfter])
    const desktop = new DesktopAccessibility(client)

    const btn = await desktop.find({ role: "button", name: "Sign in" })
    await assert.rejects(
      () => desktop.click(btn),
      (error: unknown) =>
        error instanceof AccessibilityError && error.code === "STALE_REFERENCE"
    )
    assert.equal(invokeNode.calls.length, 0)
  })

  it("rejects a reference whose role changed", async () => {
    const mutated: RawAccessibilityTreeResponse = {
      root: {
        id: "btn-sign-in",
        role: "label",
        name: "Sign in",
      },
    }
    const { client, invokeNode } = createMockClient([sampleTree, mutated])
    const desktop = new DesktopAccessibility(client)

    const btn = await desktop.find({ role: "button", name: "Sign in" })
    await assert.rejects(
      () => desktop.click(btn),
      (error: unknown) =>
        error instanceof AccessibilityError && error.code === "STALE_REFERENCE"
    )
    assert.equal(invokeNode.calls.length, 0)
  })
})

describe("actions and verification", () => {
  it("executes click and verifies UI transition", async () => {
    const signedInTree: RawAccessibilityTreeResponse = {
      root: {
        id: "win-2",
        role: "frame",
        name: "Dashboard",
        children: [{ id: "lbl-ok", role: "label", name: "Welcome" }],
      },
    }
    const { client, invokeNode } = createMockClient([
      sampleTree, // find()
      sampleTree, // revalidate()
      signedInTree, // verify()
    ])
    const desktop = new DesktopAccessibility(client)

    const button = await desktop.find({ role: "button", name: "Sign in" })
    const result = await desktop.click(button, { action: "click" })

    assert.deepEqual(invokeNode.calls[0], ["btn-sign-in", "click"])
    assert.equal(result.success, true)
    assert.equal(result.action, "click")
    assert.equal(result.verification.verified, true)
    assert.equal(result.verification.attempts, 1)
  })

  it("reports verification timeout when UI does not change", async () => {
    const { client, invokeNode } = createMockClient([sampleTree])
    const desktop = new DesktopAccessibility(client, {
      defaultVerifyTimeoutMs: 40,
      defaultPollIntervalMs: 10,
    })

    const button = await desktop.find({ role: "button", name: "Sign in" })
    const result = await desktop.click(button)

    assert.equal(invokeNode.calls.length, 1)
    assert.equal(result.success, false)
    assert.equal(result.verification.verified, false)
    assert.match(result.verification.reason, /Timed out/)
  })

  it("executes setValue and verifies updated UI", async () => {
    const updatedTree: RawAccessibilityTreeResponse = {
      root: {
        id: "root-1",
        role: "frame",
        children: [
          {
            id: "email-1",
            role: "entry",
            name: "user@example.com",
            states: ["enabled", "focused"],
          },
        ],
      },
    }
    const { client, setNodeValue } = createMockClient([
      sampleTree, // find()
      sampleTree, // revalidate()
      updatedTree, // verify()
    ])
    const desktop = new DesktopAccessibility(client)

    const field = await desktop.find({ role: "entry", name: "Email" })
    const result = await desktop.setValue(field, "user@example.com")

    assert.deepEqual(setNodeValue.calls[0], ["email-1", "user@example.com"])
    assert.equal(result.success, true)
    assert.equal(result.action, "setValue")
    assert.equal(result.verification.verified, true)
  })

  it("wraps accessibility API failures in AccessibilityError", async () => {
    const { client, getTree } = createMockClient([sampleTree])
    getTree.mockOnce(async () => {
      throw new Error("AT-SPI daemon unavailable")
    })
    const desktop = new DesktopAccessibility(client)

    await assert.rejects(
      () => desktop.observe(),
      (error: unknown) =>
        error instanceof AccessibilityError &&
        error.code === "API_ERROR" &&
        error.message.includes("AT-SPI daemon unavailable")
    )
  })

  it("delegates keyboard and scroll to existing Daytona client methods", async () => {
    const { client, keyboardType, keyboardPress, keyboardHotkey, mouseScroll } =
      createMockClient([sampleTree])
    const desktop = new DesktopAccessibility(client)

    await desktop.type("hello", 10)
    await desktop.press("enter", ["ctrl"])
    await desktop.hotkey("ctrl+l")
    await desktop.scroll(100, 200, "down", 4)

    assert.deepEqual(keyboardType.calls[0], ["hello", 10])
    assert.deepEqual(keyboardPress.calls[0], ["enter", ["ctrl"]])
    assert.deepEqual(keyboardHotkey.calls[0], ["ctrl+l"])
    assert.deepEqual(mouseScroll.calls[0], [
      100,
      200,
      "down",
      4,
      undefined,
    ])
  })
})

const runIntegration = process.env.DAYTONA_INTEGRATION_TEST === "1"

describe("Daytona Accessibility integration", () => {
  it(
    "observes the live sandbox desktop accessibility tree",
    { skip: !runIntegration },
    async () => {
      const sandbox = await getSharedSandbox(getConfiguredSharedSandboxId())
      const { status } = await sandbox.computerUse.getStatus()
      if (status !== "active") await sandbox.computerUse.start()

      const desktop = createDesktopAccessibility(sandbox)
      const observation = await desktop.observe({ scope: "all", maxDepth: 3 })

      assert.equal(typeof observation.observationId, "string")
      assert.notEqual(observation.root, null)
    }
  )
})
