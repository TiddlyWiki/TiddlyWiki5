/*\
title: $:/core/modules/parsers/wikiparser/wikiparser.js
type: application/javascript
module-type: parser

The wiki text parser processes blocks of source text into a parse tree.

The parse tree is made up of nested arrays of these JavaScript objects:

	{type: "element", tag: <string>, attributes: {}, children: []} - an HTML element
	{type: "text", text: <string>} - a text node
	{type: "entity", value: <string>} - an entity
	{type: "raw", html: <string>} - raw HTML

Attributes are stored as hashmaps of the following objects:

	{type: "string", value: <string>} - literal string
	{type: "indirect", textReference: <textReference>} - indirect through a text reference
	{type: "macro", macro: <TBD>} - indirect through a macro invocation

\*/

"use strict";

/*
type: content type of text
text: text to be parsed
options: see below:
	parseAsInline: true to parse text as inline instead of block
	wiki: reference to wiki to use
	_canonical_uri: optional URI of content if text is missing or empty
	configTrimWhiteSpace: true to trim whitespace
	preserveBlankLines: true to keep extra blank lines as <br> blocks, false to drop them; defaults to $:/config/Parser/PreserveBlankLines
*/
var WikiParser = function(type,text,options) {
	this.wiki = options.wiki;
	var self = this;
	// Check for an externally linked tiddler
	if($tw.browser && (text || "") === "" && options._canonical_uri) {
		this.loadRemoteTiddler(options._canonical_uri);
		text = $tw.language.getRawString("LazyLoadingWarning");
	}
	// Save the parse text
	this.type = type || "text/vnd.tiddlywiki";
	this.source = text || "";
	this.sourceLength = this.source.length;
	// Flag for ignoring whitespace
	this.configTrimWhiteSpace = options.configTrimWhiteSpace !== undefined ? options.configTrimWhiteSpace : false;
	// Parser mode
	this.parseAsInline = options.parseAsInline;
	// Flag for keeping extra blank lines
	this.preserveBlankLines = options.preserveBlankLines === true ||
		(options.preserveBlankLines !== false && this.wiki && this.wiki.getTiddlerText("$:/config/Parser/PreserveBlankLines","no") === "yes");
	// Set current parse position
	this.pos = 0;
	// Start with empty output
	this.tree = [];
	// Assemble the rule classes we're going to use
	var pragmaRuleClasses, blockRuleClasses, inlineRuleClasses;
	if(options.rules) {
		pragmaRuleClasses = options.rules.pragma;
		blockRuleClasses = options.rules.block;
		inlineRuleClasses = options.rules.inline;
	} else {
		// Setup the rule classes if we don't have them already
		if(!this.pragmaRuleClasses) {
			WikiParser.prototype.pragmaRuleClasses = $tw.modules.createClassesFromModules("wikirule","pragma",$tw.WikiRuleBase);
			WikiParser.prototype.disabledPragmaRuleClasses = this.setupRules(WikiParser.prototype.pragmaRuleClasses,"$:/config/WikiParserRules/Pragmas/");
		}
		pragmaRuleClasses = this.pragmaRuleClasses;
		if(!this.blockRuleClasses) {
			WikiParser.prototype.blockRuleClasses = $tw.modules.createClassesFromModules("wikirule","block",$tw.WikiRuleBase);
			WikiParser.prototype.disabledBlockRuleClasses = this.setupRules(WikiParser.prototype.blockRuleClasses,"$:/config/WikiParserRules/Block/");
		}
		blockRuleClasses = this.blockRuleClasses;
		if(!this.inlineRuleClasses) {
			WikiParser.prototype.inlineRuleClasses = $tw.modules.createClassesFromModules("wikirule","inline",$tw.WikiRuleBase);
			WikiParser.prototype.disabledInlineRuleClasses = this.setupRules(WikiParser.prototype.inlineRuleClasses,"$:/config/WikiParserRules/Inline/");
		}
		inlineRuleClasses = this.inlineRuleClasses;
	}
	// Keep the rule classes so that \rules include can bring back a rule that the config or \rules except removed
	this.ruleClasses = {pragma: pragmaRuleClasses, block: blockRuleClasses, inline: inlineRuleClasses};
	this.disabledRuleClasses = options.rules ? {} : {
		pragma: this.disabledPragmaRuleClasses,
		block: this.disabledBlockRuleClasses,
		inline: this.disabledInlineRuleClasses
	};
	// Instantiate the pragma parse rules
	this.pragmaRules = this.instantiateRules(pragmaRuleClasses,"pragma",0);
	// Instantiate the parser block and inline rules
	this.blockRules = this.instantiateRules(blockRuleClasses,"block",0);
	this.inlineRules = this.instantiateRules(inlineRuleClasses,"inline",0);
	// Parse any pragmas
	var topBranch = this.parsePragmas();
	// Parse the text into inline runs or blocks
	if(this.parseAsInline) {
		topBranch.push.apply(topBranch,this.parseInlineRun());
	} else {
		topBranch.push.apply(topBranch,this.parseBlocks());
	}
	// Build rules' name map
	this.usingRuleMap = {};
	$tw.utils.each(this.pragmaRules, function (ruleInfo) { self.usingRuleMap[ruleInfo.rule.name] = Object.getPrototypeOf(ruleInfo.rule); });
	$tw.utils.each(this.blockRules, function (ruleInfo) { self.usingRuleMap[ruleInfo.rule.name] = Object.getPrototypeOf(ruleInfo.rule); });
	$tw.utils.each(this.inlineRules, function (ruleInfo) { self.usingRuleMap[ruleInfo.rule.name] = Object.getPrototypeOf(ruleInfo.rule); });
	// Return the parse tree
};

