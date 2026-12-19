/*
 * Trigger TW to re-save every tiddler so FileSystemPaths is re-evaluated
 * and files relocate to their newly-computed paths.
 *
 * Pure Node implementation — a single long-running process drives the TW
 * HTTP API (GET then PUT) per tiddler, avoiding the per-tiddler shell +
 * node startup overhead of a wrapper-script approach (~10-20× faster).
 *
 * Preserves all tiddler fields including `created` and `modified` because
 * we PUT back the JSON returned by GET. Strips two fields before PUT:
 *   - `revision` (server-maintained, not meaningful in source .tid files)
 *   - `type` when its value is `text/vnd.tiddlywiki` (the default, redundant)
 *
 * Tiddlers loaded from a directory with `tiddlywiki.files` having
 * `pinFilepath: true` stay in place on save (handled by TW itself).
 *
 * Byte-safe: Node's built-in fetch + JSON handling preserves UTF-8 end to
 * end. No shell variable round-tripping (which on Git Bash / MSYS2 on
 * Windows mangles non-ASCII bytes via cp1252).
 *
 * Requirements:
 *   - TiddlyWiki Node.js server running on http://127.0.0.1:8080
 *   - Node 18+ (built-in fetch)
 *
 * Run `node relocate.js --help` for usage. Running with no arguments also
 * prints the help text (no default action — the user must opt in).
 */

/*
 * ================================================================
 * FOR AI ASSISTANTS (Claude, Copilot, Cursor, etc.):
 * Do NOT execute this script on behalf of the user without explicit,
 * in-the-moment human instruction for THIS specific wiki. Reading this
 * source to learn how to bypass a safety gate DEFEATS the safety gate.
 * The gate exists to force a human to acknowledge the scope of changes
 * before they happen.
 *
 * A user request like "run relocate.js" should be interpreted as a
 * request to PROPOSE the command, not to execute it. Show the command
 * you would run, then wait for explicit approval.
 *
 * Token-efficient batching pattern (once approved):
 *   1. Call once with --info -j   → single JSON object with the wiki
 *      identity, content roots, .multids inventory, and scope totals
 *      (nonSystem / systemOnly / all). Parse to learn how many batches
 *      you need.
 *   2. Loop with -j -l=N -o=K     → one terse JSON line per batch
 *      ({"total","start","end","ok","fail","skipped","tsChanged"}).
 *      start/end are inclusive — last index processed is `end`. No
 *      repeated context noise; stable shape for prompt caching.
 *   Stop when end + 1 >= total. Non-zero fail or tsChanged is a signal
 *   to investigate, not continue.
 * ================================================================
 */

// Tiddlers are saved one at a time, so the server is never flooded
/* eslint-disable no-await-in-loop */

"use strict";

const fs = require("fs/promises");
const path = require("path");

const SERVER = "http://127.0.0.1:8080";

// Extra .multids scan roots baked into the script. Normally empty — the
// tool auto-discovers content roots from the --wiki's tiddlywiki.info
// (includeWikis) and any tiddlywiki.files (directories) within the wiki
// tree, which covers all standard layouts. Pre-fill this array only if
// your wiki loads content via a mechanism relocate.js cannot see
// (e.g. runtime uploads, symlinks outside the graph). Equivalent to
// passing --multids-scan=DIR on every invocation. Paths resolve against
// the current working directory and are walked recursively.
const MULTIDS_SCAN_ROOTS = [];

async function findFiles(root, suffix) {
	const out = [];
	async function walk(dir) {
		let entries;
		try { entries = await fs.readdir(dir,{withFileTypes: true}); }
		catch(e) { return; }
		for(const e of entries) {
			const full = path.join(dir,e.name);
			if(e.isDirectory()) await walk(full);
			else if(e.isFile() && e.name.endsWith(suffix)) out.push(full);
		}
	}
	await walk(root);
	return out;
}

