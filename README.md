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
