/*\
title: test-messaging-subscriber.js
type: application/javascript
tags: [[$:/tags/test-spec]]

Tests the target origin of subscription requests

\*/

"use strict";

describe("Messaging subscriber", function() {

	const messaging = require("$:/core/modules/utils/messaging.js");

	// Subscribe to a stand-in window and return the arguments of the request it was sent
	function subscribe(targetOrigin) {
		const target = jasmine.createSpyObj("target",["postMessage"]);
		new messaging.BrowserMessagingSubscriber({
			target: target,
			type: "TEST",
			targetOrigin: targetOrigin
		});
		return target.postMessage.calls.mostRecent().args;
	}

	it("should allow any target origin by default", function() {
		if(!$tw.browser) { pending("browser-only: requires MessageChannel"); return; }
		const args = subscribe();
		expect(args[0]).toEqual({verb: "SUBSCRIBE", to: "TEST"});
		expect(args[1]).toBe("*");
	});

	it("should send the request to the given target origin only", function() {
		if(!$tw.browser) { pending("browser-only: requires MessageChannel"); return; }
		expect(subscribe("https://wiki.example")[1]).toBe("https://wiki.example");
	});

});