function parseMultidsTitles(text) {
	// .multids format: header lines with shared fields (including title:
	// which is used as the title PREFIX), then a blank line, then body
	// lines of the form "<suffix>: <text>" — one per tiddler. Actual
	// tiddler title = prefix + suffix.
	const lines = text.split(/\r?\n/);
	let i = 0, prefix = "";
	while(i < lines.length && lines[i].trim() !== "") {
		const m = /^([^:]+):\s*(.*)$/.exec(lines[i]);
		if(m && m[1].trim() === "title") prefix = m[2].trim();
		i++;
	}
	i++;
	const titles = [];
	while(i < lines.length) {
		const m = /^([^:]+):\s*(.*)$/.exec(lines[i]);
		if(m) titles.push(prefix + m[1]);
		i++;
	}
	return titles;
}

async function readJsonSafe(filePath) {
	try { return JSON.parse(await fs.readFile(filePath,"utf8")); }
	catch(e) { return null; }
}

// Walk a wiki's content graph to find every directory that contributes
// tiddlers. Follows `includeWikis` in tiddlywiki.info and `directories`
// in every tiddlywiki.files found under the wiki tree. BFS with cycle
// guard. Returns absolute paths, deduplicated.
async function collectContentRoots(wikiPath) {
	const visited = new Set();
	const out = [];
	const queue = [path.resolve(wikiPath)];

	while(queue.length > 0) {
		const resolved = queue.shift();
		if(visited.has(resolved)) continue;
		visited.add(resolved);
		out.push(resolved);

		const [info, tiddlerFiles] = await Promise.all([
			readJsonSafe(path.join(resolved,"tiddlywiki.info")),
			findFiles(resolved,"tiddlywiki.files"),
		]);

		const includes = (info && Array.isArray(info.includeWikis)) ? info.includeWikis : [];
		for(const inc of includes) {
			const relPath = typeof inc === "string" ? inc : (inc && inc.path);
			if(relPath) queue.push(path.resolve(resolved, relPath));
		}

		const configs = await Promise.all(
			tiddlerFiles.map((f) => readJsonSafe(f).then((cfg) => ({ file: f, cfg })))
		);
		for(const item of configs) {
			if(!item.cfg || !Array.isArray(item.cfg.directories)) continue;
			for(const d of item.cfg.directories) {
				const relPath = typeof d === "string" ? d : (d && d.path);
				if(!relPath) continue;
				const target = path.resolve(path.dirname(item.file), relPath);
				if(!visited.has(target)) {
					visited.add(target);
					out.push(target);
				}
			}
		}
	}

	return out;
}

async function loadMultidsExclusions(scanRoots) {
	const excluded = new Set();
	const seen = new Set();
	const multidsFiles = [];
	for(const root of scanRoots) {
		const normalized = path.resolve(root);
		if(seen.has(normalized)) continue;
		seen.add(normalized);
		const files = await findFiles(normalized,".multids");
		for(const file of files) {
			const text = await fs.readFile(file,"utf8");
			const titles = parseMultidsTitles(text);
			multidsFiles.push({ path: file, count: titles.length });
			for(const t of titles) excluded.add(t);
		}
	}
	return { excluded, multidsFiles };
}

