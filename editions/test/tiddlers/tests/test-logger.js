/*\
title: test-logger.js
type: application/javascript
tags: [[$:/tags/test-spec]]

Tests for $tw.utils.Logger: the console method and colour each log method uses,
the shared message buffer, and that error objects reach browser consoles intact.

Reproduce in a browser: open any wiki, press F12 and run

	var logger = new $tw.utils.Logger("probe",{colour: "cyan"});
	logger.warn("careful");
	logger.error("Error:",new Error("boom"));
	logger.getBuffer();

The warning shows with the browser's warning style, the error in red with an
expandable stack trace, and the buffer holds one line per call.

\*/

"use strict";

describe("Logger", function() {

	var METHODS = ["log","info","warn","error"];

	function silenceConsole() {
		$tw.utils.each(METHODS,function(method) {
			spyOn(console,method);
		});
	}

	it("should write each message with its console method and to the buffer", function() {
		silenceConsole();
		var logger = new $tw.utils.Logger("probe");
		$tw.utils.each(METHODS,function(method) {
			logger[method]("Saving",method);
			expect(console[method]).toHaveBeenCalledWith("probe:","Saving",method);
		});
		var lines = logger.getBuffer().split("\n");
		expect(lines.length).toBe(5);
		$tw.utils.each(METHODS,function(method,index) {
			expect(lines[index]).toMatch(new RegExp("^\\d{4} \\d\\d \\d\\d \\d\\d:\\d\\d:\\d\\d\\.\\d{3}: Saving " + method + "$"));
		});
		expect(lines[4]).toBe("");
	});

	it("should colour warnings orange and errors red", function() {
		silenceConsole();
		spyOn($tw.utils,"terminalColour").and.returnValue("");
		var logger = new $tw.utils.Logger("probe",{colour: "cyan"}),
			colours = {};
		$tw.utils.each(METHODS,function(method) {
			$tw.utils.terminalColour.calls.reset();
			logger[method]("text");
			colours[method] = $tw.utils.terminalColour.calls.argsFor(0)[0];
		});
		expect(colours).toEqual({log: "cyan", info: "cyan", warn: "brown/orange", error: "red"});
	});

	it("should pass error objects to the console unchanged when there is no terminal colour", function() {
		silenceConsole();
		spyOn($tw.utils,"terminalColour").and.returnValue("");
		var logger = new $tw.utils.Logger("probe"),
			err = new Error("boom");
		logger.error("Error:",err);
		expect(console.error.calls.argsFor(0)[2]).toBe(err);
	});

	it("should write nothing when disabled", function() {
		silenceConsole();
		var logger = new $tw.utils.Logger("probe",{enable: false});
		$tw.utils.each(METHODS,function(method) {
			logger[method]("text");
			expect(console[method]).not.toHaveBeenCalled();
		});
		expect(logger.getBuffer()).toBe("");
	});

	it("should clear the buffer it shares with another logger", function() {
		silenceConsole();
		var main = new $tw.utils.Logger("main"),
			component = new $tw.utils.Logger("component");
		component.setSaveBuffer(main);
		component.log("text");
		expect(main.getBuffer()).not.toBe("");
		component.clearBuffer();
		expect(main.getBuffer()).toBe("");
	});

});
