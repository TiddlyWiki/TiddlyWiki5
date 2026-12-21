/*\
title: $:/core/modules/parsers/wikiparser/rules/anchor.js
type: application/javascript
module-type: wikirule

Inline rule for anchor syntax. Matches ` ^id` at the end of a line and
produces an anchor node with `name: "true"` — a "name anchor".

Name anchors consume the `^id` text so it does not appear in rendered
output. Once the tree is complete, `finishTree()`
finds these name anchors and wraps the enclosing block in a "target
anchor" container.

The name anchor also serves as the serialization source — the anchor
serializer outputs ` ^id` for name anchors and is transparent for
target anchors.

\*/

"use strict";

exports.name = "anchor";
exports.types = {inline: true};

exports.init = function(parser) {
	this.parser = parser;
	// Match " ^id" at the end of a line (or at end of string).
	// The id is any non-whitespace sequence not containing ^.
	// Requires at least one horizontal whitespace char before ^.
	this.matchRegExp = /[ \t]\^([^\s\^]+)(?=[ \t]*(?:\r?\n|$))/mg;
};

exports.parse = function() {
	const anchorId = this.match[1];
	// Move past the match
	this.parser.pos = this.matchRegExp.lastIndex;
	// Return a name anchor — an empty anchor node that marks this position.
	return [{
		type: "anchor",
		attributes: {
			id: {type: "string", value: anchorId},
			name: {type: "string", value: "true"}
		},
		children: [],
		isBlock: false
	}];
};

const targetTags = new Set(["p","h1","h2","h3","h4","h5","h6","li","dt","dd","div","blockquote"]);

// Pass the first unclaimed marker up to its nearest block. Visit every
// sibling so that nested blocks can still claim their own markers.
function wrapTargets(nodes) {
	let first;
	for(let i = 0; i < nodes.length; i++) {
		const node = nodes[i];
		if(node.type === "anchor" && node.attributes) {
			if(node.attributes.target) {
				continue;
			}
			if(node.attributes.name && node.attributes.id && !first) {
				first = node.attributes.id.value;
			}
		}
		// Typed block contents belong to a separate parser.
		const children = node.rule === "typedblock" ? undefined : node.children,
			id = (children && wrapTargets(children)) || (node.openingLineNodes && wrapTargets(node.openingLineNodes));
		if(!id) {
			continue;
		}
		if(node.type === "codeblock" || node.type === "void" || (node.type === "element" && targetTags.has(node.tag))) {
			nodes[i] = {
				type: "anchor",
				attributes: {
					id: {type: "string", value: id},
					target: {type: "string", value: "true"}
				},
				children: [node],
				start: node.start,
				end: node.end,
				isBlock: true
			};
		} else if(!first) {
			first = id;
		}
	}
	return first;
}

exports.finishTree = function(tree) {
	wrapTargets(tree);
};