/*
*/
WikiParser.prototype.loadRemoteTiddler = function(url) {
	var self = this;
	$tw.utils.httpRequest({
		url: url,
		type: "GET",
		callback: function(err,data) {
			if(!err) {
				var tiddlers = self.wiki.deserializeTiddlers(".tid",data,self.wiki.getCreationFields());
				$tw.utils.each(tiddlers,function(tiddler) {
					tiddler["_canonical_uri"] = url;
				});
				if(tiddlers) {
					self.wiki.addTiddlers(tiddlers);
				}
			}
		}
	});
};

/*
Apply the WikiParserRules config tiddlers to a set of rule classes.

A rule can export "flags", an array of names for parts of the rule that can be switched off individually
A rule is removed altogether if it is disabled by its own name, or if all of its flags are disabled
Returns a hashmap of the removed rule classes by name
*/
WikiParser.prototype.setupRules = function(proto,configPrefix) {
	const removed = {};
	if(!$tw.safeMode) {
		const isDisabled = (name) => this.wiki.getTiddlerText(configPrefix + name,"enable") !== "enable";
		$tw.utils.each(proto,(RuleClass,name) => {
			const flags = RuleClass.prototype.flags || [],
				disabledFlags = flags.filter(isDisabled);
			if(isDisabled(name) || (flags.length > 0 && disabledFlags.length === flags.length)) {
				removed[name] = RuleClass;
				delete proto[name];
			} else if(disabledFlags.length > 0) {
				RuleClass.prototype.disabledFlags = disabledFlags;
			}
		});
	}
	return removed;
};

/*
Instantiate an array of parse rules
*/
WikiParser.prototype.instantiateRules = function(classes,type,startPos) {
	var rulesInfo = [],
		self = this;
	$tw.utils.each(classes,function(RuleClass) {
		var ruleInfo = self.instantiateRule(RuleClass,type,startPos);
		if(ruleInfo) {
			rulesInfo.push(ruleInfo);
		}
	});
	return rulesInfo;
};

/*
Instantiate a parse rule and return its rule info, or undefined if it does not match after startPos
	disabledFlags: optional array of flags to switch off for this instance only
*/
WikiParser.prototype.instantiateRule = function(RuleClass,type,startPos,disabledFlags) {
	var rule = new RuleClass(this);
	rule.is = {};
	rule.is[type] = true;
	rule.init(this);
	if(disabledFlags) {
		rule.disabledFlags = disabledFlags;
	}
	var matchIndex = rule.findNextMatch(startPos);
	return matchIndex === undefined ? undefined : {rule: rule, matchIndex: matchIndex};
};

