/*\
title: $:/core/modules/filters/shorten.js
type: application/javascript
module-type: filteroperator

Filter operator that returns a path-safe filesystem location for the input
title, shortening it when it would exceed a maximum length.

Usage:

	[<input>shorten[150],[_config]]

The first operand is the maximum length threshold (default 150). The second
operand is a directory prefix that is prepended to the returned path.

If the input length is at or below the threshold, the result is:

	<prefix>/<input>

If the input is longer than the threshold and contains at least three
slash-separated segments, it is shortened to:

	<prefix>/<t1>/<t2>/<sha256[10]>/<last>

where t1 is the first segment, t2 is the second segment, sha256[10] is the
first 10 hex characters of the SHA-256 hash of the full input (used as a
collision-resistant disambiguator), and last is the final segment. This keeps
the resulting path well below the Windows MAX_PATH limit while preserving
the first two namespace levels and the final identifier for readability.

If the input is long but does not have at least three segments, the
unshortened prefixed path is returned (there is nothing meaningful to shorten).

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