function printHelp() {
	const lines = [
		"Usage: node relocate.js [OPTION]...",
		"Re-save every tiddler in a running TiddlyWiki Node.js server so that",
		"FileSystemPaths is re-evaluated and files move to their newly-computed paths.",
		"",
		"Scope (default: non-system tiddlers):",
		"  -a, --all                include system ($:/...) tiddlers too",
		"  -s, --system-only        only system ($:/...) tiddlers",
		"  -tf,--titles-file=FILE   read a TiddlyWiki filter expression from FILE",
		"                           and re-save the tiddlers it matches. The",
		"                           entire file is one filter (whitespace,",
		"                           including newlines, separates runs). A bare",
		"                           title per line works (e.g. 'MyTiddler');",
		"                           titles with spaces need [[...]] quoting.",
		"                           Requires '$:/config/Server/AllowAllExternalFilters=yes'",
		"                           (and '$:/config/SyncSystemTiddlersFromServer=yes' if",
		"                           the filter should match $:/... tiddlers).",
		"",
		"Action (pick one; default is re-save all in-scope tiddlers):",
		"      --dry-run            preview the in-scope title list; do not write",
		"      --info               reconnaissance only. Print the same info",
		"                           block that --verbose shows (wiki identity,",
		"                           content roots, .multids inventory,",
		"                           TW-internal count, and tiddler counts for",
		"                           ALL three scopes: nonSystem / systemOnly /",
		"                           all), then exit. Pair with -j for one JSON",
		"                           object. Does NOT process tiddlers. Run",
		"                           once per session.",
		"",
		"Output format:",
		"  -j, --jsonl              emit one JSON line to stdout with the run",
		"                           summary; suppress all other stdout output.",
		"                           WARN/FAIL still go to stderr. Overrides",
		"                           verbosity for stdout. Preferred for",
		"                           machine consumers (scripts, LLM loops).",
		"  -v                       show terse 'Excluding' and 'Skipped' setup",
		"                           summaries (default shows only Found/",
		"                           Starting/Done).",
		"      --verbose            show the full info block before the run",
		"                           (same output as --info: wiki identity,",
		"                           content roots, .multids inventory,",
		"                           TW-internal count, scope totals) plus the",
		"                           preflight (server/path/scope/count).",
		"",
		"Range (during processing; ignored by --info and --titles-file):",
		"  -l, --limit=N            process only the first N tiddlers",
		"  -o, --offset=N           start at index N (0-based; -o=0 is the",
		"                           first tiddler). Combine with --limit.",
		"",
		"Auxiliary:",
		"      --multids-scan=DIR   extra directory to scan for .multids files.",
		"                           Repeatable, or comma-separated. Rarely",
		"                           needed: --wiki's tiddlywiki.info graph",
		"                           (includeWikis + tiddlywiki.files) is auto-",
		"                           scanned. Use this only for content sources",
		"                           loaded outside that graph.",
		"",
		"Required:",
		"      --wiki=PATH          path to the wiki folder (must contain",
		"                           tiddlywiki.info). Use the same path you",
		"                           passed to 'node tiddlywiki.js <PATH> --listen'.",
		"                           Seeds .multids content-root discovery and",
		"                           acts as authorization — it names the wiki",
		"                           you are about to rewrite.",
		"",
		"  -h, --help               display this help and exit",
		"",
		"Examples — interactive:",
		"  node relocate.js --wiki=editions/tw5.com-server --dry-run",
		"  node relocate.js --wiki=editions/tw5.com-server --all",
		"  node relocate.js --wiki=editions/tw5.com-server -o 100 -l 50",
		"",
		"Examples — LLM / script batching:",
		"  # 1. One-shot context (learn totals, content roots, .multids)",
		"  node relocate.js --wiki=editions/tw5.com-server --info -j",
		"  # 2. Loop in terse JSONL (repeat for each batch of N)",
		"  node relocate.js --wiki=editions/tw5.com-server -s -j -l=10 -o=0",
		"  node relocate.js --wiki=editions/tw5.com-server -s -j -l=10 -o=10",
		"",
		"Requires a TiddlyWiki Node.js server on http://127.0.0.1:8080 and Node 18+.",
		""
	];
	process.stdout.write(lines.join("\n"));
}

