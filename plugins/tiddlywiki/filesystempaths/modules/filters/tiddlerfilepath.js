/*\
title: $:/plugins/tiddlywiki/filesystempaths/modules/filters/tiddlerfilepath.js
type: application/javascript
module-type: filteroperator

[<title>tiddlerfilepath[editions/tw5.com/tiddlers]] gives the file path a Node.js save would use.
[<title>tiddlerfilepath:conflict[]] gives an existing folder that differs from the computed one only in letter case.
[<title>tiddlerfilepath:new[editions/tw5.com/tiddlers],<tags>] gives the path of a tiddler not yet created.
[<title>tiddlerfilepath:rule[]] gives what decides the path: "pinned", "collection", "default" or "<line>: <rule>" from $:/config/FileSystemPaths.

\*/

"use strict";

const filepath = require("$:/plugins/tiddlywiki/filesystempaths/filepath.js");

exports.tiddlerfilepath = function(source,operator,options) {
	const wiki = options.wiki,
		base = operator.operand || "",
		results = [];
	source((tiddler,title) => {
		if(operator.suffix === "new") {
			const draft = new $tw.Tiddler({title: title, tags: (operator.operands && operator.operands[1]) || ""});
			results.push(filepath.joinPath(base,filepath.computePath(draft,filepath.overlayWiki(wiki,draft))));
			return;
		}
		tiddler = tiddler || wiki.getTiddler(title);
		if(!tiddler) {
			return;
		}
		if(operator.suffix === "rule") {
			const match = filepath.matchingRule(tiddler,wiki);
			results.push(match.how === "rule" ? match.line + ": " + match.rule : match.how);
			return;
		}
		const computed = filepath.computePath(tiddler,wiki);
		if(operator.suffix === "conflict") {
			const conflict = filepath.findCaseConflict(computed,wiki);
			if(conflict) {
				results.push(conflict);
			}
		} else {
			results.push(filepath.joinPath(base,computed));
		}
	});
	return results;
};
