/*\
title: test-background-actions.js
type: application/javascript
tags: [[$:/tags/test-spec]]

Tests for the background action dispatcher.

These are JS specs because wikitext data tests run in a wiki that has no background action dispatcher.

\*/

"use strict";

describe("Background action dispatcher", function() {

	const FILTER = "[tag[watched]]";
	const OTHER_FILTER = "[tag[other]]";

	let wiki, evaluations, log;

	beforeEach(function() {
		wiki = $tw.test.wiki();
		evaluations = Object.create(null);
		const filterTiddlers = wiki.filterTiddlers;
		wiki.filterTiddlers = function(filterString, ...args) {
			evaluations[filterString] = (evaluations[filterString] || 0) + 1;
			return filterTiddlers.call(this, filterString, ...args);
		};
		const filterTracker = new $tw.FilterTracker(wiki);
		wiki.addEventListener("change", (changes) => filterTracker.handleChangeEvent(changes));
		new $tw.BackgroundActionDispatcher(filterTracker, wiki);
		log = spyOn(console, "log");
	});

	// Make changes and wait for the resulting change event to be dispatched
	function change(fn) {
		evaluations = Object.create(null);
		log.calls.reset();
		fn();
		return new Promise((resolve) => { $tw.utils.nextTick(resolve); });
	}

	// Titles of the action tiddlers that ran, in order
	function fired() {
		return log.calls.allArgs().filter((args) => args[0] === "Processing background action").map((args) => args[1]);
	}

	function addAction(title, filter, fields) {
		wiki.addTiddler(Object.assign({title, tags: "$:/tags/BackgroundAction", "track-filter": filter, text: ""}, fields));
	}

	function addMember(title, tag = "watched") {
		wiki.addTiddler({title, tags: tag});
	}

	it("should evaluate a shared filter once per change", async function() {
		await change(() => { addAction("A", FILTER); addAction("B", FILTER); addAction("C", OTHER_FILTER); });
		await change(() => wiki.addTiddler({title: "unrelated"}));
		expect(evaluations[FILTER]).toBe(1);
		expect(evaluations[OTHER_FILTER]).toBe(1);
		expect(fired()).toEqual([]);
	});

	it("should run the actions of every subscriber, in the order they were added", async function() {
		await change(() => { addAction("A", FILTER); addAction("B", OTHER_FILTER); addAction("C", FILTER); });
		await change(() => { addMember("m1"); addMember("o1", "other"); });
		expect(fired()).toEqual(["A", "B", "C"]);
	});

	it("should run actions once for a subscriber joining a filter that has results", async function() {
		await change(() => { addMember("m1"); addAction("A", FILTER); });
		expect(fired()).toEqual(["A"]);
		await change(() => addAction("B", FILTER));
		expect(fired()).toEqual(["B"]);
	});

	it("should not run actions for a subscriber joining as the last result leaves", async function() {
		await change(() => { addMember("m1"); addAction("A", FILTER); });
		await change(() => { wiki.deleteTiddler("m1"); addAction("B", FILTER); });
		expect(fired()).toEqual(["A"]);
	});

	it("should run only the edited subscriber again when an action tiddler is edited", async function() {
		await change(() => { addMember("m1"); addAction("A", FILTER); addAction("B", FILTER); });
		await change(() => addAction("A", FILTER, {text: " "}));
		expect(fired()).toEqual(["A"]);
	});

	it("should keep a shared filter until its last subscriber is removed", async function() {
		await change(() => { addAction("A", FILTER); addAction("B", FILTER); });
		await change(() => wiki.deleteTiddler("A"));
		await change(() => addMember("m1"));
		expect(fired()).toEqual(["B"]);
		await change(() => wiki.deleteTiddler("B"));
		await change(() => addMember("m2"));
		expect(evaluations[FILTER]).toBeUndefined();
		expect(fired()).toEqual([]);
	});

	it("should move a subscriber whose track-filter changes", async function() {
		await change(() => { addAction("A", FILTER); addAction("B", FILTER); });
		await change(() => addAction("A", OTHER_FILTER));
		await change(() => addMember("m1"));
		expect(fired()).toEqual(["B"]);
		await change(() => addMember("o1", "other"));
		expect(fired()).toEqual(["A"]);
	});

	it("should apply the platforms field to each subscriber separately", async function() {
		await change(() => { addAction("A", FILTER, {platforms: "browser"}); addAction("B", FILTER, {platforms: "node"}); });
		await change(() => addMember("m1"));
		expect(fired()).toEqual([$tw.browser ? "A" : "B"]);
	});

});
