# Feature: [Name]

**Category:** [Pipeline / AI / Inbox / Proposals / Auth / Billing / etc.]
**Tier availability:** [Free / Solo / Pro / Team]
**Status:** v1 / v1.5 / v2
**Build sprint:** Sprint N
**Related screens:** [Screen NN, Screen NN]
**Dependencies:** [Other features this requires]

---

## Overview

One paragraph explaining what this feature does, who it serves, and why it exists.

## Goals

- Business goal: what success means for the product
- User goal: what success means for the user
- Differentiation: how this compares to competitors

## User Stories

- As a [user type], I want [capability], so that [outcome]
- [3-5 stories covering primary flows]

## Detailed Behavior

### [Sub-flow 1 name]
Step-by-step behavior. Include UI states, transitions, edge conditions.

### [Sub-flow 2 name]
...

## Acceptance Criteria

Concrete, testable checklist:

- [ ] [Behavior X happens when Y]
- [ ] [State Z is persisted across reload]
- [ ] [Error case W shows specific message]
- [ ] [Tier gate enforces correctly]
- [ ] [Real-time update propagates within Ns]

## API Contracts

```
POST /api/[endpoint]
Request:  { ... }
Response: { ... }
Errors:   400 { code, message }
```

## Data Model

```
Entity: [Name]
PK: WORKSPACE#[id]
SK: ENTITY#[id]
Attributes:
  - field1: type
  - field2: type
GSI: GSI1 — by [pattern]
```

## AI Prompts (if applicable)

```
System: [system prompt]
User: [user template with {variables}]
Model: [Haiku 4.5 / Sonnet 4.5]
Max tokens: N
Prompt caching: yes/no
Estimated cost: $X per invocation
```

## Edge Cases

- **Case 1:** description → handling
- **Case 2:** description → handling
- **Case 3:** description → handling

## Testing Steps

### Test 1: [Happy path]
1. Setup: ...
2. Action: ...
3. Expected: ...

### Test 2: [Error path]
1. Setup: ...
2. Action: ...
3. Expected: ...

## Performance Targets

- [Metric] under [Threshold]
- [Operation] completes within [Time]

## Out of Scope (v2+)

Explicitly NOT in this build:
- Future feature 1
- Future feature 2

## Notes

Implementation tips, gotchas, links to similar patterns in Opsler if reusable.
