/*\
title: $:/plugins/tiddlywiki/codemirror-6-lint/lint.js
type: application/javascript
module-type: codemirror6-plugin

TiddlyWiki Lint Plugin - highlights potential issues in wikitext.

This module connects the linter to the editor. The checks themselves are in analysis.js

\*/

"use strict";

const analysis = require("$:/plugins/tiddlywiki/codemirror-6-lint/analysis.js");

let lintLib = null;
try {
	lintLib = require("$:/plugins/tiddlywiki/codemirror-6-lint/codemirror-lint.js");
} catch(e) {
	// Without the library there is nothing to show the issues with
}

const CONFIG_PREFIX = "$:/config/codemirror-6/lint/",
	DISABLED_PREFIX = "$:/temp/codemirror-6/lint-disabled/",
	// Time in ms to wait after the last change
	LINT_DELAY = 750,
	// Longer texts are not checked, to keep the editor responsive
	MAX_LINT_LENGTH = 1000000,
	// Changes to these tiddlers can't change the result
	RE_IRRELEVANT_TIDDLERS = /^\$:\/(?:state|temp|HistoryList|StoryList)(?:\/|$)/;

let core = null,
	refreshEffect = null;

function getWiki(widget) {
	return (widget && widget.wiki) || $tw.wiki;
}

function isYes(wiki,name) {
	return (wiki.getTiddlerText(CONFIG_PREFIX + name,"yes") || "").trim() === "yes";
}

function isWikitext(type) {
	return !type || type === "text/vnd.tiddlywiki" || type === "text/x-tiddlywiki";
}

/*
Whether a tiddler is to be checked at the moment
*/
function isLintActive(context,wiki) {
	return isWikitext(context.tiddlerType) && isYes(wiki,"enabled") &&
		!(context.tiddlerTitle && wiki.tiddlerExists(DISABLED_PREFIX + context.tiddlerTitle));
}

/*
The names of the variables that are available to the editor itself, because of the widgets around it
*/
function getEditorVariables(widget) {
	const names = new Set();
	for(let current = widget; current; current = current.parentWidget) {
		Object.keys(current.variables || {}).forEach((name) => names.add(name));
	}
	return names;
}

/*
Get the issues in a text. An unexpected failure must never break the editor
*/
function findIssues(text,context) {
	const widget = context.engine && context.engine.widget,
		wiki = getWiki(widget);
	if(text.length > MAX_LINT_LENGTH) {
		return [];
	}
	try {
		return analysis.analyse(text,{
			tw: $tw,
			wiki: wiki,
			title: context.tiddlerTitle,
			variables: getEditorVariables(widget),
			isEnabled: (rule) => isYes(wiki,rule)
		});
	} catch(e) {
		console.warn("[codemirror-6-lint] The text could not be checked:",e);
		return [];
	}
}

/*
Apply a fix. The text can have changed since it was checked, so that the positions need to be found again
*/
function applyFix(view,context,from,text,issue,fix) {
	const current = view.state.doc.toString(),
		// The line numbers can be different now
		normalise = (s) => s.replace(/\bline \d+/g,"line");
	let changes = fix.changes;
	if(current !== text) {
		const candidates = findIssues(current,context).filter((other) => other.rule === issue.rule && normalise(other.message) === normalise(issue.message)),
			same = candidates.sort((a,b) => Math.abs(a.from - from) - Math.abs(b.from - from))[0],
			sameFix = same && same.fixes.find((other) => normalise(other.name) === normalise(fix.name));
		if(!sameFix) {
			return;
		}
		changes = sameFix.changes;
	}
	view.dispatch({
		changes: changes.map((change) => ({from: change.from, to: change.to, insert: change.insert})),
		userEvent: "input.lint",
		scrollIntoView: false
	});
}

function createLintSource(context) {
	return function(view) {
		const text = view.state.doc.toString();
		return findIssues(text,context).map((issue) => ({
			from: issue.from,
			to: issue.to,
			severity: issue.severity,
			message: issue.message,
			source: "tiddlywiki",
			actions: issue.fixes.map((fix) => ({
				name: fix.name,
				apply: (actionView,from) => applyFix(actionView,context,from,text,issue,fix)
			}))
		}));
	};
}

