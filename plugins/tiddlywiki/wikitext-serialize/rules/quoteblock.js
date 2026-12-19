/*\
title: $:/plugins/tiddlywiki/wikitext-serialize/rules/quoteblock.js
type: application/javascript
module-type: wikiruleserializer
\*/

"use strict";

exports.name = "quoteblock";

exports.serialize = function (tree,serialize) {
	var result = [];
	if(tree.type === "element" && tree.tag === "blockquote") {
		// Exclude built-in tc-quote class; only emit user-defined classes
		const userClasses = (tree.attributes && tree.attributes.class ? tree.attributes.class.value : "").split(" ").filter(function(c) {
			return c && c !== "tc-quote";
		});
		const classStr = userClasses.length > 0 ? userClasses.map(function(c) { return "." + c; }).join("") : "";
		// Separate opening cite, body, and closing cite
		let openCite = "", closeCite = "";
		const bodyChildren = [];
		tree.children.forEach(function (child) {
			if(child.type === "element" && child.tag === "cite") {
				if(bodyChildren.length === 0) {
					openCite = serialize(child.children).trim();
				} else {
					closeCite = serialize(child.children).trim();
				}
			} else {
				bodyChildren.push(child);
			}
		});
		result.push("<<<" + classStr + (openCite ? " " + openCite : ""));
		bodyChildren.forEach(function (child,index) {
			if(child.type === "element" && child.tag === "p") {
				result.push(serialize(child.children).trim());
				if(bodyChildren[index + 1] && bodyChildren[index + 1].tag === "blockquote") {
					result.push("");
				}
			} else if(child.type === "element" && child.tag === "blockquote") {
				result.push(exports.serialize(child,serialize).trim().replace(/^(<<<+)/gm,"<$1"),"");
			} else if(child.type === "text" && child.text.trim()) {
				result.push(child.text.trim());
			}
		});
		result.push("<<<" + (closeCite ? " " + closeCite : ""));
	}
	return result.join("\n") + "\n\n";
};
