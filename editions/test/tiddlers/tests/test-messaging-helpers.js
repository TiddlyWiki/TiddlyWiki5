/*\
title: test-messaging-helpers.js
type: application/javascript
tags: [[$:/tags/test-spec]]

Tests the shared helpers for window and port messages

\*/

"use strict";

describe("Messaging helpers", function() {

	const messaging = require("$:/core/modules/utils/messaging.js");

	// A stand-in for a window, so that the sender and origin of a message can be chosen
	function fakeWindow() {
		let listeners = [];
		return {
			addEventListener: function(type,listener) { listeners.push(listener); },
			removeEventListener: function(type,listener) { listeners = listeners.filter((item) => item !== listener); },
			receive: function(event) { listeners.forEach((listener) => listener(event)); }
		};
	}

	function listen(options) {
		const win = fakeWindow(),
			handler = jasmine.createSpy("handler"),
			stop = messaging.listenForMessages(Object.assign({win: win, handlers: {HELLO: handler}},options));
		return {win: win, handler: handler, stop: stop};
	}

	const sender = {},
		hello = {data: {verb: "HELLO"}, source: sender, origin: "https://good.example"};

	it("should pass a message to the handler for its verb", function() {
		const test = listen();
		test.win.receive(hello);
		expect(test.handler).toHaveBeenCalledWith(hello.data,hello,true);
	});

	it("should ignore messages without a verb that has a handler", function() {
		const test = listen();
		[null,undefined,"HELLO",{},{verb: "OTHER"},{verb: "toString"},{verb: ["HELLO"]}].forEach((data) => {
			test.win.receive({data: data});
		});
		expect(test.handler).not.toHaveBeenCalled();
	});

	it("should check the source, given as a window or a function", function() {
		[sender,() => sender].forEach((source) => {
			const test = listen({source: source});
			test.win.receive(Object.assign({},hello,{source: {}}));
			expect(test.handler).not.toHaveBeenCalled();
			test.win.receive(hello);
			expect(test.handler).toHaveBeenCalledTimes(1);
		});
	});

	it("should ignore every message while the expected source does not exist", function() {
		[null,undefined,() => null].forEach((source) => {
			const test = listen({source: source});
			test.win.receive(Object.assign({},hello,{source: null}));
			test.win.receive(hello);
			expect(test.handler).not.toHaveBeenCalled();
		});
	});

	it("should check the origin", function() {
		const test = listen({origin: "https://good.example"});
		test.win.receive(Object.assign({},hello,{origin: "https://bad.example"}));
		expect(test.handler).not.toHaveBeenCalled();
		test.win.receive(hello);
		expect(test.handler).toHaveBeenCalledTimes(1);
	});

	it("should only consult the filter for a message that passes the other checks, and pass on its result", function() {
		const filter = jasmine.createSpy("filter").and.returnValues(null,"match"),
			test = listen({source: sender, filter: filter});
		test.win.receive({data: {verb: "OTHER"}, source: sender});
		test.win.receive(Object.assign({},hello,{source: {}}));
		expect(filter).not.toHaveBeenCalled();
		test.win.receive(hello);
		expect(test.handler).not.toHaveBeenCalled();
		test.win.receive(hello);
		expect(test.handler).toHaveBeenCalledWith(hello.data,hello,"match");
	});

	it("should stop listening when asked", function() {
		const test = listen();
		test.stop();
		test.win.receive(hello);
		expect(test.handler).not.toHaveBeenCalled();
	});

	it("should exchange messages over a port", function() {
		const port = jasmine.createSpyObj("port",["postMessage","close"]),
			handler = jasmine.createSpy("handler"),
			channel = new messaging.BrowserMessagingPort(port,{HELLO: handler});
		port.onmessage({data: null});
		port.onmessage({data: {verb: "OTHER"}});
		expect(handler).not.toHaveBeenCalled();
		port.onmessage({data: {verb: "HELLO"}});
		expect(handler).toHaveBeenCalledTimes(1);
		channel.send({verb: "REPLY"});
		expect(port.postMessage).toHaveBeenCalledWith({verb: "REPLY"});
	});

	it("should send the last message, if there is one, before closing the port", function() {
		const calls = [],
			port = {
				postMessage: (message) => calls.push(message.verb),
				close: () => calls.push("closed")
			};
		new messaging.BrowserMessagingPort(port,{}).close({verb: "BYE"});
		new messaging.BrowserMessagingPort(port,{}).close();
		expect(calls).toEqual(["BYE","closed","closed"]);
	});

});
