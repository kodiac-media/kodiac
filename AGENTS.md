# Kodiac

Self-hosted media server for movies, series and anime. Decisions and the order of the next steps are in `docs/konzept.md` (German). Read it before you change the architecture, and update it when a decision changes.

## Packages

| Folder   | Technology                          | Responsibility                                 |
| -------- | ----------------------------------- | ---------------------------------------------- |
| `api/`   | NestJS, GraphQL, MikroORM, Postgres | Libraries, metadata, users, permissions, pages |
| `admin/` | React, Dextinity Admin              | Manage the library, build the site             |
| `site/`  | Next.js                             | Client to browse and watch                     |
| `media/` | Rust, axum, ffmpeg                  | Scan, analyze, stream and transcode the files  |

- Only the API accesses the database. The API requests file lists and analyses from the media service over HTTP, the media service never calls the API.
- Video data never passes through the API or the site.
- Clients get IDs, never file paths.
- There is only one site. Dextinity needs a content scope, so `api/src/dextinity-config.json` defines a fixed one that is only technical. Never use it to separate content or permissions, and don't show it in the admin.
- The site takes the language from the URL.
- Styles of the site take colors, radii, shadows and font sizes from `site/src/styles/theme.scss`, so that another theme can change them. Everything that opens next to a button uses the mixins in `site/src/styles/menu.scss`.
- Tooltips of the site use the component `Tooltip` from `site/src/common/components/Tooltip.tsx`, never the attribute `title`.
- Work that runs regularly is a task in `api/src/tasks`, so that admins can start and schedule it. Don't add other timers. It writes what it does to its log with a code from `api/src/tasks/task-log.ts`, and `admin/src/tasks/taskLogText.ts` contains the texts. If it cannot or need not do its work, such as without an API key, it calls `skip` with the reason instead of `log`. It ends soon after its `signal` is aborted and leaves nothing half done.
- The task `deleteUnusedImages` deletes every stored image that `TitleImageStorageService` does not know as used. Extend `getUsedFiles` when something else uses these images.
- Ratings of other websites come from a `RatingsProvider` and are deleted after 7 days, because MDBList does not allow to keep them longer. Only the task `updateRatings` requests them.

## Settings

- Settings that an admin can change belong in the `Settings` entity and on the settings page of the admin, not in environment variables.
- The API must never return secrets, only whether they are set. Pass them in a mutation argument named `input`, because the access log leaves it out.

## Migrations

- Migrations are in `api/src/db/migrations` and have no `down`, because they are never reverted. `npm --prefix api run mikro-orm migration:create` generates them without one, and a test fails if one is added.
- A migration imports only `Migration` from `@mikro-orm/migrations`, because it has to run even after other code was changed or deleted. Copy what you need into the migration. A test fails on any other import.
- Keep the generated name. A time in the future makes later migrations run before it.
- A pull request adds at most one migration. Extend the one of your branch instead of adding another. Only add a second one if there is a real need, and give the reason in the description of the pull request.
- Never change, rename or delete a migration that is on `main`.

## Admin UI

Read `admin/AGENTS.md` before you add or change a page, list, form or dialog in the admin.

## Commands

- `npm run dev` starts everything, `npm run lint` checks everything, `npm run test:ci` runs all tests.
- Run a script of a single package with `npm --prefix <package> run <script>`.
- `npm --prefix api run fixtures` deletes the whole database, then creates and scans libraries for the folders in `MEDIA_ROOT`. Never run it without being asked.
- After a change to the endpoints of the media service, run `npm run media:openapi` and commit `media/openapi.json`. The API generates its types from this file.
- `api/schema.gql` and `api/block-meta.json` are generated and committed.

## Translations

- Write UI texts with `react-intl` and an English `defaultMessage`.
- Add every new text to `en.json` and `de.json` in the same change, and translate the German one. The files are in `admin/lang/project` and `site/lang`.
- `admin/lang/dextinity` contains the texts of the Dextinity packages, copied from [vivid-planet/dextinity-lang](https://github.com/vivid-planet/dextinity-lang). Update them together with the packages and translate what is missing in German.
- `npm run lint:translations` in `admin` and `site` finds missing and unused texts.

## Pull requests

Write the title and description of every pull request with the skill `pull-request-description` (`.claude/skills/pull-request-description/SKILL.md`), also when you update one. Visible changes always need screenshots.

`npm run pr-images` pushes the screenshots to the branch `assets`. This push is always allowed, also in sessions that may otherwise only push to their own branch. Never merge, rewrite or delete `assets`, because the descriptions of all pull requests load their images from there.

## Conventions

- Write code, comments, commit messages and titles of pull requests in English. Descriptions of pull requests are in German.
- Branch names never start with `feature/`.
- Commit no secrets. `.env` only contains values for development.
