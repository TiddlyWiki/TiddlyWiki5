# Relocate — apply `FileSystemPaths` to an existing wiki

`relocate.js` is a small Node.js utility that tells a running TiddlyWiki
Node.js server to **re-save every tiddler**. This is the supported way to make
TW re-evaluate `$:/config/FileSystemPaths` (and related path-computation
logic) for tiddlers that already exist on disk.

New or newly-edited tiddlers pick up the current `FileSystemPaths` rules
automatically — the server recomputes their filename on save. **Already-saved
tiddlers stay where they are** unless you touch them. `relocate.js` touches
them (with their content and metadata intact), which causes TW to write each
one to its newly-computed path and delete the old file.

## When to use it

- You added or changed a line in `$:/config/FileSystemPaths` and want the
  on-disk layout to match the new rules.
- You changed the `tiddlywiki.files` configuration in a `tiddlers/` subfolder
  and want bundled tiddlers to spread out into their own files (or vice
  versa — see *Pinned files* below).
- You edited the path-generation code in `$tw.boot` or a plugin that affects
  filename computation, and want the repo to reflect the new output.
- You want to normalize an old wiki: strip redundant
  `type: text/vnd.tiddlywiki` fields and the server-only `revision` field
  from every `.tid` file.

You typically only run this once, after a configuration change. It is **not**
part of the regular edit/save cycle.

## Requirements

- **TiddlyWiki Node.js server running** on `http://127.0.0.1:8080`
  (the default — `node tiddlywiki.js <wiki-path> --listen`).
- **Node 18 or newer** (uses built-in `fetch`).
- `--wiki=PATH` points to the wiki folder the server is serving (the same
  path you passed to `--listen`). The script auto-discovers all content
  sources from that folder's `tiddlywiki.info` and any `tiddlywiki.files`
  manifests in its tree, so there is no "run from repo root" constraint.

## Quick start

```
node relocate.js --wiki=editions/tw5.com-server --dry-run
```

Dry-run is read-only. It scans, reports, and previews which tiddlers would be
touched, without writing anything.

When the preview looks right, drop `--dry-run` to execute:

```
node relocate.js --wiki=editions/tw5.com-server
```

## Flags

Run `node relocate.js --help` for the authoritative list. The summary below
groups them by purpose.

### Required

- `--wiki=PATH` — the wiki folder (must contain `tiddlywiki.info`). Seeds
  `.multids` content-root discovery and acts as authorization — it names
  the wiki you are about to rewrite.

### Scope (default: non-system)

- `-a`, `--all` — include `$:/…` system tiddlers.
- `-s`, `--system-only` — only `$:/…` system tiddlers.
- `-tf`, `--titles-file=FILE` — read a **TiddlyWiki filter expression**
  from FILE and re-save the tiddlers it matches. The entire file is one
  filter (whitespace, including newlines, separates runs), so you can
  put one title per line or any mix of filter runs. A bare title on a
  line works (e.g. `MyTiddler`); titles containing spaces need `[[…]]`
  quoting (e.g. `[[My Tiddler]]`). The server evaluates the filter, so
  it must be configured to permit it — see *Filter prerequisites* below.

### Action (pick one; default is to re-save all in-scope tiddlers)

- `--dry-run` — preview the in-scope title list; do not write.
- `--info` — **reconnaissance only.** Print the same info block that
  `--verbose` shows (wiki identity, content roots, `.multids` inventory,
  TW-internal count, and tiddler counts for all three scopes: `nonSystem`
  / `systemOnly` / `all`), then exit. Pair with `-j` for a one-line
  JSON object. Does NOT process tiddlers. Intended to be run once per
  session to populate context.

### Output format

- `-j`, `--jsonl` — emit one JSON line to stdout with the run summary;
  suppress all other stdout output. `WARN` and `FAIL` still go to stderr.
  Overrides verbosity for stdout. Preferred for machine consumers.
- `-v` — show terse `Excluding` and `Skipped` setup summaries. Default
  shows only `Found` / `Starting` / `Done`.
- `--verbose` — show the full info block before the run (same output as
  `--info`: wiki identity, content roots, `.multids` inventory,
  TW-internal count, scope totals) plus the preflight
  (server / path / edition / scope / count).

