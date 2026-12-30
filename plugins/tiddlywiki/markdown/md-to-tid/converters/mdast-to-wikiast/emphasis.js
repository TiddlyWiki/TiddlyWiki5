/*\
title: $:/plugins/tiddlywiki/markdown/md-to-tid/converters/rules/emphasis.js
type: application/javascript
module-type: mdast-to-wikiast-rule
\*/

"use strict";

$tw.utils.each({
	em: "italic",
	strong: "bold",
	s: "strikethrough",
	sub: "subscript",
	sup: "superscript",
	ins: "html",
	mark: "html"
},function(rule,tag) {
	const type = tag + "_open";
	exports[type] = {
		type,
		isContainer: true,
		handler(token,context) {
			return {type: "element", tag, rule, children: context.children};
		}
	};
});