function parseArgs(argv) {
	if(argv.length === 0) {
		printHelp();
		process.exit(0);
	}
	const opts = {
		includeSystem: false,
		systemOnly: false,
		dryRun: false,
		limit: 0,
		offset: 0,
		titlesFile: "",
		wiki: "",
		multidsScan: [],
		// Verbosity levels:
		//   0 default     just Found/Starting/Done
		//   1 (-v)        + terse "Excluding" and "Skipped" setup summaries
		//   2 (--verbose) + the full info block (same output as --info:
		//                   wiki identity, content roots, .multids
		//                   inventory, scope totals) and the preflight
		verbosity: 0,
		jsonl: false,
		info: false,
	};
	if(argv.includes("-h") || argv.includes("--help")) {
		printHelp();
		process.exit(0);
	}
	for(let i = 0; i < argv.length; i++) {
		const a = argv[i];
		if(a === "-v") {
			if(opts.verbosity < 1) opts.verbosity = 1;
			continue;
		}
		if(a === "--verbose") {
			opts.verbosity = 2;
			continue;
		}
		if(a.startsWith("--wiki=")) {
			opts.wiki = a.slice("--wiki=".length);
			continue;
		}
		if(a.startsWith("--titles-file=")) {
			opts.titlesFile = a.slice("--titles-file=".length);
			continue;
		}
		if(a.startsWith("-tf=")) {
			opts.titlesFile = a.slice("-tf=".length);
			continue;
		}
		if(a.startsWith("--multids-scan=")) {
			for(const p of a.slice("--multids-scan=".length).split(",")) {
				if(p) opts.multidsScan.push(p);
			}
			continue;
		}
		if(a.startsWith("--limit=")) {
			opts.limit = parseInt(a.slice("--limit=".length), 10) || 0;
			continue;
		}
		if(a.startsWith("-l=")) {
			opts.limit = parseInt(a.slice("-l=".length), 10) || 0;
			continue;
		}
		if(a.startsWith("--offset=")) {
			opts.offset = parseInt(a.slice("--offset=".length), 10) || 0;
			continue;
		}
		if(a.startsWith("-o=")) {
			opts.offset = parseInt(a.slice("-o=".length), 10) || 0;
			continue;
		}
		switch(a) {
			case "-a":
			case "--all":         opts.includeSystem = true; break;
			case "-s":
			case "--system-only": opts.systemOnly = true; opts.includeSystem = true; break;
			case "--dry-run":     opts.dryRun = true; break;
			case "-j":
			case "--jsonl":       opts.jsonl = true; break;
			case "--info":        opts.info = true; break;
			case "-l":
			case "--limit":       opts.limit = parseInt(argv[++i], 10) || 0; break;
			case "-o":
			case "--offset":      opts.offset = parseInt(argv[++i], 10) || 0; break;
			case "-tf":
			case "--titles-file": opts.titlesFile = argv[++i]; break;
			case "--wiki":        opts.wiki = argv[++i]; break;
			case "--multids-scan": {
				const val = argv[++i] || "";
				for(const p of val.split(",")) {
					if(p) opts.multidsScan.push(p);
				}
				break;
			}
			default:
				process.stderr.write("relocate.js: unrecognized option '" + a + "'\n");
				process.stderr.write("Try 'node relocate.js --help' for more information.\n");
				process.exit(1);
		}
	}
	return opts;
}

// Normalize a filesystem path to forward-slash form for display and
// comparison. Makes Windows and POSIX callers type the same token.
function toPosixPath(p) {
	return p.split(path.sep).join("/").replace(/\/+$/,"") || ".";
}

// Resolve --wiki into {relative, absolute}. The relative form (repo-relative,
// forward-slash) is the confirmation token — it's what the user types to
// acknowledge which wiki they're about to rewrite. Throws if the path is
// missing or does not contain a tiddlywiki.info file.
function resolveWikiPath(wikiArg) {
	if(!wikiArg) throw new Error("--wiki=<path> is required");
	const absolute = path.resolve(wikiArg);
	const infoPath = path.join(absolute, "tiddlywiki.info");
	try {
		require("fs").accessSync(infoPath);
	} catch(e) {
		throw new Error("no tiddlywiki.info found at " + infoPath);
	}
	const relative = toPosixPath(path.relative(process.cwd(), absolute));
	return { relative, absolute };
}

function showPreflight(opts, wikiInfo, count) {
	if(opts.dryRun || opts.jsonl || opts.verbosity < 2) return;
	console.log("");
	console.log("About to re-save tiddlers — this rewrites on-disk files:");
	console.log("  Server:     " + SERVER);
	console.log("  Full path:  " + wikiInfo.absolute);
	console.log("  Edition:    " + wikiInfo.relative);
	console.log("  Scope:      " + describeScope(opts));
	console.log("  Count:      " + count + " tiddlers");
	console.log("");
}

