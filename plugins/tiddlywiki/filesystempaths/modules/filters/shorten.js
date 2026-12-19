/*\
title: $:/plugins/tiddlywiki/filesystempaths/modules/filters/shorten.js
type: application/javascript
module-type: filteroperator

[<title>shorten[150],[_config]] gives "_config/<title>", for use in $:/config/FileSystemPaths.
A title over 150 characters with at least three segments gives "_config/<first>/<second>/<hash of the title>/<last>".

\*/

"use strict";

exports.shorten = function(source,operator,options) {
	var results = [],
		threshold = parseInt(operator.operand,10) || 150,
		prefix = (operator.operands && operator.operands[1]) || "";
	if(prefix && prefix.charAt(prefix.length - 1) !== "/") {
		prefix = prefix + "/";
	}
	source(function(tiddler,title) {
		if(typeof title !== "string" || title.length === 0) {
			return;
		}
		if(title.length <= threshold) {
			results.push(prefix + title);
			return;
		}
		var segments = title.split("/");
		if(segments.length < 3) {
			results.push(prefix + title);
			return;
		}
		var t1 = segments[0],
			t2 = segments[1],
			last = segments[segments.length - 1],
			hash = $tw.utils.sha256(title,{length: 10});
		results.push(prefix + t1 + "/" + t2 + "/" + hash + "/" + last);
	});
	return results;
};