### Range (ignored by `--info` and `--titles-file`)

- `-l`, `--limit=N` — process only the first N tiddlers.
- `-o`, `--offset=N` — start at index N. **0-based**: `-o=0` is the first
  tiddler, `-o=10` skips the first ten and starts at the eleventh. Combine
  with `--limit` to process a window.

### Auxiliary

- `--multids-scan=DIR` — extra directory to scan for `.multids` files.
  Repeatable, or comma-separated. Rarely needed: the script auto-scans
  `--wiki`'s `tiddlywiki.info` graph (`includeWikis` + `tiddlywiki.files`
  `directories`). Use this only for content loaded outside that graph.

## Filter prerequisites (`-tf` / `--titles-file`)

Filter evaluation on `GET /recipes/default/tiddlers.json?filter=…` is gated on
the wiki side. Before using `--titles-file`, set **one** of the following in
the wiki the server is running:

- `$:/config/Server/AllowAllExternalFilters` = `yes` — allow every filter that
  comes in over HTTP.
- `$:/config/Server/ExternalFilters/<your exact filter>` = `yes` — whitelist
  one specific filter string.

If your filter should also match system tiddlers (`$:/…`), additionally set:

- `$:/config/SyncSystemTiddlersFromServer` = `yes` — otherwise the server
  silently appends `+[!is[system]]` to whatever filter you send.

> **WARNING:** remove these settings for production use.

