# Admin UI

Read the section for the part you build. Labels in this file are the English `defaultMessage`, the German ones go into `lang/project/de.json`.

## Building blocks

Use these from `src/common/`, or the given folder, on every page:

- `PageHeader`: header of every page. `status` is for a badge, `actions` for buttons, `isTopLevel` for pages opened from the menu. They have no breadcrumbs, because these would only repeat the title.
- `EditSitePartPage`: page to edit blocks that the site shows on every page, such as the header and the footer.
- `CenteredContent`: around the loading, empty or error state of a page or tab, so that it is in the middle of the free space. Lists and dialogs with a fixed height don't need it.
- `EmptyState`: every empty list or page.
- `QueryError`: every failed query of a page or list, instead of `throw error`.
- `EditRowAction` and `ActionsMenu`: end of a grid row. `ActionsMenu` is also for any other menu with three dots. "Delete" always comes last, in red.
- `LoadingImage`: every image of the library. Shows a camera icon with a moving light until the image is loaded, `ImagePlaceholder` is the same without an image.
- `OpenRowAction`: arrow at the end of a grid row, instead of the pencil, if the row opens a page that is mainly for reading.
- `DeleteDialog`: every confirmation of a deletion. `onDelete` throws to keep the dialog open with the reason. Close it and call `showSuccess` yourself.
- `feedback/useFeedbackSnackbar`: every snackbar after an action. `showError` is for a caught error, `showFailure` for a request that succeeds but reports a problem.
- `feedback/apiError`: `ApiErrorReason` shows the reason of any caught error, instead of `error.message`.
- `SearchField`: every search outside of a `DataGridToolbar`. It searches while typing, without a button.
- `SliderField`: whole number in a small range where the exact value matters little, such as a duration. Otherwise `NumberField`.
- `ExpandableText`: long texts outside of forms. Shows three lines and "Show more".
- `InfoTooltip`: explanation of a section, as an icon after the title of its `FieldSet`.
- `library/ImageOptions`: every selection of an image in a dialog or block. One click applies it and closes the dialog. The first option is "Automatic", if there is a default.
- `library/titles/MediaTile`: tile with an image, a name, details and a menu, for titles, seasons and episodes. `MissingMediaTile` keeps the place of something without a file.
- `LanguageTabs`: above the fields that have a text for every language, so that only those of one language are visible.
- `blocks/BlockSection`: every group of fields in a block. Fields never lie directly on the grey background.
- `LoadMore`: at the end of a list with images, such as the catalog, which loads more while scrolling. Tables have pages instead.
- `RelativeTime`: times such as "2 hours ago".

Requests that show their error in a snackbar or dialog set `context: LocalErrorScopeApolloContext`, otherwise the global error dialog opens too.

If you add a building block, add it here.

## Structure

- Levels as `StackPage`: list → object page → sub-object. The model is `src/library/libraries/LibrariesPage.tsx`.
- Render a nested `StackSwitch` also while its page is loading. Otherwise the back button and breadcrumbs don't work after a reload of a sub-object.
- Menu entries are in `src/common/MasterMenu.tsx`: related ones in `type: "collapsible"`, icons only on the top level, `requiredPermission` on the entry or group, paths in kebab-case.
- Forms are in `StackMainContent`, a grid in a tab is in `FullHeightContent`, a grid that fills the page is in `StackMainContent fullHeight`.
- "Add/Edit/Delete X" for objects, "Settings" for configuration without an object. Never "New", "Create" or "Configuration".

### Page states

- Loading: `<Loading />` in `CenteredContent` for a page, `<Loading behavior="fillParent" />` for a dialog with a fixed height, `<Loading />` for an area, `Skeleton` for a cell, `LoadingImage` for an image. `CircularProgress` is only for the status of a process that runs on the server, such as a scan.
- Empty: icon, title ("No libraries yet"), one sentence and the add button. Never an empty table.
- Error: in the middle of the content area (`CenteredContent`) while header and menu stay. Shows the reason, "Retry" and "Details".
- Every `catch` shows the error or throws it again.
- Show problems where they occur and only if there are any, not in a separate tab.

## Lists

- Toolbar (`DataGridToolbar`): `GridToolbarQuickFilter` and `GridFilterButton` on the left, filters in the URL. On the right, `ActionsMenu` if needed, then one `responsive` button "Add X".
- A list with several views, such as `TitlesList`, has its own toolbar and pagination, so that search, filters and page are the same in all views.
- Clicking a row opens the object. At the end of the row comes the pencil, then the menu with the three dots. If the page is mainly for reading, such as the runs of a task, an arrow (`OpenRowAction`) replaces the pencil. Never use both. All other actions are in the menu, also if there is only one. In a list of problems, such as `ProblemFilesGrid`, a button with text that solves the problem replaces the pencil.
- Cards, such as `LibraryCard`, have no pencil. If the object has a settings tab, their menu starts with "Edit", which opens it.
- A right-click on a row or card opens the same menu. Grid rows do this on their own, cards need `contextMenuArea`. The circle that the button shows on hover stays inside the card.
- Badges (`Chip` without own styles, `size="small"` on images) instead of checkmarks or raw values, at most 3 different values. Green is good, gray is off, orange needs attention, red is only for errors. Add a tooltip if the meaning is unclear.
- Grids with server pagination pass `rowCount` from `useBufferedRowCount`. Otherwise the count is unknown while the next page loads, and the grid goes back to the first page.
- No columns for IDs, indexes or sort keys. Truncate long texts and show the full text in a tooltip.

