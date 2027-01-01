/*\
title: $:/core/modules/parsers/wikiparser/rules/list.js
type: application/javascript
module-type: wikirule

Wiki text block rule for lists. For example:

```
* This is an unordered list
* It has two items

# This is a numbered list
## With a subitem
# And a third item

; This is a term that is being defined
: This is the definition of that term
```

Note that lists can be nested arbitrarily:

```
#** One
#* Two
#** Three
#**** Four
#**# Five
#**## Six
## Seven
### Eight
## Nine
```

A CSS class can be applied to a list item as follows:

```
* List item one
*.active List item two has the class `active`
* List item three
```

List types can be switched off individually using the names "list/unordered", "list/ordered", "list/definition" and "list/quote"
The markers before the first one that is switched off still form a list, and the rest of the line is plain text

\*/

/**
 * @typedef {import('../../base.js').ParseTreeAttribute} ParseTreeAttribute
 * @typedef {import('../../base.js').ParseTreeNode} ParseTreeNode
 * @typedef {import('../wikirulebase.js').WikiRuleBase} WikiRuleBase
 * @typedef {import('../../base.js').Parser} Parser
 */

/**
 * A list item element node within a list (`<li>`, `<dt>`, `<dd>`, or `<div>`).
 *
 * @typedef {Object} ParseTreeListItemNode
 * @property {"element"} type
 * @property {"list"} [rule] - The parser only labels the root list
 * @property {"li" | "dt" | "dd" | "div"} tag - List item tag
 * @property {number} start
 * @property {number} end
 * @property {Object} [attributes]
 * @property {ParseTreeAttribute & { type: "string" }} [attributes.class] - CSS classes on this item
 * @property {ParseTreeNode[]} children - Item content nodes
 */

/**
 * A list container element node (`<ul>`, `<ol>`, `<dl>`, or `<blockquote>`).
 *
 * @typedef {Object} ParseTreeListNode
 * @property {"element"} type
 * @property {"list"} rule - Parse rule that generated this node
 * @property {"ul" | "ol" | "dl" | "blockquote"} tag - List container tag
 * @property {number} start
 * @property {number} end
 * @property {ParseTreeListItemNode[]} children - List item nodes
 */

"use strict";

exports.name = "list";
exports.types = {block: true};
exports.flags = ["list/unordered","list/ordered","list/definition","list/quote"];

/**
 * Initialise the list rule with the given parser.
 *
 * @type {(this: WikiRuleBase, parser: Parser) => void}
 */