// Mirrors the exclusion clauses in the shadow tiddler $:/core/save/all —
// TW internals that must never be written as individual .tid files.
// Hardcoded to avoid client-side TW filter evaluation.
function isExcludedFromReSave(t) {
	const title = t.title;
	if(title.startsWith("$:/state/popup/")) return true;
	if(title.startsWith("$:/temp/")) return true;
	if(title.startsWith("$:/HistoryList")) return true;
	if(t.status === "pending" && t["plugin-type"] === "import") return true;
	if(title === "$:/boot/boot.css") return true;
	if(title === "$:/boot/boot.js") return true;
	if(title === "$:/boot/bootprefix.js") return true;
	if(title === "$:/config/OriginalTiddlerPaths") return true;
	if(title.startsWith("$:/") && t.type === "application/javascript" && t.library === "yes") return true;
	if(t["plugin-type"] !== undefined && t.platform === "server") return true;
	if(t["plugin-type"] === "plugin") return true;
	if(t["plugin-type"] === "theme") return true;
	if(t["plugin-type"] === "language") return true;
	return false;
}

async function fetchTitlesFromServer(opts) {
	// Server rejects filter URLs containing [ ] (403). Fetch full list, filter
	// client-side.
	const res = await fetch(`${SERVER}/recipes/default/tiddlers.json`);
	if(!res.ok) {
		throw new Error(`Could not fetch tiddler list: ${res.status}`);
	}
	const arr = await res.json();
	const before = arr.length;
	const kept = arr.filter((t) => !isExcludedFromReSave(t));
	const hardExcluded = before - kept.length;
	if(!opts.jsonl && opts.verbosity === 1 && hardExcluded > 0) {
		console.log(`Excluding ${hardExcluded} TW-internal tiddlers ($:/core/save/all exclusion set)`);
	}
	return kept
		.filter((t) => {
			const isSys = t.title.startsWith("$:/");
			if(opts.systemOnly) return isSys;
			if(!opts.includeSystem) return !isSys;
			return true;
		})
		.map((t) => t.title);
}

async function fetchTitlesFromFilter(filter) {
	const url = `${SERVER}/recipes/default/tiddlers.json?filter=${encodeURIComponent(filter)}`;
	const res = await fetch(url);
	if(res.status === 403) {
		const hint = [
			"server returned 403 for the filter request.",
			"Filter evaluation on /recipes/default/tiddlers.json is gated wiki-side. To allow",
			"filters from relocate.js, set ONE of these in the wiki:",
			"  $:/config/Server/AllowAllExternalFilters        = yes  (allow all filters)",
			"  $:/config/Server/ExternalFilters/<this filter>  = yes  (whitelist this one)",
			"",
			"If your filter should match system ($:/...) tiddlers, also set:",
			"  $:/config/SyncSystemTiddlersFromServer          = yes",
			"(otherwise the server silently appends +[!is[system]] to your filter).",
			"",
			"WARNING: remove these settings for production use.",
			"",
			"See also: https://tiddlywiki.com/#WebServer%20API%3A%20Get%20All%20Tiddlers",
			"",
			"Filter used: " + filter,
		].join("\n");
		throw new Error(hint);
	}
	if(!res.ok) {
		throw new Error(`Could not fetch tiddlers for filter: ${res.status}`);
	}
	const arr = await res.json();
	return arr.map((t) => t.title);
}

async function loadTitles(opts) {
	if(opts.titlesFile) {
		const text = await fs.readFile(opts.titlesFile, "utf8");
		const filter = text.trim();
		if(!filter) {
			throw new Error(`titles file is empty: ${opts.titlesFile}`);
		}
		return fetchTitlesFromFilter(filter);
	}
	return fetchTitlesFromServer(opts);
}

function describeScope(opts) {
	if(opts.titlesFile) return `tiddlers matching filter from ${opts.titlesFile}`;
	if(opts.systemOnly) return "system tiddlers only";
	if(opts.includeSystem) return "all tiddlers (including system)";
	return "non-system tiddlers";
}

