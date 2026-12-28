import type { Sandbox } from "@daytona/sdk"
import { z } from "zod"

// -----------------------------------------------------------------------------
// Raw Daytona AT-SPI payload types & validation
// -----------------------------------------------------------------------------

const rawBoundsSchema = z
  .object({
    x: z.number().nullish(),
    y: z.number().nullish(),
    width: z.number().nullish(),
    height: z.number().nullish(),
  })
  .passthrough()
  .nullish()

export type RawAccessibilityNode = {
  id?: string | null
  role?: string | null
  name?: string | null
  description?: string | null
  states?: string[] | null
  actions?: string[] | null
  bounds?: {
    x?: number | null
    y?: number | null
    width?: number | null
    height?: number | null
  } | null
  children?: RawAccessibilityNode[] | null
}

export type RawAccessibilityTreeResponse = {
  root?: RawAccessibilityNode | null
  truncated?: boolean | null
}

export type RawAccessibilityNodesResponse = {
  matches?: RawAccessibilityNode[] | null
  truncated?: boolean | null
}

const rawNodeSchema: z.ZodType<RawAccessibilityNode> = z.lazy(() =>
  z
    .object({
      id: z.string().nullish(),
      role: z.string().nullish(),
      name: z.string().nullish(),
      description: z.string().nullish(),
      states: z.array(z.string()).nullish(),
      actions: z.array(z.string()).nullish(),
      bounds: rawBoundsSchema,
      children: z.array(rawNodeSchema).nullish(),
    })
    .passthrough()
)

const rawTreeResponseSchema = z
  .object({
    root: rawNodeSchema.nullish(),
    truncated: z.boolean().nullish(),
  })
  .passthrough()

// -----------------------------------------------------------------------------
// Public semantic types
// -----------------------------------------------------------------------------

export interface SemanticNode {
  id: string
  role: string
  name?: string
  value?: string
  description?: string
  enabled?: boolean
  focused?: boolean
  selected?: boolean
  actions?: string[]
  children: SemanticNode[]
}

export interface ElementReference {
  id: string
  role: string
  name?: string
  observationId: string
  parentContext?: string
  enabled?: boolean
  actions?: string[]
}

export interface FocusedApplication {
  id: string
  role: string
  name?: string
}

export type AccessibilityScope = "all" | "focused" | "pid"

export interface ObserveOptions {
  scope?: AccessibilityScope
  pid?: number
  maxDepth?: number
  role?: string
}

export interface AccessibilityObservation {
  observationId: string
  scope: AccessibilityScope
  maxDepth?: number
  truncated: boolean
  root: SemanticNode | null
  focusedApp?: FocusedApplication
  observedAt: string
  raw: RawAccessibilityTreeResponse
}

export interface CompactAccessibilityObservation {
  observationId: string
  scope: AccessibilityScope
  truncated: boolean
  focusedApp?: FocusedApplication
  root: SemanticNode | null
}

export type MatchMode = "exact" | "substring"

export interface ElementQuery {
  role?: string
  name?: string
  match?: MatchMode
  scope?: AccessibilityScope
  pid?: number
  maxDepth?: number
  includeDisabled?: boolean
  limit?: number
}

export interface FindElementsResult {
  observationId: string
  matches: ElementReference[]
  truncated: boolean
}

export interface ActionVerification {
  verified: boolean
  reason: string
  attempts: number
  elapsedMs: number
}

export type AccessibilityErrorCode =
  | "API_ERROR"
  | "VALIDATION_ERROR"
  | "NOT_FOUND"
  | "AMBIGUOUS_MATCH"
  | "ELEMENT_DISABLED"
  | "STALE_REFERENCE"

export class AccessibilityError extends Error {
  readonly code: AccessibilityErrorCode
  readonly details?: Record<string, unknown>

  constructor(
    code: AccessibilityErrorCode,
    message: string,
    options?: { cause?: unknown; details?: Record<string, unknown> }
  ) {
    super(message, options?.cause !== undefined ? { cause: options.cause } : undefined)
    this.name = "AccessibilityError"
    this.code = code
    this.details = options?.details
  }
}

