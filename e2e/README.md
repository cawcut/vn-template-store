# Collections E2E

Run from the repository root with Node.js 22 or later:

```sh
npm run test:e2e
npm run test:e2e -- --project=chromium
npm run test:e2e -- --project=mobile-chromium
npm run test:e2e:report
npx tsc -p e2e/tsconfig.json
```

The suite starts the real Fastify API and Vite frontend on loopback ports 3417
and 8917. It generates a disposable SQLite database, owner account, images and
video in the operating system temporary directory. Existing project data and
running development servers are not used. Ports can be configured through
`E2E_API_PORT` and `E2E_WEB_PORT`; keep the chosen ports free. Workflow
template imports read a made-up template from a stand-in VN API on port 3418
(`E2E_VN_PORT`), never from VN itself.

Tests cover public collection discovery, filtering, template details, pagination,
admin creation/editing/deletion, publish/feature switches, bulk actions, ordering,
cover/banner uploads, failure recovery, keyboard access and a mobile viewport.
API fixtures create data; assertions exercise browser interactions and verify
persisted results through the real API. Failure tests intercept only their
specific requests. Tests deliberately retain failing assertions for regressions.

Credentials are generated in memory. Do not save storage state, traces, HARs or
login recordings. Screenshots and HTML/JSON reports are ignored by Git;
screenshots taken by the specs are written to `test-results/screenshots/`.

Mobile Chromium emulation verifies responsive layout and touch behavior; it does
not establish behavior on physical phones, Safari or Firefox.
