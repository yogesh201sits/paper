<p align="center">
  <img src="./public/paper-logo.png" alt="PAPER logo" width="140" />
</p>

<h1 align="center">PAPER</h1>

<p align="center">
  <strong>AI agents with their own computer.</strong>
</p>

<p align="center">
  <img src="https://img.shields.io/badge/Next.js-16-000000?style=flat-square&logo=next.js&logoColor=white" alt="Next.js" />
  <img src="https://img.shields.io/badge/TypeScript-5-3178C6?style=flat-square&logo=typescript&logoColor=white" alt="TypeScript" />
  <img src="https://img.shields.io/badge/Tailwind_CSS-4-06B6D4?style=flat-square&logo=tailwindcss&logoColor=white" alt="Tailwind CSS" />
  <img src="https://img.shields.io/badge/Bun-1.3-000000?style=flat-square&logo=bun&logoColor=white" alt="Bun" />
  <img src="https://img.shields.io/badge/Drizzle_ORM-0.45-C5F74F?style=flat-square&logo=drizzle&logoColor=black" alt="Drizzle ORM" />
  <img src="https://img.shields.io/badge/PostgreSQL-Neon-00E599?style=flat-square&logo=postgresql&logoColor=black" alt="PostgreSQL" />
  <img src="https://img.shields.io/badge/Clerk-Auth-6C47FF?style=flat-square&logo=clerk&logoColor=white" alt="Clerk" />
  <img src="https://img.shields.io/badge/OpenRouter-LLM-1F2937?style=flat-square" alt="OpenRouter" />
  <img src="https://img.shields.io/badge/Trigger.dev-4-4F46E5?style=flat-square" alt="Trigger.dev" />
  <img src="https://img.shields.io/badge/Daytona-Sandbox-FF6A2A?style=flat-square" alt="Daytona" />
</p>

---

Most AI chat apps can only talk about work. **PAPER** gives your agents a real computer to do it on.

Create specialized agents, put them in direct or group chats, and hand them real tasks. They open apps, read and edit files, run commands, control the desktop without guessing pixels, remember what matters, and pass work to each other — while you watch live or check in later.

## What Makes PAPER Different

- **A real computer, not just a chat box** — Agents share an isolated cloud Linux desktop powered by Daytona, with a terminal, filesystem, and graphical UI.
- **Native desktop control** — Instead of relying on screenshots and brittle coordinates, agents read the desktop's accessibility tree directly to find buttons, inputs, and menus, act on them, and verify what changed.
- **Live desktop view** — Open the sandbox panel anytime to watch your agents work in real time via noVNC.
- **Multiple agents, one team** — Create bots with distinct names, avatars, roles, and instructions. Chat one-on-one or bring several into the same group thread.
- **Automatic handoffs** — When another agent in the chat is better suited for a subtask, the active agent hands it off and pulls the result back into one clear reply.
- **Memory that sticks** — Each agent keeps its own persistent memory across conversations so you don't repeat context.
- **Runs in the background** — Multi-step tasks stream smoothly and keep running asynchronously via Trigger.dev.

## How It Works

1. **Create an agent** — Pick a name, role, avatar, and instructions.
2. **Start a chat** — Message one agent directly or form a group chat.
3. **Give it a job** — The agent uses its cloud computer, memory, and teammates to get it done.
4. **Watch it happen** — Follow the reply stream and view the live desktop when you want to see it in action.

## Built With

| Layer | Technology |
|---|---|
| Framework | Next.js, React, TypeScript |
| Styling & UI | Tailwind CSS, shadcn/ui, Lucide React |
| Runtime & Tests | Bun |
| Auth | Clerk |
| Database | PostgreSQL (Neon), Drizzle ORM |
| AI & Models | AI SDK, OpenRouter |
| Background Jobs | Trigger.dev |
| Cloud Computer | Daytona (Sandbox, Computer Use & Accessibility API) |
| Live Desktop | noVNC |

## Getting Started

### 1. Clone and install

```bash
git clone https://github.com/yogesh201sits/paper.git
cd paper
bun install
```

### 2. Configure environment variables

Create `.env.local` in the project root:

```env
DATABASE_URL="postgresql://..."

NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY=
CLERK_SECRET_KEY=

OPENROUTER_API_KEY=
TRIGGER_SECRET_KEY=

DAYTONA_API_KEY=
PAPER_SHARED_SANDBOX_ID=
```

### 3. Push the database schema

```bash
bun run db:migrate
```

### 4. Run locally

Start the web app and Trigger.dev worker in separate terminals:

```bash
bun run dev
bun run trigger
```

Open [http://localhost:3000](http://localhost:3000).

## Testing

```bash
bun test                                      # Unit tests
bun run typecheck                             # Type check
bun run lib/daytona-accessibility.example.ts  # Live desktop accessibility demo
```

## Contributing

Fork the repo, create a branch, make your changes, and open a pull request.

## License

Add a license before distributing this project.

---

<p align="center">
  <strong>PAPER</strong> · AI agents with their own computer
</p>
