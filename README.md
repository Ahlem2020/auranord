# Aura Nord

Aura Nord is a full-stack storefront for scarves, hijabs, and turbans. It uses
Next.js-compatible routing through Vinext, React 19, Cloudflare Workers, D1
(SQLite), and Drizzle-managed SQL migrations.

## Local setup

Requirements: Node.js 22.13 or newer, Linux, `flock`, `curl`, and GNU
`timeout`.

```bash
npm run install:ci
cp .dev.vars.example .dev.vars
npm run db:migrate:local
npm run dev
```

Open `http://127.0.0.1:5173`. The dev command uses a fixed, strict port so a
stale process cannot silently leave one broken server on `5173` while starting
another on a different port. Run `npm run db:migrate:local` again after
pulling any new SQL migration. The command is safe to repeat because Wrangler
records applied files in D1's migration table.

Local D1 data is stored below `.wrangler/state/` and is ignored by Git. The
committed `wrangler.local.jsonc` contains only a placeholder local database ID;
it is not a production credential.

## Database workflow

- `db/schema.ts` is the typed schema used when generating changes.
- `drizzle/*.sql` contains ordered, forward-only migrations and is the runtime
  source of truth for schema initialization.
- `npm run db:generate` creates a migration after editing the typed schema.
- `npm run db:migrations:list:local` shows local migration state.
- `npm run types:worker` refreshes Worker, D1, and server-variable types after
  binding changes.
- Application requests only validate the `DB` binding; they never create or
  alter tables at request time.

Do not edit an already deployed migration. Change `db/schema.ts`, generate a
new migration, review its SQL, and apply it locally before committing it.

`npm run db:generate` cannot be trusted here: drizzle's journal stops at 0008
while `0008_seed_catalog.sql` onwards are hand-written and applied by Wrangler,
which tracks migrations by filename in `d1_migrations`. Generating produces a
diff against the stale snapshot that recreates tables which already exist. Write
the next `NNNN_name.sql` by hand, keeping `db/schema.ts` in step for types.

OpenAI Sites uses the logical `DB` binding declared in
`.openai/hosting.json`. A project owner or the Sites control plane adds the
real project association; do not invent or copy another project's
`project_id`. The build packages the hosting manifest and SQL migrations under
`dist/.openai/` for deployment.

## Server configuration

Copy `.dev.vars.example` to `.dev.vars` for local values:

- `ADMIN_EMAILS`: comma-separated administrator emails. If unset, admin access
  fails closed.
- `MAIL_WEBHOOK_URL`: optional server-side transactional email endpoint.
- `MAIL_WEBHOOK_TOKEN`: optional bearer token for that endpoint.
- `MAIL_FROM`: sender address, e.g. `Aura Nord <noreply@auranord.se>`. With
  `MAIL_WEBHOOK_URL=https://api.resend.com/emails` and a Resend API key as the
  token, the domain must be verified in Resend or sending fails.

Never prefix secrets with `NEXT_PUBLIC_`, commit `.dev.vars`, or place tokens
in `.openai/hosting.json`. Without a mail endpoint, messages remain safely
queued and auditable in `mail_outbox`.

Aura Nord provides first-party email and password registration at `/signup`
and login at `/signin`. Passwords are stored only as salted PBKDF2-HMAC-SHA256
hashes with a 600,000-iteration work factor. Sessions use random tokens in
HttpOnly, SameSite cookies; D1 stores only their SHA-256 hashes. Login attempts
are rate-limited, expired sessions are cleaned up during authentication, and
cross-site JSON mutations are rejected.

Application roles are derived only from `ADMIN_EMAILS`. Successful
registration, login, logout, and administrator changes are recorded in
`auth_audit_log`. Raw passwords and session tokens are never stored in D1.

Changing `ADMIN_EMAILS` takes effect on the next request and synchronizes the
customer's stored display role. Treat this variable as privileged deployment
configuration and review the audit log after administrative changes.

## Verification

```bash
npm run typecheck
npm run lint
npm test
```

Useful individual commands:

- `npm run build` builds the deployable Worker artifact.
- `npm run start` previews an existing build in Wrangler/workerd with local D1.
- `npm run dev` starts the local Vinext/Cloudflare preview.

If the Vite overlay reports `fetch failed` from Miniflare after dependencies or
runtime configuration changed, stop the old dev process with `Ctrl+C` and run
`npm run dev` again. Do not disable the HMR error overlay; it is reporting that
the development proxy lost its Worker backend.

If an older checkout created local tables before migrations were introduced,
preserve or remove its `.wrangler/state/v3/d1` directory before the first
`db:migrate:local` run. Wrangler cannot adopt untracked tables automatically.

The installer and build are deliberately bounded and non-retrying. If a
registry or network request fails, fix connectivity and run the command again;
do not bypass the lockfile or integrity checks.

## References

- [Vinext](https://github.com/cloudflare/vinext)
- [Cloudflare D1 migrations](https://developers.cloudflare.com/d1/reference/migrations/)
- [Drizzle D1 guide](https://orm.drizzle.team/docs/get-started/d1-new)