## Add

- Dialog with `useEditDialog`, title "Add X", only required fields. Everything else has a default.
- After saving, the list stays open and loads again, with the snackbar "X “Name” added".

## Object page

- Edit an object on its page, never in a dialog. A dialog is fine for a single choice, such as an image.
- On the right of the header: `ActionsMenu hasLabel` ("More actions" next to the three dots) with the same actions as the row, then `SaveBoundarySaveButton` inside `SaveBoundary`. The save button is only on tabs with a form, and there is only one.
- Buttons in the header have the primary color, never `variant="secondary"`. Only `ActionsMenu` has no color. If a tab has a save button, other buttons such as "Scan now" are only on the other tabs.
- Tabs are `RouterTabs`: content first, settings last. Never tabs inside tabs. Local tabs are only allowed inside forms and dialogs, for example for languages.
- One tab with settings is called "Settings". If there are several, name them after their content.
- No tab bar if there is only one tab. A tab doesn't have the same name as a section inside it.

## Forms

- Group the fields in `FieldSet`s with a title. Leave a gap of `theme.spacing(4)` between them, they have none on their own.
- Only Dextinity fields with `variant="horizontal" fullWidth`, also in dialogs. No `Box` for margins and no widths in pixels.
- Every `FieldSet` has an `InfoTooltip` after its title, in one to three short sentences: where the values come from, what a change causes. Everything that applies to several fields belongs there.
- `helperText` only if the label is not enough, and only one short sentence, for example what a value looks like. If it depends on the value, show only the text for the current one. Never repeat the label or the `InfoTooltip`.
- If the options of a `SelectField` need an explanation, show it as the second line of each option, as in `LibraryTypeField`, not below the field. Texts never explain how a field is used. Improve the field instead.
- `NumberField` for numbers. It adds a thousands separator, so a year is a `TextField` that only accepts digits, as in `TitleForm`.
- Warnings are an `Alert` at the top of the section. `placeholder` is only for examples.
- Labels have no colon, no "(optional)" and no "Is …". Labels of switches are statements ("Allow transcoding"), not "Enabled" or "Disabled".
- `Switch` if it changes the form, otherwise `Checkbox`.
- `SecretField` for secrets. It shows a saved secret as dots.
- Advanced settings have a good default and a technical effect, such as limits and timeouts. Put them in a collapsed section at the end, never nested. If one differs from its default, show that while the section is collapsed.

## Dialogs

- `Dialog` from `@dextinity/admin` with `DialogContent`, never the one from MUI.
- The title is "Add X", a question ("Delete library “Movies”?") or a noun ("Files that could not be processed"). It names the object and never contains enum values.
- "Cancel" on the left, one primary button on the right: "Save", "Apply" or another verb. Never "Yes", "No" or "OK". Dialogs that only inform have "Close". The primary button shows a loading state and is disabled while saving.
- Escape, the X and a click outside cancel. Ask first if the form has changes.
- Set the size with props: default, `maxWidth="md" fullWidth`, or `lg` for grids.

### Delete

- Say what is deleted with the object, with counts, and what stays if users could expect otherwise.
- Use an `Alert` with `severity="warning"` only if users notice the effect immediately. Nobody has to type the name to confirm.
- Confirm everything that cannot be undone, such as delete, clear and reset.
- Removing an assignment is "Remove", not "Delete".

## Snackbars

Bottom right, always with the name of the object:

| Kind    | Color | Duration | Content                           |
| ------- | ----- | -------- | --------------------------------- |
| Success | green | 5 s      | "Library “Movies” deleted"        |
| Error   | red   | 10 s     | what failed, reason and "Details" |

Errors inside a dialog are shown in the dialog, not in a snackbar.

## Texts

- Don't address the user ("you", "du", "Sie"). Buttons are verbs.
- Sentence case in English. Counts use ICU plurals.
- Use the `messages` of Dextinity for cancel, save, apply, close, delete and remove. Never define their IDs again.
- No enum values, JSON or bare `error.message` in the UI.

## Accessibility

- Buttons with only an icon have a tooltip and the same text as `aria-label`.
- Everything that works with the mouse also works with the keyboard.

## Before the pull request

- Test the loading, empty and error states.
- Check a phone, a normal and a very wide window.
- Add screenshots if the UI changes, as described in the skill `pull-request-description`.