/*
Skip any whitespace at the current position. Options are:
	treatNewlinesAsNonWhitespace: true if newlines are NOT to be treated as whitespace
*/
WikiParser.prototype.skipWhitespace = function(options) {
	options = options || {};
	var whitespaceRegExp = options.treatNewlinesAsNonWhitespace ? /([^\S\n]+)/mg : /(\s+)/mg;
	whitespaceRegExp.lastIndex = this.pos;
	var whitespaceMatch = whitespaceRegExp.exec(this.source);
	if(whitespaceMatch && whitespaceMatch.index === this.pos) {
		this.pos = whitespaceRegExp.lastIndex;
	}
};

/*
Get the next match out of an array of parse rule instances
*/
WikiParser.prototype.findNextMatch = function(rules,startPos) {
	// Find the best matching rule by finding the closest match position
	var matchingRule,
		matchingRulePos = this.sourceLength;
	// Step through each rule
	for(var t=0; t<rules.length; t++) {
		var ruleInfo = rules[t];
		// Ask the rule to get the next match if we've moved past the current one
		if(ruleInfo.matchIndex !== undefined  && ruleInfo.matchIndex < startPos) {
			ruleInfo.matchIndex = ruleInfo.rule.findNextMatch(startPos);
		}
		// Adopt this match if it's closer than the current best match
		if(ruleInfo.matchIndex !== undefined && ruleInfo.matchIndex <= matchingRulePos) {
			matchingRule = ruleInfo;
			matchingRulePos = ruleInfo.matchIndex;
		}
	}
	return matchingRule;
};

/*
Parse any pragmas at the beginning of a block of parse text
*/
WikiParser.prototype.parsePragmas = function() {
	var currentTreeBranch = this.tree;
	while(true) {
		var savedPos = this.pos;
		// Skip whitespace
		this.skipWhitespace();
		// Check for the end of the text
		if(this.pos >= this.sourceLength) {
			// Leave a whitespace-only body for the opt-in block parser
			if(this.preserveBlankLines && !this.parseAsInline) {
				this.pos = savedPos;
			}
			break;
		}
		// Check if we've arrived at a pragma rule match
		var nextMatch = this.findNextMatch(this.pragmaRules,this.pos);
		// If not, just exit
		if(!nextMatch || nextMatch.matchIndex !== this.pos) {
			this.pos = savedPos;
			break;
		}
		// Process the pragma rule
		var start = this.pos;
		var subTree = nextMatch.rule.parse();
		if(subTree.length > 0) {
			// Set the start and end positions of the pragma rule if
			if(subTree[0].start === undefined) subTree[0].start = start;
			if(subTree[subTree.length - 1].end === undefined) subTree[subTree.length - 1].end = this.pos;
			$tw.utils.each(subTree, function (node) { node.rule = nextMatch.rule.name; });
			// Quick hack; we only cope with a single parse tree node being returned, which is true at the moment
			currentTreeBranch.push.apply(currentTreeBranch,subTree);
			subTree[0].children = [];
			currentTreeBranch = subTree[0].children;
		}
		// Skip whitespace after the pragma
		this.skipWhitespace();
	}
	return currentTreeBranch;
};

/*
Parse a block from the current position
	terminatorRegExpString: optional regular expression string that identifies the end of plain paragraphs. Must not include capturing parenthesis
*/
WikiParser.prototype.parseBlock = function(terminatorRegExpString) {
	var terminatorRegExp = terminatorRegExpString ? new RegExp(terminatorRegExpString + "|\\r?\\n\\r?\\n","mg") : /(\r?\n\r?\n)/mg;
	this.skipWhitespace();
	if(this.pos >= this.sourceLength) {
		return [];
	}
	// Look for a block rule that applies at the current position
	var nextMatch = this.findNextMatch(this.blockRules,this.pos);
	if(nextMatch && nextMatch.matchIndex === this.pos) {
		var start = this.pos;
		var subTree = nextMatch.rule.parse();
		// Set the start and end positions of the first and last blocks if they're not already set
		if(subTree.length > 0) {
			if(subTree[0].start === undefined) subTree[0].start = start;
			if(subTree[subTree.length - 1].end === undefined) subTree[subTree.length - 1].end = this.pos;
			// A block rule must consume its terminating line end to parse,
			// but the separator belongs to the gap between blocks, not to
			// the block's span. Never trim into a child's span, e.g. an
			// unterminated quote whose last text node keeps its newline
			var lastNode = subTree[subTree.length - 1];
			if(typeof lastNode.start === "number" && typeof lastNode.end === "number") {
				var floor = lastNode.start,
					probe = lastNode;
				while(probe.children && probe.children.length) {
					probe = probe.children[probe.children.length - 1];
					if(typeof probe.end === "number" && probe.end > floor) {
						floor = probe.end;
					}
				}
				var end = lastNode.end;
				if(end > floor && this.source.charAt(end - 1) === "\n") {
					end -= 1;
					if(end > floor && this.source.charAt(end - 1) === "\r") {
						end -= 1;
					}
					while(end > floor && (this.source.charAt(end - 1) === " " || this.source.charAt(end - 1) === "\t")) {
						end -= 1;
					}
					lastNode.end = end;
				}
			}
		}
		$tw.utils.each(subTree, function (node) {
			node.rule = nextMatch.rule.name;
			// The parse position is not recoverable from the tree: a rule
			// like macrocallblock produces the same node shape as its inline
			// twin, but block position decides the separators around it
			node.blockPosition = true;
		});
		return subTree;
	}
	// Treat it as a paragraph if we didn't find a block rule
	var start = this.pos;
	var children = this.parseInlineRun(terminatorRegExp);
	var end = this.pos;
	return [{type: "element", tag: "p", children: children, start: start, end: end, rule: "parseblock" }];
};