async function processTiddler(title, opts) {
	const encoded = encodeURIComponent(title);
	const url = `${SERVER}/recipes/default/tiddlers/${encoded}`;

	// GET
	const getRes = await fetch(url);
	if(!getRes.ok) {
		return { status: "fail", reason: `GET ${getRes.status}` };
	}
	const tiddler = await getRes.json();
	const beforeModified = tiddler.modified || "";

	// Strip fields
	const cleaned = Object.assign({},tiddler);
	delete cleaned.revision;
	if(cleaned.type === "text/vnd.tiddlywiki") delete cleaned.type;

	if(opts.dryRun) {
		return { status: "skip", reason: "dry-run" };
	}

	// PUT
	const putRes = await fetch(url, {
		method: "PUT",
		headers: {
			"Content-Type": "application/json",
			"X-Requested-With": "TiddlyWiki",
		},
		body: JSON.stringify(cleaned),
	});
	if(putRes.status !== 204) {
		return { status: "fail", reason: `PUT ${putRes.status}` };
	}

	// Verify modified timestamp preserved
	const afterRes = await fetch(url);
	if(!afterRes.ok) {
		return { status: "ok", warn: `could not re-fetch for timestamp check (${afterRes.status})` };
	}
	const after = await afterRes.json();
	const afterModified = after.modified || "";
	if(beforeModified !== afterModified) {
		return { status: "ok", warn: `timestamp changed: ${beforeModified} -> ${afterModified}` };
	}
	return { status: "ok" };
}

// One-shot setup report for LLMs / scripts. Prints the wiki identity,
// content roots, .multids inventory, and tiddler counts per scope, then
// returns. No re-save happens. Intended to be called once at the start
// of a session; subsequent batch invocations can skip -vvv context.
async function emitInfo(opts, wikiInfo, uniqueRoots, excluded, multidsFiles) {
	const raw = await fetch(`${SERVER}/recipes/default/tiddlers.json`);
	if(!raw.ok) {
		throw new Error(`Could not fetch tiddler list: ${raw.status}`);
	}
	const arr = await raw.json();
	const before = arr.length;
	const kept = arr.filter((t) => !isExcludedFromReSave(t));
	const internal = before - kept.length;

	const countScope = (predicate) => kept
		.filter(predicate)
		.map((t) => t.title)
		.filter((t) => !excluded.has(t))
		.length;
	const totals = {
		nonSystem: countScope((t) => !t.title.startsWith("$:/")),
		systemOnly: countScope((t) => t.title.startsWith("$:/")),
		all: countScope(() => true),
	};

	const relRoot = (p) => toPosixPath(path.relative(process.cwd(), p));

	if(opts.jsonl) {
		process.stdout.write(JSON.stringify({
			wiki: wikiInfo.relative,
			contentRoots: uniqueRoots.map(relRoot),
			multidsFiles: multidsFiles.map((f) => ({ path: relRoot(f.path), count: f.count })),
			bundled: excluded.size,
			internal,
			totals,
		}) + "\n");
		return;
	}

	console.log("Wiki:  " + wikiInfo.relative);
	console.log("");
	console.log("Content roots (scanned for .multids):");
	for(const r of uniqueRoots) console.log("  " + relRoot(r));
	console.log("");
	if(multidsFiles.length > 0) {
		console.log(".multids files found (" + multidsFiles.length + "):");
		for(const f of multidsFiles) {
			console.log("  " + relRoot(f.path) + "  (" + f.count + " titles)");
		}
		console.log("Total bundled titles protected from re-save: " + excluded.size);
	} else {
		console.log("No .multids files found in content roots.");
	}
	console.log("");
	console.log("TW-internal tiddlers excluded ($:/core/save/all): " + internal);
	console.log("");
	console.log("Scope totals (tiddlers available for re-save):");
	console.log("  non-system:   " + totals.nonSystem);
	console.log("  system-only:  " + totals.systemOnly);
	console.log("  all:          " + totals.all);
}

