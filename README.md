# Salesler

AI-native sales OS for founder-led sellers.

> **Implementation roadmap:** See [`docs/PLAN.md`](docs/PLAN.md)

## Structure

```
salesler/
├── frontend/          # Next.js — deployed to AWS Amplify
├── backend/           # Express on Lambda (6 functions) — deployed via Serverless Framework
├── chrome-extension/  # Manifest V3 — X + LinkedIn DM capture
├── docs/              # Product specs, feature specs, screen specs
├── skills/            # Claude Code skill files (implementation blueprints)
└── .github/workflows/ # CI/CD — backend deploy + frontend deploy
```

## Getting started

Read `docs/PLAN.md` first. It is the master roadmap.