/*
Return <br> parse tree nodes for the extra blank lines in a whitespace run
	start: source position of the run
	whitespace: the whitespace run
	options: see below:
		leading: true if the run opens a block list
		root: true if the run opens the whole text
*/
WikiParser.prototype.makeBlankLineBlocks = function(start,whitespace,options) {
	options = options || {};
	var blankLineBlocks = [],
		// Between blocks the first blank line is the separator, eg: "A\n\n\nB" has one extra; a leading run has no separator
		separatorLines = options.leading ? 1 : 2,
		newlineCount = 0,
		lineEnd = whitespace.indexOf("\n");
	while(lineEnd !== -1) {
		newlineCount++;
		if(newlineCount <= separatorLines) {
			lineEnd = whitespace.indexOf("\n",lineEnd + 1);
			continue;
		}
		// The node owns no source bytes, so anchor it before its own LF or CRLF to keep positions distinct
		var anchor = start + lineEnd - (whitespace.charAt(lineEnd - 1) === "\r" ? 1 : 0);
		blankLineBlocks.push({
			type: "element",
			tag: "br",
			attributes: {},
			orderedAttributes: [],
			children: [],
			start: anchor,
			end: anchor,
			rule: "blankline",
			// A serializer must write the first blank line of the whole text as two newlines
			isLeadingBlankLine: !!options.root && blankLineBlocks.length === 0
		});
		lineEnd = whitespace.indexOf("\n",lineEnd + 1);
	}
	return blankLineBlocks;
};

/*
Skip the whitespace run at the current position and return <br> parse tree nodes for its extra blank lines
	options: see makeBlankLineBlocks
*/
WikiParser.prototype.parseBlankLineBlocks = function(options) {
	options = options || {};
	var start = this.pos;
	// Block rules consume their own line end, so measure the run from the last visible character
	while(!options.leading && start > 0 && /\s/.test(this.source.charAt(start - 1))) {
		start--;
	}
	var whitespaceRegExp = /\s+/y;
	whitespaceRegExp.lastIndex = start;
	var whitespaceMatch = whitespaceRegExp.exec(this.source);
	if(!whitespaceMatch) {
		return [];
	}
	this.pos = whitespaceRegExp.lastIndex;
	return this.makeBlankLineBlocks(start,whitespaceMatch[0],options);
};

/*
Skip the line end at the current position, if any
*/
WikiParser.prototype.skipLineEnd = function() {
	var lineEndRegExp = /[^\S\n\r]*\r?\n/y;
	lineEndRegExp.lastIndex = this.pos;
	if(lineEndRegExp.test(this.source)) {
		this.pos = lineEndRegExp.lastIndex;
	}
};

/*
Parse a series of blocks of text until a terminating regexp is encountered or the end of the text
	terminatorRegExpString: terminating regular expression
*/
WikiParser.prototype.parseBlocks = function(terminatorRegExpString) {
	if(terminatorRegExpString) {
		return this.parseBlocksTerminated(terminatorRegExpString);
	} else {
		return this.parseBlocksUnterminated();
	}
};

