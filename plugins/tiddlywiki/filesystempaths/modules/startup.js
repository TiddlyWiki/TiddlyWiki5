/*\
title: $:/plugins/tiddlywiki/filesystempaths/startup.js
type: application/javascript
module-type: startup

Records the tiddlers the wiki starts with

\*/

"use strict";

exports.name = "filesystempaths";
exports.after = ["load-modules"];
exports.synchronous = true;

exports.startup = function() {
	require("$:/plugins/tiddlywiki/filesystempaths/filepath.js").recordExisting($tw.wiki);
};
