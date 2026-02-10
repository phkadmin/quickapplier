# Career Application Agent (Desktop)

Local-first Electron app implementing the attached PRD/TPD/Design specs for an assistive, trust-first career application workflow.

## What this build includes

- Electron desktop shell with secure preload/IPC boundary
- React renderer with shadcn-style component foundation (Tailwind + Radix)
- Encrypted local persistence for all user state (profiles, memory, queue, analytics, audit)
- Strict application state machine with explicit transition logging
- URL-first add flow: user pastes only a job link, app extracts company/role/description, then user selects profile
- ATS adapter layer for Workday/Greenhouse/Lever with versioned adapter keys
- Sequential, single-active automation orchestrator (no concurrent runs)
- Match scoring with explainable reason codes and `<40%` guardrail
- Human-in-the-loop pause/resume for non-standard or long-form prompts
- Preview-before-submit confirmation gate (default ON)
- Daily application caps by plan (`pro`: 20/day, `power`: 50/day)
- Trust guardrails: no credential collection, no silent submission, explicit user confirmation
- Post-hire mode toggle to pause automation while preserving data
- Analytics + immutable audit log surfaces
- Embedded ATS browser session (`webview`) for real user-authenticated context

## Requirements

- Node.js 20+
- npm 10+

## Run

```bash
npm install
npm start
```

## Dev

```bash
npm run dev
```

## Test

```bash
npm test
```

## Project structure

- `/Users/paygecain/Desktop/Quick Applier/src/main/main.js`: Electron main process
- `/Users/paygecain/Desktop/Quick Applier/src/main/preload.js`: secure renderer API bridge
- `/Users/paygecain/Desktop/Quick Applier/src/main/ipc.js`: IPC command registration
- `/Users/paygecain/Desktop/Quick Applier/src/core/appController.js`: domain controller + orchestration
- `/Users/paygecain/Desktop/Quick Applier/src/core/stateMachine.js`: strict application FSM
- `/Users/paygecain/Desktop/Quick Applier/src/core/adapters/*`: ATS adapters
- `/Users/paygecain/Desktop/Quick Applier/src/core/services/*`: scoring, compensation, storage, audit, and job metadata extraction
- `/Users/paygecain/Desktop/Quick Applier/src/renderer-react/src/App.jsx`: React app shell and queue UX
- `/Users/paygecain/Desktop/Quick Applier/src/renderer-react/src/components/ui/*`: shadcn-style UI primitives
- `/Users/paygecain/Desktop/Quick Applier/src/renderer-react/src/index.css`: Tailwind tokens and theme variables

## Notes on automation scope

This implementation is deterministic and safety-biased. It includes adapter orchestration and pause/resume gates but does not attempt hidden or fully autonomous DOM-driving behavior. It is structured to integrate deeper DOM adapters safely without changing trust and state guarantees.

## Spec extraction artifacts

The attached PDFs were converted into local text artifacts for implementation reference:

- `/Users/paygecain/Desktop/Quick Applier/specs/PRD for Career Application Agent (1).txt`
- `/Users/paygecain/Desktop/Quick Applier/specs/TPD for Career Application Agent.txt`
- `/Users/paygecain/Desktop/Quick Applier/specs/Design Specs for Career Application Agent.txt`
- `/Users/paygecain/Desktop/Quick Applier/specs/TPD for Career Application Agent - answers to open qs.txt`