/*
Parse a block from the current position to the end of the text
*/
WikiParser.prototype.parseBlocksUnterminated = function() {
	if(!this.preserveBlankLines) {
		var defaultTree = [];
		while(this.pos < this.sourceLength) {
			defaultTree.push.apply(defaultTree,this.parseBlock());
		}
		return defaultTree;
	}
	var tree = this.parseBlankLineBlocks({leading: true, root: true});
	while(this.pos < this.sourceLength) {
		tree.push.apply(tree,this.parseBlock());
		tree.push.apply(tree,this.parseBlankLineBlocks());
	}
	return tree;
};

/*
Parse blocks of text until a terminating regexp is encountered. Wrapper for parseBlocksTerminatedExtended that just returns the parse tree
*/
WikiParser.prototype.parseBlocksTerminated = function(terminatorRegExpString) {
	var ex = this.parseBlocksTerminatedExtended(terminatorRegExpString);
	return ex.tree;
};

/*
Parse blocks of text until a terminating regexp is encountered
*/
WikiParser.prototype.parseBlocksTerminatedExtended = function(terminatorRegExpString) {
	var terminatorRegExp = new RegExp(terminatorRegExpString,"mg"),
		result = {
			tree: []
		};
	// Skip any whitespace
	if(this.preserveBlankLines) {
		result.tree.push.apply(result.tree,this.parseBlankLineBlocks({leading: true}));
	} else {
		this.skipWhitespace();
	}
	//  Check if we've got the end marker
	terminatorRegExp.lastIndex = this.pos;
	var match = terminatorRegExp.exec(this.source);
	// Parse the text into blocks
	while(this.pos < this.sourceLength && !(match && match.index === this.pos)) {
		var blocks = this.parseBlock(terminatorRegExpString);
		result.tree.push.apply(result.tree,blocks);
		// Skip any whitespace
		if(this.preserveBlankLines) {
			result.tree.push.apply(result.tree,this.parseBlankLineBlocks());
		} else {
			this.skipWhitespace();
		}
		// Only search for the end marker again if we have moved past the previous match
		if(match && match.index < this.pos) {
			terminatorRegExp.lastIndex = this.pos;
			match = terminatorRegExp.exec(this.source);
		}
	}
	if(match && match.index === this.pos) {
		this.pos = match.index + match[0].length;
		result.match = match;
	}
	return result;
};

/*
Parse a run of text at the current position
	terminatorRegExp: a regexp at which to stop the run
	options: see below
Options available:
	eatTerminator: move the parse position past any encountered terminator (default false)
*/
WikiParser.prototype.parseInlineRun = function(terminatorRegExp,options) {
	if(terminatorRegExp) {
		return this.parseInlineRunTerminated(terminatorRegExp,options);
	} else {
		return this.parseInlineRunUnterminated(options);
	}
};

WikiParser.prototype.parseInlineRunUnterminated = function(options) {
	var tree = [];
	// Find the next occurrence of an inline rule
	var nextMatch = this.findNextMatch(this.inlineRules,this.pos);
	// Loop around the matches until we've reached the end of the text
	while(this.pos < this.sourceLength && nextMatch) {
		// Process the text preceding the run rule
		if(nextMatch.matchIndex > this.pos) {
			this.pushTextWidget(tree,this.source.substring(this.pos,nextMatch.matchIndex),this.pos,nextMatch.matchIndex);
			this.pos = nextMatch.matchIndex;
		}
		// Process the run rule
		var start = this.pos;
		var subTree = nextMatch.rule.parse();
		// Set the start and end positions of the first and last child if they're not already set
		if(subTree.length > 0) {
			// Set the start and end positions of the first and last child if they're not already set
			if(subTree[0].start === undefined) subTree[0].start = start;
			if(subTree[subTree.length - 1].end === undefined) subTree[subTree.length - 1].end = this.pos;
		}
		$tw.utils.each(subTree, function (node) { node.rule = nextMatch.rule.name; });
		tree.push.apply(tree,subTree);
		// Look for the next run rule
		nextMatch = this.findNextMatch(this.inlineRules,this.pos);
	}
	// Process the remaining text
	if(this.pos < this.sourceLength) {
		this.pushTextWidget(tree,this.source.substr(this.pos),this.pos,this.sourceLength);
	}
	this.pos = this.sourceLength;
	return tree;
};