exports.init = function(parser) {
	this.parser = parser;
	// Regexp to match
	this.matchRegExp = /([\*#;:>]+)/mg;
};

/**
 * Mapping from list marker character to the container and item HTML tags.
 * @type {Record<string, { listTag: "ul" | "ol" | "dl" | "blockquote", itemTag: "li" | "dt" | "dd" | "div", flag: string }>}
 */
var listTypes = {
	"*": {listTag: "ul", itemTag: "li", flag: "list/unordered"},
	"#": {listTag: "ol", itemTag: "li", flag: "list/ordered"},
	";": {listTag: "dl", itemTag: "dt", flag: "list/definition"},
	":": {listTag: "dl", itemTag: "dd", flag: "list/definition"},
	">": {listTag: "blockquote", itemTag: "div", flag: "list/quote"}
};
exports.listTypes = listTypes;

/** @type {(this: WikiRuleBase & {appliedFlags?: string[]}, startPos: number) => number | undefined} */
exports.findNextMatch = function(startPos) {
	// Flags can change after init(), so rebuild the regexp when they do. It only matches the markers that are
	// switched on, which leaves everything from the first other marker to be parsed as the content of the line
	if(this.disabledFlags !== this.appliedFlags) {
		this.appliedFlags = this.disabledFlags;
		const markers = Object.keys(listTypes).filter((marker) => !this.disabledFlags.includes(listTypes[marker].flag));
		this.matchRegExp = new RegExp(`([${$tw.utils.escapeRegExp(markers.join(""))}]+)`,"mg");
	}
	this.matchRegExp.lastIndex = startPos;
	this.match = this.matchRegExp.exec(this.parser.source);
	return this.match ? this.match.index : undefined;
};

/**
 * Parse the most recent list match.
 * Handles arbitrarily nested lists and optional CSS class specifiers on items.
 *
 * @this {WikiRuleBase}
 * @returns {ParseTreeListNode[]} Array containing the root list element node
 */
exports.parse = function() {
	// Array of parse tree nodes for the previous row of the list
	var listStack = [];
	var blankLineBefore = false;
	// Cycle through the items in the list
	while(true) {
		// Match the list marker
		var reMatch = this.matchRegExp;
		reMatch.lastIndex = this.parser.pos;
		var start = this.parser.pos;
		var match = reMatch.exec(this.parser.source);
		if(!match || match.index !== this.parser.pos) {
			break;
		}
		// Check whether the list type of the top level matches
		var listInfo = listTypes[match[0].charAt(0)];
		if(listStack.length > 0 && listStack[0].tag !== listInfo.listTag) {
			break;
		}
		// Move past the list marker
		this.parser.pos = match.index + match[0].length;
		// Walk through the list markers for the current row
		for(var t=0; t<match[0].length; t++) {
			listInfo = listTypes[match[0].charAt(t)];
			// Remove any stacked up element if we can't re-use it because the list type doesn't match
			if(listStack.length > t && listStack[t].tag !== listInfo.listTag) {
				listStack.splice(t,listStack.length - t);
			}
			// Construct the list element or reuse the previous one at this level
			if(listStack.length <= t) {
				var listElement = {
					type: "element",
					tag: listInfo.listTag,
					children: [
						{
							type: "element",
							tag: listInfo.itemTag,
							children: [],
							start: start,
							end: this.parser.pos,
						}
					],
					start: start,
					end: this.parser.pos,
				};
				// Link this list element into the last child item of the parent list item
				if(t) {
					var prevListItem = listStack[t-1].children[listStack[t-1].children.length-1];
					prevListItem.children.push(listElement);
				}
				// Save this element in the stack
				listStack[t] = listElement;
			} else if(t === (match[0].length - 1)) {
				listStack[t].children.push({
					type: "element",
					tag: listInfo.itemTag,
					children: [],
					start: start,
					end: this.parser.pos,
				});
			}
		}
		if(listStack.length > match[0].length) {
			listStack.splice(match[0].length,listStack.length - match[0].length);
		}
		// Process the body of the list item into the last list item
		var classStart = this.parser.pos;
		var lastListChildren = listStack[listStack.length-1].children,
			lastListItem = lastListChildren[lastListChildren.length-1],
			classes = this.parser.parseClasses();
		// Record what only this row knows: its marker string and whether a
		// blank line separated it from the previous row
		lastListItem.rowMarker = match[0];
		if(blankLineBefore) {
			lastListItem.blankLineBefore = true;
		}
		var classEnd = this.parser.pos;
		this.parser.skipWhitespace({treatNewlinesAsNonWhitespace: true});
		var tree = this.parser.parseInlineRun(/(\r?\n)/mg);
		lastListItem.children.push.apply(lastListItem.children,tree);
		lastListItem.end = this.parser.pos;
		listStack[listStack.length-1].end = this.parser.pos;
		if(classes.length > 0) {
			$tw.utils.addClassToParseTreeNode(lastListItem,classes.join(" "));
			lastListItem.attributes.class.start = classStart;
			lastListItem.attributes.class.end = classEnd;
		}
		// Consume any whitespace following the list item
		var trailingStart = this.parser.pos;
		this.parser.skipWhitespace();
		blankLineBefore = /\r?\n[^\S\n\r]*\r?\n/.test(this.parser.source.substring(trailingStart,this.parser.pos));
	}
	// Return the root element of the list
	return [listStack[0]];
};
