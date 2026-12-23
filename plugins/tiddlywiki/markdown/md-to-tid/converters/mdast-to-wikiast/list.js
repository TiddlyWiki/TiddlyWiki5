/*\
title: $:/plugins/tiddlywiki/markdown/md-to-tid/converters/rules/list.js
type: application/javascript
module-type: mdast-to-wikiast-rule
\*/

"use strict";

// WikiText list markers cannot express a starting number or multiple paragraphs.
function useHtml(node) {
	node.rule = "html";
	node.isBlock = false;
	node.children.forEach(function(child) {
		if(child.rule === "parseblock" || child.rule === "list" || ["li","dt","dd"].includes(child.tag)) {
			useHtml(child);
		}
	});
}

function finishList(node) {
	if(node.orderedAttributes.length || node.children.some((item) => item.children.filter((child) => child.rule === "parseblock").length > 1 ||
		item.children.some((child) => child.isBlock && child.rule === "html"))) {
		useHtml(node);
		node.isBlock = true;
	}
}

$tw.utils.each({
	bullet_list: "ul", ordered_list: "ol", list_item: "li",
	dl: "dl", dt: "dt", dd: "dd",
	footnote_block: "ol", footnote: "li"
},function(tag,name) {
	const list = ["ul","ol","dl"].includes(tag);
	exports[name] = {
		type: name + "_open",
		isContainer: true,
		handler(token) {
			const node = {type: "element", tag, children: [], orderedAttributes: []};
			if(list) {
				node.rule = "list";
			}
			if(token.attrGet("start")) {
				node.orderedAttributes.push({name: "start", type: "string", value: token.attrGet("start")});
			}
			return node;
		},
		finish: list ? finishList : null
	};
});

exports.reference = {
	type: "footnote_ref",
	handler(token) {
		return {type: "text", text: "^^[" + (token.meta.id + 1) + "]^^"};
	}
};
