# Trials, saving and restoration through `st.state3`

RunJavaScriptApi exposes these methods as `st.state3.<name>`. Existing JavaScript API permissions apply.

- Reads: `checkDraft`, `tryDefinition`, `inspect`, `preview`, `previewRequest`, `exportRules`, `prepareRuleImport`, `settings`.
- Effects: `openDraft` (opens the card workspace), `saveCardDraft`, `importRules`, `enable`, `apply`, `undo`, `retrySave`, `saveSettings`, `testExtension` (single-entry execution; see [extensions](<extensions.md#model-turns-and-testing>)).

Card panels and tasks use `window.LWB_StateV3` instead; see [card-side settlement](<card-side.md#submission>) for `apply` / `preview` options and result handling.

## Checking the actual draft

After editing local files, open a fresh draft snapshot and check it. `openDraft()` returns `{root,avatar,name,paths,reused,files}`; `files` contains the path/content pairs under `variables/`. `checkDraft(draft,input=[],{state,opening,stage,prepared,checkOnly})` settles the draft's bundle from `state`, or from the selected opening's initialized values when `state` is omitted. It changes no chat values, executes no host code and saves nothing.

- `opening` selects the zero-based greeting position for a trial without explicit `state`; see [opening values and trials](<state-design.md#alternate-openings>).
- `stage: 'before' | 'after'` applies that stage's actions and direct-write permissions. Without it, every action and every `direct: true` field is accepted, so per-stage checks pass `stage`.
- `prepared` supplies simulated preparation. When an action reads `prepared` and the trial passes none, it fails with `prepared-missing`.
- Checks and trials require one synchronous function expression per ordinary rule file (`function-shape`). They compile even unused functions with the runtime's QuickJS engine, without invoking them. For `function-syntax`, `engine: 'QuickJS'` means the runtime rejected syntax the initial parser accepted. For either diagnostic, use `path`, `functionId` and the one-based `line` and `column` when available.
- `checkOnly: true` (“检查规则”) checks the definition, rule functions and extension syntax, then initializes the common start and all configured openings without player input. Initialization runs the rules needed for those starts. Gameplay actions, host scripts and live UI interaction still need separate trials.

A successful result contains `ok:true`, `state`, `changes`, `provenance`, `actions` and `diagnostics`. Each change contains `path`, `before`, `after` and `removed`; a missing value is omitted. Array element paths include their indices; added and removed elements are separate changes. Objects recurse to changed fields. Each `provenance` entry is a change plus `source: {kind, id, title?, description?}` naming what caused it. Source titles and descriptions belong to this live result, not saved history. A failed result contains `ok:false` and `diagnostics` identifying the operation, path or rule; a failed batch also lists `items`, each input with status `passed`, `rejected` or `unchecked`. Results that ran a stage script or tool include `extensions.calls`. Return the trial result directly when inspecting it, or select these documented fields.

For the equipment starter, this trials unequipping the amulet from the current chat's real state with the edited draft rules:

```js
const draft = await st.state3.openDraft();
const current = await st.state3.inspect();
return await st.state3.checkDraft(draft, [{action:'unequip',params:{}}], {state: current.state});
```

`inspect()` reads the current chat's saved state, rule version and bundle, or returns `ok:false` with `not-enabled` diagnostics before the chat is enabled. `tryDefinition(bundle,input=[],{state,opening,stage,prepared})` settles any explicit `{definition,functions,tools?,scripts?}` bundle, such as one returned by `exportRules()`. It shares `state`, `opening`, `stage` and `prepared` with `checkDraft`; `checkOnly` is supported only by `checkDraft`.

For a chat already using saved rules, preview uses that chat's real rules and history without changing chat values:

```js
return await st.state3.preview([{action:'unequip',params:{}}]);
```

## Saving and enabling

Save the definition path with CardFiles save; its functions, tools and stage scripts are included automatically. `saveCardDraft(draft)` saves the same files after checking that the selected card matches the draft. Both validate the complete rule package before writing the workspace's current variable files, including edits made after the draft snapshot, and return `{ok, results:[{path, saved, unchanged?, hasUnsavedEdits?, error?}]}`. Invalid rules stay in the workspace; the saved card is unchanged. Inspect every result.

`enable()` fills missing native roots from the saved card's starting values and settles them with that definition; cards with per-greeting values follow [the opening workflow](<state-design.md#alternate-openings>). The managed roots are the top-level keys of `initial` at that moment, with all their descendants; a later settlement that would create another top-level key fails with `unowned-root`, and enabling an already enabled chat fails with `already-enabled`. A successful `enable()` also sets the player's variables mode to 3.0, and a card with extensions first asks the player to allow them. Get the user's agreement before initializing or changing their active chat or mode. A new non-group chat started in 3.0 mode with a card that has saved rules is enabled automatically.

## Exporting and importing a rule package

`exportRules()` returns the saved card's complete `{definition,functions,tools?,scripts?}` bundle. `prepareRuleImport(text)` parses the JSON file text, checks the complete rule package and returns `{bundle,avatar,previous}` for the selected card. With the user's approval, `importRules(prepared)` replaces that card's whole bundle, including removal of absent sources, and returns `{ok:true}` after read-back confirmation. If the selected card or its rules changed during confirmation, prepare the import again.

Import changes only the card's rule bundle: chat values, history, other card fields and workspace drafts stay as they are. Existing drafts keep their conflict baseline; CardFiles refresh loads the replacement bundle when the author chooses to discard those edits.

## Undo, swipes and restoration

`undo({index})` removes the last gameplay settlement at that reply; `undo({index,all:true})` removes that reply's gameplay settlements when repairing stale text-derived results. Undo, replacement and recomputation preserve the selected opening's starting values.

Tail deletion and swipe selection restore the selected opening's starting values and the recorded progress for that position without running actions, corrections or triggers; later confirmed fields stay with the parent structure they require. Switching an earlier reply while keeping later settlements also checks the restored state's schema and constraints. Conflicts are shown with the author's rule and current field values; the selection and restored values remain in place. A subsequent update is accepted when its resulting state satisfies the rules.

Editing, hiding, moving and middle deletion leave variables as they are. Copied replies carry prose, not executed settlements. When a changed passage needs a different result, the player updates it again; re-updating the current reply follows the same gameplay rollback and replacement.

## Updater settings and request preview

`settings()` reads updater choices, defaulting to `{auto:false, source:'main'}`. `saveSettings({auto,source})` requires both fields. `auto` controls after updates only; sources are `main`, `delegate` and `logistics`. These are player preferences, separate from the card definition.

`previewRequest()` and `previewRequest({stage:'after'})` preview the latest AI reply's update request; `previewRequest({stage:'before'})` previews the latest player message. Both fail with `target-missing` when that message is missing or empty.

Sources: `skill/public-api.ts`, `definition/authoring.ts`, `runtime/service.ts`, `runtime/api.ts`, relative to `modules/variables/state3/`.