export interface AccessibilityActionResult {
  success: boolean
  action: "focus" | "click" | "setValue"
  target: ElementReference
  verification: ActionVerification
  observationId?: string
}

export interface VerificationOptions {
  verify?: boolean
  timeoutMs?: number
  pollIntervalMs?: number
  expect?: (observation: AccessibilityObservation) => boolean | { verified: boolean; reason: string }
}

export interface ClickOptions extends VerificationOptions {
  action?: string
}

export type ScrollDirection = "up" | "down" | "left" | "right"

// Minimal interface matching Daytona SDK's Sandbox.computerUse subset so unit
// tests can inject lightweight mocks without constructing a full Sandbox.
export interface ComputerUseAccessibilityClient {
  accessibility: {
    getTree(options?: {
      scope?: string
      pid?: number
      maxDepth?: number
    }): Promise<RawAccessibilityTreeResponse>
    findNodes(options?: {
      limit?: number
      name?: string
      nameMatch?: string
      pid?: number
      role?: string
      scope?: string
      states?: string[]
    }): Promise<RawAccessibilityNodesResponse>
    focusNode(id: string): Promise<void>
    invokeNode(id: string, action?: string): Promise<void>
    setNodeValue(id: string, value: string): Promise<void>
  }
  keyboard: {
    type(text: string, delay?: number): Promise<void>
    press(key: string, modifiers?: string[]): Promise<void>
    hotkey(keys: string): Promise<void>
  }
  mouse: {
    scroll(
      x: number,
      y: number,
      direction: ScrollDirection,
      amount?: number,
      modifiers?: string[]
    ): Promise<boolean>
  }
}

export interface DesktopAccessibilityLogger {
  debug?: (message: string, meta?: Record<string, unknown>) => void
  warn?: (message: string, meta?: Record<string, unknown>) => void
  error?: (message: string, meta?: Record<string, unknown>) => void
}

export interface DesktopAccessibilityOptions {
  defaultScope?: AccessibilityScope
  defaultMaxDepth?: number
  defaultVerifyTimeoutMs?: number
  defaultPollIntervalMs?: number
  maxCachedObservations?: number
  logger?: DesktopAccessibilityLogger
}

// -----------------------------------------------------------------------------
// Role & state normalization
// -----------------------------------------------------------------------------

const ROLE_ALIASES: Record<string, string> = {
  "push button": "button",
  "push-button": "button",
  push_button: "button",
  "check box": "checkbox",
  "check-box": "checkbox",
  "combo box": "combobox",
  "combo-box": "combobox",
  "radio button": "radio",
  "radio-button": "radio",
  "page tab": "tab",
  "page-tab": "tab",
  "menu item": "menuitem",
  "menu-item": "menuitem",
  "list item": "listitem",
  "list-item": "listitem",
  "toggle button": "togglebutton",
  "toggle-button": "togglebutton",
}

export function normalizeRole(rawRole?: string | null): string {
  if (!rawRole) return "unknown"
  const cleaned = rawRole.trim().toLowerCase()
  if (!cleaned) return "unknown"
  return ROLE_ALIASES[cleaned] ?? cleaned
}

function parseStates(states?: string[] | null): {
  enabled?: boolean
  focused?: boolean
  selected?: boolean
} {
  if (!states || states.length === 0) return {}

  const normalized = new Set(states.map((s) => s.trim().toLowerCase()))
  const result: {
    enabled?: boolean
    focused?: boolean
    selected?: boolean
  } = {}

  if (normalized.has("disabled") || normalized.has("insensitive")) {
    result.enabled = false
  } else if (normalized.has("enabled") || normalized.has("sensitive")) {
    result.enabled = true
  }

  if (normalized.has("focused")) {
    result.focused = true
  }

  if (normalized.has("selected")) {
    result.selected = true
  }

  return result
}

