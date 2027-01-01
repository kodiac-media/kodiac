---
name: pull-request-description
description: >-
    Write the title and description of a pull request, with screenshots, and apply them on GitHub. Use whenever a pull request is
    opened or updated, or when the user asks for a description or summary of a branch ("PR-Beschreibung", "open a PR").
---

# Pull request description

The title is English, the description is German.

## Who reads this

A developer reads the Übersicht, looks at the screenshots and then switches to the code. Write for exactly that path:

- **Übersicht**: plain language, understandable without knowing the code. The first sentence says what the pull request does, in the present tense ("Zeigt …", "Begrenzt …", "Entfernt …"). At most one more sentence says why. For a fix, half a sentence on the broken behavior is enough.
- **Screenshots**: what the change looks like.
- **Entscheidungen**: only what a reviewer would miss or misread in the diff: a decision and its reason, behavior that is not obvious, a limit, a rejected alternative.
- **Review Punkte**: where to spend review time: risky, complex or central logic, each with a link into the diff. Also migrations, breaking API changes, changed settings or environment variables, steps after the update such as a new scan, and important things that are not tested.

In all sections:

- Describe the end state, not the transition: no "bisher", "jetzt", "neu", "nicht mehr". The only exception is the sentence that says why a fix is needed.
- Describe only what the diff contains. Leave out follow-up work, and how you got there: files you read, tests and checks you ran.
- Write plain text without backticks, and headings without emoji.
- Add no "Generated with" footer and no co-author lines, unless the instructions of the session require them.
- The repository is public. Names of customers, internal projects and internal URLs never appear in the text or the screenshots.

## Length

Too long is the most common mistake. These limits also apply to large pull requests:

- **Übersicht**: one or two sentences.
- **Entscheidungen**: at most three bullets.
- **Review Punkte**: three to six bullets in total.
- Every bullet is one sentence on one line, without nested bullets or a bold label in front.
- Names of mutations, fields, enums and components stay out. The link to the file is enough to find the place.
- A small change has only the Übersicht, plus screenshots if it is visible.

Test every bullet: would the reviewer see this within half a minute in the diff or on a screenshot? Then delete it. This removes descriptions of the UI on the screenshots, validations the code states plainly, lists of changed files and repetitions of the Übersicht. If more bullets remain than allowed, keep those a reviewer is most likely to get wrong.

Before applying the description, go through it once only to delete words.

## Language

Short comes from fewer points, not from compressed sentences. Write every sentence as you would say it to a colleague:

- A full sentence with a subject that acts and a verb: "Der Scan behält die Zuordnung", not "Zuordnung bleibt bei Scan".
- One statement per sentence. Drop the weaker fact instead of adding it with a comma, colon or semicolon.
- Say what happens, without catchphrases or translated English idioms.
- Keep technical terms in English where that is natural (Component, Endpoint, Migration), and use real umlauts.

## Steps

### 1. Collect the context

Read `git diff` and `git log` between `origin/main` and `HEAD`. Never guess from the name of the branch. If the reason for a large change is not clear, ask the user one or two questions.

If the branch builds on another open pull request, start the Übersicht with "Baut auf #123 auf."

### 2. Take the screenshots

Every pull request with a visible change gets screenshots, also if nobody asked for them. Judge by what changes on the screen in the admin or the site, not by the package: an API change can be visible, a refactoring in the admin can be invisible. Without a visible change, leave out the section.

1. Start the app and take the screenshots with Playwright at `deviceScaleFactor: 2`. For a change to existing UI, also take the state of `main`, with the same data and the same window size.
2. Show a realistic state with example data: no loading state, empty list or error, unless that is the change. Crop to the part that changed. Show no API keys, personal data or paths of a real library.
3. Look at every image before you use it, and take it again if it does not show the change at a glance.

Only use images you really took, never placeholders. If the app cannot run, leave out the section and tell the user which screenshots are missing and why.

The images are in the history of the branch, but not in the merged code. Commit them to `pr-screenshots/`, remember the commit, and delete them in a second commit:

```bash
git add pr-screenshots && git commit -m "Add screenshots for the pull request"
git rev-parse HEAD
git rm -r pr-screenshots && git commit -m "Remove the screenshots of the pull request"
```

After the push, the URL of an image is `https://github.com/kodiac-media/kodiac/blob/<commit>/pr-screenshots/<file>.png?raw=true`, with the full hash of the first commit. Never rewrite these commits, otherwise the images can disappear.

### 3. Write the description

```markdown
## Übersicht

<Was dieser Pull Request tut. Höchstens ein weiterer Satz zum Warum.>

## Screenshots

| Vorher                               | Nachher                               |
| ------------------------------------ | ------------------------------------- |
| <img src="<vorher-url>" width="450"> | <img src="<nachher-url>" width="450"> |

## Entscheidungen

- <Entscheidung, Grenze oder nicht offensichtliches Verhalten, mit Grund>

## Review Punkte

**<Bereich>**

- [<Dateiname>](Diff-Link): <was dort riskant, komplex oder zentral ist>
```

- Only the Übersicht is mandatory. Leave out every other section that has no content.
- **Title**: a short English summary that starts with a verb, such as "Show the progress of library scans".
- **Screenshots**: one pair per changed view, not per click. Without a state before, such as for a new page, use `![<description>](<url>)` instead of the table. Add a short German line above an image if it is not obvious which view it shows.
- **Review Punkte**: group the bullets under a bold label per package (API, Admin, Site, Media) if they come from more than one. Start each with the file name as a link, and add the parent folder if the name is ambiguous, such as `index.ts`. A point without a file, such as a missing test, needs no link.
- **Diff link**: `https://github.com/kodiac-media/kodiac/pull/<number>/files#diff-<hash>R<line>`. The line is the one in the new version and is optional. The hash is the SHA-256 of the path from the root of the repository:

    ```bash
    printf '%s' "<path>" | sha256sum | cut -d ' ' -f1
    ```

Example:

```markdown
## Entscheidungen

- Ein gestoppter Scan behält die schon gelesenen Dateien, damit der nächste Scan nur den Rest verarbeitet.

## Review Punkte

**API**

- [library-scan.service.ts](Diff-Link): Der Abbruch darf keine halb gespeicherten Titel hinterlassen.
- [Migration20261220.ts](Diff-Link): Die Migration markiert alle Bibliotheken, deshalb liest der nächste Scan alle Dateinamen erneut.
```

### 4. Apply it on GitHub

Write the description directly to the pull request. A file for the body belongs in a temporary folder outside of the repository.

- **Existing pull request of the branch**: update it instead of opening a second one. Read its description first. Images, videos and links that someone added stay unchanged, and new images go next to them.
- **New pull request**: open it only if the user asked for it. The branch must be pushed. The diff links need the number, so create the pull request first and then update the description with the links.

Use `gh pr create` and `gh pr edit` with `--body-file`. Where these are blocked, use the REST API:

```bash
gh api repos/kodiac-media/kodiac/pulls -f title="<title>" -f head="<branch>" -f base=main -F body=@<file>
gh api -X PATCH repos/kodiac-media/kodiac/pulls/<number> -f title="<title>" -F body=@<file>
```

Done when the images and diff links on GitHub open. Then give the user the full URL of the pull request.
