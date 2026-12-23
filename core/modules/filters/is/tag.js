/*\
title: $:/core/modules/filters/is/tag.js
type: application/javascript
module-type: isfilteroperator

Filter function for [is[tag]]

\*/

"use strict";

/*
Export our filter function
*/
exports.tag = function(source,prefix,options) {
	var results = [],
		tagIndexer = options.wiki.getIndexer("TagIndexer"),
		// The tag map is rebuilt after every write, so only use it if the indexer is not available
		tagMap = tagIndexer ? null : options.wiki.getTagMap(),
		isTag = function(title) {
			return tagIndexer ? tagIndexer.hasTag(title) : $tw.utils.hop(tagMap,title);
		};
	if(prefix === "!") {
		source(function(tiddler,title) {
			if(!isTag(title)) {
				results.push(title);
			}
		});
	} else {
		source(function(tiddler,title) {
			if(isTag(title)) {
				results.push(title);
			}
		});
	}
	return results;
};