function buildLintExtensions(context) {
	const extensions = [
		lintLib.linter(createLintSource(context),{
			delay: LINT_DELAY,
			needsRefresh: (update) => update.transactions.some((transaction) => transaction.effects.some((effect) => effect.is(refreshEffect)))
		})
	];
	if(!context.options || context.options.lintGutter !== false) {
		extensions.push(lintLib.lintGutter());
	}
	if(core.view && core.view.keymap) {
		extensions.push(core.view.keymap.of(lintLib.lintKeymap));
	}
	return extensions;
}

function getContent(context) {
	const wiki = getWiki(context.engine && context.engine.widget);
	return lintLib && core && isLintActive(context,wiki) ? buildLintExtensions(context) : [];
}

function getCompartment(engine) {
	return engine && engine._compartments && engine._compartments.lint;
}

/*
Switch the linter on or off, depending on the configuration
*/
function reconfigure(engine) {
	const compartment = getCompartment(engine);
	if(compartment && engine.view) {
		engine.view.dispatch({
			effects: compartment.reconfigure(getContent(Object.assign({},engine._pluginContext,{engine: engine})))
		});
	}
}

exports.plugin = {
	name: "lint",
	description: "Highlight potential issues in TiddlyWiki content",
	priority: 300,

	// Whether linting is switched on is handled with the compartment
	condition: function(context) {
		// Not for inputs and textareas
		return !context.isSimpleEditor && !(context.options && context.options.lint === false) && isWikitext(context.tiddlerType);
	},

	registerCompartments: function() {
		return core && core.state && core.state.Compartment ? {lint: new core.state.Compartment()} : {};
	},

	init: function(cm6Core) {
		core = cm6Core;
		if(!refreshEffect && core.state && core.state.StateEffect) {
			refreshEffect = core.state.StateEffect.define();
		}
	},

	getExtensions: function(context) {
		const compartment = getCompartment(context.engine);
		return compartment ? [compartment.of(getContent(context))] : [];
	},

	// The content without the compartment, for reconfiguring it
	getCompartmentContent: function(context) {
		return getContent(context);
	},

	onRefresh: function(widget,changedTiddlers) {
		const engine = widget && widget.engine;
		if(!engine || !engine.view || !getCompartment(engine)) {
			return;
		}
		const context = engine._pluginContext || {},
			wiki = getWiki(widget),
			titles = Object.keys(changedTiddlers);
		if(titles.some((title) => title.startsWith(CONFIG_PREFIX) || title === DISABLED_PREFIX + context.tiddlerTitle)) {
			reconfigure(engine);
			return;
		}
		// Links, definitions, tags and fields depend on the other tiddlers. Drafts change with every key that is pressed
		const isRelevant = titles.some((title) => {
			const tiddler = wiki.getTiddler(title);
			return !RE_IRRELEVANT_TIDDLERS.test(title) && title !== context.tiddlerTitle && !(tiddler && tiddler.fields["draft.of"]);
		});
		if(isRelevant && isLintActive(context,wiki)) {
			engine.view.dispatch({effects: refreshEffect.of(null)});
		}
	},

	onMessage: {
		/*
		The toolbar button switches linting on or off for a single tiddler
		*/
		"tm-cm6-toggle-lint": function(widget) {
			const engine = widget && widget.engine,
				title = engine && engine._pluginContext && engine._pluginContext.tiddlerTitle;
			if(!engine || !engine.view || !title) {
				return;
			}
			const wiki = getWiki(widget),
				disabledTitle = DISABLED_PREFIX + title;
			if(wiki.tiddlerExists(disabledTitle)) {
				wiki.deleteTiddler(disabledTitle);
			} else {
				wiki.addTiddler({title: disabledTitle, text: "disabled"});
			}
			reconfigure(engine);
		}
	}
};