function cleanOptionalString(value?: string | null): string | undefined {
  if (typeof value !== "string") return undefined
  const trimmed = value.trim()
  return trimmed.length > 0 ? trimmed : undefined
}

export interface NormalizeOptions {
  maxDepth?: number
  roleFilter?: string
}

export function normalizeAccessibilityNode(
  raw: RawAccessibilityNode,
  options: NormalizeOptions = {},
  depth = 0
): SemanticNode {
  const role = normalizeRole(raw.role)
  const name = cleanOptionalString(raw.name)
  const description = cleanOptionalString(raw.description)
  const stateFlags = parseStates(raw.states)
  const actions =
    raw.actions && raw.actions.length > 0
      ? raw.actions.map((a) => a.trim()).filter((a) => a.length > 0)
      : undefined

  const canDescend =
    options.maxDepth === undefined || depth < options.maxDepth
  const rawChildren = canDescend && Array.isArray(raw.children) ? raw.children : []

  const children = rawChildren.map((child) =>
    normalizeAccessibilityNode(child, options, depth + 1)
  )

  const node: SemanticNode = {
    id: cleanOptionalString(raw.id) ?? "",
    role,
    children,
  }

  if (name !== undefined) node.name = name
  if (description !== undefined) node.description = description
  if (stateFlags.enabled !== undefined) node.enabled = stateFlags.enabled
  if (stateFlags.focused !== undefined) node.focused = stateFlags.focused
  if (stateFlags.selected !== undefined) node.selected = stateFlags.selected
  if (actions && actions.length > 0) node.actions = actions

  return node
}

function filterTreeByRole(
  node: SemanticNode,
  targetRole: string,
  isRoot = true
): SemanticNode | null {
  const filteredChildren: SemanticNode[] = []
  for (const child of node.children) {
    const kept = filterTreeByRole(child, targetRole, false)
    if (kept) filteredChildren.push(kept)
  }

  const matches = node.role === targetRole
  if (matches || filteredChildren.length > 0) {
    return { ...node, children: filteredChildren }
  }

  if (isRoot) {
    return null
  }

  return null
}

const APP_ROLES = new Set(["application", "frame", "window", "dialog"])

function findFocusedApplication(
  root: SemanticNode | null
): FocusedApplication | undefined {
  if (!root) return undefined

  function containsFocused(node: SemanticNode): boolean {
    if (node.focused) return true
    return node.children.some(containsFocused)
  }

  function walk(node: SemanticNode): FocusedApplication | undefined {
    for (const child of node.children) {
      const deeper = walk(child)
      if (deeper) return deeper
    }
    if (APP_ROLES.has(node.role) && containsFocused(node)) {
      return {
        id: node.id,
        role: node.role,
        ...(node.name !== undefined ? { name: node.name } : {}),
      }
    }
    return undefined
  }

  const detected = walk(root)
  if (detected) return detected

  if (APP_ROLES.has(root.role)) {
    return {
      id: root.id,
      role: root.role,
      ...(root.name !== undefined ? { name: root.name } : {}),
    }
  }

  return undefined
}

export function normalizeAccessibilityTree(
  rawResponse: RawAccessibilityTreeResponse,
  options: {
    observationId?: string
    scope?: AccessibilityScope
    maxDepth?: number
    role?: string
  } = {}
): AccessibilityObservation {
  const parsed = rawTreeResponseSchema.safeParse(rawResponse)
  if (!parsed.success) {
    throw new AccessibilityError(
      "VALIDATION_ERROR",
      "Invalid accessibility tree response from Daytona.",
      { details: { issues: parsed.error.issues } }
    )
  }

  const data = parsed.data
  const scope = options.scope ?? "all"
  const observationId = options.observationId ?? crypto.randomUUID()
  const maxDepth = options.maxDepth
  const roleFilter = options.role ? normalizeRole(options.role) : undefined

  let root: SemanticNode | null = data.root
    ? normalizeAccessibilityNode(data.root, { maxDepth, roleFilter })
    : null

  const focusedApp = findFocusedApplication(root)

  if (root && roleFilter) {
    root = filterTreeByRole(root, roleFilter)
  }

  return {
    observationId,
    scope,
    ...(maxDepth !== undefined ? { maxDepth } : {}),
    truncated: Boolean(data.truncated),
    root,
    ...(focusedApp ? { focusedApp } : {}),
    observedAt: new Date().toISOString(),
    raw: rawResponse,
  }
}

