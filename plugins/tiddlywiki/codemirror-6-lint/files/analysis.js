/*\
title: $:/plugins/tiddlywiki/codemirror-6-lint/analysis.js
type: application/javascript
module-type: library

Wikitext analysis for the lint plugin. Knows nothing about CodeMirror: it takes a string and returns a list of issues.

The syntax rules are not duplicated here. The text is parsed by TiddlyWiki's own wikitext parser, with
hooks that record where each rule matched, which text was left over as plain text, and which runs reached the end of the
text without finding their terminator. Filters are parsed by a position tracking copy of $tw.wiki.parseFilter(), and the
original has the last word on whether a filter is valid. So the analysis follows the wiki it runs in,
including plugins with their own wikitext rules, rules that are switched off, and installed widgets and operators.

Issues have this format:

	{
		rule: <name of the config tiddler that switches the check on and off>,
		severity: "error" | "warning" | "info" | "hint",
		from: <start>, to: <end>,
		message: <string>,
		fixes: [{name: <string>, changes: [{from:, to:, insert:}]}]
	}

\*/

"use strict";

// ============================================================================
// Knowledge about widgets and HTML that can't be read from the modules
// ============================================================================

const EVENT_VARIABLES = ["modifier"];

// See collectDOMVariables() in $:/core/modules/utils/dom.js
const DOM_VARIABLES = [
	"dom-*", "tv-popup-coords", "tv-popup-abs-coords", "tv-widgetnode-width", "tv-widgetnode-height",
	"tv-selectednode-posx", "tv-selectednode-posy", "tv-selectednode-width", "tv-selectednode-height",
	"event-fromselected-posx", "event-fromselected-posy", "event-fromcatcher-posx", "event-fromcatcher-posy",
	"event-fromviewport-posx", "event-fromviewport-posy"
];

/*
What the widgets do with their attributes:
	filters: attributes that are evaluated as a filter
	actions: attributes that are parsed as wikitext and invoked as actions, with the variables that are passed to them
	inline: attributes that are parsed as inline wikitext
	titles: attributes that name a tiddler that is displayed or linked to
	variables: variables that are available to the content of the widget
*/
const WIDGETS = {
	"$action-createtiddler": {variables: ["createTiddler-title","createTiddler-draftTitle"]},
	"$action-deletetiddler": {filters: ["$filter"]},
	"$action-listops": {filters: ["$filter","$subfilter","$tags"]},
	"$action-log": {filters: ["$$filter"]},
	"$action-sendmessage": {filters: ["$names","$values"], actionPattern: /^(?:on[a-z]|actions)/, actionVariables: ["*"]},
	"$action-setmultiplefields": {filters: ["$fields","$indexes","$values"]},
	"$barcodereader": {actions: {actionsSuccess: ["format","text"], actionsFailure: ["error"]}},
	"$button": {actions: {actions: EVENT_VARIABLES}, filters: ["dragFilter"]},
	"$checkbox": {actions: {actions: [], checkactions: [], uncheckactions: []}, filters: ["filter"]},
	"$count": {filters: ["filter"]},
	"$data": {filters: ["$filter","$compound-filter"]},
	"$diff-text": {variables: ["diff-count"]},
	"$draggable": {actions: {
		startactions: DOM_VARIABLES.concat("modifier","actionTiddler"),
		endactions: DOM_VARIABLES.concat("modifier","actionTiddler")
	}, filters: ["filter"]},
	"$droppable": {actions: {actions: ["actionTiddler","actionTiddlerList","modifier"], listActions: ["actionTiddler","actionTiddlerList","modifier"]}},
	"$dropzone": {actions: {actions: ["importTitle"]}, filters: ["contentTypesFilter"]},
	"$dynannotate": {actions: {actions: ["*"]}, filters: ["filter"]},
	"$edit": {variables: ["tv-editor-type"]},
	"$edit-bitmap": {variables: ["tv-bitmap-editor-width","tv-bitmap-editor-height"]},
	"$edit-text": {actions: {inputActions: ["actionValue"]}},
	"$encrypt": {filters: ["filter"]},
	"$eventcatcher": {actionPattern: /^(?:\$[a-z]|actions-)/, actionVariables: DOM_VARIABLES.concat("modifier","eventJSON","event-type","event-mousebutton","event-detail-*")},
	"$genesis": {filters: ["$names","$values"]},
	"$geomap": {actions: {clickActions: ["*"], updateActions: ["*"]}},
	"$image": {actions: {loadActions: DOM_VARIABLES.concat("img-natural-width","img-natural-height")}, titles: ["source"]},
	"$importvariables": {filters: ["filter"]},
	"$keyboard": {actions: {actions: ["event-key","event-code","event-key-descriptor","modifier"]}},
	"$link": {actions: {startactions: DOM_VARIABLES.concat("modifier","actionTiddler"), endactions: DOM_VARIABLES.concat("modifier","actionTiddler")}, titles: ["to"]},
	"$linkcatcher": {actions: {actions: ["navigateTo","modifier"]}},
	"$list": {filters: ["filter"], inline: ["emptyMessage","join"], titles: ["template","editTemplate"]},
	"$messagecatcher": {
		actions: {actions: ["event-*","list-event","list-event-paramObject","modifier"]},
		actionPattern: /^\$/, actionVariables: ["event-*","list-event","list-event-paramObject","modifier"]
	},
	"$navigator": {variables: ["tv-story-list","tv-history-list"]},
	"$radio": {actions: {actions: ["actionValue"]}},
	"$range": {actions: {
		actions: ["actionValue","actionValueHasChanged"],
		actionsStart: ["actionValue","actionValueHasChanged"],
		actionsStop: ["actionValue","actionValueHasChanged"]
	}},
	"$select": {actions: {actions: []}},
	"$set": {filters: ["filter"]},
	"$setmultiplevariables": {filters: ["$names","$values"]},
	"$setvariable": {filters: ["filter"]},
	"$testcase": {variables: ["payloadTiddlers","outputHTML","expectedHTML","testResult"]},
	"$tiddler": {variables: ["currentTiddler","missingTiddlerClass","shadowTiddlerClass","systemTiddlerClass","tiddlerTagClasses"]},
	"$transclude": {titles: ["$tiddler","tiddler"], variables: ["thisTiddler","transclusion"]}
};

// Widgets that do their work without any content
const EMPTY_WIDGETS = /^\$(?:action-(?!confirm$)|browse$|codeblock$|count$|edit|entity$|fields$|image$|jsontiddler$|macrocall$|password$|range$|text$|view$)/;

// Variables that are set by the core outside of any widget that could be found in the text
const BUILTIN_VARIABLES = new Set(["currentTiddler","storyTiddler","thisTiddler","transclusion","namespace"]);

// Variables that filter run prefixes and filter operators provide while they evaluate a run or an operand
const ITEM_VARIABLES = ["currentTiddler","..currentTiddler"];
const ITERATION_VARIABLES = ITEM_VARIABLES.concat("index","revIndex","length");
const RUN_PREFIX_VARIABLES = {
	map: ITERATION_VARIABLES,
	filter: ITERATION_VARIABLES,
	reduce: ITERATION_VARIABLES.concat("accumulator"),
	sort: ITEM_VARIABLES,
	cascade: []
};
const FILTER_OPERAND_VARIABLES = {
	filter: ITEM_VARIABLES,
	reduce: ITERATION_VARIABLES.concat("accumulator"),
	sortsub: ITEM_VARIABLES,
	subfilter: []
};

// Everything that is passed to actions, message handlers and filters. A definition that isn't called in the text may be meant for one of them
const PASSED_VARIABLES = [].concat(DOM_VARIABLES,ITERATION_VARIABLES,["accumulator","modifier","event-*","eventJSON","list-event","list-event-paramObject",
	"actionTiddler","actionTiddlerList","actionValue","actionValueHasChanged","importTitle","navigateTo","img-natural-width","img-natural-height",
	"status","statusText","error","data","headers","lengthComputable","computable","loaded","total","format","text"]);

// Placeholders that widgets and macros replace themselves, in templates that they are given
const TEMPLATE_PLACEHOLDERS = new Set(["uri_encoded","uri_doubleencoded","name","value","encoded_value","count","separator","basename"]);

// Only the names of real elements are taken as an attempt to write a tag when the tag can't be parsed
const HTML_ELEMENTS = new Set(("a abbr address area article aside audio b base bdi bdo blockquote body br button canvas caption cite code col colgroup " +
	"data datalist dd del details dfn dialog div dl dt em embed fieldset figcaption figure footer form h1 h2 h3 h4 h5 h6 head header hr html i iframe img " +
	"input ins kbd label legend li link main map mark menu meta meter nav noscript object ol optgroup option output p picture pre progress q rp rt ruby s " +
	"samp script search section select slot small source span strong style sub summary sup svg table tbody td template textarea tfoot th thead time title tr " +
	"track u ul var video wbr circle defs ellipse g line lineargradient mask path pattern polygon polyline radialgradient rect stop symbol text tspan use " +
	"center font strike big tt").split(" "));

const VOID_ELEMENTS = "area,base,br,col,command,embed,hr,img,input,keygen,link,meta,param,source,track,wbr".split(",");

const PRAGMA_NAMES = "define|procedure|function|widget|parameters|import|rules|whitespace|parsermode";
const DEFINITION_NAMES = "define|procedure|function|widget";

// Inline and block formatting that continues to the end of the text if it isn't closed
const FORMATTING = {
	bold: {marker: "''", label: "bold"},
	italic: {marker: "//", label: "italic"},
	underscore: {marker: "__", label: "underscore"},
	strikethrough: {marker: "~~", label: "strikethrough"},
	superscript: {marker: "^^", label: "superscript"},
	subscript: {marker: ",,", label: "subscript"},
	styleinline: {marker: "@@", label: "styled text"},
	styleblock: {marker: "@@", label: "styled block", block: true},
	quoteblock: {marker: "<<<", label: "block quote", block: true},
	hardlinebreaks: {marker: "\"\"\"", label: "hard line breaks"},
	codeinline: {marker: "`", label: "inline code"}
};

// What a construct is called when it hides a closing tag
const CONTAINER_LABELS = {
	heading: "a heading", list: "a list item", table: "a table cell", quoteblock: "a block quote", styleblock: "a styled block",
	bold: "bold text", italic: "italic text", underscore: "underscored text", strikethrough: "struck through text",
	superscript: "superscript", subscript: "subscript", styleinline: "styled text", hardlinebreaks: "a hard line breaks section"
};

const MAX_RECOVERIES = 100;
const MAX_DEPTH = 12;
const MAX_VERIFIED_FIXES = 40;

// ============================================================================
// Small helpers
// ============================================================================

const escapeRegExp = (s) => s.replace(/[-\/\\^$*+?.()|[\]{}]/g,"\\$&");

const blank = (text,from,to) => text.substring(0,from) + text.substring(from,to).replace(/[^\n]/g," ") + text.substring(to);

function matchAt(re,text,pos) {
	re.lastIndex = pos;
	return re.exec(text);
}

function lineEnd(text,pos) {
	const p = text.indexOf("\n",pos);
	return p === -1 ? text.length : p;
}

const lineStart = (text,pos) => text.lastIndexOf("\n",pos - 1) + 1;

const shorten = (text,length) => {
	text = text.replace(/\s+/g," ").trim();
	return text.length > length ? text.substring(0,length - 1) + "…" : text;
};

function matchesPattern(name,pattern) {
	return pattern.charAt(pattern.length - 1) === "*" ? name.startsWith(pattern.substring(0,pattern.length - 1)) : name === pattern;
}

// ============================================================================
// Running the TiddlyWiki parser
// ============================================================================

/*
Parse wikitext with the parser of the wiki and record what its rules do.
Returns the root of a tree of frames. There is a frame for each match of a rule:

	rule: name of the rule
	kind: "pragma", "block" or "inline"
	start, end: extent of the match
	nodes: the parse tree nodes returned by the rule
	match: the regexp match of the rule, for rules that have one
	matchEnd: position after the regexp match
	runs: the runs that the rule parsed up to a terminator: {start:, end:, closed: <whether the terminator was found>, match: <of the terminator>}
	texts: extents of the text that no rule matched, so that it is displayed as it is
	children: the frames of the matches within this one
	parent: the frame that this one is in
*/
function parseWikitext(tw,wiki,source,inline) {
	const Parser = (tw.Wiki.parsers || {})["text/vnd.tiddlywiki"],
		root = {rule: null, kind: "root", start: 0, end: source.length, nodes: [], runs: [], texts: [], children: [], parent: null, pragmaEnd: 0, amendments: []};
	if(!Parser || !source) {
		return root;
	}
	const parser = Object.create(Parser.prototype);
	let current = root;
	const wrapRule = (ruleInfo,kind) => {
		const rule = ruleInfo.rule,
			parse = rule.parse;
		rule.parse = function() {
			const frame = {
				rule: rule.name, kind: kind, start: parser.pos, end: parser.pos, nodes: [], runs: [], texts: [], children: [], parent: current,
				match: rule.match, matchEnd: rule.matchRegExp ? rule.matchRegExp.lastIndex : undefined
			};
			current.children.push(frame);
			current = frame;
			try {
				if(rule.name === "html" && rule.nextTag) {
					frame.openEnd = rule.nextTag.end;
				}
				// The core parses the content of typed blocks with the parser for the type, and may even render it
				frame.nodes = rule.name === "typedblock" ? parseTypedBlock(parser,frame) : parse.apply(this,arguments);
			} catch(e) {
				// The core fails for some texts. For example, something that isn't closed in a table makes it parse the text after the table twice,
				// which the rule for macro calls can't cope with. Go on after the position where it happens
				root.failure = root.failure || {from: frame.start, message: e.message || String(e)};
				parser.pos = Math.min(parser.sourceLength,Math.max(parser.pos,frame.start + 1));
			} finally {
				frame.end = parser.pos;
				current = frame.parent;
			}
			return frame.nodes;
		};
		return ruleInfo;
	};
	const proto = Parser.prototype;
	if(proto.instantiateRule) {
		parser.instantiateRule = function(RuleClass,type) {
			const ruleInfo = proto.instantiateRule.apply(this,arguments);
			return ruleInfo && wrapRule(ruleInfo,type);
		};
	} else {
		parser.instantiateRules = function(classes,type) {
			return proto.instantiateRules.apply(this,arguments).map((ruleInfo) => wrapRule(ruleInfo,type));
		};
	}
	parser.pushTextWidget = function(array,text,start,end) {
		const from = start === undefined ? this.pos : start;
		current.texts.push({from: from, to: end === undefined ? from + text.length : end, frame: current});
		return proto.pushTextWidget.apply(this,arguments);
	};
	parser.parsePragmas = function() {
		const result = proto.parsePragmas.apply(this,arguments);
		root.pragmaEnd = this.pos;
		return result;
	};
	parser.amendRules = function(type,names) {
		root.amendments.push({type: type, names: names || []});
		return proto.amendRules.apply(this,arguments);
	};
	// Record whether the terminated runs have found their terminator
	const wrapRun = (name,block) => {
		parser[name] = function(terminator,options) {
			const run = {start: this.pos, block: block, eat: block || !!(options && options.eatTerminator), closed: false, match: null},
				frame = current;
			frame.runs.push(run);
			const result = proto[name].apply(this,arguments);
			run.end = this.pos;
			if(result && !Array.isArray(result)) {
				run.match = result.match || null;
				run.closed = !!result.match;
			} else {
				// Older versions only return the tree
				const re = new RegExp(typeof terminator === "string" ? terminator : terminator.source,"mg"),
					tail = Math.max(run.start,this.pos - 200);
				let match;
				re.lastIndex = tail;
				while((match = re.exec(this.source)) && match.index + match[0].length < this.pos) {
					re.lastIndex = match.index + 1;
				}
				run.closed = !!match && (match.index + match[0].length === this.pos || match.index === this.pos);
				run.match = run.closed ? match : null;
			}
			return result;
		};
	};
	wrapRun(proto.parseInlineRunTerminatedExtended ? "parseInlineRunTerminatedExtended" : "parseInlineRunTerminated",false);
	wrapRun(proto.parseBlocksTerminatedExtended ? "parseBlocksTerminatedExtended" : "parseBlocksTerminated",true);
	Parser.call(parser,"text/vnd.tiddlywiki",source,{wiki: wiki, parseAsInline: !!inline});
	root.parser = parser;
	return root;
}

/*
Stands in for the typedblock rule. The regexps are those of the core
*/
function parseTypedBlock(parser,frame) {
	const reEnd = /\r?\n\$\$\$\r?(?:\n|$)/mg,
		start = frame.matchEnd,
		match = matchAt(reEnd,parser.source,start);
	frame.contentStart = start;
	frame.contentEnd = match ? match.index : parser.sourceLength;
	frame.closed = !!match;
	parser.pos = match ? match.index + match[0].length : parser.sourceLength;
	return [{type: "void", children: [], start: frame.start, end: parser.pos}];
}