See also: [WebServer API: Get All Tiddlers](https://tiddlywiki.com/#WebServer%20API%3A%20Get%20All%20Tiddlers).

When a filter is rejected, `relocate.js` prints a 403 error with these same
hints and the exact filter string it sent.

## What it preserves

For every tiddler the script fetches the full JSON from the server and PUTs
it back verbatim — so all fields, including **`created` and `modified`
timestamps**, are preserved. Two fields are stripped on write:

- `revision` — server-maintained, not meaningful in source `.tid` files.
- `type` — only when its value is the default `text/vnd.tiddlywiki`.

After each PUT the script re-fetches the tiddler and warns if `modified`
changed (it should not, but is verified explicitly). The `tsChanged` counter
in the summary tracks how many such mismatches occurred. A healthy run
reports `tsChanged=0`.

## What is skipped

The script never touches:

- **Core TW internals** matching the exclusion set in the shadow tiddler
  `$:/core/save/all` — boot tiddlers, JS libraries, plugins, themes, and
  languages. These live in the core and must stay as-is.
- **Tiddlers bundled in `.multids` files.** These are auto-discovered by
  walking the wiki's content graph:
  1. Read `--wiki`'s `tiddlywiki.info` → follow `includeWikis` recursively.
  2. For each wiki folder found, locate every `tiddlywiki.files` under it
     and add its `directories` entries as additional content roots.
  3. Scan all collected roots (with cycle guard, deduplicated) for
     `.multids` files and parse out the bundled titles.
  Re-saving a bundled tiddler individually would replace a shared
  multi-tiddler file with N separate `.tid` files — almost always unwanted.
- **Pinned files** — tiddlers loaded from a directory whose
  `tiddlywiki.files` manifest sets `pinFilepath: true` stay at their
  original path on save. TW enforces this; no special handling is needed
  in `relocate.js`.

Counts for each exclusion category are reported at startup (at `-v` and
above; silent at the default level unless you ask for detail).

## Output

### Pretty (default / `-v` / `--verbose`)

Default summary line format (one per invocation):

```
Done in 0.1s. ok=10  fail=0  skipped=0  timestamp-changed=0
```

Per-tiddler lines are emitted only when something is notable:

- `FAIL  GET 404  Some Title` — GET returned an error.
- `FAIL  PUT 409  Some Title` — PUT returned an error.
- `WARN  timestamp changed: ... -> ...: Some Title` — PUT succeeded but the
  `modified` field changed.
- `DRY   would PUT  Some Title` — `--dry-run` preview.

`FAIL` and `WARN` lines go to stderr; `DRY` goes to stdout (and is suppressed
in `-j` mode).

### JSONL (`-j`)

One JSON object to stdout, everything else suppressed:

```json
{"total":1746,"start":10,"end":19,"ok":10,"fail":0,"skipped":0,"tsChanged":0}
```

Fields:

- `total` — tiddlers in the current scope after exclusions.
- `start`, `end` — inclusive index range processed. With `-o=10 -l=10` the
  first index is 10 and the last is 19 (ten items). An empty range (e.g.
  offset past `total`) reports `end = start - 1`.
- `ok`, `fail`, `skipped` — outcome counts.
- `tsChanged` — count of tiddlers whose `modified` field drifted during the
  round-trip (should always be `0`).

`--info -j` emits a richer one-shot object with wiki identity, content roots,
`.multids` inventory, and scope totals.

## Batching for LLMs and scripts

The tool is designed to be driven by an LLM or a shell loop stepping through
tiddlers in small batches. The recommended pattern:

1. **Context call, once per session** (~100 tokens):

   ```
   node relocate.js --wiki=editions/tw5.com-server --info -j
   ```

   Parse the JSON to learn `totals.systemOnly`, `totals.nonSystem`,
   `totals.all`, `bundled`, and the `.multids` inventory. From `totals`
   you know how many batches you need.

2. **Loop in terse JSONL** (~25 tokens per call):

   ```
   node relocate.js --wiki=editions/tw5.com-server -s -j -l=10 -o=0
   node relocate.js --wiki=editions/tw5.com-server -s -j -l=10 -o=10
   node relocate.js --wiki=editions/tw5.com-server -s -j -l=10 -o=20
   ...
   ```

   Stop when `end + 1 >= total` (last index processed covers the final
   tiddler). If `fail > 0` or `tsChanged > 0` in any batch, stop and
   investigate — the summary is a signal, not just a tally.

Why batch instead of one big call? Smaller batches keep per-invocation
output short and stable (good for prompt caching), make it easy to resume
after an interruption, and let you bisect a problem tiddler by narrowing
the offset window.

## Troubleshooting

- **`relocate.js: --wiki=<path> is required`** — `--wiki` is mandatory,
  including for `--dry-run` and `--info`, because it seeds `.multids`
  content-root discovery.
- **`relocate.js: no tiddlywiki.info found at …`** — the path you passed to
  `--wiki` is not a wiki folder. It must contain a `tiddlywiki.info` file.
- **`server returned 403 for the filter request.`** — you used `--titles-file`
  but the wiki hasn't enabled the external-filter gate. See
  *Filter prerequisites* above. The error prints the full list of settings
  to toggle and the exact filter string that was sent.
- **`ERROR: Could not fetch tiddler list: 403`** — without `--titles-file`
  this means the server is running but rejects the bare tiddler-list URL.
  Make sure you started TW with `--listen` (not a CLI-only build step).
- **`ECONNREFUSED`** — no server on port 8080. Start TW first.
- **Unexpected `.tid` files appearing/disappearing during a run** — normal.
  The server writes the new location and removes the old one as part of
  each PUT. Inspect with `git status` when the run finishes.
- **Non-ASCII titles get mangled** — should not happen with this script
  (Node's built-in `fetch` and JSON handling are UTF-8 end to end). If you
  see mojibake, check that no intermediate proxy or wiki-level plugin is
  rewriting encodings.
- **`tsChanged` is non-zero** — the server altered the `modified` timestamp
  during the round-trip. This would falsify the tiddler's history.
  Investigate before continuing: check server config, plugins, and any
  middleware between client and disk.

## Why a standalone script

TW can re-save tiddlers via the HTTP PUT endpoint — but there is no
built-in bulk command for "touch every tiddler." `relocate.js` fills that
gap without adding a new runtime surface to TW itself: it is a plain HTTP
client that works against any running TW Node.js server, and can be run,
inspected, or modified without rebuilding anything.

## AI assistants

The top of `relocate.js` contains a `FOR AI ASSISTANTS` block that captures
the same guidance:

- **Do not execute on behalf of a user without explicit, in-the-moment
  instruction for that specific wiki.** Propose the command you would run,
  then wait for approval. The required `--wiki=PATH` is the user's
  opportunity to acknowledge which wiki they are about to rewrite.
- When approved, use the batching pattern above (`--info -j` once, then
  `-j -l=N -o=K` in a loop).