WikiParser.prototype.parseInlineRunTerminated = function(terminatorRegExp,options) {
	var ex = this.parseInlineRunTerminatedExtended(terminatorRegExp,options);
	return ex.tree;
};

WikiParser.prototype.parseInlineRunTerminatedExtended = function(terminatorRegExp,options) {
	options = options || {};
	var tree = [];
	// Find the next occurrence of the terminator
	terminatorRegExp.lastIndex = this.pos;
	var terminatorMatch = terminatorRegExp.exec(this.source);
	// Find the next occurrence of a inlinerule
	var inlineRuleMatch = this.findNextMatch(this.inlineRules,this.pos);
	// Loop around until we've reached the end of the text
	while(this.pos < this.sourceLength && (terminatorMatch || inlineRuleMatch)) {
		// Return if we've found the terminator, and it precedes any inline rule match
		if(terminatorMatch) {
			if(!inlineRuleMatch || inlineRuleMatch.matchIndex >= terminatorMatch.index) {
				if(terminatorMatch.index > this.pos) {
					this.pushTextWidget(tree,this.source.substring(this.pos,terminatorMatch.index),this.pos,terminatorMatch.index);
				}
				this.pos = terminatorMatch.index;
				if(options.eatTerminator) {
					this.pos += terminatorMatch[0].length;
				}
				return {
					match: terminatorMatch,
					tree: tree
				};
			}
		}
		// Process any inline rule, along with the text preceding it
		if(inlineRuleMatch) {
			// Preceding text
			if(inlineRuleMatch.matchIndex > this.pos) {
				this.pushTextWidget(tree,this.source.substring(this.pos,inlineRuleMatch.matchIndex),this.pos,inlineRuleMatch.matchIndex);
				this.pos = inlineRuleMatch.matchIndex;
			}
			// Process the inline rule
			var start = this.pos;
			var subTree = inlineRuleMatch.rule.parse();
			// Set the start and end positions of the first and last child if they're not already set
			if(subTree.length > 0) {
				if(subTree[0].start === undefined) subTree[0].start = start;
				if(subTree[subTree.length - 1].end === undefined) subTree[subTree.length - 1].end = this.pos;
			}
			$tw.utils.each(subTree, function (node) { node.rule = inlineRuleMatch.rule.name; });
			tree.push.apply(tree,subTree);
			// Look for the next inline rule
			inlineRuleMatch = this.findNextMatch(this.inlineRules,this.pos);
			// Only search for the terminator again if we have moved past the previous match
			if(terminatorMatch && terminatorMatch.index < this.pos) {
				terminatorRegExp.lastIndex = this.pos;
				terminatorMatch = terminatorRegExp.exec(this.source);
			}
		}
	}
	// Process the remaining text
	if(this.pos < this.sourceLength) {
		this.pushTextWidget(tree,this.source.substr(this.pos),this.pos,this.sourceLength);
	}
	this.pos = this.sourceLength;
	return {
		tree: tree
	};
};

/*
Push a text widget onto an array, respecting the configTrimWhiteSpace setting
*/
WikiParser.prototype.pushTextWidget = function(array,text,start,end) {
	if(this.configTrimWhiteSpace) {
		text = $tw.utils.trim(text);
	}
	if(text) {
		array.push({type: "text", text: text, start: start, end: end});
	}
};

/*
Parse zero or more class specifiers `.classname`
*/
WikiParser.prototype.parseClasses = function() {
	var classRegExp = /\.([^\s\.]+)/y,
		classNames = [];
	classRegExp.lastIndex = this.pos;
	var match = classRegExp.exec(this.source);
	while(match && match.index === this.pos) {
		this.pos = match.index + match[0].length;
		classNames.push(match[1]);
		match = classRegExp.exec(this.source);
	}
	return classNames;
};

