/*\
title: $:/core/modules/filters/in-tree-of.js
type: application/javascript
module-type: filteroperator

Filter operator for checking if tiddlers are in a tree with a specified root.

By default (no second operand), uses the tag hierarchy (getTiddlersWithTag).
A second operand `,[fieldname]` specifies an alternative field whose value is treated
as the list of children for each node (e.g. `,[list]` uses the `list` field).

The optional `:inclusive` suffix also matches the root tiddler itself.
Prefixing with `!` inverts the result, returning only those tiddlers NOT in the tree.

Syntax examples:
  [in-tree-of[root]]                      -- tag tree rooted at "root"
  [in-tree-of:inclusive[root]]            -- tag tree, root itself included
  [in-tree-of[root],[list]]               -- list-field tree
  [in-tree-of:inclusive[root],[list]]     -- list-field tree, root itself included
  [in-tree-of[root],<fieldVar>]           -- field name from variable
  [in-tree-of[root],{Config!!treeField}]  -- field name from tiddler field

\*/

"use strict";

exports["in-tree-of"] = function(source,operator,options) {
	const rootTiddler = operator.operands[0];
	// Second operand (optional): the field name to use as tree edges.
	// Empty / absent means use the tag tree (getTiddlersWithTag).
	const fieldName = operator.operands[1] || "";
	// With the `:inclusive` suffix, the root tiddler itself is included in results if it appears in input
	const isInclusive = operator.suffix === "inclusive";
	// With the `!` prefix, output tiddlers that are NOT in the tree instead
	const isNotInTree = operator.prefix === "!";

	const sourceTitles = [];
	let firstTiddler;

	source((tiddler,title) => {
		sourceTitles.push(title);
		if(firstTiddler === undefined) {
			firstTiddler = tiddler;
		}
	});

	// Single-input fast path (optimised for cascade / fileSystemPath usage):
	// When there is exactly one input and we are not inverting, check membership
	// directly without building the full descendant Set.
	if(sourceTitles.length === 1 && !isNotInTree) {
		const theOnlyTiddlerTitle = sourceTitles[0];
		// A root is never its own descendant, even if it references itself or appears in a cycle
		if(theOnlyTiddlerTitle === rootTiddler) {
			return isInclusive ? [theOnlyTiddlerTitle] : [];
		}
		if(fieldName) {
			// Field-tree fast path: check whether the root tiddler's field directly lists the input
			const rootTiddlerObj = options.wiki.getTiddler(rootTiddler);
			if(rootTiddlerObj) {
				const rootChildren = $tw.utils.parseStringArray(rootTiddlerObj.fields[fieldName]) || [];
				if(rootChildren.includes(theOnlyTiddlerTitle)) {
					return [theOnlyTiddlerTitle];
				}
			}
		} else {
			// Tag-tree fast path: check whether the input is directly tagged with the root
			if(firstTiddler && firstTiddler.fields && firstTiddler.fields.tags &&
					firstTiddler.fields.tags.includes(rootTiddler)) {
				return [theOnlyTiddlerTitle];
			}
		}
	}

	// Retrieve the full Set of descendants (cached inside getTreeDescendants)
	const descendants = $tw.utils.getTreeDescendants(options.wiki,rootTiddler,fieldName || undefined);

	return sourceTitles.filter((title) => {
		const isInTree = descendants.has(title) || (isInclusive && title === rootTiddler);
		return isNotInTree ? !isInTree : isInTree;
	});
};