/*
Whether a frame has run to the end of the text because its end is missing
*/
function isUnclosed(frame,source) {
	const last = frame.runs[frame.runs.length - 1],
		// The runs of the paragraphs within the frame are recorded as well, but they leave their terminator alone
		own = frame.runs.filter((run) => run.eat).pop();
	switch(frame.rule) {
		case "codeblock":
			return !matchAt(/(^|\r?\n)```$/mg,source,frame.matchEnd);
		case "codeinline":
			return !matchAt(new RegExp(frame.match[1],"g"),source,frame.matchEnd);
		case "typedblock":
			return !frame.closed;
		case "hardlinebreaks":
			return !!last && !last.closed;
		case "html":
		case "conditional":
		case "styleblock":
		case "styleinline":
		case "bold":
		case "italic":
		case "underscore":
		case "strikethrough":
		case "superscript":
		case "subscript":
			return !!own && !own.closed;
		case "quoteblock":
			return !frame.runs.some((run) => run.block && run.closed);
	}
	return false;
}

function walkFrames(frame,callback) {
	for(const child of frame.children) {
		callback(child);
		walkFrames(child,callback);
	}
}

function collectTexts(frame,texts) {
	texts = texts || [];
	texts.push(...frame.texts);
	frame.children.forEach((child) => collectTexts(child,texts));
	return texts;
}

// ============================================================================
// Attributes and macro calls with positions
// ============================================================================

/*
Returns the extent of the value of an attribute that was parsed by the core, without its delimiters
*/
function attributeValue(source,attribute) {
	const match = matchAt(/\s*[^\/\s>"'`=:]+\s*[=:]\s*/y,source,attribute.start);
	let from = match ? match.index + match[0].length : attribute.start,
		to = attribute.end;
	if(!match) {
		if(attribute.isPositional || attribute.name === undefined) {
			from += /^\s*/.exec(source.substring(from,to))[0].length;
		} else {
			return null;
		}
	}
	const strip = (open,close) => {
		if(to - from >= open.length + close.length && source.startsWith(open,from) && source.endsWith(close,to) && source.substring(to - close.length,to) === close) {
			from += open.length;
			to -= close.length;
			return true;
		}
		return false;
	};
	switch(attribute.type) {
		case "filtered":
			strip("{{{","}}}");
			break;
		case "indirect":
			strip("{{","}}");
			break;
		case "substituted":
			strip("```","```") || strip("`","`");
			break;
		case "macro":
			break;
		default: {
			const text = source.substring(from,to),
				open = /^(?:"""|"|'|\[\[)/.exec(text);
			if(open) {
				strip(open[0],open[0] === "[[" ? "]]" : open[0]);
			}
		}
	}
	return from <= to ? {from: from, to: to, text: source.substring(from,to)} : null;
}

/*
Parse a macro call at a position. The parameters are parsed by the core
*/
function parseCall(tw,source,pos) {
	const match = matchAt(/\s*<<([^\s>"'=]+)/y,source,pos);
	if(!match) {
		return null;
	}
	const nameTo = match.index + match[0].length,
		call = {name: match[1], nameFrom: nameTo - match[1].length, nameTo: nameTo, params: []},
		parseParameter = tw.utils.parseMacroParameterAsAttribute || tw.utils.parseMacroParameter;
	let p = nameTo,
		parameter;
	while((parameter = parseParameter.call(tw.utils,source,p)) && parameter.end > p) {
		if(!parameter.name) {
			parameter.isPositional = true;
		}
		if(parameter.type === "macro-parameter") {
			parameter.type = "string";
		}
		call.params.push(parameter);
		p = parameter.end;
	}
	p = tw.utils.skipWhiteSpace(source,p);
	call.closed = source.startsWith(">>",p);
	call.end = call.closed ? p + 2 : p;
	return call;
}

/*
Split a variable operand such as <name param:"value"> of a filter. Mirrors parseFilterVariable()
*/
function filterVariableName(text) {
	return /^\S*$/.test(text) ? text : (/^[^\s"']+/.exec(text) || [""])[0];
}

function parseTextReference(tw,text) {
	return tw.utils.parseTextReference(text.trim());
}

// ============================================================================
// Filters
// ============================================================================

/*
Parse a filter in the same way as $tw.wiki.parseFilter(), but keep the positions. Returns {runs:, error:}
	error: {message:, from:, to:}
*/
function parseFilter(text) {
	const runs = [],
		fail = (message,from,to) => {
			// A title that is followed by a bracket is probably an operator
			const previous = runs[runs.length - 2];
			if(previous && previous.title !== undefined && !previous.quoted && previous.to === runs[runs.length - 1].from) {
				return {runs: runs, error: {message: "A '[' is missing before '" + shorten(previous.title,40) + "'", from: previous.prefixTo, to: previous.to, missing: "["}};
			}
			return {runs: runs, error: {message: message, from: from, to: Math.min(text.length,Math.max(to === undefined ? from + 1 : to,from + 1))}};
		},
		reRun = /((?:\+|\-|~|(?:=>?)|\:(\w+)(?:\:([\w\:, ]*))?)?)(?:(\[)|(?:"([^"]*)")|(?:'([^']*)')|([^\s\[\]]+))/y,
		closers = {"[": "]", "{": "}", "<": ">", "(": ")"};
	let p = 0;
	while(p < text.length) {
		p += /^\s*/.exec(text.substring(p))[0].length;
		if(p >= text.length) {
			break;
		}
		const match = matchAt(reRun,text,p),
			run = {from: p, prefix: "", operators: []};
		runs.push(run);
		if(!match) {
			const c = text.charAt(p);
			return fail(c === "]" ? "Unexpected ']' in filter" : "Unexpected '" + c + "' in filter",p);
		}
		run.prefix = match[1];
		run.prefixTo = p + match[1].length;
		run.namedPrefix = match[2];
		p = run.prefixTo;
		if(!match[4]) {
			p = match.index + match[0].length;
			run.to = p;
			run.title = match[5] !== undefined ? match[5] : (match[6] !== undefined ? match[6] : match[7]);
			run.quoted = match[7] === undefined;
			continue;
		}
		const runStart = p++;
		do {
			const operator = {from: p, negated: false, operands: []};
			if(p >= text.length) {
				return fail("The '[' of this filter run is never closed",runStart);
			}
			if(text.charAt(p) === "!") {
				operator.negated = true;
				p++;
			}
			const bracket = text.substring(p).search(/[\[\{<\/\(]/),
				stop = text.substring(p).search(/\]/);
			if(bracket === -1 || (stop !== -1 && stop < bracket)) {
				const end = stop === -1 ? text.length : p + stop,
					name = shorten(text.substring(p,end),40);
				// The core only fails if there is no opening bracket at all. Otherwise it takes everything up to it as the name of the operator
				return fail(name ? "The filter operator '" + name + "' has no operand: '[' expected" : (stop === -1 ?
					"The '[' of this filter run is never closed" : "Unexpected ']': a filter operator is expected"),stop === -1 && !name ? runStart : p,stop === -1 && !name ? undefined : end);
			}
			const nameEnd = p + bracket,
				name = text.substring(p,nameEnd),
				colon = name.indexOf(":");
			operator.nameFrom = p;
			operator.nameTo = nameEnd;
			operator.rawName = name;
			operator.name = colon > -1 ? (name.substring(0,colon) || "field") : (name || "title");
			operator.baseTo = colon > -1 ? p + colon : nameEnd;
			operator.suffix = colon > -1 ? name.substring(colon + 1) : undefined;
			p = nameEnd;
			let more;
			do {
				const type = text.charAt(p),
					start = p++;
				let end;
				if(type === "/") {
					const rex = /^((?:[^\\\/]|\\.)*)\/(?:\(([mygi]+)\))?/.exec(text.substring(p));
					if(!rex) {
						return fail("The regular expression in this filter is never closed",start);
					}
					try {
						new RegExp(rex[1],rex[2]);
					} catch(e) {
						return fail(e.message,start,p + rex[0].length);
					}
					// The core steps over the last character of the match
					end = p + rex[0].length;
					operator.operands.push({type: "regexp", from: p, to: p + rex[1].length, text: rex[1], open: start});
					p = end;
				} else {
					end = text.indexOf(closers[type],p);
					if(end === -1) {
						const failure = fail("Missing '" + closers[type] + "' in filter: the '" + type + "' is never closed",start);
						failure.error.closer = closers[type];
						return failure;
					}
					operator.operands.push({
						type: {"[": "string", "{": "indirect", "<": "variable", "(": "multivalue"}[type],
						from: p, to: end, text: text.substring(p,end), open: start
					});
					p = end + 1;
				}
				more = text.charAt(p) === ",";
				if(more) {
					p++;
					if(!/[\[\{<\/\(]/.test(text.charAt(p))) {
						return fail("An operand is expected after the ',' in the filter",p - 1);
					}
				}
			} while(more);
			operator.to = p;
			run.operators.push(operator);
		} while(text.charAt(p) !== "]");
		run.to = ++p;
	}
	return {runs: runs, error: null};
}

// ============================================================================
// Variables that are known in the wiki
// ============================================================================

/*
Names of the variables that a piece of wikitext or JavaScript sets anywhere. Errs on the side of finding too many
*/
function findSetVariables(text,isJavaScript) {
	const names = new Set();
	if(isJavaScript) {
		for(const match of text.matchAll(/setVariable\(\s*["']([^"']+)["']/g)) {
			names.add(match[1]);
		}
		// Such as {variables: {"draft-title": title}} or variables.period = ..
		for(const match of text.matchAll(/\bvariables\s*[:=]\s*\{([^{}]*)\}/gi)) {
			for(const key of match[1].matchAll(/(?:^|,)\s*(?:"([^"]+)"|'([^']+)'|([\w$]+))\s*(?=:|,|$)/g)) {
				names.add(key[1] || key[2] || key[3]);
			}
		}
		for(const match of text.matchAll(/\bvariables(?:\.([\w$]+)|\[\s*["']([^"']+)["']\s*\])\s*=(?!=)/gi)) {
			names.add(match[1] || match[2]);
		}
		return names;
	}
	const addParameters = (params) => {
		for(const match of params.matchAll(/([^:),\s"']+)\s*(?::\s*(?:"""[\s\S]*?"""|"[^"]*"|'[^']*'|\[\[[\s\S]*?\]\]|[^,"'\s]+))?/g)) {
			names.add(match[1]);
			names.add("__" + match[1] + "__");
		}
	};
	for(const match of text.matchAll(/\\(?:define|procedure|function|widget)\s+([^(\s]+)\(([^)]*)\)/g)) {
		names.add(match[1]);
		addParameters(match[2]);
	}
	for(const match of text.matchAll(/\\parameters\s*\(([^)]*)\)/g)) {
		addParameters(match[1]);
	}
	for(const match of text.matchAll(/<\$(set|setvariable|wikify|qualify|list|let|vars|parameters|genesis|setmultiplevariables)\s+((?:"""[\s\S]*?"""|"[^"]*"|'[^']*'|\{\{\{[\s\S]*?\}\}\}|<<[\s\S]*?>>|[^>"'])*)/g)) {
		const widget = match[1],
			attributes = Array.from(match[2].matchAll(/([^\/\s>"'`=]+)\s*=\s*("""[\s\S]*?"""|"[^"]*"|'[^']*'|\{\{\{[\s\S]*?\}\}\}|\{\{[^}]*\}\}|<<[\s\S]*?>>|`[^`]*`|\[\[[\s\S]*?\]\]|[^\s>"'`=]+)/g));
		for(const attribute of attributes) {
			const name = attribute[1],
				value = attribute[2].replace(/^(?:"""|"|'|\[\[)([\s\S]*?)(?:"""|"|'|\]\])$/,"$1");
			if(widget === "let" || widget === "vars" || widget === "parameters" || widget === "genesis") {
				names.add(name.replace(/^\$\$/,"$"));
				if(widget === "parameters" && name.charAt(0) === "$") {
					names.add(value);
				}
			} else if(widget === "setmultiplevariables") {
				if(name === "$names") {
					(value.match(/[^\s\[\]]+/g) || []).forEach((word) => names.add(word));
				}
			} else if(widget === "list") {
				if(name === "variable" || name === "counter") {
					names.add(value);
					if(name === "counter") {
						names.add(value + "-first");
						names.add(value + "-last");
					}
				}
			} else if(name === "name") {
				names.add(value);
			}
		}
	}
	for(const match of text.matchAll(/(?:=>|:let)\s*(?:\[\[([^\]]+)\]\]|"([^"]+)"|'([^']+)'|([^\s\[\]"']+))/g)) {
		names.add(match[1] || match[2] || match[3] || match[4]);
	}
	return names;
}

