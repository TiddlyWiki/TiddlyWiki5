# Skill concept: `fsp-config` (working name)

A Claude Code skill that helps a user define `$:/config/FileSystemPaths` and
`$:/config/FileSystemExtensions` for a Node.js wiki folder, IFF they are
needed at all. It encodes the lessons from the five
`HANDOFF_automagic-dir-structure_*` sessions (2026-04-15 to 2026-04-20) so
that users jump the hoops we already paid for instead of rediscovering them.

Status: concept for review. Nothing is scaffolded yet.

## Design principles

1. **Gate first.** The skill is not "write rules for the user". Phase 0
   decides whether custom rules are needed at all. Many wikis are fine with
   the default flat layout. `FileSystemExtensions` is almost never needed.
2. **Guide, then verify.** Rules are designed from proven patterns, previewed
   before install, applied through the running server, and verified with a
   red-flag checklist afterwards.
3. **Progressive disclosure.** `SKILL.md` holds only the workflow. The
   curated gotchas live in reference files that load on demand.
4. **Nothing is written without explicit user confirmation.** The skill may
   auto-trigger, but every write (config tiddler, relocate run) waits for a
   go.

## Proposed layout

```
.claude/skills/fsp-config/
├── SKILL.md            # the workflow: assess, design, preview, apply, verify
├── rule-patterns.md    # proven rule recipes, copy-paste ready
├── filter-gotchas.md   # filter-language pitfalls
├── windows-gotchas.md  # NTFS case folding, MAX_PATH, sanitizer, .json fallback
└── rollout.md          # stale-config trap, git checkpoints, relocate.js batching
```

## Proposed frontmatter

```yaml
---
description: Define or refine $:/config/FileSystemPaths and $:/config/FileSystemExtensions for a Node.js wiki folder. Assesses whether custom rules are needed, designs them against known pitfalls, applies them safely via relocate.js.
when_to_use: When the user wants tiddler files organized into directories, asks about FileSystemPaths or FileSystemExtensions, or wants to relocate/restructure the on-disk tiddler layout.
argument-hint: [wiki-path]
---
```

No `context: fork` (the skill interviews the user, so it must run in the main
conversation). No `disable-model-invocation` (auto-triggering is safe because
the workflow itself forbids writes without confirmation).

## Workflow (the SKILL.md body)

### Phase 0: is a config needed at all?

* Ask for 3 to 5 example tiddlers and the on-disk path the user wants for
  each.
* If the default behaviour already produces that layout: stop, say so.
* `FileSystemExtensions` check: only needed to force a non-default extension
  for a class of tiddlers (e.g. save wikitext snippets as `.txt`, see the
  externalnotes example in the `tiddlywiki.files Files` doc tiddler). TW
  forces `.json` on unsafe fields regardless, so it cannot be used to avoid
  that.

### Phase 1: inventory before design

* `node relocate.js --wiki=<path> --info -j` once. Yields content roots,
  `.multids` inventory, TW-internal count, scope totals.
* Additionally check:
	* existing directory casings (future collision sources on Windows),
	* `tiddlywiki.files` manifests and their `pinFilepath` / `isEditableFile`
	  flags,
	* fields with leading or trailing whitespace (they silently become
	  `.json` files),
	* whether the wiki is served right now, and by which edition.

### Phase 2: design rules from patterns

* Use `rule-patterns.md` recipes; never invent filter syntax from scratch.
* Ordering discipline: specific rules first, catch-all pair last, section
  comments in the config tiddler.
* Decide the casing policy once, up front (CamelCase vs lowercase dirs).
  Changing it later costs a 2-step `git mv` per directory on NTFS.

### Phase 3: preview before install

* Evaluate draft rules against real titles with the MCP `run_filter` tool
  (prefix the draft with candidate titles as input).
* After installing the config: `relocate.js --dry-run` and review the list.

### Phase 4: apply the safe way

* **Never edit the config `.tid` on disk while the server runs.** The
  server's in-memory copy is stale and the next save clobbers the disk edit.
  Either PUT it through the server (MCP `put_tiddler` / `edit_tiddler`,
  or HTTP), or stop the server first. If a manual disk edit already
  happened: reload from disk before anything re-saves (MCP
  `reload_tiddlers`).
* `$:/config/SyncSystemTiddlersFromServer` = `yes`, otherwise the browser
  keeps stale system-tiddler copies and overwrites the server on save.
* Git checkpoint (commit) before any relocate run.
* Run `relocate.js` batched: `-j -l=N -o=K`, stop on `fail>0` or
  `tsChanged>0`.
* If `-tf` (filter scope) is used: set the external-filter gate first and
  remove it afterwards (see "Filter prerequisites" in RELOCATE.md).

### Phase 5: verify

`git status` review with a red-flag list:

* any new `_1.tid` (case collision, the original file was deleted),
* any new file at the tiddlers root (a rule fell through),
* any stray top-level directory (malformed title or degenerate rule output),
* any `.json` where `.tid` was expected (whitespace in a field),
* `deleteTiddlerFile task failed` lines in the server log (`.multids` or
  unlink problem).

If a red flag shows: stop, restore via git, fix the rule, re-run the batch.

## Reference file contents (knowledge mapping)

