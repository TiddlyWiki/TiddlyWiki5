/*\
title: $:/core/modules/parsers/wikiparser/rules/typedblock.js
type: application/javascript
module-type: wikirule

Wiki text rule for typed blocks. For example:

```
$$$.js
This will be rendered as JavaScript
$$$

$$$.svg
<svg xmlns="http://www.w3.org/2000/svg" width="150" height="100">
  <circle cx="100" cy="50" r="40" stroke="black" stroke-width="2" fill="red" />
</svg>
$$$

$$$text/vnd.tiddlywiki>text/html
This will be rendered as an //HTML representation// of WikiText
$$$
```

\*/

"use strict";

exports.name = "typedblock";
exports.types = {block: true};

exports.init = function(parser) {
	this.parser = parser;
	// Types are literal: inline rules would turn e.g. "--" into an entity.
	this.matchRegExp = /\$\$\$([^ >\t\r\n]*)(?: *> *([^ \t\r\n]+))?(?=(?:[ \t]+\^[^\s^]+[ \t]*)?\r?\n)/mg;
};

exports.parse = function() {
	var reEnd = /\r?\n\$\$\$\r?(?:\n|$)/mg;
	const parseType = this.match[1],
		renderType = this.match[2];
	// Only the optional anchor suffix is wikitext.
	this.parser.pos = this.matchRegExp.lastIndex;
	const openingLineNodes = this.parser.parseInlineRun(/\r?\n/mg,{eatTerminator: true});
	var start = this.parser.pos;
	// Look for the end of the block
	reEnd.lastIndex = this.parser.pos;
	var match = reEnd.exec(this.parser.source),
		text;
	// Process the block
	if(match) {
		text = this.parser.source.substring(this.parser.pos,match.index);
		this.parser.pos = match.index + match[0].length;
	} else {
		text = this.parser.source.substr(this.parser.pos);
		this.parser.pos = this.parser.sourceLength;
	}
	// Parse the block according to the specified type
	var parser = this.parser.wiki.parseText(parseType,text,{defaultType: "text/plain"});
	// If there's no render type, just return the parse tree
	if(!renderType) {
		const voidNode = {
			type: "void",
			children: $tw.utils.isArray(parser.tree) ? parser.tree : [parser.tree],
			parseType: parseType,
			renderType: renderType,
			text: text,
			start: start,
			end: this.parser.pos
		};
		if(openingLineNodes.length > 0) voidNode.openingLineNodes = openingLineNodes;
		return [voidNode];
	} else {
		// Otherwise, render to the rendertype and return in a <PRE> tag
		var widgetNode = this.parser.wiki.makeWidget(parser),
			container = $tw.fakeDocument.createElement("div");
		widgetNode.render(container,null);
		var renderResult = renderType === "text/html" ? container.innerHTML : container.textContent;
		// Use void node to carry important info for typedblock
		const voidNode2 = {
			type: "void",
			children: [{
				type: "element",
				tag: "pre",
				children: [{
					type: "text",
					text: renderResult,
				}]
			}],
			parseType: parseType,
			renderType: renderType,
			text: text,
			start: start,
			end: this.parser.pos
		};
		if(openingLineNodes.length > 0) voidNode2.openingLineNodes = openingLineNodes;
		return [voidNode2];
	}
};
