/*\
title: $:/core/modules/utils/upgrade-check.js
type: application/javascript
module-type: utils

Checks on the upgraded wiki that an upgrade page returns to its host

\*/

"use strict";

/*
Check the HTML of an upgraded wiki, returning null if it is acceptable and otherwise the reason it is not: "not-a-wiki", "older" or "not-encrypted". Options are:
version: the version of the wiki that was upgraded
encrypted: true if the upgraded wiki must be encrypted
*/
exports.checkUpgradedWiki = function(text,options) {
	// A partial file has no closing tag
	if(typeof text !== "string" || !/<\/html>\s*$/i.test(text)) {
		return "not-a-wiki";
	}
	const version = /<meta name="tiddlywiki-version" content="([^"]*)"/.exec(text),
		hasPlainStore = text.indexOf("<script class=\"tiddlywiki-tiddler-store\" type=\"application/json\">") !== -1,
		hasEncryptedStore = !!$tw.utils.extractEncryptedStoreArea(text);
	if(!version || !$tw.utils.parseVersion(version[1]) || !(hasPlainStore || hasEncryptedStore)) {
		return "not-a-wiki";
	}
	if(!$tw.utils.checkVersions(version[1],options.version)) {
		return "older";
	}
	if(options.encrypted && (!hasEncryptedStore || hasPlainStore)) {
		return "not-encrypted";
	}
	return null;
};
