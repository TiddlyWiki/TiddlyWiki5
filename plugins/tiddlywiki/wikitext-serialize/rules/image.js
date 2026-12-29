/*\
title: $:/plugins/tiddlywiki/wikitext-serialize/rules/image.js
type: application/javascript
module-type: wikiruleserializer
\*/

"use strict";

exports.name = "image";

exports.serialize = function(tree,serialize) {
	const attributes = tree.attributes,
		options = ["width","height","alt"].filter((name) => attributes[name]).map((name) => $tw.utils.serializeAttribute(attributes[name]));
	let tooltip = attributes.tooltip ? attributes.tooltip.value : "";
	if(tooltip && (tooltip.includes("|") || tooltip.includes("]") || tooltip !== tooltip.trim())) {
		options.push($tw.utils.serializeAttribute(attributes.tooltip));
		tooltip = "";
	}
	return "[img" + (options.length ? " " + options.join(" ") + " " : "") +
		"[" + (tooltip ? tooltip + "|" : "") + attributes.source.value + "]]";
};
