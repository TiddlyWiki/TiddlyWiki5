/*\
title: $:/core/modules/filters/checkbox.js
type: application/javascript
module-type: filteroperator

Filter operator for wikitext checkboxes

\*/

"use strict";

const MARKER_REGEXP = /\[[ xX]\]/;

// Read the checkboxes from the parse tree, so the operator finds exactly what renders, and cache them until the tiddler changes
const getCheckboxes = (wiki,title) => wiki.getCacheForTiddler(title,"checkboxes",() => {
	const tiddler = wiki.getTiddler(title),
		text = (tiddler && tiddler.fields.text) || "",
		nodes = [];
	if(!MARKER_REGEXP.test(text)) {
		return [];
	}
	const parser = wiki.parseTiddler(title);
	const walk = (treeNodes,offset) => {
		for(const node of treeNodes || []) {
			if(node.type === "checkbox" && typeof node.end === "number") {
				nodes.push({start: offset + node.start, end: offset + node.end, checked: node.checked});
			}
			// Typed blocks parse their bodies separately, with positions relative to the body.
			walk(node.children,node.rule === "typedblock" ? offset + node.start : offset);
		}
	};
	walk(parser && parser.tree,0);
	nodes.sort((a,b) => a.start - b.start);
	return nodes.map((node,index) => {
		const lineEnd = text.indexOf("\n",node.end),
			next = nodes[index + 1];
		let itemEnd = lineEnd === -1 ? text.length : lineEnd;
		if(next && next.start < itemEnd) {
			itemEnd = next.start;
		}
		return {
			checked: !!node.checked,
			text: text.substring(node.end,itemEnd).trim()
		};
	});
});

exports.checkbox = function(source,operator,options) {
	const results = [],
		invert = operator.prefix === "!",
		state = (operator.operand === "checked" || operator.operand === "unchecked") ? operator.operand : "";
	const matches = (checkbox) => !state || (state === "checked") === checkbox.checked;
	if(operator.suffix === "text") {
		source((tiddler,title) => {
			if(!tiddler) {
				return;
			}
			for(const checkbox of getCheckboxes(options.wiki,title)) {
				if(matches(checkbox) !== invert && checkbox.text) {
					results.push(checkbox.text);
				}
			}
		});
		return results;
	}
	source((tiddler,title) => {
		if(tiddler && getCheckboxes(options.wiki,title).some(matches) !== invert) {
			results.push(title);
		}
	});
	return results;
};
