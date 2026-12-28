<p align="center">
  <img src="./public/paper-logo.png" alt="PAPER logo" width="140" />
</p>

<h1 align="center">PAPER</h1>

<p align="center">
  <strong>A Multi-Agent AI Orchestration Platform</strong>
</p>

<p align="center">
  <img src="https://img.shields.io/badge/Next.js-16-000000?style=flat-square&logo=next.js&logoColor=white" alt="Next.js" />
  <img src="https://img.shields.io/badge/TypeScript-5-3178C6?style=flat-square&logo=typescript&logoColor=white" alt="TypeScript" />
  <img src="https://img.shields.io/badge/Tailwind_CSS-4-06B6D4?style=flat-square&logo=tailwindcss&logoColor=white" alt="Tailwind CSS" />
  <img src="https://img.shields.io/badge/Drizzle_ORM-0.45-C5F74F?style=flat-square&logo=drizzle&logoColor=black" alt="Drizzle ORM" />
  <img src="https://img.shields.io/badge/PostgreSQL-Neon-00E599?style=flat-square&logo=postgresql&logoColor=black" alt="PostgreSQL" />
  <img src="https://img.shields.io/badge/Clerk-Auth-6C47FF?style=flat-square&logo=clerk&logoColor=white" alt="Clerk" />
  <img src="https://img.shields.io/badge/OpenRouter-LLM-1F2937?style=flat-square" alt="OpenRouter" />
  <img src="https://img.shields.io/badge/Trigger.dev-4-4F46E5?style=flat-square" alt="Trigger.dev" />
  <img src="https://img.shields.io/badge/Daytona-Sandbox-FF6A2A?style=flat-square" alt="Daytona" />
</p>

PAPER is a platform designed to build, orchestrate, and manage AI agents through a unified interface. It aims to simplify multi-agent workflows by providing a centralized environment for coordinating agents, managing tasks, and observing execution.

## Features

- **Multi-Agent Orchestration** — Coordinate multiple AI agents within a unified workflow.
- **Agent Management** — Create, configure, and manage AI agents.
- **Workflow Visualization** — Visualize agent workflows and execution paths.
- **Task Management** — Track tasks, execution status, and workflow progress.
- **Activity Monitoring** — Observe agent activity and execution history.
- **AI Integration** — Integrate language models through OpenRouter.
- **Execution Environment** — Support isolated execution environments through Daytona.

## Tech Stack

| Technology | Purpose |
|---|---|
| Next.js | Application framework |
| TypeScript | Type safety |
| Tailwind CSS | Styling |
| shadcn/ui | UI components |
| Lucide React | Icons |
| Drizzle ORM | Database ORM |
| PostgreSQL | Database |
| Clerk | Authentication |
| OpenRouter | LLM integration |
| Trigger.dev | Background task execution |
| Daytona | Development environments |

## Architecture

PAPER follows a modular architecture with separate application, data, AI integration, and execution responsibilities.

```text
PAPER
│
├── Frontend
│   ├── Dashboard
│   ├── Agent Management
│   ├── Workflow Canvas
│   └── Activity Monitoring
│
├── Backend
│   ├── API Routes
│   ├── Agent Management
│   ├── Workflow Management
│   └── Task Execution
│
├── Integrations
│   ├── OpenRouter
│   ├── Trigger.dev
│   └── Daytona
│
└── Database
    ├── Drizzle ORM
    └── PostgreSQL
```

*Architecture represents the intended system structure; individual modules may be under development.*

## Getting Started

### Prerequisites

- Node.js
- npm
- PostgreSQL
- Required API credentials for enabled integrations

### Installation

Clone the repository:

```bash
git clone <repository-url>
cd paper
```

Install dependencies:

```bash
npm install
```

### Environment Variables

Create a `.env.local` file in the project root.

```env
DATABASE_URL="postgresql://postgres:password@localhost:5432/paper"

NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY=
CLERK_SECRET_KEY=

OPENROUTER_API_KEY=
```

Add additional integration credentials as required by the enabled modules.

### Database Setup

Generate database migrations:

```bash
npx drizzle-kit generate
```

Apply migrations:

```bash
npx drizzle-kit migrate
```

### Run Development Server

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

## Project Structure

```text
paper/
├── app/
├── components/
├── drizzle/
├── db/
│   └── schema.ts
├── lib/
├── public/
├── drizzle.config.ts
├── package.json
└── README.md
```

*The structure above is illustrative; align it with the actual repository.*

## Roadmap

- [ ] Agent creation and configuration
- [ ] Multi-agent orchestration
- [ ] Visual workflow builder
- [ ] LLM provider integration
- [ ] Workflow execution engine
- [ ] Background task processing
- [ ] Execution history and monitoring
- [ ] Agent-to-agent communication
- [ ] Improved observability and debugging

## Contributing

Contributions, ideas, and suggestions are welcome.

1. Fork the repository.
2. Create a feature branch.
3. Commit your changes.
4. Open a pull request.

---