export function toCompactObservation(
  observation: AccessibilityObservation
): CompactAccessibilityObservation {
  return {
    observationId: observation.observationId,
    scope: observation.scope,
    truncated: observation.truncated,
    ...(observation.focusedApp ? { focusedApp: observation.focusedApp } : {}),
    root: observation.root,
  }
}

// -----------------------------------------------------------------------------
// Tree traversal & element discovery
// -----------------------------------------------------------------------------

interface IndexedNode {
  node: SemanticNode
  parentContext?: string
}

function indexTree(root: SemanticNode | null): IndexedNode[] {
  if (!root) return []
  const items: IndexedNode[] = []

  function walk(node: SemanticNode, ancestors: string[]) {
    const parentContext =
      ancestors.length > 0 ? ancestors.slice(-3).join(" > ") : undefined
    items.push({ node, parentContext })

    const label = node.name ? `${node.role}: ${node.name}` : node.role
    const nextAncestors =
      node.role === "unknown" && !node.name
        ? ancestors
        : [...ancestors, label]

    for (const child of node.children) {
      walk(child, nextAncestors)
    }
  }

  walk(root, [])
  return items
}

function matchesQuery(node: SemanticNode, query: ElementQuery): boolean {
  if (!node.id) return false

  if (query.role !== undefined) {
    const expectedRole = normalizeRole(query.role)
    if (node.role !== expectedRole) return false
  }

  if (query.name !== undefined) {
    const targetName = query.name.trim().toLowerCase()
    const nodeName = (node.name ?? "").trim().toLowerCase()
    const matchMode = query.match ?? "exact"

    if (matchMode === "exact") {
      if (nodeName !== targetName) return false
    } else {
      if (!nodeName.includes(targetName)) return false
    }
  }

  if (query.includeDisabled === false && node.enabled === false) {
    return false
  }

  return true
}

function toElementReference(
  entry: IndexedNode,
  observationId: string
): ElementReference {
  const ref: ElementReference = {
    id: entry.node.id,
    role: entry.node.role,
    observationId,
  }
  if (entry.node.name !== undefined) ref.name = entry.node.name
  if (entry.parentContext !== undefined) ref.parentContext = entry.parentContext
  if (entry.node.enabled !== undefined) ref.enabled = entry.node.enabled
  if (entry.node.actions && entry.node.actions.length > 0) {
    ref.actions = entry.node.actions
  }
  return ref
}

export function findElementsInObservation(
  observation: AccessibilityObservation,
  query: ElementQuery
): FindElementsResult {
  const indexed = indexTree(observation.root)
  const matching = indexed.filter((entry) => matchesQuery(entry.node, query))

  const limit = query.limit ?? matching.length
  const truncated = matching.length > limit
  const sliced = matching.slice(0, limit)

  return {
    observationId: observation.observationId,
    matches: sliced.map((entry) =>
      toElementReference(entry, observation.observationId)
    ),
    truncated,
  }
}

function findNodeById(
  root: SemanticNode | null,
  id: string
): SemanticNode | undefined {
  if (!root) return undefined
  if (root.id === id) return root
  for (const child of root.children) {
    const found = findNodeById(child, id)
    if (found) return found
  }
  return undefined
}