/*
Amend the rules used by this instance of the parser
	type: `only` keeps just the named rules, `except` keeps all but the named rules, `include` adds the named rules
	names: array of rule names or flag names
*/
WikiParser.prototype.amendRules = function(type,names) {
	names = names || [];
	if(type === "include") {
		this.includeRules(names);
		return;
	}
	// Define the filter function
	var target;
	if(type === "only") {
		target = true;
	} else if(type === "except") {
		target = false;
	} else {
		return;
	}
	// \rules include must tell a removed rule from one that is missing because it found no match
	const removed = this.removedRules = this.removedRules || {pragma: new Set(), block: new Set(), inline: new Set()};
	// Define a function to process each of our rule arrays
	var processRuleArray = function(ruleArray,type) {
		const removeRule = (t) => {
			removed[type].add(ruleArray[t].rule.name);
			ruleArray.splice(t,1);
		};
		for(var t=ruleArray.length-1; t>=0; t--) {
			const ruleInfo = ruleArray[t],
				rule = ruleInfo.rule,
				isNamed = names.includes(rule.name);
			if(!isNamed && rule.flags) {
				// The rule was not named as a whole so apply the pragma to its flags
				const wasDisabled = rule.disabledFlags || [],
					nowDisabled = rule.flags.filter((flag) => wasDisabled.includes(flag) || names.includes(flag) !== target);
				if(nowDisabled.length === rule.flags.length) {
					removeRule(t);
				} else if(nowDisabled.length > wasDisabled.length) {
					rule.disabledFlags = nowDisabled;
					// The cached match was found before this change so make the rule search again
					ruleInfo.matchIndex = -1;
				}
			} else if(isNamed !== target) {
				removeRule(t);
			}
		}
	};
	// Process each rule array
	processRuleArray(this.pragmaRules,"pragma");
	processRuleArray(this.blockRules,"block");
	processRuleArray(this.inlineRules,"inline");
};

/*
Map each rule name and flag name to the names of the rules it belongs to.
Cached per set of rule classes, so \rules include only visits the rules it names
*/
const includeIndexCache = new WeakMap();

function getIncludeIndex(classes,disabledClasses) {
	let index = includeIndexCache.get(classes);
	if(!index) {
		index = Object.create(null);
		$tw.utils.each($tw.utils.extend({},classes,disabledClasses),(RuleClass,name) => {
			[name].concat(RuleClass.prototype.flags || []).forEach((key) => {
				(index[key] = index[key] || []).push(name);
			});
		});
		includeIndexCache.set(classes,index);
	}
	return index;
}

/*
Add rules and flags to this instance of the parser, also those that the config switched off
	names: array of rule names or flag names; naming a rule switches on all of its flags
*/
WikiParser.prototype.includeRules = function(names) {
	const ruleArrays = {pragma: this.pragmaRules, block: this.blockRules, inline: this.inlineRules};
	$tw.utils.each(ruleArrays,(ruleArray,type) => {
		const disabledClasses = this.disabledRuleClasses[type] || {},
			index = getIncludeIndex(this.ruleClasses[type],disabledClasses),
			ruleNames = new Set();
		names.forEach((name) => (index[name] || []).forEach((ruleName) => ruleNames.add(ruleName)));
		ruleNames.forEach((name) => {
			const RuleClass = this.ruleClasses[type][name] || disabledClasses[name],
				flags = RuleClass.prototype.flags || [],
				isNamed = names.includes(name),
				namedFlags = flags.filter((flag) => names.includes(flag));
			const ruleInfo = ruleArray.find((info) => info.rule.name === name);
			if(ruleInfo) {
				ruleInfo.rule.disabledFlags = isNamed ? [] : (ruleInfo.rule.disabledFlags || []).filter((flag) => !namedFlags.includes(flag));
				// The cached match was found with the old flags so make the rule search again
				ruleInfo.matchIndex = -1;
			} else {
				// A rule that the config removed starts with all flags off, one that \rules except removed keeps its configured flags
				const wasDisabled = disabledClasses[name] ? flags : (RuleClass.prototype.disabledFlags || []),
					nowDisabled = isNamed ? [] : wasDisabled.filter((flag) => !namedFlags.includes(flag)),
					wasRemoved = disabledClasses[name] || (this.removedRules && this.removedRules[type].has(name));
				// A rule that is only missing because it found no match finds none again, unless the include switches a flag on
				if(!wasRemoved && nowDisabled.length === wasDisabled.length) {
					return;
				}
				const newRuleInfo = this.instantiateRule(RuleClass,type,this.pos,nowDisabled);
				if(newRuleInfo) {
					ruleArray.push(newRuleInfo);
				}
			}
		});
	});
};

exports["text/vnd.tiddlywiki"] = WikiParser;
