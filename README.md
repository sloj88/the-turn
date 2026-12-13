# The Turn

**Good Golf. Great Company.**

The Turn is a free, open-source, configurable golf league companion for friendly competition. Create a season, rotate teams, enter league-night scores, and follow the championship without accounts, servers, or spreadsheets.

## Local development

Requires Node.js 22 or newer.

```bash
npm install
npm run dev
```

The Vite development URL is shown in the terminal. The production build uses `/the-turn/` as its base path for GitHub Pages.

## Quality checks

```bash
npm run lint
npm test
npm run build
```

Vitest covers scoring, ties, standings, corrections, rotations, invalid team configurations, and local persistence isolation.

## Supported in v0.1

- Individual total-stroke competition and team scramble competition, alone or together
- Configurable players, season length, holes, team size, placement points, and lowest/highest championship direction
- Split placement points for ties
- Automatic deterministic team rotations with manual upcoming-night overrides
- Score finalization and later correction
- One user-created league plus an independent fictional demo league

Data is stored only in the current browser. It is not synchronized, backed up, or shared across devices. Authentication, handicaps, hole-by-hole scoring, cloud persistence, and simulator integrations are intentionally outside v0.1.

Full league configuration editing after initial creation is deferred. You can still edit upcoming schedules and team assignments, correct course names on finalized nights, and correct scores.

## Deployment

Pull requests run linting, tests, and a production build. Merges to `main` also deploy `dist/` through GitHub Actions. In repository **Settings → Pages**, select **GitHub Actions** as the source. The site will be available at <https://sloj88.github.io/the-turn/>.

## License

[MIT](LICENSE) © 2026 sloj88

## Cloud foundation (v0.2)

The app still uses the v0.1 browser store for the local league and demo. The cloud client, auth helpers, hash route helpers, and cloud league store are available for integration. Shared pages and commissioner UI are planned for PR #3.

### Develop and test locally

Start Docker and run these commands from this checkout:

```bash
npx --yes supabase@3.6.0 start
npx --yes supabase@3.6.0 test db
```

For database-only testing or CI, use `npx --yes supabase@3.6.0 db start` in place of `start`. After editing a migration, `npx --yes supabase@3.6.0 db reset` rebuilds the **local** database and deletes its local data. Stop the stack with `npx --yes supabase@3.6.0 stop`.

To exercise the cloud client when integrating it, copy `.env.example` to `.env.local`. Use the API URL and **publishable key** from `supabase status` for `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY`. Privileged keys, database credentials, and access tokens do not belong in Vite variables or Git. Local Auth email is captured in Mailpit, whose URL is also shown by the CLI.

The pgTAP suite exercises commissioner isolation, anonymous grants, share token validation and revocation, cross-league and cross-night references, score validation, stale writes, assignment locking, and correction history. Vitest covers the local/demo store, scoring, cloud RPC argument mapping, and callback and share URL handling.

With the full local stack running, `TURN_TEST_LOCAL_SUPABASE=1 npm test -- src/cloud/standings.integration.test.ts` creates a local fixture and checks team standings from both owner and shared Data API reads. CI runs this round trip alongside pgTAP.

### Storage and access

- Each league belongs to one Auth user. Player records are independent and a season roster binds players to season-scoped domain IDs. Composite foreign keys constrain roster, team, and result references. The schema accommodates multiple seasons per league. The creation RPC creates one league and its first season.
- Season scoring configuration is validated at creation and fixed for its lifetime. The owner can edit upcoming nights and teams and correct courses on finalized nights. A result save finalizes or appends a correction in one transaction. Corrections retain the first finalization timestamp, previous scores, and historical team assignments.
- Each night has a revision checked under a row lock. On `PT409`, reload the night before retrying. Owner reads return revisions separately from the existing `League` domain shape. Standings remain derived by the TypeScript scoring engine.
- RLS and restrictive policies deny direct access to every application table. Fixed-search-path RPCs grant specific actions. Each owner RPC derives identity from Auth and checks ownership. The anonymous RPC only accepts an opaque share token and returns the allowlisted season view.
- Sharing starts off. Enabling or rotating sharing issues a new 256-bit token for that season and stores only its SHA-256 digest. A new token supersedes the previous link. Revocation clears the digest. Treat the link as a bearer credential. Public reads include the roster, schedule, teams and latest scores. They omit account IDs, email, and audit data. The intended URL is `/the-turn/#/shared/<token>`.

### Hosted activation (requires separate approval)

1. Verify the target project and migration status before linking the CLI to the dedicated project with `supabase link --project-ref <project-ref>`. Review `supabase db push --linked --dry-run` before applying with `supabase db push --linked`. Keep the Data API exposed schema set to `public` for this app. Leave `turn_private` unexposed.
2. Enable email Auth and choose the commissioner signup policy. For open signups, retain the confirmation and magic-link email templates that use `{{ .ConfirmationURL }}`. If signups are restricted, provision commissioner accounts separately. Set the Auth Site URL and allow the exact callback `https://sloj88.github.io/the-turn/`. Add `http://localhost:5173/the-turn/` or `http://127.0.0.1:5173/the-turn/` only if using hosted Auth during development.
3. Configure custom SMTP before relying on external deliveries. Supabase's built-in mail service restricts recipients and rate limits sending. The PKCE link must be opened in the browser that requested it. It returns a one-time code in the query string, leaving the hash available for app navigation. [Supabase redirect configuration](https://supabase.com/docs/guides/auth/redirect-urls) · [Supabase SMTP limitations](https://supabase.com/docs/guides/auth/auth-smtp)
4. Supply the hosted URL and publishable key to the approved Pages build once PR #3 wires up the cloud UI. Exercise sign-in, recovery from expired links, result conflict handling, sharing and revocation before rollout.

PR #3 will connect the auth helpers to the app lifecycle, add commissioner and read-only shared pages, and expose linking, revocation, and conflict feedback. Local and demo mode remain independent of cloud availability.
