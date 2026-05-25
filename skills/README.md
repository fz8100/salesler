# Claude Code Skills for Sales OS

Skills that guide Claude Code while building this project. Each is a folder with a `SKILL.md`. Claude reads them when a triggering phrase appears in your prompt (frontmatter `description` controls triggering).

## Repo Layout

This project is **one git repo, two independent folders** (no monorepo workspaces, no shared types):

```
your-repo/
├── frontend/                   # Next.js (latest) → AWS Amplify
│   ├── package.json
│   └── src/...
├── backend/                    # Express on AWS Lambda
│   ├── package.json
│   └── src/...
├── docs/                       # Feature specs, screen specs
├── skills/                     # ← THIS FOLDER
└── .github/workflows/          # CI/CD with secrets injection
```

## Setup

Place this `skills/` folder at the root of your repo. Claude Code reads `SKILL.md` files from `skills/` automatically.

Alternative: symlink to `.claude/skills/` if your workflow expects that path:
```bash
mkdir -p .claude && ln -s ../skills .claude/skills
```

## How to Use

When starting a Claude Code session:

> "Read project-conventions and code-quality-standards skills, then help me build [feature]"

Claude will:
1. Read those two foundational skills
2. Identify other relevant skills from triggering descriptions
3. Read those too
4. Then start work

**Always have Claude read `project-conventions` AND `code-quality-standards` first.** These two together prevent 90% of drift.

## Skills Included

| Skill | Triggers on | Purpose |
|-------|-------------|---------|
| **project-conventions** | Every coding task | Master stack, locked decisions, anti-patterns, multi-tenancy |
| **code-quality-standards** | Any code change | File naming, 300 LOC cap, Typography, semantic HTML, strict TS |
| **building-frontend** | Pages, components, UI, PWA | Next.js + Amplify + PWA patterns |
| **building-backend** | API endpoints, Lambda, services | Express on Lambda + 6-Lambda microservices |
| **dynamodb-modeling** | Database queries, schema | Single-table design, no scans, access patterns |
| **auth-implementation** | Login, signup, JWT, sessions | Custom JWT, argon2id, role-based redirect, isSuperAdmin |
| **ai-features** | Anthropic API, prompts | Model selection, prompt caching, tier quotas |
| **realtime-features** | WebSocket, live updates | API Gateway WebSocket architecture |
| **integrations** | Dodo, IMAP, OAuth, SES, Slack | Third-party patterns + AES-256-GCM credential encryption |
| **testing-discipline** | Tests, QA, "done" | Strict TS, acceptance criteria workflow |

## Reading Order

**First session of any feature:**
1. `project-conventions` (always)
2. `code-quality-standards` (always)
3. Feature spec in `docs/features/NN-name.md`
4. Screen spec(s) in `docs/screens/NN-name.md`
5. Domain skills based on task

**Sprint 1 (foundation):**
1. project-conventions → code-quality-standards → building-backend → dynamodb-modeling → auth-implementation

## Verifying a Skill Triggered

Force it if you suspect drift:
> "Did you read project-conventions and code-quality-standards? Confirm and list what they say about file naming and the 6-Lambda split."

## Specs vs Skills

- **Specs** (`docs/features/`, `docs/screens/`) — tell Claude **what** to build
- **Skills** (`skills/`) — tell Claude **how** to build it

Both are needed. Don't skip either.