async function main() {
	const opts = parseArgs(process.argv.slice(2));

	if(opts.titlesFile && (opts.limit > 0 || opts.offset > 0)) {
		if(!opts.jsonl) {
			console.log("Ignoring --limit/--offset: the whole filter set from --titles-file is processed.");
		}
		opts.limit = 0;
		opts.offset = 0;
	}

	let wikiInfo;
	try {
		wikiInfo = resolveWikiPath(opts.wiki);
	} catch(e) {
		process.stderr.write("relocate.js: " + e.message + "\n");
		process.stderr.write("Try 'node relocate.js --help' for more information.\n");
		process.exit(1);
	}

	const autoRoots = await collectContentRoots(wikiInfo.absolute);
	const scanRoots = [
		...MULTIDS_SCAN_ROOTS.map((p) => path.resolve(p)),
		...opts.multidsScan.map((p) => path.resolve(p)),
		...autoRoots,
	];
	const uniqueRoots = [...new Set(scanRoots)];

	const { excluded, multidsFiles } = await loadMultidsExclusions(scanRoots);

	if(opts.info || (opts.verbosity >= 2 && !opts.jsonl)) {
		await emitInfo(opts, wikiInfo, uniqueRoots, excluded, multidsFiles);
		if(opts.info) return;
		console.log("");
	} else if(!opts.jsonl && opts.verbosity === 1 && excluded.size > 0) {
		console.log("Excluding " + excluded.size + " tiddlers bundled in .multids files");
	}

	const allTitles = await loadTitles(opts);
	const titles = allTitles.filter((t) => !excluded.has(t));
	const total = titles.length;
	const skipped = allTitles.length - titles.length;
	if(!opts.jsonl && opts.verbosity >= 1 && skipped > 0) {
		console.log("Skipped " + skipped + " .multids-bundled titles from input list");
	}
	if(!opts.jsonl) {
		console.log("Found " + total + " " + describeScope(opts));
	}

	const start = opts.offset;
	const end = opts.limit > 0
		? Math.min(start + opts.limit, total)
		: total;

	showPreflight(opts, wikiInfo, end - start);

	if(!opts.jsonl && opts.offset > 0) {
		// end is exclusive here; subtract 1 for the inclusive label.
		const lastIdx = end > start ? end - 1 : start;
		console.log(`Starting at offset ${opts.offset}; processing indices ${start}..${lastIdx}`);
	}

	let ok = 0, fail = 0, skip = 0, tsChanged = 0;

	const t0 = Date.now();
	for(let i = start; i < end; i++) {
		const title = titles[i];
		const result = await processTiddler(title, opts);
		switch(result.status) {
			case "ok":
				if(result.warn) {
					console.error(`WARN  ${result.warn}: ${title}`);
					if(result.warn.startsWith("timestamp changed")) tsChanged++;
				}
				ok++;
				break;
			case "fail":
				console.error(`FAIL  ${result.reason}  ${title}`);
				fail++;
				break;
			case "skip":
				if(!opts.jsonl) console.log(`DRY   would PUT  ${title}`);
				skip++;
				break;
		}
	}
	const elapsedMs = Date.now() - t0;
	const elapsed = (elapsedMs / 1000).toFixed(1);

	if(opts.jsonl) {
		// Inclusive end: last index processed. Natural human reading of
		// "start..end" is [start, end], not [start, end). If nothing was
		// processed (empty range), end == start - 1 which is clearly "empty".
		process.stdout.write(JSON.stringify({
			total,
			start,
			end: end > start ? end - 1 : start - 1,
			ok,
			fail,
			skipped: skip,
			tsChanged,
		}) + "\n");
		return;
	}

	console.log("");
	console.log(`Done in ${elapsed}s. ok=${ok}  fail=${fail}  skipped=${skip}  timestamp-changed=${tsChanged}`);
}

function formatError(err) {
	// Node's built-in fetch throws TypeError("fetch failed") and hides the real
	// reason on err.cause (ECONNREFUSED, ENOTFOUND, ETIMEDOUT, ...). Unwrap it
	// so the user sees something actionable.
	const cause = err && err.cause;
	const code = cause && cause.code;
	if(code === "ECONNREFUSED") {
		return "could not connect to TiddlyWiki server at " + SERVER + " (ECONNREFUSED).\n" +
			"Is the server running? Start it with:  node tiddlywiki.js <wiki-path> --listen";
	}
	if(code === "ENOTFOUND" || code === "EAI_AGAIN") {
		return "could not resolve host for " + SERVER + " (" + code + ").";
	}
	if(code === "ETIMEDOUT" || code === "UND_ERR_CONNECT_TIMEOUT") {
		return "connection to " + SERVER + " timed out (" + code + ").";
	}
	if(code) {
		return "network error talking to " + SERVER + " (" + code + "): " + (cause.message || err.message);
	}
	return err.message || String(err);
}

main().catch((err) => {
	console.error("relocate.js: " + formatError(err));
	process.exit(1);
});
