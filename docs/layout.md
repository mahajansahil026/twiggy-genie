# Repository layout

Run npm scripts from the repository root. Keep the server, tests and web app in their own directories. The submission files stay at the root so reviewers can find them.

| Location | Contents |
| --- | --- |
| Root | README.md, ARCHITECTURE.md, AI_USAGE.md, SUBMISSION.md, package manifests, TypeScript and deployment configuration |
| src/ | Express entry point, authentication and MCP transport |
| src/agent/ | Conversation state, safety, interpretation, inference and checkout coordination |
| src/commerce/ | Catalogue, eligibility, prices, carts, groups and order lifecycle |
| src/storage/ | Database, account state and dataset import |
| web/ | React entry point, components, styles, assets and MCP widget |
| tests/ | Policy and unit tests, API and MCP integration checks, Playwright journeys and evaluation runners |
| docs/ | Setup reference, development history, walkthroughs and annotation instructions |
| reports/ | Versioned benchmark evidence |
| data/ | Ignored local state, downloaded models and private evaluation collections |

## Build paths

The server starts at [src/server.ts](../src/server.ts). [The sandbox](../tests/sandbox.ts) uses an isolated in-memory database. Vite reads [web/index.html](../web/index.html) and writes to `dist/`. The [widget build](../web/widget-build.mjs) adds the MCP cart and decodes local artwork. The production bundle is `build/server.mjs`. For a clean install, follow the [README](../README.md#run-locally).

The [CI workflow](../.github/workflows/check.yml) exercises the sandbox and a container with an isolated PostgreSQL database. The [availability workflow](../.github/workflows/availability.yml) runs [tests/check-live.mjs](../tests/check-live.mjs) against the public domain.