Sources: seq 1 to seq 5 of `HANDOFF_automagic-dir-structure_*` in
`~/.beads-planning/TiddlyWiki5/handoffs/`.

### rule-patterns.md

| Pattern | Source |
|---|---|
| tag to dir: `[tag[X]addprefix[x/]]` | seq 1 |
| union-form co-location: `[tag[X]] [match[X]] +[addprefix[x/]]` puts the anchor tiddler beside its children; kills solo dirs and case-fold `_1` orphans | seq 5 |
| guarded catch-all pair: computed run with `!is[blank]` guard, then final `[!is[system]!has[draft.of]]` | seq 3 (the `E%3A%5C.tid` drive-root incident) |
| titles containing `/`: `split[/]join[_]addprefix[...]` | seq 3 (SystemTags) |
| computed paths: `substitute[]` with a template tiddler referenced via `{title!!text}` textref and `${ [filter] }$` placeholders | seq 5 |
| first-match-wins ordering with commented sections | seq 1 |

### filter-gotchas.md

| Gotcha | Source |
|---|---|
| `search-replace:g[a],[b]`: operands comma-separated in ONE bracket pair. `[a][b]` corrupts every output silently | seq 1 |
| `:let[[var]]` needs double brackets; single brackets are read as a title | seq 1 |
| `[[X]]` and `[title[X]]` are source-independent: they return the literal for EVERY input tiddler and misroute en masse. Use `[match[X]]` | seq 4 (9 misrouted tiddlers) |
| `{{{subfilter}}}` is rejected as an operator parameter; use the substitute + template-tiddler pattern | seq 5 |
| `slugify[]` lowercases; on NTFS that plants case-collision mines for later CamelCase rules | seq 2 |
| dropping `slugify[]` means dirs can contain spaces; decide and accept up front | seq 2 |

### windows-gotchas.md

| Gotcha | Source |
|---|---|
| NTFS folds case, `filesystem.js` disambiguation loop compares strings case-sensitively: result is `_1.tid` plus DELETED original. Fix recipe: `git checkout --` the deleted file, 2-step `git mv` for the dir casing, restart server, re-save | seq 3 (7+ occurrences), still unfixed upstream |
| MAX_PATH 260: long titles plus deep dirs overflow; keep rules shallow, watch long doc titles | seq 1 (302-char path) |
| any field (including title) with leading/trailing whitespace forces the `.json` fallback (`filesystem.js`, unsafe-field check) | seq 5, bead `vkl` |
| backslash in a title becomes a path separator on Windows; the sanitizer fix ships via PR #9815 | seq 3 (`Pragma: \define`) |
| titles whose first tag starts with `$:/` produce a `$_/` directory | seq 3, bead `3ue` |

### rollout.md

| Rule | Source |
|---|---|
| never edit the config tiddler on disk while the server runs; PUT or restart | seq 1 (50 tiddlers dumped to root) |
| `SyncSystemTiddlersFromServer` = `yes` while working on config tiddlers | seq 1 |
| `tiddlywiki.files` / `pinFilepath` changes need a server RESTART, not a reload | seq 2 |
| `pinFilepath: true` + `isEditableFile: true` for directories that must never move (e.g. `community/`); see the `tiddlywiki.files Files` doc tiddler, from-version 5.5.0 | seq 1/2, doc committed `b6ed754bd` |
| never re-save `.multids`-bundled tiddlers; `relocate.js` auto-excludes them, keep that exclusion intact | seq 3 (the `.multids` deletion incident) |
| `-tf` needs the external-filter gate; remove the settings after the run | seq 4, RELOCATE.md |
| never `git checkout --` with unstaged config edits in the tree | seq 3 |
| commit before every relocate run; review `git status` after every batch | all seqs |

## Core vs branch-only features

The skill must not recommend features that do not exist in the user's TW
version. Current split:

| Feature | Where it exists |
|---|---|
| `FileSystemPaths` / `FileSystemExtensions` | core, released |
| `isEditableFile` | core, since 5.1.23 |
| `pinFilepath` (filesystem.js half: propagation + short-circuit) | PR #9815 (open) |
| `pinFilepath` (boot.js half: reading the flag from tiddlywiki.files) | this branch only |
| `shorten[threshold],[prefix]` filter operator | this branch only |
| backslash sanitizer fix | PR #9815 (open) |
| `relocate.js` + RELOCATE.md | this branch only |

Recommendation: build the skill project-level in this repo, assume this
branch, and tag branch-only items inline with "not yet upstream" so a later
general-audience extraction is mechanical. Phase 1 should detect the TW
version and disable branch-only advice when run against a plain wiki.

## Open decisions

1. Skill name: `fsp-config` is a placeholder. The directory name becomes the
   `/command`. Alternatives: `relocate`, `fs-paths`, `dir-structure`.
2. Scope of first version: full five-file layout, or start with `SKILL.md`
   plus `rule-patterns.md` and grow the rest as they are validated?
3. Should the skill also cover authoring `tiddlywiki.files` manifests
   (pinning, external directories), or only the two config tiddlers?
   The rollout file already touches manifests; a dedicated phase could be
   added later.
4. Relationship to `relocate.js`: the skill drives it. Should RELOCATE.md's
   "Batching for LLMs" section simply point at the skill once it exists?
