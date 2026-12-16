/*\
title: $:/core/modules/filters/tag.js
type: application/javascript
module-type: filteroperator

Filter operator for checking for the presence of a tag

\*/

"use strict";

/*
Check the stored tiddler, which costs the same however many tiddlers carry the tag
*/
function hasStoredTag(wiki,title,tag) {
	const tiddler = wiki.getTiddler(title);
	return !!tiddler && tiddler.hasTag(tag);
}

/*
Export our filter function
*/
exports.tag = function(source,operator,options) {
	var results = [],indexedResults;
	if((operator.suffix || "").toLowerCase() === "strict" && !operator.operand) {
		// New semantics:
		// Always return copy of input if operator.operand is missing
		source(function(tiddler,title) {
			results.push(title);
		});
	} else {
		// Old semantics:
		if(operator.prefix === "!") {
			// Returns a copy of the input if operator.operand is missing
			source(function(tiddler,title) {
				if(!hasStoredTag(options.wiki,title,operator.operand)) {
					results.push(title);
				}
			});
		} else {
			// Returns empty results if operator.operand is missing
			if(source.byTag) {
				indexedResults = source.byTag(operator.operand);
				if(indexedResults) {
					return indexedResults;
				}
			} else {
				source(function(tiddler,title) {
					if(hasStoredTag(options.wiki,title,operator.operand)) {
						results.push(title);
					}
				});
				results = options.wiki.sortByList(results,operator.operand);
			}
		}
	}
	return results;
};
