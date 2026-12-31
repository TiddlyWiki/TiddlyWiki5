/*\
title: test-messaging-trust.js
type: application/javascript
tags: [[$:/tags/test-spec]]

Tests which windows may subscribe to the messages published by the wiki

\*/

"use strict";

describe("Messaging trust", function() {

	var messaging = require("$:/core/modules/utils/messaging.js"),
		trust = require("$:/core/modules/startup/messaging-trust.js");

	// Stand-ins for the window that receives the subscription request
	function makeWindow(protocol,origin) {
		var win = {location: {protocol: protocol}, origin: origin};
		win.parent = {name: "parent"};
		win.opener = {name: "opener"};
		return win;
	}

	function makeWiki(trustedOrigins) {
		var wiki = new $tw.Wiki();
		if(trustedOrigins !== undefined) {
			wiki.addTiddler({title: "$:/config/Messaging/TrustedOrigins", text: trustedOrigins});
		}
		return wiki;
	}

	function isTrusted(origin,source,win,trustedOrigins) {
		return trust.createTrustCheck(makeWiki(trustedOrigins),win)({origin: origin, source: source});
	}

	beforeEach(function() {
		spyOn($tw.utils,"log");
	});

	describe("for a wiki served over HTTP", function() {
		var win = makeWindow("https:","https://wiki.example");

		it("should trust the same origin", function() {
			expect(isTrusted("https://wiki.example",win.parent,win)).toBe(true);
		});

		it("should refuse other origins, including the parent and opener", function() {
			expect(isTrusted("https://other.example",win.parent,win)).toBe(false);
			expect(isTrusted("http://wiki.example",win.opener,win)).toBe(false);
			expect(isTrusted("https://wiki.example:8443",win.parent,win)).toBe(false);
			expect(isTrusted("null",win.parent,win)).toBe(false);
			expect(isTrusted("file://",win.parent,win)).toBe(false);
		});

		it("should trust listed origins", function() {
			var list = "https://one.example  https://two.example:8080";
			expect(isTrusted("https://one.example",win.parent,win,list)).toBe(true);
			expect(isTrusted("https://two.example:8080",null,win,list)).toBe(true);
			expect(isTrusted("https://two.example",win.parent,win,list)).toBe(false);
		});

		it("should not support patterns or partial matches", function() {
			expect(isTrusted("https://host.example",win.parent,win,"https://*")).toBe(false);
			expect(isTrusted("https://host.example",win.parent,win,"*.example")).toBe(false);
			expect(isTrusted("https://host.example",win.parent,win,"**")).toBe(false);
			expect(isTrusted("https://host.example",win.parent,win,"https://*.example")).toBe(false);
			expect(isTrusted("https://host.example",win.parent,win,"https://host.example/")).toBe(false);
			expect(isTrusted("https://host.example",win.parent,win,"https://host.example.org")).toBe(false);
		});

		it("should ignore a listed null origin", function() {
			expect(isTrusted("null",win.parent,win,"null")).toBe(false);
		});

		it("should refuse everything when the wiki has an opaque origin", function() {
			var sandboxed = makeWindow("https:","null");
			expect(isTrusted("null",sandboxed.parent,sandboxed)).toBe(false);
		});
	});

	describe("for a wiki loaded from a file", function() {
		var win = makeWindow("file:","null");

		it("should trust the parent and opener when they are local", function() {
			expect(isTrusted("null",win.parent,win)).toBe(true);
			expect(isTrusted("null",win.opener,win)).toBe(true);
			expect(isTrusted("file://",win.parent,win)).toBe(true);
		});

		it("should refuse other local windows, such as a sandboxed iframe", function() {
			expect(isTrusted("null",{},win)).toBe(false);
			expect(isTrusted("file://",{},win)).toBe(false);
			expect(isTrusted("null",null,win)).toBe(false);
		});

		it("should not treat a matching file origin as the same origin", function() {
			var other = makeWindow("file:","file://");
			expect(isTrusted("file://",{},other)).toBe(false);
		});

		it("should refuse a web parent unless it is listed", function() {
			expect(isTrusted("https://host.example",win.parent,win)).toBe(false);
			expect(isTrusted("https://host.example",win.parent,win,"https://host.example")).toBe(true);
		});
	});

	describe("with * in the list", function() {
		const win = makeWindow("https:","https://wiki.example");

		it("should trust every origin, including opaque ones, whoever sent the request", function() {
			["https://other.example","http://other.example:8080","null","file://"].forEach(function(origin) {
				expect(isTrusted(origin,{},win,"*")).toBe(true);
				expect(isTrusted(origin,null,win,"https://one.example *")).toBe(true);
			});
			const local = makeWindow("file:","null");
			expect(isTrusted("null",{},local,"*")).toBe(true);
		});

		it("should warn once when the check is created", function() {
			trust.createTrustCheck(makeWiki("*"),win);
			expect($tw.utils.log.calls.count()).toBe(1);
			expect($tw.utils.log.calls.mostRecent().args[0]).toContain("$:/config/Messaging/TrustedOrigins");
			$tw.utils.log.calls.reset();
			trust.createTrustCheck(makeWiki("https://one.example"),win);
			expect($tw.utils.log).not.toHaveBeenCalled();
		});

	});

	it("should read the trusted origins once, ignoring later changes", function() {
		const wiki = makeWiki("https://one.example"),
			win = makeWindow("https:","https://wiki.example"),
			check = trust.createTrustCheck(wiki,win),
			isTrusted = (origin) => check({origin: origin, source: win.parent});
		expect(isTrusted("https://one.example")).toBe(true);
		wiki.addTiddler({title: "$:/config/Messaging/TrustedOrigins", text: "https://two.example"});
		expect(isTrusted("https://one.example")).toBe(true);
		expect(isTrusted("https://two.example")).toBe(false);
		wiki.deleteTiddler("$:/config/Messaging/TrustedOrigins");
		expect(isTrusted("https://one.example")).toBe(true);
	});

	it("should report each refused origin once", function() {
		const win = makeWindow("https:","https://wiki.example"),
			check = trust.createTrustCheck(makeWiki(),win);
		check({origin: "https://once.example", source: win.parent});
		check({origin: "https://once.example", source: win.parent});
		expect($tw.utils.log.calls.count()).toBe(1);
		expect($tw.utils.log.calls.mostRecent().args[0]).toContain("https://once.example");
		expect($tw.utils.log.calls.mostRecent().args[0]).toContain("$:/config/Messaging/TrustedOrigins");
	});

	it("should be installed for the publishers when the wiki starts", function() {
		if(!$tw.browser) { pending("browser-only: the startup module only runs in the browser"); return; }
		expect(typeof $tw.utils.isTrustedSubscriber).toBe("function");
	});

	describe("publisher", function() {

		// Deliver a subscription request and report whether the publisher accepted it
		function subscribe(publisher,origin) {
			var channel = new MessageChannel();
			window.dispatchEvent(new MessageEvent("message",{
				data: {verb: "SUBSCRIBE", to: publisher.type},
				origin: origin,
				ports: [channel.port2]
			}));
			return publisher.port === channel.port2;
		}

		it("should only accept the same origin by default", function() {
			if(!$tw.browser) { pending("browser-only: requires window events"); return; }
			var publisher = new messaging.BrowserMessagingPublisher({type: "TEST-DEFAULT"});
			expect(subscribe(publisher,"https://other.example")).toBe(false);
			expect(publisher.canSend()).toBe(false);
		});

		it("should keep a trusted subscription when a later request is refused", function() {
			if(!$tw.browser) { pending("browser-only: requires window events"); return; }
			var publisher = new messaging.BrowserMessagingPublisher({
				type: "TEST-KEEP",
				isTrusted: function(event) { return event.origin === "https://good.example"; }
			});
			expect(subscribe(publisher,"https://good.example")).toBe(true);
			var port = publisher.port;
			expect(subscribe(publisher,"https://bad.example")).toBe(false);
			expect(publisher.port).toBe(port);
			publisher.close();
		});
	});

});
