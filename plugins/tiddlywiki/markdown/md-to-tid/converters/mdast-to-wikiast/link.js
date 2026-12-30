/*\
title: $:/plugins/tiddlywiki/markdown/md-to-tid/converters/mdast-to-wikiast/link.js
type: application/javascript
module-type: mdast-to-wikiast-rule
\*/

"use strict";

function element(tag,values,children) {
	const attributes = Object.create(null), orderedAttributes = [];
	$tw.utils.each(values,function(value,name) {
		if(value !== null) {
			attributes[name] = {name, type: "string", value};
			orderedAttributes.push(attributes[name]);
		}
	});
	return {type: "element", tag, attributes, orderedAttributes, children, rule: "html"};
}

exports.link = {
	type: "link_open",
	isContainer: true,
	handler(token,context) {
		const children = context.children,
			internal = token.attrGet("to") !== null,
			target = token.attrGet(internal ? "to" : "href"),
			title = token.attrGet(internal ? "tooltip" : "title"),
			node = internal ? element("$link",{to: target, tooltip: title},children) :
				element("a",{href: target, title},children);
		// Prefer pretty links for plain labels, even though they omit the optional title.
		if(children.length === 1 && children[0].type === "text") {
			const text = children[0].text;
			if(token.markup === "autolink") {
				return {type: "text", text: target};
			}
			if(text && !text.includes("|") && !text.includes("]]") && !target.includes("]]") &&
				(internal !== $tw.utils.isLinkExternal(target) || token.markup === "tw_prettyextlink")) {
				node.rule = token.markup === "tw_prettyextlink" ? "prettyextlink" : "prettylink";
			}
		}
		return node;
	}
};

exports.image = {
	type: "image",
	handler(token) {
		const source = token.attrGet("source") || token.attrGet("src") || "",
			title = token.attrGet("tooltip") || token.attrGet("title"),
			alt = token.content;
		if(!source || source.includes("]") || source.includes("|") || source !== source.trim()) {
			const node = element("$image",{source, alt, tooltip: title});
			node.isSelfClosing = true;
			return node;
		}
		const useAlt = title || alt.includes("|") || alt.includes("]");
		const node = element("img",{source, alt: useAlt ? alt : null, tooltip: useAlt ? title : alt || null});
		node.rule = "image";
		return node;
	}
};
