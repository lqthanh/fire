# AGENTS.md

fire-web is the React front end of the FIRE module: it manages Windows Firewall rules and
their IP addresses through fire-api. Read `README.md` for the stack and the commands.

## Stack (newer than you may know)

React 19, Vite 8, TypeScript 6, Mantine 9 (UI, forms, notifications, modals), TanStack Router
1 (code-based routes in `src/app/router.tsx`) and TanStack Query 5, `oidc-client-ts` +
`react-oidc-context` (Keycloak), Zod 4, Hey API (`@hey-api/openapi-ts`) for the API client,
Vitest 5 + Testing Library + MSW 3, Playwright 1.63, oxlint, Prettier.

## Rules

- **Never hand-write API calls or API types.** Use the generated client in
  `src/api/generated` (never edit it): `listRules()`, `getRuleOptions()`,
  `createRuleMutation()`, types `Rule`, `RuleCreate`, `Problem`. After a change to the API,
  regenerate both sides from the repo root:

  ```bash
  npm --prefix fire/api run openapi && npm --prefix fire/web run api:generate
  ```

- **Errors:** every API failure rejects with `ApiError` (`src/api/api-error.ts`), built from
  the API's Problem Details (`status`, `code`, `fieldErrors`, `requestId`). Branch on
  `error.code`, never on the message text.
  - Loading data: `useQuery(xxxOptions(...))` and render through `<QueryState>`, which shows
    the skeleton, the error with "Try again", or the data.
  - Changing data: `useApiMutation(xxxMutation(), { form, success, onVersionConflict })`. It
    puts field errors on the form, reloads on a 412 and notifies the rest. Don't add
    try/catch or your own error notifications around these.
  - Render crashes are caught by the route `errorComponent` and the app `ErrorBoundary`.
- **Concurrency:** send `If-Match: "<version>"` on every PATCH and DELETE; PATCH bodies hold
  only the changed fields (`changedFields()`).
- **Permissions:** `usePermissions()` decides what the UI offers (`canManageRules`,
  `canRegisterAddresses`, `canChangeAddress`). The API enforces the same rules: hiding a
  button is never the security.
- **Security:** no `dangerouslySetInnerHTML`, `eval` or `innerHTML` (lint errors). Tokens
  stay in memory (`src/auth/user-manager.ts`); never put them in storage or URLs. Return
  paths go through `safeReturnPath()`.
- **List state lives in the URL:** each list route has a Zod `validateSearch` schema.
- **Links:** use `AnchorLink` / `ButtonLink` (`src/components/links.tsx`) for typed `to` and
  `params`; `component={Link}` on Mantine components loses the type checks.
- **UI text is English**, like everything committed to the repo.
- Feature code goes in `src/features/<feature>/`; shared code in `src/components`,
  `src/lib`, `src/api`, `src/auth`.

## Tests

- Unit and component tests sit beside the code as `*.test.ts(x)`. Render pages with
  `renderApp(url, user)` (`src/test/render.tsx`): the real router, providers and API client
  against MSW handlers on `API`. Fixtures are in `src/test/fixtures.ts`.
- End-to-end tests are in `e2e/` (Playwright): the built app, the real fire-api and Postgres,
  signed in through a fake Keycloak (`e2e/support/fake-oidc.ts`). Use `signIn(page, users.x)`
  and role-based locators (`getByRole`).
- Playwright test agents (planner, generator, healer) are in `.claude/agents/`, with the
  Playwright MCP server in `.mcp.json`; `e2e/seed.spec.ts` is their starting point.
- Before finishing: `npm run typecheck && npm run lint && npm test`, and `npm run test:e2e`
  when a flow changes.

## Skills

`.claude/skills/` holds Vercel's `react-best-practices` and `composition-patterns` skills
(MIT). Their Next.js-specific rules (server components, `next/*`) don't apply here: this is a
client-side Vite app.