function fingerprintTree(root: SemanticNode | null): string {
  if (!root) return "empty"
  const parts: string[] = []
  function walk(node: SemanticNode) {
    parts.push(
      `${node.id}|${node.role}|${node.name ?? ""}|${node.enabled ?? ""}|${node.focused ?? ""}|${node.selected ?? ""}|${node.value ?? ""}`
    )
    for (const child of node.children) walk(child)
  }
  walk(root)
  return parts.join(";")
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

function formatErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

// -----------------------------------------------------------------------------
// High-level Desktop Accessibility controller
// -----------------------------------------------------------------------------

export class DesktopAccessibility {
  private readonly client: ComputerUseAccessibilityClient
  private readonly defaultScope: AccessibilityScope
  private readonly defaultMaxDepth: number | undefined
  private readonly defaultVerifyTimeoutMs: number
  private readonly defaultPollIntervalMs: number
  private readonly maxCachedObservations: number
  private readonly logger: DesktopAccessibilityLogger
  private readonly observations = new Map<string, AccessibilityObservation>()

  constructor(
    client: ComputerUseAccessibilityClient,
    options: DesktopAccessibilityOptions = {}
  ) {
    this.client = client
    this.defaultScope = options.defaultScope ?? "all"
    this.defaultMaxDepth = options.defaultMaxDepth
    this.defaultVerifyTimeoutMs = options.defaultVerifyTimeoutMs ?? 2000
    this.defaultPollIntervalMs = options.defaultPollIntervalMs ?? 200
    this.maxCachedObservations = options.maxCachedObservations ?? 20
    this.logger = options.logger ?? {}
  }

  private cacheObservation(observation: AccessibilityObservation): void {
    this.observations.set(observation.observationId, observation)
    if (this.observations.size > this.maxCachedObservations) {
      const oldestKey = this.observations.keys().next().value
      if (oldestKey !== undefined) {
        this.observations.delete(oldestKey)
      }
    }
  }

  async observe(options: ObserveOptions = {}): Promise<AccessibilityObservation> {
    const scope = options.scope ?? this.defaultScope
    const maxDepth = options.maxDepth ?? this.defaultMaxDepth

    let raw: RawAccessibilityTreeResponse
    try {
      raw = await this.client.accessibility.getTree({
        scope,
        ...(options.pid !== undefined ? { pid: options.pid } : {}),
        ...(maxDepth !== undefined ? { maxDepth } : {}),
      })
    } catch (error) {
      this.logger.error?.("Failed to fetch accessibility tree", {
        scope,
        error: formatErrorMessage(error),
      })
      throw new AccessibilityError(
        "API_ERROR",
        `Failed to retrieve accessibility tree: ${formatErrorMessage(error)}`,
        { cause: error }
      )
    }

    const observation = normalizeAccessibilityTree(raw, {
      scope,
      maxDepth,
      role: options.role,
    })
    this.cacheObservation(observation)
    this.logger.debug?.("Observed accessibility tree", {
      observationId: observation.observationId,
      scope,
      truncated: observation.truncated,
    })
    return observation
  }

  async findAll(query: ElementQuery): Promise<FindElementsResult> {
    const observation = await this.observe({
      scope: query.scope,
      pid: query.pid,
      maxDepth: query.maxDepth,
    })
    return findElementsInObservation(observation, query)
  }

  async find(query: ElementQuery): Promise<ElementReference> {
    const result = await this.findAll(query)
    if (result.matches.length === 0) {
      throw new AccessibilityError(
        "NOT_FOUND",
        `No accessibility element matched ${JSON.stringify({
          role: query.role,
          name: query.name,
          match: query.match ?? "exact",
        })}.`
      )
    }

    if (result.matches.length > 1) {
      throw new AccessibilityError(
        "AMBIGUOUS_MATCH",
        `Multiple (${result.matches.length}) accessibility elements matched. Refine the query with role, exact name, or scope.`,
        { details: { matches: result.matches } }
      )
    }

    return result.matches[0]
  }

  private async revalidateReference(
    ref: ElementReference
  ): Promise<{ before: AccessibilityObservation; node: SemanticNode }> {
    if (!ref.id || !ref.observationId) {
      throw new AccessibilityError(
        "STALE_REFERENCE",
        "Element reference is missing required id or observationId."
      )
    }

    const knownObservation = this.observations.get(ref.observationId)
    if (!knownObservation) {
      throw new AccessibilityError(
        "STALE_REFERENCE",
        `Observation ${ref.observationId} is unknown or expired. Call observe() or find() again.`,
        { details: { reference: ref } }
      )
    }

    const fresh = await this.observe({
      scope: knownObservation.scope,
      maxDepth: knownObservation.maxDepth,
    })
    const liveNode = findNodeById(fresh.root, ref.id)
    if (!liveNode) {
      throw new AccessibilityError(
        "STALE_REFERENCE",
        `Element "${ref.id}" is no longer present in the accessibility tree.`,
        { details: { reference: ref } }
      )
    }

    if (liveNode.role !== normalizeRole(ref.role)) {
      throw new AccessibilityError(
        "STALE_REFERENCE",
        `Element "${ref.id}" changed role from "${ref.role}" to "${liveNode.role}".`,
        { details: { reference: ref, liveRole: liveNode.role } }
      )
    }

    if (ref.name !== undefined && liveNode.name !== ref.name) {
      throw new AccessibilityError(
        "STALE_REFERENCE",
        `Element "${ref.id}" changed name from "${ref.name}" to "${liveNode.name ?? ""}".`,
        { details: { reference: ref, liveName: liveNode.name } }
      )
    }

    if (liveNode.enabled === false) {
      throw new AccessibilityError(
        "ELEMENT_DISABLED",
        `Element "${ref.name ?? ref.id}" (${ref.role}) is disabled and cannot be interacted with.`,
        { details: { reference: ref } }
      )
    }

    return { before: fresh, node: liveNode }
  }

  private async verifyTransition(
    action: "focus" | "click" | "setValue",
    ref: ElementReference,
    before: AccessibilityObservation,
    options: VerificationOptions,
    defaultCheck: (after: AccessibilityObservation) => {
      verified: boolean
      reason: string
    }
  ): Promise<{ verification: ActionVerification; latest?: AccessibilityObservation }> {
    if (options.verify === false) {
      return {
        verification: {
          verified: true,
          reason: "Verification skipped by caller",
          attempts: 0,
          elapsedMs: 0,
        },
      }
    }

    const timeoutMs = options.timeoutMs ?? this.defaultVerifyTimeoutMs
    const pollIntervalMs = options.pollIntervalMs ?? this.defaultPollIntervalMs
    const start = Date.now()
    let attempts = 0
    let latest: AccessibilityObservation | undefined

    while (true) {
      attempts += 1
      latest = await this.observe({
        scope: before.scope,
        maxDepth: before.maxDepth,
      })

      if (options.expect) {
        const outcome = options.expect(latest)
        const result =
          typeof outcome === "boolean"
            ? {
                verified: outcome,
                reason: outcome
                  ? "Expected UI transition detected"
                  : "Expected UI transition not yet detected",
              }
            : outcome
        if (result.verified) {
          return {
            verification: {
              ...result,
              attempts,
              elapsedMs: Date.now() - start,
            },
            latest,
          }
        }
      } else {
        const result = defaultCheck(latest)
        if (result.verified) {
          return {
            verification: {
              ...result,
              attempts,
              elapsedMs: Date.now() - start,
            },
            latest,
          }
        }
      }

      const elapsed = Date.now() - start
      if (elapsed >= timeoutMs) {
        return {
          verification: {
            verified: false,
            reason: `Timed out after ${elapsed}ms waiting for expected UI transition after ${action} on "${ref.name ?? ref.id}"`,
            attempts,
            elapsedMs: elapsed,
          },
          latest,
        }
      }

      const remaining = timeoutMs - elapsed
      await delay(Math.min(pollIntervalMs, Math.max(remaining, 1)))
    }
  }

  async focus(
    ref: ElementReference,
    options: VerificationOptions = {}
  ): Promise<AccessibilityActionResult> {
    const { before } = await this.revalidateReference(ref)

    try {
      await this.client.accessibility.focusNode(ref.id)
    } catch (error) {
      throw new AccessibilityError(
        "API_ERROR",
        `Failed to focus element "${ref.name ?? ref.id}": ${formatErrorMessage(error)}`,
        { cause: error, details: { reference: ref } }
      )
    }

    const { verification, latest } = await this.verifyTransition(
      "focus",
      ref,
      before,
      options,
      (after) => {
        const target = findNodeById(after.root, ref.id)
        if (target?.focused) {
          return {
            verified: true,
            reason: "Target element is now focused",
          }
        }
        return {
          verified: false,
          reason: "Target element did not report focused state",
        }
      }
    )

    return {
      success: verification.verified,
      action: "focus",
      target: ref,
      verification,
      ...(latest ? { observationId: latest.observationId } : {}),
    }
  }

  async click(
    ref: ElementReference,
    options: ClickOptions = {}
  ): Promise<AccessibilityActionResult> {
    const { before } = await this.revalidateReference(ref)
    const beforeFingerprint = fingerprintTree(before.root)

    try {
      await this.client.accessibility.invokeNode(ref.id, options.action)
    } catch (error) {
      throw new AccessibilityError(
        "API_ERROR",
        `Failed to click element "${ref.name ?? ref.id}": ${formatErrorMessage(error)}`,
        { cause: error, details: { reference: ref, action: options.action } }
      )
    }

    const { verification, latest } = await this.verifyTransition(
      "click",
      ref,
      before,
      options,
      (after) => {
        if (fingerprintTree(after.root) !== beforeFingerprint) {
          return {
            verified: true,
            reason: "Expected UI transition detected",
          }
        }
        return {
          verified: false,
          reason: "Accessibility tree did not change after click",
        }
      }
    )

    return {
      success: verification.verified,
      action: "click",
      target: ref,
      verification,
      ...(latest ? { observationId: latest.observationId } : {}),
    }
  }

  async setValue(
    ref: ElementReference,
    value: string,
    options: VerificationOptions = {}
  ): Promise<AccessibilityActionResult> {
    const { before } = await this.revalidateReference(ref)
    const beforeFingerprint = fingerprintTree(before.root)

    try {
      await this.client.accessibility.setNodeValue(ref.id, value)
    } catch (error) {
      throw new AccessibilityError(
        "API_ERROR",
        `Failed to set value on element "${ref.name ?? ref.id}": ${formatErrorMessage(error)}`,
        { cause: error, details: { reference: ref } }
      )
    }

    const { verification, latest } = await this.verifyTransition(
      "setValue",
      ref,
      before,
      options,
      (after) => {
        const target = findNodeById(after.root, ref.id)
        if (target && (target.value === value || target.name === value)) {
          return {
            verified: true,
            reason: "Target element reflects the updated value",
          }
        }
        if (fingerprintTree(after.root) !== beforeFingerprint) {
          return {
            verified: true,
            reason: "UI state changed after setValue",
          }
        }
        return {
          verified: false,
          reason: "Accessibility tree did not reflect the new value",
        }
      }
    )

    return {
      success: verification.verified,
      action: "setValue",
      target: ref,
      verification,
      ...(latest ? { observationId: latest.observationId } : {}),
    }
  }

  async type(text: string, delayMs?: number): Promise<void> {
    await this.client.keyboard.type(text, delayMs)
  }

  async press(key: string, modifiers: string[] = []): Promise<void> {
    await this.client.keyboard.press(key, modifiers)
  }

  async hotkey(keys: string): Promise<void> {
    await this.client.keyboard.hotkey(keys)
  }

  async scroll(
    x: number,
    y: number,
    direction: ScrollDirection,
    amount = 3,
    modifiers?: string[]
  ): Promise<boolean> {
    return this.client.mouse.scroll(x, y, direction, amount, modifiers)
  }
}

export function createDesktopAccessibility(
  sandbox: Sandbox,
  options?: DesktopAccessibilityOptions
): DesktopAccessibility {
  return new DesktopAccessibility(sandbox.computerUse, options)
}