/*
The parameters of a message can end up as variables, for example of a modal
*/
function findMessageParameters(text) {
	const names = new Set();
	for(const match of text.matchAll(/<\$action-sendmessage\s([^>]*)/g)) {
		(match[1].match(/[^\s"'=<>{}$]+(?=\s*=)/g) || []).forEach((name) => names.add(name));
	}
	return names;
}

const isWikitextType = (type) => !type || type === "text/vnd.tiddlywiki" || type === "text/x-tiddlywiki";

/*
The definitions that can be used in every tiddler: those that are found by the import filters of the page and view templates
Returns a map from the name to {kind:, title:, params:, text:}
*/
function getGlobalDefinitions(wiki) {
	return wiki.getGlobalCache("codemirror-6-lint-definitions",() => {
		const filter = wiki.getTiddlerText("$:/core/config/GlobalImportFilter") ||
				"[[$:/core/ui/PageMacros]] [all[shadows+tiddlers]tag[$:/tags/Macro]!has[draft.of]] [all[shadows+tiddlers]tag[$:/tags/Global]!has[draft.of]]",
			viewFilter = ["Macro/View","Macro/View/Body","Global/View","Global/View/Body"].map((tag) => "[all[shadows+tiddlers]tag[$:/tags/" + tag + "]!has[draft.of]]").join(" ");
		return getDefinitionsFrom(wiki,wiki.filterTiddlers(filter + " " + viewFilter));
	});
}

/*
The definitions that \import and $importvariables would import from a list of tiddlers
*/
function getDefinitionsFrom(wiki,titles,definitions,seen) {
	definitions = definitions || new Map();
	seen = seen || new Set();
	for(const title of titles) {
		if(seen.has(title)) {
			continue;
		}
		seen.add(title);
		const parser = wiki.parseTiddler(title,{parseAsInline: true});
		let nodes = parser && parser.tree;
		while(nodes && nodes.length) {
			// Comments and whitespace may come between the definitions
			const node = nodes.find((n) => n.type !== "void" || (n.children && n.children.length));
			if(!node || ["set","setvariable","parameters","importvariables","void"].indexOf(node.type) === -1) {
				break;
			}
			const attributes = node.attributes || {};
			if(node.type === "importvariables" && attributes.filter) {
				getDefinitionsFrom(wiki,safeFilter(wiki,attributes.filter.value) || [],definitions,seen);
			} else if(attributes.name && (node.type === "set" || node.type === "setvariable")) {
				definitions.set(attributes.name.value,{
					name: attributes.name.value,
					kind: node.isFunctionDefinition ? "function" : (node.isProcedureDefinition ? "procedure" : (node.isWidgetDefinition ? "widget" : (node.isMacroDefinition ? "define" : "variable"))),
					title: title,
					params: (node.params || []).map((param) => param.name),
					text: attributes.value ? attributes.value.value : ""
				});
			}
			nodes = node.children;
		}
	}
	return definitions;
}

function safeFilter(wiki,filter) {
	try {
		return wiki.filterTiddlers(filter);
	} catch(e) {
		return null;
	}
}

/*
All variable names that are set in the text of any tiddler, as a map from the name to the first few titles
*/
function getVariableIndex(wiki) {
	return wiki.getGlobalCache("codemirror-6-lint-variables",() => {
		const index = new Map(),
			visit = (tiddler,title) => {
				const type = tiddler && tiddler.fields.type,
					isJavaScript = type === "application/javascript" || type === "text/javascript";
				if(!tiddler || !tiddler.fields.text || !(isWikitextType(type) || isJavaScript)) {
					return;
				}
				const names = wiki.getCacheForTiddler(title,"codemirror-6-lint-variables",() => {
					const found = findSetVariables(tiddler.fields.text,isJavaScript);
					findMessageParameters(tiddler.fields.text).forEach((name) => found.add(name));
					return found;
				});
				for(const name of names) {
					const titles = index.get(name);
					if(!titles) {
						index.set(name,[title]);
					} else if(titles.length < 3) {
						titles.push(title);
					}
				}
			};
		(wiki.eachTiddlerPlusShadows || wiki.each).call(wiki,visit);
		return index;
	});
}

/*
The names of all fields that are used in the wiki
*/
function getFieldNames(wiki) {
	return wiki.getGlobalCache("codemirror-6-lint-fields",() => {
		const names = new Set(["title","text","tags","type","list","caption","description","created","creator","modified","modifier","footer","library","source",
			"plugin-type","plugin-priority","version","author","license","color","icon","subtitle","hide-body","code-body","draft.of","draft.title","throttle.refresh",
			"toc-link","module-type","_canonical_uri","_is_skinny","revision","bag","class","condition","name","list-before","list-after","key","code","stability"]);
		(wiki.eachTiddlerPlusShadows || wiki.each).call(wiki,(tiddler) => {
			if(tiddler) {
				Object.keys(tiddler.fields).forEach((name) => names.add(name));
			}
		});
		return names;
	});
}

// ============================================================================
// Scopes
// ============================================================================

/*
A set of variables with a parent. An open scope may contain variables whose names can't be known
*/
class Scope {
	constructor(parent,names,open) {
		this.parent = parent || null;
		this.names = new Map();
		this.patterns = [];
		this.open = !!open;
		(names || []).forEach((name) => this.add(name));
	}
	add(name,definition) {
		if(name.charAt(name.length - 1) === "*") {
			this.patterns.push(name);
		} else {
			this.names.set(name,definition || true);
		}
	}
	// Returns the definition, true for a plain variable, "open" if it can't be decided, or null
	find(name) {
		let open = false;
		for(let scope = this; scope; scope = scope.parent) {
			if(scope.names.has(name)) {
				return scope.names.get(name);
			}
			if(scope.patterns.some((pattern) => matchesPattern(name,pattern))) {
				return true;
			}
			open = open || scope.open;
		}
		return open ? "open" : null;
	}
}

// ============================================================================
// The analysis
// ============================================================================

class Analysis {

	constructor(text,options) {
		this.tw = options.tw;
		this.wiki = options.wiki || options.tw.wiki;
		this.text = text;
		this.title = options.title || "";
		this.editorVariables = options.variables || new Set();
		this.isEnabled = options.isEnabled || (() => true);
		this.issues = [];
		this.references = [];
		this.definitions = [];
		this.verifiedFixes = 0;
		const utils = this.tw.utils;
		this.isExternal = utils.isLinkExternal ? (title) => utils.isLinkExternal(title) : (title) => /^(?:file|http|https|mailto|ftp|irc|news|data|skype):[^\s<>{}\[\]`|"\\^]+(?:\/|\b)/i.test(title);
		this.voidElements = this.tw.config && this.tw.config.htmlVoidElements || VOID_ELEMENTS;
		this.filterUses = this.findFilterUses();
	}

	report(rule,severity,from,to,message,fixes) {
		this.issues.push({rule: rule, severity: severity, from: from, to: Math.max(to,from), message: message, fixes: fixes || []});
	}

	run() {
		const context = {kind: "text", depth: 0, definition: null, inline: false},
			scope = new Scope(null,[]);
		if(this.isFilterTiddler()) {
			this.checkFilter({structure: {source: this.text, base: 0}, context: context},0,this.text.length,scope);
		} else {
			this.analyse(0,this.text.length,scope,context);
		}
		this.resolveReferences();
		if(this.isEnabled("unusedDefinitions")) {
			this.checkUnusedDefinitions();
		}
		// The same text may have been analysed more than once
		const seen = new Set();
		return this.issues.filter((issue) => {
			if(issue.definition && !/^(?:unclosedPragmas|misplacedPragmas)$/.test(issue.rule) && this.isOnlyText(issue.definition)) {
				return false;
			}
			const key = issue.rule + "|" + issue.from + "|" + issue.to + "|" + issue.message;
			return this.isEnabled(issue.rule) && !seen.has(key) && seen.add(key);
		}).sort((a,b) => a.from - b.from || a.to - b.to);
	}

	/*
	Whether the text of the tiddler isn't wikitext but a filter, for one of the cascades
	*/
	isFilterTiddler() {
		const tiddler = this.title && this.wiki.getTiddler(this.title),
			tags = (tiddler && tiddler.fields.tags) || [];
		return tags.some((tag) => /^\$:\/tags\/.*Filter$/.test(tag) && tag !== "$:/tags/Filter") || [this.title,this.getDraftTitle()].indexOf("$:/core/config/GlobalImportFilter") !== -1;
	}

	/*
	Whether a definition is only used as a plain value, like in <$text text=<<name>>/>, so that its body isn't parsed as wikitext
	*/
	isOnlyText(definition) {
		if(definition.type === "widget") {
			return false;
		}
		const uses = this.references.filter((reference) => reference.found === definition);
		return uses.length > 0 && uses.every((reference) => reference.use === "text");
	}

	lineOf(pos) {
		let line = 1;
		for(let p = this.text.indexOf("\n"); p !== -1 && p < pos; p = this.text.indexOf("\n",p + 1)) {
			line++;
		}
		return line;
	}

	// ------------------------------------------------------------------------
	// Analysing a range of the text as wikitext
	// ------------------------------------------------------------------------

	/*
	Analyse a range as wikitext
		scope: the variables that are available
		context:
			kind: "text", "define", "procedure", "widget", "function", "actions" or "attribute"
			definition: innermost definition that the range is in, if any
			depth: nesting depth
			inline: true if the range is parsed in inline mode
			anyMode: true if the range may be parsed in block mode or in inline mode, depending on how it is used
	*/
	analyse(from,to,scope,context) {
		if(context.depth > MAX_DEPTH || from >= to) {
			return;
		}
		const source = this.maskSubstitutions(from,to,context),
			structure = this.findStructure(source,from,context);
		let issues = structure.issues;
		if(context.anyMode && issues.length) {
			// Only report what is wrong in both modes
			const other = this.findStructure(source,from,Object.assign({},context,{inline: !context.inline})).issues,
				keys = new Set(other.map((issue) => issue.rule + "|" + issue.from));
			issues = issues.filter((issue) => keys.has(issue.rule + "|" + issue.from));
		}
		issues.forEach((issue) => issue.definition = context.definition);
		this.issues.push(...issues);
		this.walkStructure(structure,scope,context);
	}

	/*
	The bodies of macros are not parsed before the parameters and variables are substituted. Put a harmless word in the place of
	the placeholders, so that they don't get in the way
	*/
	maskSubstitutions(from,to,context) {
		const source = this.text.substring(from,to),
			names = context.placeholders;
		if(!names) {
			return source;
		}
		return source.replace(this.getPlaceholderRegExp(names),(match) => "x".repeat(match.length));
	}

	getPlaceholderRegExp(names) {
		const params = Array.from(names).map(escapeRegExp).join("|");
		return new RegExp("\\$\\([^\\)\\$]+\\)\\$" + (params ? "|\\$(?:" + params + ")\\$" : ""),"g");
	}

	/*
	Find the structure of the text: the frames of the parser, the definitions, and issues with the syntax.
	The parser gives up on pragmas at the first one that is wrong, and everything after it is displayed as text. To find out about the rest,
	the part with the problem is reported and blanked out, and the text is parsed again
	*/
	findStructure(source,base,context) {
		const structure = {source: source, base: base, issues: [], definitions: [], root: null};
		let problem;
		for(let count = 0; count < MAX_RECOVERIES; count++) {
			structure.root = parseWikitext(this.tw,this.wiki,structure.source,context.inline);
			structure.unclosed = [];
			walkFrames(structure.root,(frame) => {
				if(isUnclosed(frame,structure.source)) {
					structure.unclosed.push(frame);
				}
			});
			problem = this.findPragmaProblem(structure,context) || this.findFenceProblem(structure) || this.findAttributeProblem(structure);
			if(!problem) {
				break;
			}
			if(problem.issue) {
				structure.issues.push(problem.issue);
			}
			if(problem.definition) {
				structure.definitions.push(problem.definition);
			}
			structure.source = problem.replacement === undefined ? blank(structure.source,problem.from,problem.to) :
				structure.source.substring(0,problem.from) + problem.replacement + structure.source.substring(problem.to);
		}
		for(const frame of structure.root.children) {
			const definition = frame.kind === "pragma" && this.getDefinition(frame,structure);
			if(definition) {
				structure.definitions.push(definition);
			}
		}
		structure.definitions.sort((a,b) => a.from - b.from);
		if(structure.root.failure) {
			const from = structure.root.failure.from;
			structure.issues.push(this.makeIssue(structure,"unclosedFormatting","error",from,lineEnd(structure.source,from),
				"TiddlyWiki can't display this text, because its parser fails here. This happens if something isn't closed in a table further up"));
		}
		const count = structure.issues.length;
		this.findTagProblems(structure,context);
		if(structure.root.failure) {
			// What follows wasn't parsed as it was meant
			const from = structure.base + structure.root.failure.from;
			structure.issues = structure.issues.filter((issue,index) => index < count || issue.from < from);
		}
		return structure;
	}

	makeIssue(structure,rule,severity,from,to,message,fixes) {
		const base = structure.base,
			move = (change) => ({from: change.from + base, to: change.to + base, insert: change.insert});
		return {
			rule: rule, severity: severity, from: from + base, to: to + base, message: message,
			fixes: (fixes || []).map((fix) => ({name: fix.name, changes: fix.changes.map(move)}))
		};
	}

	// ------------------------------------------------------------------------
	// Pragmas
	// ------------------------------------------------------------------------

	/*
	Get the details of a definition from its frame. All positions are relative to the source of the structure
	*/
	getDefinition(frame,structure) {
		if(frame.rule !== "macrodef" && frame.rule !== "fnprocdef") {
			return null;
		}
		const match = frame.match,
			isMacro = frame.rule === "macrodef",
			name = isMacro ? match[1] : match[2],
			isMultiLine = !!(isMacro ? match[3] : match[5]),
			value = frame.nodes[0] && frame.nodes[0].attributes.value,
			bodyFrom = isMultiLine ? frame.matchEnd : this.tw.utils.skipWhiteSpace(structure.source,frame.matchEnd),
			bodyTo = bodyFrom + (value && value.value ? value.value.length : 0),
			nameFrom = frame.start + match[0].indexOf(name,match[0].search(/\s/)),
			end = isMultiLine && /\\end[^\S\n\r]*(\S*)/.exec(structure.source.substring(bodyTo,frame.end)),
			params = (isMacro ? match[2] : match[4]) || "",
			paramsFrom = structure.source.indexOf("(",nameFrom + name.length) + 1;
		return {
			paramsFrom: params ? paramsFrom : undefined,
			paramsTo: paramsFrom + params.length,
			type: isMacro ? "define" : match[1],
			name: name,
			params: (frame.nodes[0].params || []).map((param) => param.name),
			from: frame.start,
			to: frame.end,
			nameFrom: nameFrom,
			nameTo: nameFrom + name.length,
			headerTo: isMultiLine ? lineEnd(structure.source,frame.start) : frame.matchEnd,
			bodyFrom: bodyFrom,
			bodyTo: bodyTo,
			isMultiLine: isMultiLine,
			isClosed: !isMultiLine || !!end,
			endName: end ? end[1] : "",
			endFrom: end ? bodyTo + end.index + (structure.source.substring(bodyTo,frame.end).indexOf("\\end") - end.index) : -1,
			base: structure.base,
			calls: []
		};
	}

	/*
	The list of parameters ends at the first closing parenthesis, even within a quoted default value
	*/
	findCutParameters(structure,frame,definition) {
		const params = (definition.type === "define" ? frame.match[2] : frame.match[4]) || "",
			quote = /["']/.exec(params.replace(/"""[\s\S]*?"""|"[^"]*"|'[^']*'/g,(match) => " ".repeat(match.length)));
		if(!quote) {
			return null;
		}
		const source = structure.source,
			lineTo = lineEnd(source,frame.start),
			paramsTo = frame.start + frame.match[0].indexOf(")",frame.match[0].indexOf(params) + params.length),
			last = source.lastIndexOf(")",lineTo - 1),
			line = source.substring(frame.start,lineTo);
		if(last <= paramsTo || !/^\s*$/.test(source.substring(last + 1,lineTo))) {
			return null;
		}
		const reEnd = new RegExp("^[^\\S\\n]*\\\\end[^\\S\\n]*(?:" + escapeRegExp(definition.name) + ")?[^\\S\\n]*$","mg"),
			end = matchAt(reEnd,source,lineTo),
			names = Array.from(source.substring(frame.start + line.indexOf("(") + 1,last).matchAll(/([^:),\s"']+)\s*(?::\s*(?:"""[\s\S]*?"""|"[^"]*"|'[^']*'|[^,"'\s]+))?/g)).map((match) => match[1]),
			bodyFrom = Math.min(source.length,lineTo + 1);
		return {
			from: frame.start, to: end ? end.index + end[0].length : lineTo,
			issue: this.makeIssue(structure,"unclosedPragmas","error",paramsTo,paramsTo + 1,"This ')' ends the parameters of \\" + definition.type + " " + definition.name + ": a default value can't contain ')'"),
			definition: Object.assign(definition,{
				paramsFrom: undefined, params: names, isMultiLine: true, isClosed: true, bodyFrom: end ? bodyFrom : lineTo, bodyTo: end ? Math.max(bodyFrom,end.index - 1) : lineTo,
				to: end ? end.index + end[0].length : lineTo, headerTo: lineTo
			})
		};
	}

	/*
	Parse a definition at a position where the parser of the core doesn't look for one, by letting it parse the text from there
	*/
	parseDefinitionAt(structure,pos) {
		const root = parseWikitext(this.tw,this.wiki,structure.source.substring(pos),true),
			frame = root.children[0];
		if(!frame || frame.kind !== "pragma" || frame.start !== 0) {
			return null;
		}
		const definition = this.getDefinition(frame,{source: structure.source.substring(pos), base: structure.base + pos});
		if(!definition) {
			return {pragma: frame.rule, from: pos, to: pos + frame.end};
		}
		["from","to","nameFrom","nameTo","headerTo","bodyFrom","bodyTo"].forEach((key) => definition[key] += pos);
		if(definition.endFrom !== -1) {
			definition.endFrom += pos;
		}
		definition.base = structure.base;
		return definition;
	}

	/*
	Find the first problem with a pragma. Returns null or
		{from:, to: <part of the source to blank out>, issue: <optional issue>, definition: <optional definition>}
	*/
	findPragmaProblem(structure,context) {
		const source = structure.source,
			root = structure.root,
			issue = (...args) => this.makeIssue(structure,...args);
		for(const frame of root.children) {
			const definition = frame.kind === "pragma" && this.getDefinition(frame,structure);
			const cut = definition && this.findCutParameters(structure,frame,definition);
			if(cut) {
				return cut;
			}
			if(!definition || !definition.isMultiLine) {
				continue;
			}
			if(!definition.isClosed) {
				return this.unclosedDefinition(structure,definition,issue);
			}
			const nested = !definition.endName && definition.type !== "function" && this.findSwallowedDefinition(structure,definition);
			if(nested) {
				return nested;
			}
		}
		// The position where the parser stopped looking for pragmas
		const stop = root.pragmaEnd + /^\s*/.exec(source.substring(root.pragmaEnd))[0].length,
			atStop = matchAt(new RegExp("\\\\(" + PRAGMA_NAMES + "|end)(?![\\w-])[^\\n]*","y"),source,stop);
		if(atStop) {
			if(atStop[1] === "end") {
				return this.strayEnd(structure,stop,issue);
			}
			const disabled = this.isPragmaDisabled(root,atStop[1]);
			if(!disabled) {
				return this.malformedPragma(structure,stop,atStop,issue);
			}
		}
		// Pragmas that were displayed as text because they come after other content
		const texts = collectTexts(root).sort((a,b) => a.from - b.from),
			rePragma = new RegExp("(^|\\n)([^\\S\\n]*)\\\\(" + PRAGMA_NAMES + "|end)(?![\\w-])[^\\n]*","g");
		for(const text of texts) {
			const content = source.substring(text.from,text.to);
			rePragma.lastIndex = 0;
			let match;
			while((match = rePragma.exec(content))) {
				const pos = text.from + match.index + match[1].length + match[2].length;
				if(match[1] === "" && !/^[^\S\n]*$/.test(source.substring(lineStart(source,pos),pos))) {
					continue;
				}
				if(match[3] === "end") {
					return this.strayEnd(structure,pos,issue);
				}
				if(this.isPragmaDisabled(root,match[3])) {
					continue;
				}
				const problem = this.misplacedPragma(structure,pos,match[3],context,issue);
				if(problem) {
					return problem;
				}
			}
		}
		return null;
	}

	/*
	Whether a rule is switched on, taking into account the configuration of the wiki and the \rules pragmas in the text
		flag: optional name of the part of the rule that can be switched off separately
	*/
	isRuleActive(root,kind,rule,flag) {
		const parser = root.parser,
			classes = parser && (parser.ruleClasses && parser.ruleClasses[kind] || parser[kind + "RuleClasses"]);
		let active = !classes || !!classes[rule];
		if(active && flag && (classes && classes[rule].prototype.disabledFlags || []).indexOf(flag) !== -1) {
			active = false;
		}
		for(const amendment of root.amendments) {
			const isNamed = amendment.names.indexOf(rule) !== -1 || (!!flag && amendment.names.indexOf(flag) !== -1);
			if(amendment.type === "only") {
				active = active && isNamed;
			} else if(amendment.type === "except") {
				active = active && !isNamed;
			} else if(amendment.type === "include" && isNamed) {
				active = true;
			}
		}
		return active;
	}

	isPragmaDisabled(root,name) {
		return !this.isRuleActive(root,"pragma",{define: "macrodef", procedure: "fnprocdef", function: "fnprocdef", widget: "fnprocdef"}[name] || name);
	}

	isTagActive(root,name) {
		return this.isRuleActive(root,"inline","html",name.charAt(0) === "$" ? "html/widget" : "html/element");
	}

	/*
	\define a() on a line of its own, without an \end that would close it
	*/
	unclosedDefinition(structure,definition,issue,swallowed) {
		const source = structure.source,
			label = "\\" + definition.type + " " + definition.name,
			// Assume that the body ends at the next definition
			next = swallowed ? {index: swallowed.from} : matchAt(new RegExp("^[^\\S\\n]*\\\\(?:" + DEFINITION_NAMES + ")\\s+[^(\\s]+\\(","mg"),source,definition.bodyFrom),
			wrongEnd = !swallowed && matchAt(/^[^\S\n]*\\end(?![\w-])[^\S\n]*([^\n]*)$/mg,source,definition.bodyFrom);
		let bodyTo = next ? next.index : source.length,
			to = bodyTo,
			message = swallowed ? "Unclosed " + label + ": it takes in \\" + swallowed.type + " " + swallowed.name + " as well, because there is no \\end before it" :
				"Unclosed " + label + ": there is no \\end for it, so its body is empty",
			fixes;
		if(wrongEnd && wrongEnd[1].trim() && wrongEnd.index < bodyTo) {
			// There is an \end, but it is for another name
			const nameFrom = source.indexOf(wrongEnd[1],wrongEnd.index + 4),
				nameTo = nameFrom + wrongEnd[1].trimEnd().length;
			bodyTo = Math.max(definition.bodyFrom,wrongEnd.index - 1);
			to = wrongEnd.index + wrongEnd[0].length;
			message = "Unclosed " + label + ": the name in '" + shorten(wrongEnd[0],60) + "' doesn't match";
			fixes = [{name: "Change to \\end " + definition.name, changes: [{from: nameFrom, to: nameTo, insert: definition.name}]}];
		} else {
			const content = source.substring(definition.bodyFrom,bodyTo).trimEnd(),
				at = definition.bodyFrom + content.length,
				insert = (content ? "\n" : (source.charAt(at - 1) === "\n" ? "" : "\n")) + "\\end";
			fixes = [
				{name: "Add \\end " + definition.name, changes: [{from: at, to: at, insert: insert + " " + definition.name + (source.charAt(at) === "\n" ? "" : "\n")}]},
				{name: "Add \\end", changes: [{from: at, to: at, insert: insert + (source.charAt(at) === "\n" ? "" : "\n")}]}
			];
			bodyTo = at;
		}
		return {
			from: definition.from, to: to,
			issue: issue("unclosedPragmas",swallowed ? "error" : "warning",definition.from,Math.min(definition.headerTo,lineEnd(source,definition.from)),message,fixes),
			definition: Object.assign(definition,{to: to, bodyTo: bodyTo, isClosed: true, endName: definition.name})
		};
	}

	/*
	A plain \end closes the outermost definition. So if a definition in its body is meant to have an \end of its own, that needs the name
	*/
	findSwallowedDefinition(structure,outer) {
		const body = structure.source.substring(outer.bodyFrom,outer.bodyTo),
			reHeader = new RegExp("^[^\\S\\n]*\\\\(" + DEFINITION_NAMES + ")\\s+([^(\\s]+)\\([^)]*(?:\\)\\)[^)]*)*\\)[^\\S\\n]*$","mg"),
			open = [];
		let match;
		// Find the definitions that are still open at the end of the body
		const reLine = new RegExp(reHeader.source + "|^[^\\S\\n]*\\\\end[^\\S\\n]+(\\S+)[^\\S\\n]*$","mg");
		while((match = reLine.exec(body))) {
			if(match[1]) {
				open.push({type: match[1], name: match[2], from: match.index + match[0].search(/\S/), to: match.index + match[0].length});
			} else {
				const index = open.map((inner) => inner.name).lastIndexOf(match[3]);
				if(index !== -1) {
					open.length = index;
				}
			}
		}
		const inner = open[open.length - 1],
			source = structure.source;
		if(!inner) {
			return null;
		}
		// Is there another \end for the outer definition?
		const rest = source.substring(outer.to),
			nextEnd = new RegExp("^[^\\S\\n]*\\\\end[^\\S\\n]*(\\S*)[^\\S\\n]*$","m").exec(rest),
			nextHeader = reHeader.exec(rest);
		if(!nextEnd || (nextEnd[1] && nextEnd[1] !== outer.name) || (nextHeader && nextHeader.index < nextEnd.index)) {
			// Definitions must come first in a body. So if there is something before the inner one, it isn't meant to be nested
			const before = body.substring(0,open[0].from),
				contentFrom = parseWikitext(this.tw,this.wiki,before,false).pragmaEnd;
			return before.substring(contentFrom).trim() ? this.unclosedDefinition(structure,outer,(...args) => this.makeIssue(structure,...args),
				Object.assign({},open[0],{from: outer.bodyFrom + open[0].from})) : null;
		}
		const innerFrom = outer.bodyFrom + inner.from,
			endTo = outer.endFrom + 4,
			definition = this.parseDefinitionAt(structure,innerFrom);
		return {
			from: innerFrom, to: lineEnd(source,outer.endFrom),
			issue: this.makeIssue(structure,"unclosedPragmas","error",outer.endFrom,endTo,
				"This \\end closes \\" + outer.type + " " + outer.name + ", not \\" + inner.type + " " + inner.name + ": a nested definition needs \\end " + inner.name,
				[{name: "Use \\end " + inner.name, changes: [{from: endTo, to: endTo, insert: " " + inner.name}]}]),
			definition: definition && definition.name ? definition : undefined
		};
	}

	/*
	An \end that doesn't belong to any definition
	*/
	strayEnd(structure,pos,issue) {
		const source = structure.source,
			to = lineEnd(source,pos),
			text = source.substring(pos,to).trimEnd(),
			from = lineStart(source,pos),
			removeTo = Math.min(source.length,to + 1);
		return {
			from: pos, to: to,
			issue: issue("unclosedPragmas","error",pos,pos + text.length,"Unexpected " + shorten(text,60) + ": there is no open definition for it",
				/^\\end(?:[^\S\n]+\S+)?$/.test(text) ? [{name: "Remove \\end", changes: [{from: from, to: removeTo, insert: ""}]}] : [])
		};
	}

	/*
	A pragma in the right place that the parser didn't recognise
	*/
	malformedPragma(structure,pos,match,issue) {
		const source = structure.source,
			type = match[1],
			line = match[0].trimEnd(),
			lineTo = pos + line.length;
		if(!new RegExp("^(?:" + DEFINITION_NAMES + ")$").test(type)) {
			const message = {
				parameters: "\\parameters needs a list of parameters in parentheses, like \\parameters (name:\"default\")",
				import: "\\import needs a filter",
				rules: "\\rules needs 'only' or 'except' and the names of rules",
				whitespace: "\\whitespace needs 'trim' or 'notrim'",
				parsermode: "\\parsermode needs 'block' or 'inline'"
			}[type];
			return {from: pos, to: lineTo, issue: issue("unclosedPragmas","error",pos,lineTo,message)};
		}
		const header = /^\\\w+(?:\s+([^(\s]+))?\s*(\(?)/.exec(line),
			name = header[1] || "",
			reEnd = new RegExp("^[^\\S\\n]*\\\\end[^\\S\\n]*(?:" + escapeRegExp(name) + ")?[^\\S\\n]*$","mg"),
			end = matchAt(reEnd,source,lineTo),
			nextHeader = matchAt(new RegExp("^[^\\S\\n]*\\\\(?:" + DEFINITION_NAMES + ")\\s","mg"),source,lineTo),
			hasEnd = end && !(nextHeader && nextHeader.index < end.index),
			to = hasEnd ? end.index + end[0].length : lineTo;
		let message, fixes = [], definition;
		if(!name) {
			message = "\\" + type + " needs a name and parentheses, like \\" + type + " name()";
		} else if(!header[2]) {
			const nameTo = pos + header[0].trimEnd().length;
			message = "\\" + type + " " + name + " needs parentheses after the name, even without parameters";
			fixes = [{name: "Add ()", changes: [{from: nameTo, to: nameTo, insert: "()"}]}];
			definition = {
				type: type, name: name, params: [], from: pos, to: to, nameFrom: nameTo - name.length, nameTo: nameTo, headerTo: lineTo,
				bodyFrom: hasEnd ? Math.min(source.length,lineTo + 1) : lineTo, bodyTo: hasEnd ? Math.max(lineTo + 1,end.index - 1) : lineTo,
				isMultiLine: !!hasEnd, isClosed: true, endName: name, endFrom: hasEnd ? end.index : -1, base: structure.base, calls: []
			};
			if(definition.bodyTo < definition.bodyFrom) {
				definition.bodyTo = definition.bodyFrom;
			}
		} else if(/^\\\w+\s+[^(\s]+\s+\(/.test(line)) {
			const nameTo = pos + /^\\\w+\s+[^(\s]+/.exec(line)[0].length;
			message = "There must be no space between the name '" + name + "' and the parentheses";
			fixes = [{name: "Remove the space", changes: [{from: nameTo, to: pos + line.indexOf("(",nameTo - pos), insert: ""}]}];
			definition = this.parseDefinitionAt(Object.assign({},structure,{
				source: source.substring(0,nameTo) + "()" + source.substring(nameTo + 2)
			}),pos);
		} else {
			message = "The parameters of \\" + type + " " + name + " are not closed: ')' expected";
			fixes = [{name: "Add ')'", changes: [{from: lineTo, to: lineTo, insert: ")"}]}];
		}
		return {
			from: pos, to: to,
			issue: issue("unclosedPragmas","error",pos,lineTo,message,fixes),
			definition: definition && definition.name ? definition : undefined
		};
	}

	/*
	A pragma that comes after other content
	*/
	misplacedPragma(structure,pos,type,context,issue) {
		const source = structure.source,
			definition = this.parseDefinitionAt(structure,pos);
		if(!definition) {
			return null;
		}
		if(definition.name && !definition.isClosed) {
			const problem = this.unclosedDefinition(structure,definition,issue);
			return problem;
		}
		const headerTo = pos + source.substring(pos,lineEnd(source,pos)).trimEnd().length,
			container = context.definition,
			to = Math.min(source.length,definition.to),
			text = source.substring(pos,to).trimEnd(),
			from = lineStart(source,pos),
			insertAt = structure.root.pragmaEnd,
			before = insertAt > 0 && source.charAt(insertAt - 1) !== "\n" ? "\n" : "";
		return {
			from: pos, to: pos + text.length,
			issue: issue("misplacedPragmas","error",pos,headerTo,
				"\\" + type + " must come before any other content" + (container ? " in \\" + container.type + " " + container.name : "") + ", so this is displayed as text",[{
					name: container ? "Move to the top of \\" + container.type + " " + container.name : "Move to the top",
					changes: [
						{from: insertAt, to: insertAt, insert: before + text + "\n"},
						{from: from, to: Math.min(source.length,pos + text.length + 1), insert: ""}
					]
				}]),
			definition: definition.name ? definition : undefined
		};
	}

	// ------------------------------------------------------------------------
	// Code blocks
	// ------------------------------------------------------------------------

	/*
	``` that doesn't start a code block, because it isn't at the start of a block
	*/
	findFenceProblem(structure) {
		const source = structure.source;
		let problem = null;
		walkFrames(structure.root,(frame) => {
			if(problem || frame.rule !== "codeinline" || !source.startsWith("```",frame.start)) {
				return;
			}
			const start = lineStart(source,frame.start),
				atLineStart = /^\s*$/.test(source.substring(start,frame.start)),
				header = matchAt(/```([\w.\/+-]*)[^\S\n]*(?:\n|$)/y,source,frame.start);
			if(!atLineStart || !header) {
				return;
			}
			for(let parent = frame.parent; parent; parent = parent.parent) {
				const isTag = parent.rule === "html",
					hasCloser = isTag && source.indexOf("</" + this.tagName(parent) + ">",frame.start) !== -1;
				if(structure.unclosed.indexOf(parent) !== -1 && !hasCloser) {
					// This is only a consequence of something that isn't closed
					return;
				}
			}
			const end = matchAt(/\n[^\S\n]*```[^\S\n]*(?=\n|$)/g,source,frame.start + 3),
				to = end ? end.index + end[0].length : lineEnd(source,frame.start),
				previousIsBlank = start === 0 || /\n[^\S\n]*\n$/.test(source.substring(0,start)),
				container = frame.parent.rule === "html" ? "<" + this.tagName(frame.parent) + ">" : null,
				fixes = [];
			let message = "This ``` doesn't start a code block: ";
			if(!previousIsBlank) {
				message += "it needs a blank line before it";
				fixes.push({name: "Add a blank line before the code block", changes: [{from: start, to: start, insert: "\n"}]});
			} else if(container) {
				message += container + " needs a blank line after it for block content";
				fixes.push({name: "Add a blank line after " + container, changes: [{from: frame.parent.openEnd, to: frame.parent.openEnd, insert: source.charAt(frame.parent.openEnd) === "\n" ? "\n" : "\n\n"}]});
			} else {
				message += "it isn't at the start of a block";
			}
			problem = {
				from: frame.start, to: to,
				issue: this.makeIssue(structure,"unclosedCodeBlocks","warning",frame.start,frame.start + 3 + header[1].length,message,
					fixes.filter((fix) => this.verifyFix(structure,fix,frame.start,"unclosedCodeBlocks")))
			};
		});
		return problem;
	}

	// ------------------------------------------------------------------------
	// Tags and other constructs that need to be closed
	// ------------------------------------------------------------------------

	/*
	The parser takes almost anything as the name of an attribute. So a tag without its closing > may take in the next tag, like in <div <b>, and
	a value that isn't closed ends up as an attribute, like in <$text text={{a}/>
	*/
	findAttributeProblem(structure) {
		const source = structure.source;
		let problem = null;
		walkFrames(structure.root,(frame) => {
			if(problem || frame.rule !== "html" || source.charAt(frame.start - 1) === "<") {
				return;
			}
			const node = frame.nodes[0],
				name = this.tagName(frame),
				kind = name.charAt(0) === "$" ? "widget" : "HTML tag";
			let previousTo = frame.start + 1 + name.length,
				previous = null;
			for(const attribute of node.orderedAttributes || Object.values(node.attributes)) {
				const from = attribute.start + /^\s*/.exec(source.substring(attribute.start,attribute.end))[0].length;
				if(attribute.name.startsWith("<<") && previous && /=\s*$/.test(source.substring(previous.start,attribute.start) + source.substring(attribute.start,from))) {
					// In a=<<b c="d"> the macro call isn't valid, so that everything in it is taken as attributes
					const line = source.substring(from,Math.min(lineEnd(source,from),frame.openEnd)),
						ends = [/\s+[^\s=<>"']+=/.exec(line), /\s*\/?>/.exec(line)].filter((match) => match).map((match) => from + match.index).concat(from + line.trimEnd().length);
					let at = Math.min(...ends);
					const insert = /^<<[^<>]*>(?!>)/.test(source.substring(from,at + 1)) && source.charAt(at + 1) !== ">" && /[\s\/]/.test(source.charAt(at + 1)) ? ">" : ">>";
					at = insert === ">" ? at + 1 : at;
					const to = Math.max(at,attribute.end);
					problem = {
						// An empty value in its place
						from: from, to: to, replacement: "\"\"" + " ".repeat(to - from - 2),
						issue: this.makeIssue(structure,"incompleteTags","error",from,at,"The value of '" + previous.name + "' is not closed: >> is missing",
							[{name: "Add " + insert, changes: [{from: at, to: at, insert: insert}]}])
					};
					return;
				}
				if(attribute.name.charAt(0) === "<") {
					const space = source.charAt(previousTo);
					problem = {
						from: previousTo, to: previousTo + 1, replacement: /\s/.test(space) ? ">" : "\u0000",
						issue: this.makeIssue(structure,"incompleteTags","error",frame.start,previousTo,"Incomplete " + kind + ": <" + name + " is missing a closing > before " + shorten(attribute.name,40),
							[{name: "Add >", changes: [{from: previousTo, to: previousTo, insert: ">"}]}])
					};
					if(problem.replacement === "\u0000") {
						Object.assign(problem,{from: from, to: attribute.end, replacement: undefined});
					}
					return;
				}
				// A value like {{a} is taken as it is
				const value = attribute.type === "string" && attributeValue(source,attribute),
					open = value && source.charAt(value.from - 1) !== "[" && /^(?:\{\{\{?|\[\[|\(\()/.exec(value.text);
				if(open && !/["'`]/.test(source.charAt(value.from - 1))) {
					const close = {"{{{": "}}}", "{{": "}}", "[[": "]]", "((": "))"}[open[0]],
						text = /^[^\n>]*?(?=\s*\/?>|\n|$)/.exec(source.substring(value.from,frame.openEnd))[0],
						at = value.from + text.length,
						insert = close.substring(Math.min(/[}\])]*$/.exec(text)[0].length,close.length - 1));
					problem = {
						from: value.from, to: at,
						issue: this.makeIssue(structure,"incompleteTags","error",value.from,at,"The value of '" + attribute.name + "' is not closed: " + close + " is missing",
							[{name: "Add " + insert, changes: [{from: at, to: at, insert: insert}]}])
					};
					return;
				}
				previous = attribute;
				previousTo = attribute.end;
			}
		});
		return problem;
	}

	tagName(frame) {
		return matchAt(/<([a-zA-Z0-9\-\$\.]+)/y,this.sourceOf(frame),frame.start)[1];
	}

	sourceOf(frame) {
		let root = frame;
		while(root.parent) {
			root = root.parent;
		}
		return root.parser ? root.parser.source : "";
	}

	/*
	Find opening tags without a closing tag and vice versa, and the same for conditionals and formatting.

	Something that isn't closed runs to the end of the text, so the unclosed frames are nested in each other. The closing tags that didn't close anything
	are in the text that was displayed as it is
	*/
	findTagProblems(structure,context) {
		const source = structure.source,
			issue = (...args) => structure.issues.push(this.makeIssue(structure,...args)),
			texts = collectTexts(structure.root).sort((a,b) => a.from - b.from),
			unclosed = structure.unclosed.map((frame) => ({frame: frame, name: frame.rule === "html" ? this.tagName(frame) : frame.rule, closer: null})),
			failed = [],
			root = structure.root;
		structure.closers = [];
		// Look for syntax that was displayed as text
		const reSyntax = /<\/([a-zA-Z0-9\-$.]+)[^\S\n]*>|<\$\/([a-zA-Z0-9\-$.]+)[^\S\n]*>|<%\s*(if|elseif|else|endif)(?![\w-])|<!--|<(\$[a-zA-Z0-9\-$.]*|[a-zA-Z][a-zA-Z0-9\-$.]*)|<<(?=[^\s<>"'=])|\{\{\{(?=\s*[^\s{}])|\{\{(?=[^\s{])|\[\[(?=[^\s\[\]])|\[(?:img|ext)(?=[\s\[])|(?<![\w[\])$])\[(?=[^\s[\]][^[\]\n]*\]\])/g;
		for(const text of texts) {
			reSyntax.lastIndex = text.from;
			let match;
			while((match = reSyntax.exec(source)) && match.index < text.to) {
				if(match[1] || match[2]) {
					// <$/name> is a common slip for </$name>
					const name = match[1] || ("$" + match[2]);
					if(this.isTagActive(root,name)) {
						structure.closers.push({kind: "tag", name: name, from: match.index, to: reSyntax.lastIndex, frame: text.frame});
					}
				} else if(match[3]) {
					if(!this.isRuleActive(root,"inline","conditional")) {
						continue;
					}
					const conditional = matchAt(/<%\s*\w+(?:[^%]|%(?!>))*?%>/y,source,match.index),
						to = conditional ? match.index + conditional[0].length : reSyntax.lastIndex;
					structure.closers.push({kind: "conditional", name: match[3], from: match.index, to: to, frame: text.frame, isComplete: !!conditional});
					reSyntax.lastIndex = to;
				} else if(match[4]) {
					const tag = this.isTagActive(root,match[4]) && this.examineTag(source,match.index,match[4]);
					if(tag) {
						tag.frame = text.frame;
						failed.push(tag);
						reSyntax.lastIndex = Math.max(reSyntax.lastIndex,Math.min(tag.to,text.to));
					}
				} else {
					this.examineIncomplete(structure,match[0],match.index,issue);
				}
			}
		}
		this.pairClosers(structure,unclosed,failed);
		// Report the opening tags that couldn't be parsed
		for(const tag of failed) {
			issue("incompleteTags","error",tag.from,tag.to,tag.message,tag.fixes.filter((fix) => fix.needsCloser === undefined || fix.needsCloser === !!tag.closer));
		}
		for(const item of unclosed) {
			this.reportUnclosed(structure,item,context,issue);
		}
		for(const closer of structure.closers) {
			if(!closer.opener) {
				this.reportStrayCloser(structure,closer,issue);
			}
		}
	}

	/*
	Assign the closing tags that were displayed as text to the opening tags that they are probably meant for
	*/
	pairClosers(structure,unclosed,failed) {
		const openers = unclosed.map((item) => ({from: item.frame.start, name: item.name, isConditional: item.frame.rule === "conditional", item: item}))
			.concat(failed.map((tag) => ({from: tag.from, name: tag.name, isConditional: false, item: tag})))
			.concat(structure.closers.filter((closer) => closer.kind === "conditional" && closer.name === "if").map((closer) => ({from: closer.from, name: "if", isConditional: true, item: closer})))
			.sort((a,b) => a.from - b.from);
		// Exact matches first, then those that differ in case
		for(const isExact of [true,false]) {
			for(const closer of structure.closers) {
				if(closer.opener || (closer.kind === "conditional" && closer.name === "if")) {
					continue;
				}
				for(let i = openers.length - 1; i >= 0; i--) {
					const opener = openers[i];
					if(opener.from >= closer.from || opener.item.closer) {
						continue;
					}
					const isMatch = closer.kind === "conditional" ? opener.isConditional : (!opener.isConditional &&
						(isExact ? opener.name === closer.name : opener.name.toLowerCase() === closer.name.toLowerCase()));
					if(isMatch) {
						closer.opener = opener.item;
						// <%else%> doesn't close the conditional
						if(closer.kind === "tag" || closer.name === "endif") {
							opener.item.closer = closer;
						}
						break;
					}
				}
			}
		}
	}

	reportUnclosed(structure,item,context,issue) {
		const frame = item.frame,
			source = structure.source,
			closer = item.closer,
			label = {html: "<" + item.name + ">", conditional: "<%if%>"}[frame.rule];
		// Of what is open where the closing tag was found, is something else not closed?
		const isInside = (inner,outer) => {
			for(let f = inner; f; f = f.parent) {
				if(f === outer) {
					return true;
				}
			}
			return false;
		};
		if(closer) {
			const culprit = structure.unclosed.find((other) => other !== frame && isInside(other,frame) && isInside(closer.frame,other) && !(this.closerOf(structure,other)));
			if(culprit) {
				return;
			}
		}
		if(frame.rule === "html" && source.charAt(frame.start - 1) === "<") {
			// Part of a macro call that isn't valid
			return;
		}
		if(frame.rule === "html" || frame.rule === "conditional") {
			const rule = frame.rule === "html" ? "unclosedWidgets" : "unclosedConditionals",
				severity = frame.rule === "html" ? "warning" : "error",
				openTo = frame.rule === "html" ? frame.openEnd : (source.indexOf("%>",frame.start) + 2),
				kind = frame.rule === "conditional" ? "<%if%>" : (item.name.charAt(0) === "$" ? "widget: <" + item.name + ">" : "HTML tag: <" + item.name + ">");
			if(closer) {
				const text = source.substring(closer.from,closer.to);
				let reason = null;
				if(closer.kind === "tag" && text !== "</" + item.name + ">") {
					reason = closer.name === item.name ? "it must be written as </" + item.name + ">" : "upper and lower case differ";
					issue(rule,"error",closer.from,closer.to,"This " + text + " doesn't close <" + item.name + "> on line " + this.lineOf(structure.base + frame.start) + ": " + reason,
						[{name: "Change to </" + item.name + ">", changes: [{from: closer.from, to: closer.to, insert: "</" + item.name + ">"}]}]);
					return;
				}
				let hider = closer.frame;
				while(hider && hider.parent && hider.parent !== frame && !(CONTAINER_LABELS[hider.rule] || hider.rule === "html" || hider.rule === "conditional")) {
					hider = hider.parent;
				}
				if(hider && hider !== frame && hider.parent) {
					const where = hider.rule === "html" ? "<" + this.tagName(hider) + ">" : (hider.rule === "conditional" ? "<%if%>" : CONTAINER_LABELS[hider.rule] || "another construct"),
						indent = /^[^\S\n]*/.exec(source.substring(lineStart(source,frame.start)))[0],
						fixes = [];
					if(["heading","list"].indexOf(hider.rule) !== -1) {
						const fix = {name: "Move " + text + " to the next line", changes: [
							{from: closer.from - /[^\S\n]*$/.exec(source.substring(0,closer.from))[0].length, to: closer.to, insert: "\n" + indent + text}
						]};
						if(this.verifyFix(structure,fix,frame.start,rule)) {
							fixes.push(fix);
						}
					}
					issue(rule,"error",closer.from,closer.to,"This " + text + " is inside " + where + ", so it doesn't close " + label + " on line " + this.lineOf(structure.base + frame.start),fixes);
					return;
				}
			}
			issue(rule,severity,frame.start,openTo,"Unclosed " + kind,this.closingFixes(structure,item,context,rule));
			return;
		}
		if(frame.rule === "codeblock" || frame.rule === "typedblock") {
			const marker = frame.rule === "codeblock" ? "```" : "$$$",
				near = matchAt(new RegExp("^([^\\S\\n]*)" + escapeRegExp(marker) + "([^\\S\\n]*)$","mg"),source,frame.matchEnd),
				fixes = [];
			let message = "Unclosed code block: a line with only " + marker + " is missing";
			if(near) {
				message = "Unclosed code block: the " + marker + " on line " + this.lineOf(structure.base + near.index + near[1].length) + " doesn't close it, because there " +
					(near[1] ? "is a space before it" : (near[2] ? "is a space after it" : "is no line between the markers"));
				fixes.push(near[1] || near[2] ? {name: "Remove the space around the closing " + marker, changes: [{from: near.index, to: near.index + near[0].length, insert: marker}]} :
					{name: "Add an empty line", changes: [{from: near.index, to: near.index, insert: "\n"}]});
			} else {
				const at = source.trimEnd().length;
				fixes.push({name: "Add closing " + marker, changes: [{from: Math.max(at,frame.start + 3), to: Math.max(at,frame.start + 3), insert: "\n" + marker}]});
			}
			issue("unclosedCodeBlocks","error",frame.start,Math.max(frame.start + 3,lineEnd(source,frame.start)),message,fixes);
			return;
		}
		const formatting = FORMATTING[frame.rule];
		if(formatting) {
			const marker = frame.rule === "codeinline" || frame.rule === "quoteblock" ? frame.match[1] : formatting.marker,
				end = lineEnd(source,frame.start),
				content = source.substring(0,end).trimEnd().length,
				fixes = [];
			if(!formatting.block) {
				const outer = structure.closers.filter((other) => other.opener && other.from > frame.start + marker.length && other.from < content).map((other) => other.from);
				for(const at of outer.concat(content)) {
					const fix = {name: "Add closing " + marker, changes: [{from: at, to: at, insert: marker}]};
					if(at > frame.start + marker.length && this.verifyFix(structure,fix,frame.start,"unclosedFormatting")) {
						fixes.push(fix);
						break;
					}
				}
			} else {
				const at = Math.max(source.trimEnd().length,end);
				fixes.push({name: "Add closing " + marker, changes: [{from: at, to: at, insert: "\n" + marker}]});
			}
			issue("unclosedFormatting","warning",frame.start,frame.start + marker.length,
				"Unclosed " + marker + " (" + formatting.label + "): it continues to the end of the " + (context.kind === "text" ? "text" : "definition"),fixes);
		}
	}

	closerOf(structure,frame) {
		return structure.closers.some((closer) => closer.opener && closer.opener.frame === frame && closer.opener.closer === closer);
	}

	reportStrayCloser(structure,closer,issue) {
		const source = structure.source,
			text = source.substring(closer.from,closer.to),
			line = lineStart(source,closer.from),
			isAlone = source.substring(line,lineEnd(source,closer.from)).trim() === text,
			remove = {name: "Remove " + shorten(text,30), changes: [
				isAlone ? {from: line, to: Math.min(source.length,lineEnd(source,closer.from) + 1), insert: ""} : {from: closer.from, to: closer.to, insert: ""}
			]};
		if(closer.kind === "conditional") {
			if(closer.name === "if") {
				const message = !closer.isComplete ? "Incomplete <%if: %> is missing" : "<%if needs a space and a filter, like <%if [tag[done]]%>";
				issue("unclosedConditionals","error",closer.from,closer.to,message);
				return;
			}
			if(!closer.isComplete) {
				issue("unclosedConditionals","error",closer.from,closer.to,"Incomplete <%" + closer.name + ": %> is missing");
				return;
			}
			issue("unclosedConditionals","error",closer.from,closer.to,"Unexpected " + shorten(text,40) + ": there is no open <%if%> for it",[remove]);
			return;
		}
		if(this.voidElements.indexOf(closer.name) !== -1) {
			issue("unclosedWidgets","error",closer.from,closer.to,"<" + closer.name + "> has no closing tag, so this " + text + " is displayed as text",[remove]);
			return;
		}
		issue("unclosedWidgets","error",closer.from,closer.to,"Unexpected closing tag: " + text + " has no matching opening tag",[remove]);
	}

	/*
	Find out why an opening tag wasn't recognised. Returns null if it probably isn't meant to be a tag
	*/
	examineTag(source,pos,name) {
		const utils = this.tw.utils,
			isWidget = name.charAt(0) === "$",
			nameTo = pos + 1 + name.length,
			next = source.charAt(nameTo),
			label = isWidget ? "widget" : "HTML tag";
		if(!isWidget && !HTML_ELEMENTS.has(name.toLowerCase())) {
			return null;
		}
		if(next && !/[\s\/>]/.test(next)) {
			if(!isWidget || name === "$" || next === "<") {
				// <$ followed by something else, or text like <b,c>
				return isWidget && next === "<" ? this.incompleteTag(source,pos,name,nameTo,label,[]) : null;
			}
			return {from: pos, to: nameTo + 1, name: name, closer: null, fixes: [], message: "Invalid " + label + ": '" + next + "' can't follow the name <" + name};
		}
		// Parse the attributes up to the point where it fails
		let p = nameTo,
			attribute,
			last = null,
			attributes = [];
		while((attribute = utils.parseAttribute(source,p))) {
			last = attribute;
			attributes.push(attribute);
			p = attribute.end;
		}
		const stop = utils.skipWhiteSpace(source,p),
			hasValue = attributes.some((a) => /=/.test(source.substring(a.start,a.end)));
		// Something like "a <b and c" in ordinary text
		if(!isWidget && !hasValue && !(stop >= source.length ? attributes.length === 0 : /[<\/]/.test(source.charAt(stop)) && attributes.length === 0)) {
			return null;
		}
		return this.incompleteTag(source,pos,name,stop,label,attributes,last,p);
	}

	incompleteTag(source,pos,name,stop,label,attributes,last,lastEnd) {
		const c = source.charAt(stop),
			lineTo = lineEnd(source,pos),
			fixes = [],
			tag = {from: pos, to: Math.max(pos + 1 + name.length,Math.min(lineTo,lastEnd === undefined ? stop : lastEnd)), name: name, closer: null, fixes: fixes},
			isParsed = (text) => {
				const frame = parseWikitext(this.tw,this.wiki,text,true).children[0];
				return !!frame && frame.rule === "html" && frame.start === 0 && frame.openEnd;
			},
			// Offer a change if it makes a tag that ends on the same line or where the attributes end
			offer = (title,at,insert) => {
				const limit = Math.max(at,lineTo),
					openEnd = isParsed(source.substring(pos,at) + insert + source.substring(at,limit));
				if(openEnd) {
					fixes.push({name: title, changes: [{from: at, to: at, insert: insert}]});
				}
				return !!openEnd;
			},
			text = last && source.substring(last.start,last.end),
			unclosedValue = last && /=\s*$/.test(text) && /^(?:"""|["'`]|\{\{\{?|<<|\[\[|\(\()/.exec(source.substring(stop));
		if(unclosedValue) {
			const open = unclosedValue[0],
				close = {"{{{": "}}}", "{{": "}}", "<<": ">>", "[[": "]]", "((": "))"}[open] || open,
				line = source.substring(stop,lineEnd(source,stop)),
				ends = Array.from(line.matchAll(/\/?>(?!>)/g)).map((match) => match.index).filter((index) => index >= open.length && !/[=>-]/.test(line.charAt(index - 1)));
			tag.to = Math.max(tag.to,stop + open.length);
			tag.message = "Incomplete " + label + " <" + name + ">: the value of '" + last.name + "' is not closed, " + close + " is missing";
			ends.concat(line.trimEnd().length).some((end) => offer("Add " + close,stop + end,close));
			return tag;
		}
		if(c && /["'`]/.test(c)) {
			tag.message = "Incomplete " + label + " <" + name + ">: unexpected " + c + ", a quote is probably missing before it";
			return tag;
		}
		if(c === "/" || c === "=") {
			tag.message = "Incomplete " + label + " <" + name + ">: unexpected " + c + ", values that contain it need quotes";
			tag.to = Math.max(tag.to,Math.min(lineTo,stop + 1));
			return tag;
		}
		if(c === "<" && source.charAt(stop + 1) === "<" && last && /=\s*$/.test(text)) {
			tag.message = "Incomplete " + label + " <" + name + ">: the macro call in '" + last.name + "' is not valid";
			return tag;
		}
		tag.message = "Incomplete " + label + ": <" + name + " is missing a closing >";
		const at = lastEnd === undefined ? pos + 1 + name.length : lastEnd,
			isVoid = this.voidElements.indexOf(name) !== -1;
		if(!isVoid && !(EMPTY_WIDGETS.test(name))) {
			// Which one is suitable depends on whether there is a closing tag
			offer("Add >",at,">") && (fixes[fixes.length - 1].needsCloser = true);
			offer("Add ></" + name + ">",at,"></" + name + ">") && (fixes[fixes.length - 1].needsCloser = false);
		}
		offer(isVoid ? "Add >" : "Add />",at,isVoid ? ">" : "/>");
		return tag;
	}

	/*
	Openers of links, transclusions, calls and comments that were displayed as text
	*/
	examineIncomplete(structure,opener,pos,issue) {
		const rule = {"<!--": "commentinline", "<<": "macrocallinline", "{{": "transcludeinline", "{{{": "filteredtranscludeinline", "[[": "prettylink", "[img": "image", "[ext": "prettyextlink", "[": "prettylink"}[opener];
		if(!this.isRuleActive(structure.root,"inline",rule)) {
			return;
		}
		const source = structure.source,
			to = lineEnd(source,pos),
			line = source.substring(pos,to),
			report = (message,length) => issue("incompleteTags","warning",pos,pos + (length || opener.length),message);
		if(opener === "<!--") {
			issue("incompleteTags","error",pos,pos + 4,"Unclosed comment: --> is missing");
		} else if(opener === "<<") {
			const call = parseCall(this.tw,source,pos);
			const single = /^<<[\w$.:\/-]+>(?![>=])/.exec(line);
			if(single) {
				issue("incompleteTags","warning",pos,pos + single[0].length,"Incomplete macro call: >> is missing",[{name: "Add >", changes: [{from: pos + single[0].length, to: pos + single[0].length, insert: ">"}]}]);
			} else if(call && !call.closed && /^<<(?:[\w$.:\/-]+(?:\s|$)|[a-zA-Z$._])/.test(line)) {
				if(line.indexOf(">>") === -1) {
					report("Incomplete macro call: >> is missing",call.nameTo - pos);
				} else {
					const c = source.charAt(call.end);
					report("Invalid macro call: " + (/["']/.test(c) ? "a " + c + " is missing" : "unexpected '" + c + "'"),line.indexOf(">>") + 2);
				}
			}
		} else if(opener === "{{" || opener === "{{{") {
			const close = opener === "{{" ? "}}" : "}}}";
			// Such as {{title at the end of a line, {{title} or {{title {{other}}
			if(opener === "{{" ? /^\{\{(?!\s)[^{}\n]+(?:$|\}(?!\})|\{)/.test(line) && !/[;:,]\s*$/.test(line) : line.indexOf("}}}") === -1 && /^\{\{\{\s*[^\s{}]/.test(line) && source.indexOf(close,pos) === -1) {
				report("Incomplete transclusion: " + close + " is missing");
			}
		} else if(opener === "[[") {
			if(line.indexOf("]]") === -1 && /^\[\[[^\s\[\]]/.test(line) && !/[\w)\]]/.test(source.charAt(pos - 1))) {
				report("Incomplete link: ]] is missing");
			}
		} else if(opener === "[") {
			issue("incompleteTags","warning",pos,line.indexOf("]]") + pos + 2,"Incomplete link: it starts with [ instead of [[",[{name: "Add [", changes: [{from: pos, to: pos, insert: "["}]}]);
		} else if(/^\[(?:img|ext)/.test(opener) && source.indexOf("]]",pos) === -1) {
			report("Incomplete " + (opener.startsWith("[img") ? "image" : "link") + ": ]] is missing");
		}
	}

	/*
	The changes that can close a tag or conditional
	*/
	closingFixes(structure,item,context,rule) {
		const source = structure.source,
			frame = item.frame,
			fixes = [],
			isWidget = item.name.charAt(0) === "$",
			closingTag = frame.rule === "conditional" ? "<%endif%>" : "</" + item.name + ">";
		if(frame.rule === "html" && isWidget) {
			fixes.push({name: "Make self-closing", changes: [{from: frame.openEnd - 1, to: frame.openEnd - 1, insert: "/"}]});
		}
		const start = lineStart(source,frame.start),
			indent = /^[^\S\n]*/.exec(source.substring(start))[0],
			openTo = frame.rule === "html" ? frame.openEnd : source.indexOf("%>",frame.start) + 2,
			endOfLine = lineEnd(source,openTo),
			startsLine = start + indent.length === frame.start,
			endsLine = source.substring(openTo,endOfLine).trim() === "",
			candidates = [];
		// The end of what the tag is in
		const outer = structure.unclosed.map((other) => other === frame ? null : structure.closers.find((closer) => closer.opener && closer.opener.frame === other))
			.filter((closer) => closer && closer.from > openTo).map((closer) => closer.from);
		const limit = Math.min(source.trimEnd().length,...outer);
		if(startsLine && endsLine) {
			// The tag is on a line of its own: close it before the next line that isn't indented further
			const reLine = /^([^\S\n]*)(\S)/mg;
			let match = null;
			reLine.lastIndex = Math.min(source.length,endOfLine + 1);
			while((match = reLine.exec(source)) && match.index < limit) {
				if(match[1].length < indent.length || (match[1].length === indent.length && source.startsWith("</",match.index + match[1].length))) {
					candidates.push({at: match.index, insert: indent + closingTag + "\n"});
					break;
				}
			}
			const atLineStart = lineStart(source,limit);
			if(limit < source.trimEnd().length && source.substring(atLineStart,limit).trim() === "") {
				candidates.push({at: atLineStart, insert: indent + closingTag + "\n"});
			} else if(limit >= openTo) {
				candidates.push({at: limit, insert: "\n" + indent + closingTag});
			}
		} else {
			candidates.push({at: Math.max(openTo,Math.min(limit,source.substring(0,endOfLine).trimEnd().length)), insert: closingTag});
		}
		candidates.push({at: Math.max(openTo,limit), insert: closingTag});
		for(const candidate of candidates) {
			const fix = {name: "Add " + closingTag + " on line " + this.lineOf(structure.base + candidate.at + (candidate.insert.charAt(0) === "\n" ? 1 : 0)),
				changes: [{from: candidate.at, to: candidate.at, insert: candidate.insert}]};
			if(this.verifyFix(structure,fix,frame.start,rule)) {
				if(EMPTY_WIDGETS.test(item.name)) {
					fixes.push(fix);
				} else {
					fixes.unshift(fix);
				}
				break;
			}
		}
		return fixes;
	}

	/*
	Check that a change resolves the issue at a position without causing others, by parsing the changed text
	*/
	verifyFix(structure,fix,pos,rule) {
		if(this.isVerifying) {
			return false;
		}
		if(this.verifiedFixes++ > MAX_VERIFIED_FIXES) {
			return true;
		}
		let source = structure.source;
		fix.changes.slice().sort((a,b) => b.from - a.from).forEach((change) => {
			source = source.substring(0,change.from) + change.insert + source.substring(change.to);
		});
		this.isVerifying = true;
		try {
			const count = (s) => {
				const root = parseWikitext(this.tw,this.wiki,s,false),
					unclosed = [];
				walkFrames(root,(frame) => isUnclosed(frame,s) && unclosed.push(frame));
				let closers = 0;
				collectTexts(root).forEach((text) => {
					closers += (s.substring(text.from,text.to).match(/<\/[a-zA-Z0-9\-$.]+>|<%\s*(?:else|elseif|endif)/g) || []).length;
				});
				return {unclosed: unclosed, closers: closers};
			};
			const before = count(structure.source),
				after = count(source);
			if(rule === "unclosedCodeBlocks") {
				return after.unclosed.length <= before.unclosed.length && after.closers <= before.closers;
			}
			return after.unclosed.length < before.unclosed.length && after.closers <= before.closers;
		} finally {
			this.isVerifying = false;
		}
	}

	// ------------------------------------------------------------------------
	// References: links, transclusions, calls, filters
	// ------------------------------------------------------------------------

	/*
	Names that are used as a filter somewhere in the text
	*/
	findFilterUses() {
		const names = new Set();
		for(const match of this.text.matchAll(/\$?\$?(?:filter|subfilter|names|values|fields|indexes|tags)\s*=\s*(?:"""|["'])?\s*<<([^\s>"'=]+)/gi)) {
			names.add(match[1]);
		}
		for(const match of this.text.matchAll(/(?:subfilter|filter|sortsub(?::[\w,]*)?(?::[\w,]*)?|reduce)<([^\s>]+)/g)) {
			names.add(match[1]);
		}
		return names;
	}

	/*
	Visit everything that the parser found, with the variables that are available there
	*/
	walkStructure(structure,scope,context) {
		const pragmaScope = new Scope(scope,[]),
			root = structure.root;
		this.checkDuplicates(structure);
		for(const definition of structure.definitions) {
			pragmaScope.add(definition.name,definition);
			definition.parent = context.definition;
			definition.scope = pragmaScope;
			this.definitions.push(definition);
		}
		const walk = {structure: structure, context: context};
		// \parameters and \import make variables available to everything after them
		for(const frame of root.children) {
			if(frame.kind !== "pragma") {
				continue;
			}
			if(frame.rule === "parameters" && frame.nodes[0]) {
				Object.keys(frame.nodes[0].attributes || {}).forEach((name) => pragmaScope.add(name.replace(/^\$\$/,"$")));
				const open = structure.source.indexOf("(",frame.start),
					close = structure.source.indexOf(")",open);
				if(open !== -1 && close !== -1 && close < frame.end) {
					this.checkParameters(structure.base + open + 1,structure.base + close);
				}
			} else if(frame.rule === "import") {
				const from = frame.matchEnd,
					to = from + structure.source.substring(from,lineEnd(structure.source,from)).trimEnd().length;
				this.checkFilter(walk,from,to,pragmaScope);
				this.importVariables(pragmaScope,structure.source.substring(from,to));
			}
		}
		for(const definition of structure.definitions) {
			this.analyseDefinition(definition,pragmaScope,context);
		}
		this.checkSubstitutions(structure,context);
		this.walkChildren(walk,root,pragmaScope);
	}

	importVariables(scope,filter) {
		const parsed = parseFilter(filter),
			titles = !parsed.error && safeFilter(this.wiki,filter);
		if(!titles) {
			scope.open = true;
			return;
		}
		if(parsed.runs.some((run) => run.operators.some((operator) => operator.operands.some((operand) => operand.type === "variable" || operand.type === "multivalue")))) {
			scope.open = true;
		}
		getDefinitionsFrom(this.wiki,titles).forEach((definition,name) => scope.add(name,definition));
	}

	checkDuplicates(structure) {
		const seen = new Map();
		for(const definition of structure.definitions) {
			const first = seen.get(definition.name);
			if(first) {
				this.report("duplicateDefinitions","warning",structure.base + definition.nameFrom,structure.base + definition.nameTo,
					"Duplicate definition: this replaces \\" + first.type + " " + first.name + " on line " + this.lineOf(structure.base + first.from));
			}
			seen.set(definition.name,definition);
		}
	}

	/*
	Check the name and the body of a definition
	*/
	/*
	Check a list of parameters, such as (a, b:"default"). Almost anything is accepted, so that missing quotes and colons lead to other parameters
	*/
	checkParameters(from,to) {
		const text = this.text.substring(from,to),
			reParam = /\s*([^:),\s]+)(?:\s*:\s*("""[\s\S]*?"""|"[^"]*"|'[^']*'|[^,"'\s]+))?/g;
		for(const match of text.matchAll(reParam)) {
			const at = from + match.index + match[0].length - match[0].trimStart().length;
			if(/["']/.test(match[1]) || (match[2] && !/^["']/.test(match[2]) && /["']/.test(text.charAt(match.index + match[0].length)))) {
				const quote = /["']/.test(match[1]) ? /["']/.exec(match[1])[0] : text.charAt(match.index + match[0].length);
				this.report("unclosedPragmas","error",at,from + match.index + match[0].length + (/["']/.test(match[1]) ? 0 : 1),"Invalid parameters: a " + quote + " is missing");
				return;
			}
		}
	}

	analyseDefinition(definition,scope,context) {
		if(definition.paramsFrom !== undefined) {
			this.checkParameters(definition.base + definition.paramsFrom,definition.base + definition.paramsTo);
		}
		const from = definition.base + definition.bodyFrom,
			to = definition.base + definition.bodyTo,
			placeholders = definition.type === "define" || context.placeholders ? new Set(context.placeholders || []) : null,
			bodyScope = new Scope(scope,definition.params);
		if(definition.type === "define") {
			definition.params.forEach((name) => {
				placeholders.add(name);
				bodyScope.add("__" + name + "__");
			});
		}
		definition.nameAt = {from: definition.base + definition.nameFrom, to: definition.base + definition.nameTo};
		if(definition.type === "widget") {
			this.checkWidgetName(definition);
			bodyScope.add("$*");
		}
		const bodyContext = {
			kind: definition.type, definition: definition, depth: context.depth + 1, inline: false, anyMode: true, placeholders: placeholders
		};
		if(definition.type === "function") {
			this.checkFilter({structure: {source: this.maskSubstitutions(from,to,bodyContext), base: from}, context: bodyContext},0,to - from,bodyScope);
			this.checkPlaceholders(from,to,bodyContext);
			return;
		}
		if(this.isFilterBody(definition,from,to,bodyContext)) {
			this.checkFilter({structure: {source: this.maskSubstitutions(from,to,bodyContext), base: from}, context: bodyContext},0,to - from,bodyScope);
			this.checkPlaceholders(from,to,bodyContext);
			return;
		}
		this.checkPlaceholders(from,to,bodyContext);
		this.analyse(from,to,bodyScope,bodyContext);
	}

	/*
	Macros and procedures often contain a filter instead of wikitext
	*/
	isFilterBody(definition,from,to,context) {
		if(definition.type === "widget") {
			return false;
		}
		const body = this.maskSubstitutions(from,to,context).trim();
		if(this.filterUses.has(definition.name)) {
			return true;
		}
		if(!/^(?:[+\-~=]|:\w+(?::[\w,: ]*)?)?\[(?!img[\s\[]|ext\[|\[)/.test(body)) {
			return /^\[\[[^\]|]*\]\]\s*(?:[+\-~=:]\S*)?\[(?!\[)/.test(body) && !parseFilter(body).error;
		}
		return !parseFilter(body).error;
	}

	checkWidgetName(definition) {
		const name = definition.name,
			from = definition.nameAt.from,
			to = definition.nameAt.to;
		if(name.charAt(0) !== "$") {
			this.report("unknownWidgets","warning",from,to,"The name of a custom widget must start with $, so <" + name + "> or <$" + name + "> won't use this definition",
				[{name: "Rename to $" + name, changes: [{from: from, to: from, insert: "$"}]}]);
		} else if(name.indexOf(".") === -1 && !this.getWidgetClasses()[name.substring(1)]) {
			this.report("unknownWidgets","warning",from,to,"The name of a custom widget must contain a period, so <" + name + "> won't use this definition");
		}
	}

	getWidgetClasses() {
		if(!this.widgetClasses) {
			const Widget = this.getWidgetConstructor();
			let classes = Widget && Widget.prototype.widgetClasses;
			if(!classes) {
				classes = this.tw.modules.applyMethods("widget");
			}
			this.widgetClasses = classes;
		}
		return this.widgetClasses;
	}

	getWidgetConstructor() {
		try {
			return this.tw.modules.execute("$:/core/modules/widgets/widget.js").widget;
		} catch(e) {
			return null;
		}
	}

	/*
	$param$ and $(variable)$ are only substituted in macros. Report them where they are clearly meant to be substituted, but aren't
	*/
	checkPlaceholders(from,to,context) {
		const definition = context.definition,
			source = this.text.substring(from,to),
			nested = new Set(context.placeholders || []);
		if(definition.type === "define") {
			// Definitions within the body may bring their own parameters
			for(const match of source.matchAll(/\\define\s+[^(\s]+\(([^)]*)\)/g)) {
				(match[1].match(/[\w-]+/g) || []).forEach((name) => nested.add(name));
			}
		}
		const known = nested.size ? Array.from(nested).join(", ") : "none";
		for(const match of source.matchAll(/\$([A-Za-z_][\w-]*)\$/g)) {
			const name = match[1],
				start = from + match.index,
				end = start + match[0].length;
			if(nested.has(name) || TEMPLATE_PLACEHOLDERS.has(name)) {
				continue;
			}
			if(definition.type === "define") {
				this.report("undefinedMacros","info",start,end,match[0] + " isn't a parameter of \\define " + definition.name + ", so it is left as it is. Parameters: " + known);
			} else if(definition.params.indexOf(name) !== -1) {
				this.report("undefinedMacros","warning",start,end,match[0] + " isn't replaced in \\" + definition.type + ", only in \\define. Use " +
					(definition.type === "function" ? "<" + name + ">" : "<<" + name + ">>") + " instead");
			}
		}
	}

	/*
	$(variable)$ in text that is displayed, where it isn't substituted
	*/
	checkSubstitutions(structure,context) {
		if(context.placeholders || !context.definition) {
			return;
		}
		for(const text of collectTexts(structure.root)) {
			for(const match of structure.source.substring(text.from,text.to).matchAll(/\$\(([^\)\$\s]+)\)\$/g)) {
				const from = structure.base + text.from + match.index;
				this.report("undefinedMacros","warning",from,from + match[0].length,
					match[0] + " isn't replaced in \\" + context.definition.type + ", only in \\define. Use <<" + match[1] + ">> instead");
			}
		}
	}

	walkChildren(walk,frame,scope) {
		for(const child of frame.children) {
			if(child.kind !== "pragma" || child.children.length) {
				this.walkFrame(walk,child,scope);
			}
		}
	}

	/*
	Whether a part of the source contains a placeholder of a macro, so that its text isn't known
	*/
	isMasked(walk,from,to) {
		const base = walk.structure.base;
		return walk.structure.source.substring(from,to) !== this.text.substring(base + from,base + to);
	}

	walkFrame(walk,frame,scope) {
		const source = walk.structure.source,
			start = frame.start;
		let childScope = scope;
		switch(frame.rule) {
			case "html":
				childScope = this.walkTag(walk,frame,scope);
				break;
			case "macrocallblock":
			case "macrocallinline":
				this.checkCall(walk,start,scope,"wikitext");
				break;
			case "conditional":
				childScope = this.walkConditional(walk,frame,scope);
				break;
			case "filteredtranscludeblock":
			case "filteredtranscludeinline":
				this.checkFilter(walk,start + 3,start + 3 + frame.match[1].length,scope);
				if(frame.match[3]) {
					const from = source.indexOf("||",start + 3 + frame.match[1].length) + 2;
					this.checkTitle(walk,from,from + frame.match[3].length,"Template");
				}
				break;
			case "transcludeblock":
			case "transcludeinline":
				this.checkTransclusion(walk,frame);
				break;
			case "prettylink":
				this.checkPrettyLink(walk,frame);
				break;
			case "prettyextlink":
				this.checkSwallowed(walk,frame,"link");
				break;
			case "wikilink":
				if(frame.nodes[0] && frame.nodes[0].type === "link") {
					this.checkTitle(walk,start,frame.end,"CamelCase link to");
				}
				break;
			case "image":
				if(!this.checkSwallowed(walk,frame,"image")) {
					this.walkImage(walk,frame,scope);
				}
				break;
			case "mvvdisplayinline":
				this.walkMultiValue(walk,frame,scope);
				break;
			case "typedblock":
				if(isWikitextType(frame.match[1]) && frame.match[1]) {
					const base = walk.structure.base;
					this.analyse(base + frame.contentStart,base + frame.contentEnd,scope,Object.assign({},walk.context,{depth: walk.context.depth + 1, inline: false, anyMode: false}));
				}
				break;
		}
		this.walkChildren(walk,frame,childScope);
	}

	walkConditional(walk,frame,scope) {
		const source = walk.structure.source,
			open = matchAt(/<%\s*if\s+/y,source,frame.start);
		if(open) {
			const from = frame.start + open[0].length;
			this.checkFilter(walk,from,source.indexOf("%>",from),scope);
		}
		for(const run of frame.runs) {
			if(run.match && run.match[3] === "elseif" && run.match[4] !== undefined) {
				const to = run.match.index + run.match[0].length - 2;
				this.checkFilter(walk,to - run.match[4].length,to,scope);
			}
		}
		return new Scope(scope,["condition"]);
	}

	walkMultiValue(walk,frame,scope) {
		const source = walk.structure.source,
			start = frame.start;
		if(source.startsWith("(((",start)) {
			const inner = source.substring(start + 3,frame.end - 3),
				separator = inner.lastIndexOf("||");
			this.checkFilter(walk,start + 3,start + 3 + (separator === -1 ? inner.length : separator),scope);
		} else {
			const name = /^[^|)]*/.exec(source.substring(start + 2,frame.end))[0],
				variable = filterVariableName(name.trim());
			this.addReference(walk,variable,start + 2 + name.indexOf(variable),scope,"text");
		}
	}

	walkImage(walk,frame,scope) {
		const source = walk.structure.source,
			node = frame.nodes[0],
			attributes = node ? Object.values(node.attributes) : [];
		// The image itself is after the last bracket, everything before it is parsed as attributes
		for(const attribute of attributes) {
			if(attribute.name && attribute.start !== undefined && attribute.end !== undefined) {
				this.checkAttribute(walk,"$image",attribute,scope);
			}
		}
		const target = /(?:^|\[|\|)([^|\[\]]*)\]\]$/.exec(source.substring(frame.start,frame.end));
		if(target) {
			const from = frame.end - 2 - target[1].length;
			this.checkImage(walk,from,frame.end - 2);
		}
	}

	checkImage(walk,from,to) {
		const source = walk.structure.source.substring(from,to),
			title = source.trim();
		// Anything else is taken as a path or URL
		if(title && !/[\/:]|\$\(.*\)\$/.test(title) && !this.isMasked(walk,from,to) && !this.tiddlerExists(title)) {
			const at = walk.structure.base + from + source.indexOf(title);
			this.report("missingLinks","info",at,at + title.length,"There is no tiddler for the image '" + title + "', so it is loaded as a file with that name");
		}
	}

	tiddlerExists(title) {
		return this.wiki.tiddlerExists(title) || this.wiki.isShadowTiddler(title) || title === this.title || title === this.getDraftTitle();
	}

	/*
	The title that a draft is going to be saved as
	*/
	getDraftTitle() {
		if(this.draftTitle === undefined) {
			const tiddler = this.title && this.wiki.getTiddler(this.title);
			this.draftTitle = tiddler && tiddler.fields["draft.title"] || "";
		}
		return this.draftTitle;
	}

	/*
	Check that a tiddler exists. The range is relative to the source of the structure
	*/
	checkTitle(walk,from,to,label) {
		const text = walk.structure.source.substring(from,to),
			title = text.trim();
		if(!title || this.isMasked(walk,from,to) || /\$\(.*\)\$/.test(title) || this.tiddlerExists(title)) {
			return;
		}
		const at = walk.structure.base + from + text.indexOf(title);
		this.report("missingLinks","warning",at,at + title.length,label + " missing tiddler: " + title);
	}

	/*
	External links and images end at the next ]], even if that belongs to something else
	*/
	checkSwallowed(walk,frame,label) {
		const text = walk.structure.source.substring(frame.start,frame.end),
			from = walk.structure.base + frame.start,
			inner = text.substring(text.indexOf("[",1) + 1);
		if(!/\[\[|\[(?:img|ext)|\n\s*\n/.test(inner)) {
			return false;
		}
		this.report("incompleteTags","warning",from,from + 5,"Incomplete " + label + ": ]] is missing, so it continues to the next ]]");
		return true;
	}

	checkPrettyLink(walk,frame) {
		const node = frame.nodes[0];
		if(!node || !frame.match) {
			return;
		}
		const swallowed = frame.match[0].lastIndexOf("[[");
		if(swallowed > 0 && !this.isMasked(walk,frame.start,frame.end)) {
			// The title is everything up to the next ]]
			const base = walk.structure.base + frame.start;
			this.report("incompleteTags","warning",base,base + 2,"Incomplete link: ]] is missing, so it continues to the end of the next link");
			return;
		}
		if(node.type !== "link") {
			const url = /^\s*https?:(?!\/\/)/i.exec(frame.match[2] || frame.match[1]);
			if(url) {
				const at = walk.structure.base + frame.end - 2 - (frame.match[2] || frame.match[1]).length + url[0].length;
				this.report("incompleteTags","warning",at - url[0].trim().length,at,"Incomplete URL: // is missing",[{name: "Add //", changes: [{from: at, to: at, insert: "//"}]}]);
			}
			return;
		}
		const link = frame.match[2] || frame.match[1],
			to = frame.end - 2,
			from = to - link.length;
		// The title is used as it is, including spaces
		if(!link || this.isMasked(walk,from,to) || /\$\(.*\)\$/.test(link) || this.tiddlerExists(link)) {
			return;
		}
		const trimmed = link.trim(),
			at = walk.structure.base + from;
		if(trimmed !== link && this.tiddlerExists(trimmed)) {
			this.report("missingLinks","warning",at,at + link.length,"Link to missing tiddler: the spaces around '" + trimmed + "' are part of the title",
				[{name: "Remove the spaces", changes: [{from: at, to: at + link.length, insert: trimmed}]}]);
			return;
		}
		this.report("missingLinks","warning",at,at + link.length,"Link to missing tiddler: " + link);
	}

	checkTransclusion(walk,frame) {
		const match = frame.match,
			from = frame.start + 2,
			reference = match[1] || "";
		if(match[2]) {
			// With a template the tiddler doesn't need to exist
			const template = from + reference.length + 2;
			this.checkTitle(walk,template,template + match[2].length,"Template is a");
		} else {
			this.checkTextReference(walk,from,from + reference.length,"Transclusion of");
		}
	}

	checkTextReference(walk,from,to,label) {
		const text = walk.structure.source.substring(from,to),
			title = parseTextReference(this.tw,text).title;
		if(title) {
			const at = from + text.indexOf(title);
			this.checkTitle(walk,at,at + title.length,label);
		}
	}

	/*
	Check a macro call. The parameters are visited as well
		use: "wikitext", "filter" or "text"
	*/
	checkCall(walk,pos,scope,use) {
		const call = parseCall(this.tw,walk.structure.source,pos);
		if(!call) {
			return;
		}
		this.addReference(walk,call.name,call.nameFrom,scope,use);
		for(const param of call.params) {
			const value = param.type === "string" && attributeValue(walk.structure.source,param);
			const isQuoted = value && /["'`\]]/.test(walk.structure.source.charAt(value.to)) && /["'`[]/.test(walk.structure.source.charAt(value.from - 1));
			if(value && !isQuoted && !/^`/.test(value.text) && /<<|<\//.test(value.text)) {
				const from = walk.structure.base + call.nameFrom - 2;
				this.report("incompleteTags","warning",from,walk.structure.base + call.nameTo,"Incomplete macro call: >> is missing before " + shorten(value.text.substring(value.text.indexOf("<")),40));
				return;
			}
			this.checkAttributeValue(walk,param,scope,{});
		}
	}

	addCall(walk,definition,scope) {
		if(definition && definition.calls) {
			definition.calls.push({scope: scope, definition: walk.context.definition});
		}
	}

	addReference(walk,name,pos,scope,use) {
		const definition = scope.find(name);
		this.addCall(walk,definition,scope);
		this.references.push({
			name: name, from: walk.structure.base + pos, to: walk.structure.base + pos + name.length, scope: scope, use: use,
			definition: walk.context.definition, isMasked: this.isMasked(walk,pos,pos + name.length), found: definition
		});
	}

	// ------------------------------------------------------------------------
	// Tags and their attributes
	// ------------------------------------------------------------------------

	/*
	Check a widget or an HTML element. Returns the scope for its content
	*/
	walkTag(walk,frame,scope) {
		const node = frame.nodes[0],
			source = walk.structure.source,
			name = this.tagName(frame),
			isWidget = name.charAt(0) === "$",
			attributes = node.orderedAttributes || Object.values(node.attributes),
			knowledge = WIDGETS[name] || {},
			values = Object.create(null);
		for(const attribute of attributes) {
			values[attribute.name] = attribute;
		}
		let content = null,
			widgetDefinition = null;
		if(isWidget && !this.isMasked(walk,frame.start + 1,frame.start + 1 + name.length)) {
			widgetDefinition = this.checkWidget(walk,frame,name,scope);
		}
		let attributeScope = scope;
		for(const attribute of attributes) {
			this.checkAttribute(walk,name,attribute,attributeScope,knowledge,values);
			if(name === "$let") {
				// Each attribute can use the ones before it
				attributeScope = new Scope(attributeScope,[attribute.name]);
			}
		}
		if(name === "$let") {
			return attributeScope;
		}
		if(!isWidget) {
			return scope;
		}
		content = new Scope(scope,knowledge.variables);
		const literal = (attribute) => attribute && attribute.type === "string" && !this.isMasked(walk,attribute.start,attribute.end) ? attribute.value : undefined,
			addName = (attribute,fallback) => {
				const value = attribute ? literal(attribute) : fallback;
				if(value !== undefined) {
					value && content.add(value);
				} else if(attribute) {
					content.open = true;
				}
				return value;
			};
		switch(name) {
			case "$set":
			case "$setvariable":
			case "$wikify":
			case "$qualify":
				addName(values.name,name === "$set" || name === "$setvariable" ? "currentTiddler" : undefined);
				break;
			case "$vars":
				attributes.forEach((attribute) => attribute.name.charAt(0) !== "$" && content.add(attribute.name));
				break;
			case "$parameters":
				for(const attribute of attributes) {
					content.add(attribute.name.replace(/^\$\$/,"$"));
					if(/^\$[^$]/.test(attribute.name) && literal(attribute)) {
						content.add(literal(attribute));
					}
				}
				break;
			case "$list": {
				addName(values.variable,"currentTiddler");
				const counter = addName(values.counter);
				if(counter) {
					content.add(counter + "-first");
					content.add(counter + "-last");
				}
				break;
			}
			case "$setmultiplevariables": {
				const names = literal(values.$names),
					parsed = names !== undefined && parseFilter(names);
				if(parsed && !parsed.error) {
					for(const run of parsed.runs) {
						const operator = run.operators.length === 1 && run.operators[0];
						if(run.title !== undefined && !run.prefix) {
							content.add(run.title);
						} else if(!run.prefix && operator && operator.name === "title" && operator.operands[0].type === "string") {
							content.add(operator.operands[0].text);
						} else {
							content.open = true;
						}
					}
				} else {
					content.open = true;
				}
				break;
			}
			case "$genesis":
				if(literal(values.$type) === undefined || /^\$(?:let|set|setvariable|vars|list|parameters|wikify|transclude|setmultiplevariables)$/.test(values.$type.value) || values.$type.value.indexOf(".") !== -1) {
					content.open = true;
				}
				break;
			case "$importvariables": {
				const filter = literal(values.filter);
				if(filter !== undefined) {
					this.importVariables(content,filter);
				} else {
					content.open = true;
				}
				break;
			}
			case "$macrocall":
			case "$transclude": {
				const target = values[name === "$macrocall" ? "$name" : "$variable"],
					title = values.$tiddler || values.tiddler;
				if(target) {
					const value = literal(target),
						range = value && attributeValue(source,target);
					if(range) {
						this.addReference(walk,value,range.from + range.text.indexOf(value),scope,"wikitext");
						widgetDefinition = this.findDefinition(value,scope);
					}
					this.addSlotVariables(content,widgetDefinition);
				} else if(title && literal(title)) {
					const text = this.wiki.getTiddlerText(literal(title));
					if(text) {
						findSetVariables(text).forEach((variable) => content.add(variable));
					} else {
						content.open = true;
					}
				} else if(title) {
					content.open = true;
				}
				break;
			}
			default:
				if(widgetDefinition) {
					this.addSlotVariables(content,widgetDefinition);
				} else if(!WIDGETS[name] && !/^\$(?:reveal|scrollable|encrypt|fill|slot|text|view|link|testcase|data|error|fieldmangler|jsontiddler|log|browse|password|audio|raw|element)/.test(name)) {
					// The widgets of other plugins may set any variable
					content.open = true;
				}
		}
		return content;
	}

	/*
	The content of a call is rendered where the definition has its $slot, so it can use the variables that are set around it
	*/
	addSlotVariables(scope,definition) {
		if(!definition || definition === true) {
			scope.open = true;
			return;
		}
		const text = definition.calls ? this.text.substring(definition.base + definition.bodyFrom,definition.base + definition.bodyTo) : definition.text;
		definition.params.forEach((name) => scope.add(name));
		findSetVariables(text || "").forEach((name) => scope.add(name));
		if(/<\$(?:setmultiplevariables|genesis|importvariables|transclude|macrocall)|\\import/.test(text || "")) {
			scope.open = true;
		}
	}

	findDefinition(name,scope) {
		const definition = scope.find(name);
		return definition && typeof definition === "object" ? definition : (this.getGlobals().get(name) || null);
	}

	getGlobals() {
		if(!this.globals) {
			this.globals = getGlobalDefinitions(this.wiki);
		}
		return this.globals;
	}

	/*
	Check that a widget exists. Returns its definition if it is a custom widget
	*/
	checkWidget(walk,frame,name,scope) {
		const definition = this.findDefinition(name,scope),
			from = walk.structure.base + frame.start + 1,
			type = name.substring(1),
			isCustom = definition && definition.kind !== undefined ? definition.kind === "widget" : (definition && definition.type === "widget");
		if(isCustom && (name.indexOf(".") !== -1 || this.getWidgetClasses()[type])) {
			if(definition.calls) {
				this.addCall(walk,definition,scope);
				this.references.push({name: name, from: from, to: from + name.length, scope: scope, use: "widget", definition: walk.context.definition, found: definition});
			}
			return definition;
		}
		if(this.getWidgetClasses()[type] || this.editorVariables.has(name)) {
			return null;
		}
		const found = scope.find(name);
		if(found === "open" || found === true || this.isSetElsewhere(name)) {
			return null;
		}
		let message = "Undefined widget: <" + name + ">";
		if(type === "") {
			message = "Undefined widget: the name is missing after <$";
		} else if(definition && isCustom) {
			message = "Undefined widget: <" + name + ">. The name of a custom widget must contain a period";
		} else if(definition) {
			message = "Undefined widget: " + name + " is a \\" + (definition.type || definition.kind) + ", not a \\widget";
		}
		this.report("unknownWidgets","warning",from,from + name.length,message);
		return null;
	}

	/*
	Check an attribute of a tag, depending on what the widget does with it
	*/
	checkAttribute(walk,tag,attribute,scope,knowledge,values) {
		knowledge = knowledge || WIDGETS[tag] || {};
		const name = attribute.name,
			has = (key) => !!knowledge[key] && knowledge[key].indexOf(name) !== -1,
			actions = knowledge.actions && Object.prototype.hasOwnProperty.call(knowledge.actions,name) ? knowledge.actions[name] :
				(knowledge.actionPattern && knowledge.actionPattern.test(name) && name !== "$" ? knowledge.actionVariables : null);
		this.checkAttributeValue(walk,attribute,scope,{
			isFilter: has("filters"),
			actions: actions,
			isInline: has("inline"),
			// $transclude $variable=.. doesn't use the tiddler
			isTitle: has("titles") && !(tag === "$transclude" && values && values.$variable),
			isImage: tag === "$image" && name === "source",
			isLink: tag === "$link"
		});
	}

	checkAttributeValue(walk,attribute,scope,use) {
		const source = walk.structure.source,
			value = attributeValue(source,attribute),
			base = walk.structure.base;
		if(!value) {
			return;
		}
		const actionScope = use.actions ? new Scope(scope,use.actions) : scope;
		switch(attribute.type) {
			case "filtered":
				if(/=\s*\{\{/.test(value.text)) {
					this.reportSwallowed(walk,attribute,value,"{{{","}}}");
					break;
				}
				this.checkFilter(walk,value.from,value.to,scope);
				break;
			case "indirect":
				if(value.text.charAt(0) === "{") {
					// {{{ filter }} is taken as {{ with a title that starts with {
					this.report("incompleteTags","error",base + value.from - 2,base + value.to + 2,"The filter in the value of '" + attribute.name + "' is not closed: }}} is missing",
						[{name: "Add }", changes: [{from: base + value.to + 2, to: base + value.to + 2, insert: "}"}]}]);
					break;
				}
				if(value.text.indexOf("{{") !== -1) {
					this.reportSwallowed(walk,attribute,value,"{{","}}");
					break;
				}
				this.checkIndirect(walk,value.from,value.to);
				break;
			case "macro":
				if(source.startsWith("((",value.from)) {
					const variable = /^\(\(\s*([^\s>"'=)]+)/.exec(value.text);
					if(variable) {
						this.addReference(walk,variable[1],value.from + variable[0].length - variable[1].length,scope,"text");
					}
				} else {
					this.checkCall(walk,value.from,actionScope,use.isFilter ? "filter" : (use.actions ? "wikitext" : "text"));
				}
				break;
			case "substituted":
				for(const match of value.text.matchAll(/\$\{([\S\s]+?)\}\$/g)) {
					this.checkFilter(walk,value.from + match.index + 2,value.from + match.index + 2 + match[1].length,scope);
				}
				for(const match of value.text.replace(/\$\{([\S\s]+?)\}\$/g,(m) => " ".repeat(m.length)).matchAll(/\$\((.+?)\)\$/g)) {
					this.addReference(walk,match[1],value.from + match.index + 2,scope,"text");
				}
				break;
			case "string":
				if(use.isFilter) {
					if(source.substring(value.from - 2,value.from) === "[[" && this.getCoreError(value.text)) {
						// In filter=[[a]get[text]] the outer brackets are quotes
						const isValid = !this.getCoreError("[[" + value.text + "]]") && value.text.indexOf("\"") === -1;
						this.report("filterSyntax","error",base + value.from - 2,base + value.to + 2,"The outer [[ and ]] only quote the value, so that the filter is " + shorten(value.text,60) + ". Put quotes around the filter",
							isValid ? [{name: "Add quotes", changes: [{from: base + value.from - 2, to: base + value.from - 2, insert: "\""},{from: base + value.to + 2, to: base + value.to + 2, insert: "\""}]}] : []);
						break;
					}
					this.checkFilter(walk,value.from,value.to,scope);
				} else if(!use.actions && /actions$/i.test(attribute.name) && /^\s*<\$/.test(value.text)) {
					// A parameter of a macro or procedure. The name tells what it is meant for
					this.checkAttributeValue(walk,attribute,scope,Object.assign({},use,{actions: ["*"]}));
				} else if(use.actions || use.isInline) {
					this.analyse(base + value.from,base + value.to,actionScope,Object.assign({},walk.context,{
						kind: use.actions ? "actions" : "attribute", depth: walk.context.depth + 1, inline: !!use.isInline, anyMode: false
					}));
				} else if(use.isImage) {
					this.checkImage(walk,value.from,value.to);
				} else if(use.isTitle) {
					this.checkLiteralTitle(walk,value,use);
				}
				break;
		}
	}

	/*
	Report a value like in a={{b c={{d}} that extends to the end of the next one, because it isn't closed
	*/
	reportSwallowed(walk,attribute,value,open,close) {
		const base = walk.structure.base,
			text = /^[\s\S]*?(?=\s+[^\s=]+\s*=\s*\{\{)/.exec(value.text),
			at = value.from + (text ? text[0].length : value.text.indexOf("{{")),
			insert = close.substring(Math.min(/\}*$/.exec(text ? text[0] : "")[0].length,close.length - 1));
		this.report("incompleteTags","error",base + value.from - open.length,base + at,"The value of '" + attribute.name + "' is not closed: " + close + " is missing",
			text ? [{name: "Add " + insert, changes: [{from: base + at, to: base + at, insert: insert}]}] : []);
	}

	checkLiteralTitle(walk,value,use) {
		if(value.text && !this.isMasked(walk,value.from,value.to) && !(use.isLink && this.isExternal(value.text))) {
			this.checkTitle(walk,value.from,value.to,use.isLink ? "Link to" : "Transclusion of");
		}
	}

	/*
	A text reference in an attribute or a filter. System tiddlers are often created when they are needed, and give an empty value until then
	*/
	checkIndirect(walk,from,to) {
		const title = parseTextReference(this.tw,walk.structure.source.substring(from,to)).title;
		if(title && !title.startsWith("$:/")) {
			this.checkTextReference(walk,from,to,"Reference to");
		}
	}

	// ------------------------------------------------------------------------
	// Checking filters
	// ------------------------------------------------------------------------

	checkFilter(walk,from,to,scope) {
		const base = walk.structure.base + from;
		let text = walk.structure.source.substring(from,to),
			parsed = parseFilter(text),
			coreError = this.getCoreError(text);
		if((coreError || parsed.error) && walk.context.placeholders) {
			// The placeholders of a macro can stand for any part of a filter
			const variant = this.findValidVariant(text,this.text.substring(base,base + text.length),walk.context.placeholders);
			if(variant === null) {
				return;
			}
			if(variant) {
				text = variant;
				parsed = parseFilter(text);
				coreError = null;
			}
		}
		if(coreError || parsed.error) {
			const error = parsed.error || {message: "Filter error: " + (coreError.message || coreError), from: 0, to: text.trimEnd().length};
			this.report("filterSyntax","error",base + error.from,Math.max(base + error.from,base + error.to),error.message,this.filterFixes(text,error,base));
		}
		let runScope = scope;
		const prefixes = this.wiki.getFilterRunPrefixes ? this.wiki.getFilterRunPrefixes() : null;
		for(const run of parsed.runs) {
			let operatorScope = runScope;
			if(run.namedPrefix) {
				if(prefixes && !prefixes[run.namedPrefix] && !this.isMasked(walk,from + run.from,from + run.prefixTo)) {
					this.report("filterSyntax","error",base + run.from,base + run.prefixTo,"Unknown filter run prefix: :" + run.namedPrefix);
				}
				if(RUN_PREFIX_VARIABLES[run.namedPrefix]) {
					operatorScope = new Scope(runScope,RUN_PREFIX_VARIABLES[run.namedPrefix]);
				}
			}
			run.operators.forEach((operator) => {
				if(/^\s+(?:[-+~=]|=>|:\w+)?$/.test(operator.name) && !this.isMasked(walk,from + operator.nameFrom,from + operator.nameTo)) {
					// In [is[system] -[[a]] the - is taken as the name of an operator
					const start = base + run.prefixTo,
						at = base + operator.nameFrom;
					this.report("filterSyntax","error",start,at,"The '[' of this filter run is not closed before '" + shorten(text.substring(operator.nameFrom).trim(),30) + "'",
						[{name: "Add ]", changes: [{from: at, to: at, insert: "]"}]}]);
					return;
				}
				this.checkOperator(walk,from,operator,operatorScope);
			});
			if(run.prefix === "=>" || run.namedPrefix === "let") {
				// The variable is available to the runs that follow
				runScope = new Scope(runScope,[]);
				const first = run.operators[0];
				if(run.title !== undefined) {
					runScope.add(run.title);
				} else if(run.operators.length === 1 && first.name === "title" && first.operands[0].type === "string") {
					runScope.add(first.operands[0].text);
				} else {
					runScope.open = true;
				}
			}
		}
	}

	getCoreError(text) {
		try {
			this.parseWithCore(text);
		} catch(e) {
			return e || "Syntax error";
		}
		return null;
	}

	/*
	Look for something of the same length to put in the place of the placeholders in a filter, so that it becomes valid
	Returns the valid filter, undefined if there is none, or null if there are too many combinations
	*/
	findValidVariant(text,original,placeholders) {
		const matches = Array.from(original.matchAll(this.getPlaceholderRegExp(placeholders)));
		if(!matches.length) {
			return undefined;
		}
		const fill = [
				(length) => "x".repeat(length),
				(length) => " ".repeat(length),
				// As an operator, an operator without its operand, an operand and a complete run
				(length) => length < 3 ? "x".repeat(length) : "x".repeat(length - 2) + "[]",
				(length) => length < 3 ? "x".repeat(length) : "[" + "x".repeat(length - 2) + "]",
				(length) => length < 5 ? "x".repeat(length) : "[[" + "x".repeat(length - 4) + "]]"
			],
			// Within an operand, a placeholder is only a part of its text
			operands = [].concat(...parseFilter(text).runs.map((run) => [].concat(...run.operators.map((operator) => operator.operands)))),
			isOperand = matches.map((match) => operands.some((operand) => operand.from <= match.index && match.index < operand.to) || /[\[{<(]$/.test(text.substring(0,match.index).replace(/^\[|\s\[/g," "))),
			isExhaustive = matches.length <= 3,
			count = isExhaustive ? Math.pow(fill.length,matches.length) : fill.length;
		for(let variant = 0; variant < count; variant++) {
			let result = text,
				choice = variant;
			matches.forEach((match,index) => {
				const kind = isOperand[index] ? 0 : choice % fill.length;
				result = result.substring(0,match.index) + fill[kind](match[0].length) + result.substring(match.index + match[0].length);
				choice = isExhaustive ? Math.floor(choice / fill.length) : choice;
			});
			if(!this.getCoreError(result) && !parseFilter(result).error) {
				return result;
			}
		}
		return isExhaustive ? undefined : null;
	}

	/*
	The parser of the core logs a warning for each regexp operand
	*/
	parseWithCore(text) {
		const log = console.log;
		if(text.indexOf("/") === -1) {
			return this.wiki.parseFilter(text);
		}
		console.log = () => {};
		try {
			return this.wiki.parseFilter(text);
		} finally {
			console.log = log;
		}
	}

	/*
	The changes that can make a filter valid
	*/
	filterFixes(text,error,base) {
		const end = text.trimEnd().length,
			candidates = [];
		if(error.missing) {
			candidates.push({from: error.from, to: error.from, insert: error.missing});
		}
		if(error.closer) {
			const next = text.indexOf("]",error.from);
			if(next !== -1 && error.closer !== "]") {
				// Such as [tag{x]] or [tag{x]
				candidates.push({from: next, to: next + 1, insert: error.closer, replaces: "]"},{from: next, to: next, insert: error.closer});
			}
		}
		for(const insert of ["]","]]","}]",">]",")]","}","[]]","[]"]) {
			candidates.push({from: end, to: end, insert: insert});
		}
		for(const change of candidates) {
			const fixed = text.substring(0,change.from) + change.insert + text.substring(change.to);
			if(!this.getCoreError(fixed) && !parseFilter(fixed).error) {
				return [{
					name: change.replaces ? "Change " + change.replaces + " to " + change.insert : "Add " + change.insert,
					changes: [{from: base + change.from, to: base + change.to, insert: change.insert}]
				}];
			}
		}
		return [];
	}

	checkOperator(walk,offset,operator,scope) {
		const base = walk.structure.base + offset,
			operators = this.wiki.getFilterOperators(),
			name = operator.name,
			isMasked = this.isMasked(walk,offset + operator.nameFrom,offset + operator.nameTo),
			isKnown = !!operators[name];
		if(!isMasked && !isKnown) {
			this.checkUnknownOperator(walk,offset,operator,scope);
		}
		operator.operands.forEach((operand,index) => {
			const from = offset + operand.from,
				to = offset + operand.to;
			switch(operand.type) {
				case "variable":
				case "multivalue": {
					const variable = filterVariableName(operand.text);
					if(variable) {
						const extra = index === 0 && FILTER_OPERAND_VARIABLES[name];
						this.addReference(walk,variable,from,extra ? new Scope(scope,extra) : scope,extra ? "filter" : "text");
					}
					break;
				}
				case "indirect":
					this.checkIndirect(walk,from,to);
					break;
				case "string": {
					if(this.isMasked(walk,from,to)) {
						break;
					}
					const next = name === "regexp" || name === "splitregexp" ? null : /\s(?:[-+~=]|:\w+|=>)?\[[\w:!$.-]*[\[{<]/.exec(operand.text);
					if(next) {
						const at = base + operand.from + next.index;
						this.report("filterSyntax","warning",base + operand.from - 1,at,"This '[' is not closed before " + shorten(next[0].trim(),30) + ", so that the operand is '" + shorten(operand.text,60) + "'",
							[{name: "Add ]]", changes: [{from: at, to: at, insert: "]]"}]}]);
						break;
					}
					if(name === "tag" && index === 0 && operand.text) {
						this.checkTag(operand,base);
					} else if(name === "function" && index === 0 && operand.text) {
						this.addReference(walk,operand.text,from,scope,"text");
					}
					break;
				}
			}
		});
	}

	/*
	An unknown operator isn't an error. With a period it is a call of a function, otherwise it is the name of a field
	*/
	checkUnknownOperator(walk,offset,operator,scope) {
		const name = operator.name,
			base = walk.structure.base + offset,
			from = base + operator.nameFrom,
			to = base + operator.baseTo;
		if(name.trim() !== name && (this.wiki.getFilterOperators()[name.trim()] || getFieldNames(this.wiki).has(name.trim()))) {
			this.report("filterSyntax","warning",from,to,"The spaces are part of the name of this filter operator, so it isn't '" + name.trim() + "'",
				[{name: "Remove the spaces", changes: [{from: from, to: to, insert: name.trim()}]}]);
			return;
		}
		if(name.indexOf(".") !== -1) {
			const definition = this.findDefinition(name,scope);
			if(definition || scope.find(name) || this.editorVariables.has(name)) {
				this.addReference(walk,name,offset + operator.nameFrom,scope,"filter");
				return;
			}
			if(!getFieldNames(this.wiki).has(name) && !this.isSetElsewhere(name)) {
				this.report("filterSyntax","info",from,to,"There is no function '" + name + "', so this is taken as the name of a field");
			}
			return;
		}
		if(!getFieldNames(this.wiki).has(name) && !this.isFieldInText(name)) {
			this.report("filterSyntax","info",from,to,"There is no filter operator '" + name + "', so this is taken as the name of a field, but no tiddler has a field with that name");
		}
	}

	/*
	Whether the text itself works with a field of a name
	*/
	isFieldInText(name) {
		const escaped = escapeRegExp(name);
		return new RegExp("(?:\\$?field\\s*=\\s*[\"']*|!!|\\$action-(?:setfield|createtiddler)[^>]*\\s|(?:get|has|field|sort|nsort)(?::[\\w-]+)?\\[|:)" + escaped + "(?![\\w-])").test(this.text);
	}

	checkTag(operand,base) {
		const tagMap = this.wiki.getTagMap && this.wiki.getTagMap(),
			tag = operand.text;
		if(tagMap && !Object.prototype.hasOwnProperty.call(tagMap,tag) && !tag.startsWith("$:/")) {
			this.report("invalidTags","info",base + operand.from,base + operand.to,"No tiddler is tagged '" + tag + "'");
		}
	}

	// ------------------------------------------------------------------------
	// Resolving variables
	// ------------------------------------------------------------------------

	/*
	Whether something outside of this tiddler sets a variable with this name
	*/
	isSetElsewhere(name) {
		const titles = getVariableIndex(this.wiki).get(name),
			own = [this.title,this.getDraftTitle()];
		if(!titles) {
			return false;
		}
		const tiddler = this.title && this.wiki.getTiddler(this.title);
		if(tiddler && tiddler.fields["draft.of"]) {
			own.push(tiddler.fields["draft.of"]);
		}
		return titles.length > 2 || titles.some((title) => own.indexOf(title) === -1);
	}

	/*
	A definition can use the variables of the places where it is called. Returns
		true: if the variable is available in one of these places
		null: if the definition, or one that it is called from, isn't called in this text, so that it can't be known
		false: otherwise
	*/
	isVisibleFromCalls(definition,name,seen) {
		seen = seen || new Set();
		if(!definition || seen.has(definition)) {
			return false;
		}
		seen.add(definition);
		let result = definition.calls.length ? false : null;
		for(const call of definition.calls) {
			const visible = call.scope.find(name) ? true : (call.definition ? this.isVisibleFromCalls(call.definition,name,seen) : false);
			if(visible) {
				return true;
			}
			result = visible === null ? null : result;
		}
		if(definition.parent) {
			const visible = this.isVisibleFromCalls(definition.parent,name,seen);
			if(visible) {
				return true;
			}
		}
		return result;
	}

	resolveReferences() {
		if(!this.isEnabled("undefinedMacros")) {
			return;
		}
		const setHere = findSetVariables(this.text),
			messageParameters = findMessageParameters(this.text);
		for(const reference of this.references) {
			const name = reference.name;
			if(reference.found || reference.isMasked || !name || messageParameters.has(name) || this.isDefinedOutside(name)) {
				continue;
			}
			let isUnknown = false;
			if(reference.definition) {
				const visible = this.isVisibleFromCalls(reference.definition,name);
				if(visible) {
					continue;
				}
				isUnknown = visible === null;
			}
			if(isUnknown && (setHere.has(name) || PASSED_VARIABLES.some((pattern) => matchesPattern(name,pattern)))) {
				continue;
			}
			if(setHere.has(name)) {
				this.report("undefinedMacros","info",reference.from,reference.to,"'" + name + "' is not available here: it is only set in another part of this text");
				continue;
			}
			const similar = this.findSimilarName(name,setHere);
			this.report("undefinedMacros","info",reference.from,reference.to,
				"'" + name + "' is undefined: there is no macro, procedure, function or variable with this name" + (similar ? ". Did you mean '" + similar + "'?" : ""),
				similar ? [{name: "Change to " + similar, changes: [{from: reference.from, to: reference.to, insert: similar}]}] : []);
		}
	}

	/*
	Whether a variable is set by the wiki rather than by the text
	*/
	isDefinedOutside(name) {
		return BUILTIN_VARIABLES.has(name) || this.editorVariables.has(name) || this.getGlobals().has(name) ||
			!!(this.tw.macros && Object.prototype.hasOwnProperty.call(this.tw.macros,name)) || this.isSetElsewhere(name);
	}

	/*
	Find a name that only differs in case or in its separators
	*/
	findSimilarName(name,setHere) {
		const normalise = (s) => s.toLowerCase().replace(/[-_]/g,""),
			wanted = normalise(name),
			sources = [setHere,this.getGlobals().keys(),Object.keys(this.tw.macros || {})];
		for(const source of sources) {
			for(const candidate of source) {
				if(candidate !== name && normalise(candidate) === wanted) {
					return candidate;
				}
			}
		}
		return null;
	}

	/*
	Report definitions that nothing uses. A definition may be used by other tiddlers if they import this one
	*/
	checkUnusedDefinitions() {
		const tiddler = this.title && this.wiki.getTiddler(this.title),
			tags = tiddler && tiddler.fields.tags || [];
		if(tags.some((tag) => /^\$:\/tags\/(?:Macro|Global)(?:\/|$)/.test(tag))) {
			return;
		}
		for(const definition of this.definitions) {
			const name = definition.name,
				from = definition.base + definition.from,
				to = Math.min(this.text.length,definition.base + definition.to);
			// Configuration variables are used by the core
			if(definition.parent || name.startsWith("tv-") || this.references.some((reference) => reference.found === definition)) {
				continue;
			}
			// Is the name mentioned anywhere else, for example in a string?
			const mention = new RegExp("(?:^|[^\\w.$-])" + escapeRegExp(name) + "(?![\\w.-])");
			if(mention.test(this.text.substring(0,from)) || mention.test(this.text.substring(to)) || this.isMentionedElsewhere(name,mention)) {
				continue;
			}
			this.report("unusedDefinitions","hint",definition.nameAt.from,definition.nameAt.to,"Unused \\" + definition.type + ": '" + name + "' is never used",
				[{name: "Remove definition", changes: [{from: from, to: to, insert: ""}]}]);
		}
	}

	isMentionedElsewhere(name,mention) {
		const own = [this.title,this.getDraftTitle()],
			tiddler = this.title && this.wiki.getTiddler(this.title);
		let found = false;
		if(tiddler && tiddler.fields["draft.of"]) {
			own.push(tiddler.fields["draft.of"]);
		}
		(this.wiki.eachTiddlerPlusShadows || this.wiki.each).call(this.wiki,(other,title) => {
			if(!found && other && own.indexOf(title) === -1 && other.fields.text && other.fields.text.indexOf(name) !== -1 && isWikitextType(other.fields.type)) {
				found = mention.test(other.fields.text);
			}
		});
		return found;
	}
}

/*
Analyse wikitext and return an array of issues
	text: the wikitext
	options:
		tw: the $tw object
		wiki: the wiki, defaults to $tw.wiki
		title: title of the tiddler that the text is from
		variables: set of the names of variables that are available where the text is displayed
		isEnabled: function that is passed the name of a rule and returns whether it should be checked
*/
exports.analyse = function(text,options) {
	return new Analysis(text,options).run();
};

exports.parseFilter = parseFilter;
exports.parseWikitext = parseWikitext;
exports.findSetVariables = findSetVariables;
