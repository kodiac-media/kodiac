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

## Settings

- Settings that an admin can change belong in the `Settings` entity and on the settings page of the admin, not in environment variables.
- The API must never return secrets, only whether they are set. Pass them in a mutation argument named `input`, because the access log leaves it out.

## Admin UI

- Use the `PageHeader`, `EmptyState`, `EditRowAction`, `ActionsMenu`, `DeleteDialog` and `useFeedbackSnackbar` from `admin/src/common/` on every page.
- Open a list from the menu, and an object from the list. The object page shows its content in the first tab and its settings in the last one.
- Clicking a row opens the object. At the end of the row comes the pencil (`EditRowAction`), then the menu with the three dots (`ActionsMenu`), with "Delete" as the last item. Don't use an arrow.
- Add objects in a dialog. Edit them on their page, with the fields grouped in `FieldSet`s.
- Show problems where they occur and only if there are any, not in a separate tab.
- Snackbars name the object ("Library “Movies” deleted"). Errors of an action are shown in a red snackbar, errors inside a dialog in the dialog.
- `DeleteDialog` names the object and what is deleted with it. Buttons are "Cancel" and a verb, never "Yes" and "No".
- Use `SecretField` for secrets. It shows a saved secret as dots.

## Commands

- `npm run dev` starts everything, `npm run lint` checks everything, `npm run test:ci` runs all tests.
- Run a script of a single package with `npm --prefix <package> run <script>`.
- After a change to the endpoints of the media service, run `npm run media:openapi` and commit `media/openapi.json`. The API generates its types from this file.
- `api/schema.gql` and `api/block-meta.json` are generated and committed.

## Translations

- Write UI texts with `react-intl` and an English `defaultMessage`.
- Add every new text to `en.json` and `de.json` in the same change, and translate the German one. The files are in `admin/lang/project` and `site/lang`.
- `admin/lang/dextinity` contains the texts of the Dextinity packages, copied from [vivid-planet/dextinity-lang](https://github.com/vivid-planet/dextinity-lang). Update them together with the packages and translate what is missing in German.
- `npm run lint:translations` in `admin` and `site` finds missing and unused texts.

## Conventions

- Write code, comments and commit messages in English.
- Branch names never start with `feature/`.
- Commit no secrets. `.env` only contains values for development.
