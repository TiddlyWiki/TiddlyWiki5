/*\
title: $:/plugins/tiddlywiki/markdown/md-to-tid/converters/rules/footnote.js
type: application/javascript
module-type: mdast-to-wikiast-rule
\*/

"use strict";

// Match the Markdown preview's numbering. Qualify at render time so that
// different tiddlers in the story can each have a footnote numbered one.
function referenceId(meta) {
	return "fnref" + (meta.id + 1) + (meta.subId ? ":" + meta.subId : "");
}

function link(target,id,label) {
	const anchor = id ? ' id=<<qualify "#' + id + '">>' : "";
	return '<a href=<<qualify "##' + target + '">>' + anchor + ">" + label + "</a>";
}

exports.reference = {
	type: "footnote_ref",
	handler(token) {
		const number = token.meta.id + 1;
		return {type: "text", text: "^^" + link("fn" + number,referenceId(token.meta),"[" + number + "]") + "^^"};
	}
};

exports.note = {
	type: "footnote_open",
	isContainer: true,
	handler() {
		return {type: "element", tag: "li"};
	},
	finish(node,contents) {
		// Put the target on the first return link to keep native # list syntax.
		const links = contents.filter((token) => token.type === "footnote_anchor").map(function(token,index) {
			const id = index === 0 ? "fn" + (token.meta.id + 1) : "";
			return link(referenceId(token.meta),id,"↥\uFE0E");
		});
		const first = node.children[0],
			children = first && first.rule === "parseblock" ? first.children : node.children;
		children.unshift({type: "text", text: links.join(" ") + " "});
	}
};
