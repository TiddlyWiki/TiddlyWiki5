/*\
title: $:/core/modules/startup/messaging-trust.js
type: application/javascript
module-type: startup

Decides which windows may subscribe to the messages published by the wiki

\*/

"use strict";

// Export name and synchronous status
exports.name = "messaging-trust";
exports.platforms = ["browser"];
exports.after = ["load-modules"];
exports.before = ["startup"];
exports.synchronous = true;

var isSameOrigin = require("$:/core/modules/utils/messaging.js").isSameOrigin;

var TRUSTED_ORIGINS_TITLE = "$:/config/Messaging/TrustedOrigins";

/*
Returns a function that tests whether the sender of a subscription request may receive the content of the wiki
Trusted origins are read once at startup

wiki: Wiki holding the list of trusted origins. An entry of "*" trusts every window, including those with an opaque origin
win: Window that receives the requests, defaults to the current window
*/
exports.createTrustCheck = function(wiki,win) {
	win = win || window;
	var trustedOrigins = $tw.utils.parseStringArray(wiki.getTiddlerText(TRUSTED_ORIGINS_TITLE,"")) || [],
		trustAll = trustedOrigins.indexOf("*") !== -1,
		refusedOrigins = Object.create(null);
	if(trustAll) {
		$tw.utils.log("Warning: " + TRUSTED_ORIGINS_TITLE + " contains *, so any window can capture the content of this wiki");
	}
	return function(event) {
		if(trustAll) {
			return true;
		}
		var origin = event.origin,
			isOpaque = origin === "null";
		// The same origin as the wiki
		if(isSameOrigin(event,win)) {
			return true;
		}
		// An origin listed by the user
		if(!isOpaque && trustedOrigins.indexOf(origin) !== -1) {
			return true;
		}
		// For a local file, only the window that framed or opened it
		if(win.location.protocol === "file:" && (isOpaque || origin === "file://") && event.source && (event.source === win.parent || event.source === win.opener)) {
			return true;
		}
		if(!refusedOrigins[origin]) {
			refusedOrigins[origin] = true;
			$tw.utils.log("Refused a subscription from the untrusted origin " + origin + ", see " + TRUSTED_ORIGINS_TITLE);
		}
		return false;
	};
};

exports.startup = function() {
	// Set this up before the publishers are created, so that no window can subscribe before the setting is read
	$tw.utils.isTrustedSubscriber = exports.createTrustCheck($tw.wiki);
};
