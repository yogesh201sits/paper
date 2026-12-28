import type { Sandbox } from "@daytona/sdk"
import { tool, type InferUITools, type UIDataTypes, type UIMessage } from "ai"
import { z } from "zod"

import {
  getSharedSandbox,
  MEMORY_DIRECTORY,
  readBotMemory,
} from "@/lib/daytona"
import {
  createDesktopAccessibility,
  toCompactObservation,
  type DesktopAccessibility,
} from "@/lib/daytona-accessibility"
import type { HandoffTools } from "@/lib/handoff-tool"

// Enough for a model to work with, without one noisy command filling its context
const MAX_TEXT_LENGTH = 20_000

function truncate(text: string) {
  if (text.length <= MAX_TEXT_LENGTH) return text
  return `${text.slice(0, MAX_TEXT_LENGTH)}\n… truncated ${text.length - MAX_TEXT_LENGTH} more characters`
}

const point = {
  x: z.number().int().describe("Pixels from the left edge of the screen"),
  y: z.number().int().describe("Pixels from the top edge of the screen"),
}

// Each bot gets its own memory file while sharing the same lazily started runtime.
export function createSandboxTools(
  getSandboxId: () => string | Promise<string>,
  memoryFile: string
) {
  const sandboxes = new Map<string, Promise<Sandbox>>()
  const desktops = new Map<string, Promise<Sandbox>>()
  const accessibilityClients = new Map<string, Promise<DesktopAccessibility>>()

  async function getAccessibility(): Promise<DesktopAccessibility> {
    const id = await getSandboxId()

    let client = accessibilityClients.get(id)
    if (!client) {
      client = getDesktop()
        .then((sandbox) => createDesktopAccessibility(sandbox))
        .catch((error) => {
          accessibilityClients.delete(id)
          throw error
        })
      accessibilityClients.set(id, client)
    }
    return client
  }

  async function getSandbox() {
    const id = await getSandboxId()

    let sandbox = sandboxes.get(id)
    if (!sandbox) {
      sandbox = getSharedSandbox(id).catch((error) => {
        // Let the next tool call try again
        sandboxes.delete(id)
        throw error
      })
      sandboxes.set(id, sandbox)
    }
    return sandbox
  }

  async function getDesktop() {
    const id = await getSandboxId()

    let desktop = desktops.get(id)
    if (!desktop) {
      desktop = getSandbox()
        .then(async (sandbox) => {
          // Starting is slow even when everything is up, so ask first
          const { status } = await sandbox.computerUse.getStatus()
          if (status !== "active") await sandbox.computerUse.start()
          return sandbox
        })
        .catch((error) => {
          desktops.delete(id)
          throw error
        })
      desktops.set(id, desktop)
    }
    return desktop
  }

  return {
    bash: tool({
      description:
        "Run a shell command in your sandbox and get its output and exit code. Commands start in your home directory unless you pass cwd, and each call is a fresh shell.",
      inputSchema: z.object({
        command: z.string().describe("The shell command to run"),
        cwd: z.string().optional().describe("Directory to run the command in"),
        timeout: z
          .number()
          .int()
          .min(1)
          .max(600)
          .optional()
          .describe("Seconds to wait before giving up. Defaults to 60."),
      }),
      execute: async ({ command, cwd, timeout = 60 }) => {
        const sandbox = await getSandbox()
        const response = await sandbox.process.executeCommand(
          command,
          // No shell expands this one, and a bad directory fails confusingly
          cwd?.replace(/^~(\/|$)/, "") || undefined,
          undefined,
          timeout
        )
        return {
          exitCode: response.exitCode,
          output: truncate(response.result),
        }
      },
    }),

    readFile: tool({
      description: "Read a text file from your sandbox.",
      inputSchema: z.object({
        path: z
          .string()
          .describe("File path, absolute or relative to your home directory"),
      }),
      execute: async ({ path }) => {
        const sandbox = await getSandbox()
        const file = await sandbox.fs.downloadFile(path)
        return { content: truncate(file.toString("utf8")) }
      },
    }),

    writeFile: tool({
      description:
        "Write a text file in your sandbox, creating it and any missing folders, or replacing it if it exists.",
      inputSchema: z.object({
        path: z
          .string()
          .describe("File path, absolute or relative to your home directory"),
        content: z.string().describe("The full new content of the file"),
      }),
      execute: async ({ path, content }) => {
        const sandbox = await getSandbox()
        const file = Buffer.from(content, "utf8")
        await sandbox.fs.uploadFile(file, path)
        return { path, bytes: file.byteLength }
      },
    }),

    listFiles: tool({
      description: "List the files and folders in a directory of your sandbox.",
      inputSchema: z.object({
        path: z
          .string()
          .default(".")
          .describe(
            "Directory path, absolute or relative to your home directory"
          ),
      }),
      execute: async ({ path }) => {
        const sandbox = await getSandbox()
        const files = await sandbox.fs.listFiles(path)
        return {
          files: files.map((file) => ({
            name: file.name,
            isDir: file.isDir,
            size: file.size,
          })),
        }
      },
    }),

    recall: tool({
      description:
        "Read your memory: the notes you have saved across all your conversations with the person, including ones you cannot see from here. Call this before answering any question about the person, their preferences, their projects or anything said or decided earlier, and always before saying you do not know something or asking them to tell you again.",
      inputSchema: z.object({}),
      execute: async () => {
        const sandbox = await getSandbox()
        return {
          memory: truncate(await readBotMemory(sandbox, memoryFile)),
        }
      },
    }),

    remember: tool({
      description:
        "Save a note to your memory, so that you know it in every conversation with the person, not only this one. Call this whenever they ask you to remember something, and whenever you learn something worth knowing later: facts about them and their work, their preferences, decisions, standing instructions. Saying you will remember something does nothing unless you call this.",
      inputSchema: z.object({
        note: z
          .string()
          .describe(
            "What to remember, as one self-contained sentence that makes sense without this conversation"
          ),
      }),
      execute: async ({ note }) => {
        const sandbox = await getSandbox()
        const line = Buffer.from(`- ${note.trim()}\n`, "utf8")
        const response = await sandbox.process.executeCommand(
          `mkdir -p ${MEMORY_DIRECTORY} && echo ${line.toString("base64")} | base64 -d >> ${memoryFile}`
        )
        if (response.exitCode !== 0) throw new Error(response.result)
        return { remembered: note.trim() }
      },
    }),

    mouseClick: tool({
      description:
        "Click the mouse at a point on your sandbox's desktop. Look at the screen first to find the coordinates.",
      inputSchema: z.object({
        ...point,
        button: z.enum(["left", "right", "middle"]).default("left"),
        double: z.boolean().default(false).describe("Double-click"),
      }),
      execute: async ({ x, y, button, double }) => {
        const sandbox = await getDesktop()
        await sandbox.computerUse.mouse.click(x, y, button, double)
        return { x, y }
      },
    }),

    mouseMove: tool({
      description:
        "Move the mouse cursor to a point on your sandbox's desktop without clicking.",
      inputSchema: z.object(point),
      execute: async ({ x, y }) => {
        const sandbox = await getDesktop()
        await sandbox.computerUse.mouse.move(x, y)
        return { x, y }
      },
    }),

    mouseDrag: tool({
      description:
        "Press the left mouse button at one point on your sandbox's desktop, drag to another and release.",
      inputSchema: z.object({
        startX: point.x,
        startY: point.y,
        endX: point.x,
        endY: point.y,
      }),
      execute: async ({ startX, startY, endX, endY }) => {
        const sandbox = await getDesktop()
        await sandbox.computerUse.mouse.drag(startX, startY, endX, endY)
        return { x: endX, y: endY }
      },
    }),

    mouseScroll: tool({
      description:
        "Scroll the mouse wheel at a point on your sandbox's desktop.",
      inputSchema: z.object({
        ...point,
        direction: z.enum(["up", "down"]),
        amount: z
          .number()
          .int()
          .min(1)
          .max(50)
          .default(3)
          .describe("Wheel notches; each moves a few lines"),
      }),
      execute: async ({ x, y, direction, amount }) => {
        const sandbox = await getDesktop()
        await sandbox.computerUse.mouse.scroll(x, y, direction, amount)
        return { x, y, direction, amount }
      },
    }),

    keyboardType: tool({
      description:
        "Type text into whatever has keyboard focus on your sandbox's desktop. Newlines are typed as Enter.",
      inputSchema: z.object({
        text: z.string().describe("The text to type"),
      }),
      execute: async ({ text }) => {
        const sandbox = await getDesktop()
        await sandbox.computerUse.keyboard.type(text)
        return { typed: text.length }
      },
    }),

    keyboardPress: tool({
      description:
        "Press a single key on your sandbox's desktop, optionally with modifiers held, e.g. key 'enter', or key 'c' with modifiers ['ctrl'].",
      inputSchema: z.object({
        key: z
          .string()
          .describe(
            "A key name: a letter or digit, enter, escape, tab, backspace, delete, space, up, down, left, right, home, end, pageup, pagedown, f1-f12"
          ),
        modifiers: z.array(z.enum(["ctrl", "alt", "shift", "cmd"])).default([]),
      }),
      execute: async ({ key, modifiers }) => {
        const sandbox = await getDesktop()
        await sandbox.computerUse.keyboard.press(key, modifiers)
        return { key, modifiers }
      },
    }),

    desktopObserve: tool({
      description:
        "Read the desktop's native accessibility tree as structured JSON (roles, names, states, hierarchy) without taking a screenshot. Defaults to maxDepth 4 to keep output compact.",
      inputSchema: z.object({
        scope: z.enum(["all", "focused", "pid"]).default("all"),
        pid: z.number().int().optional(),
        maxDepth: z.number().int().min(0).max(12).default(4),
        role: z.string().optional().describe("Optional role filter, e.g. button"),
      }),
      execute: async ({ scope, pid, maxDepth, role }) => {
        const desktop = await getAccessibility()
        const observation = await desktop.observe({
          scope,
          pid,
          maxDepth,
          role,
        })
        return toCompactObservation(observation)
      },
    }),

    desktopFind: tool({
      description:
        "Find desktop UI elements by semantic role and accessible name using the native accessibility tree. Returns matching element references with observationId and parent context.",
      inputSchema: z.object({
        role: z.string().optional(),
        name: z.string().optional(),
        match: z.enum(["exact", "substring"]).default("exact"),
        scope: z.enum(["all", "focused", "pid"]).default("all"),
        includeDisabled: z.boolean().default(true),
        limit: z.number().int().min(1).max(50).optional(),
      }),
      execute: async (query) => {
        const desktop = await getAccessibility()
        return desktop.findAll(query)
      },
    }),

    desktopFocus: tool({
      description:
        "Focus a desktop UI element using a reference returned by desktopFind/desktopObserve. Revalidates the reference before focusing and verifies the result.",
      inputSchema: z.object({
        id: z.string().min(1),
        role: z.string().min(1),
        name: z.string().optional(),
        observationId: z.string().min(1),
      }),
      execute: async (ref) => {
        const desktop = await getAccessibility()
        return desktop.focus(ref)
      },
    }),

    desktopClick: tool({
      description:
        "Invoke a desktop UI element's native accessible action (e.g. click) using a reference returned by desktopFind/desktopObserve. Revalidates the reference and verifies the UI transition.",
      inputSchema: z.object({
        id: z.string().min(1),
        role: z.string().min(1),
        name: z.string().optional(),
        observationId: z.string().min(1),
        action: z.string().optional(),
      }),
      execute: async ({ action, ...ref }) => {
        const desktop = await getAccessibility()
        return desktop.click(ref, { action })
      },
    }),

    desktopSetValue: tool({
      description:
        "Set the value of a desktop UI input element using a reference returned by desktopFind/desktopObserve. Revalidates the reference and verifies the UI transition.",
      inputSchema: z.object({
        id: z.string().min(1),
        role: z.string().min(1),
        name: z.string().optional(),
        observationId: z.string().min(1),
        value: z.string(),
      }),
      execute: async ({ value, ...ref }) => {
        const desktop = await getAccessibility()
        return desktop.setValue(ref, value)
      },
    }),
  }
}

export type SandboxTools = ReturnType<typeof createSandboxTools>
// A reply carries the bot that started it and a group chat's message the bot it
// was sent to, so the chat can show who answered whom
export type ChatMessageMetadata = { botId?: string }
export type ChatUIMessage = UIMessage<
  ChatMessageMetadata,
  UIDataTypes,
  InferUITools<SandboxTools & HandoffTools>
>
