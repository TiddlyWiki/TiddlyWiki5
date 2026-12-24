/*\
title: test-filter-tracker.js
type: application/javascript
tags: [[$:/tags/test-spec]]

Tests the FilterTracker class.

\*/

"use strict";

describe("FilterTracker", function() {

	function setup(list) {
		const wiki = new $tw.Wiki(),
			log = [];
		const setList = (titles) => wiki.addTiddler({title: "List", list: titles});
		setList(list);
		const tracker = new $tw.FilterTracker(wiki);
		// "list[]" removes duplicates, so repeat the run to produce them
		const id = tracker.track({
			filterString: "[list[List]] =[list[Extra]]",
			fnEnter: (title) => { log.push("enter " + title); return "value " + title; },
			fnLeave: (title, value) => { log.push("leave " + title + " " + value); },
			fnChange: (title, value) => { log.push("change " + title + " " + value); },
			fnProcess: () => { log.push("process"); }
		});
		const run = (changes = {}) => {
			log.length = 0;
			tracker.handleChangeEvent(changes);
			return log.slice();
		};
		return {wiki, tracker, id, log, setList, run};
	}

	it("should report entries in the order of repeated pushTop() calls", function() {
		const {wiki, log, setList, run} = setup("");
		expect(log).toEqual([]);
		wiki.addTiddler({title: "Extra", list: "A C"});
		setList("A B C D");
		const expected = [];
		["A", "B", "C", "D", "A", "C"].forEach((title) => $tw.utils.pushTop(expected, title));
		expect(run()).toEqual(expected.map((title) => "enter " + title).concat("process"));
	});

	it("should report entries, departures and changes across cycles", function() {
		const {log, setList, run} = setup("A B C");
		expect(log).toEqual(["enter A", "enter B", "enter C"]);
		expect(run()).toEqual(["process"]);
		setList("B C D");
		expect(run({A: {}, B: {}})).toEqual(["enter D", "leave A value A", "change B value B", "process"]);
		expect(run({A: {}, D: {}})).toEqual(["change D value D", "process"]);
		setList("");
		expect(run()).toEqual(["leave B value B", "leave C value C", "leave D value D", "process"]);
		setList("A");
		expect(run()).toEqual(["enter A", "process"]);
	});

	it("should not report entries or departures for reorders and duplicates", function() {
		const {wiki, setList, run} = setup("A B");
		setList("B A");
		expect(run()).toEqual(["process"]);
		wiki.addTiddler({title: "Extra", list: "B"});
		expect(run()).toEqual(["process"]);
		setList("A");
		expect(run()).toEqual(["process"]);
		// Departures follow the deduplicated order of the previous results: A then B
		wiki.addTiddler({title: "Extra", list: ""});
		setList("");
		expect(run()).toEqual(["leave A value A", "leave B value B", "process"]);
	});

	it("should handle titles that match Object.prototype properties", function() {
		const titles = ["constructor", "toString", "hasOwnProperty", "__proto__"],
			{log, setList, run} = setup(titles.join(" "));
		expect(log).toEqual(titles.map((title) => "enter " + title));
		expect(run({constructor: {}})).toEqual(["change constructor value constructor", "process"]);
		setList("");
		expect(run()).toEqual(titles.map((title) => "leave " + title + " value " + title).concat("process"));
	});


});
