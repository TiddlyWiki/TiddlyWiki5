/*\
title: test-syncer.js
type: application/javascript
tags: [[$:/tags/test-spec]]

Tests how the syncer handles saves that the sync adaptor refuses. See issue #4742

To see it by hand, run a wiki with the filesystem and tiddlyweb plugins, replace the file of one tiddler with a folder of the same name, then edit this tiddler and another one

\*/

"use strict";

describe("Syncer with refused saves", function() {

	var wiki, syncer, refused, attempts, reads, waiting;

	function createSyncer(errorRetryInterval) {
		wiki = new $tw.Wiki();
		wiki.addTiddler({title: "$:/config/SyncFilter", text: "[!is[system]sort[title]]"});
		syncer = new $tw.Syncer({
			wiki: wiki,
			disableUI: true,
			logging: false,
			taskTimerInterval: 5,
			errorRetryInterval: errorRetryInterval,
			syncadaptor: {
				getTiddlerInfo: function() {
					return {};
				},
				getUpdatedTiddlers: function(syncer,callback) {
					reads++;
					callback(null,{modifications: [], deletions: []});
				},
				saveTiddler: function(tiddler,callback) {
					var title = tiddler.fields.title;
					attempts.push(title);
					callback(refused.indexOf(title) === -1 ? null : "refused",{},"1");
					if(waiting && attempts.length >= waiting.count) {
						waiting.resolve();
						waiting = null;
					}
				}
			}
		});
	}

	// Resolves as soon as the adaptor was asked to save this many times
	function saveAttempts(count) {
		return new Promise(function(resolve) {
			waiting = {count: count, resolve: resolve};
		});
	}

	beforeEach(function() {
		refused = [];
		attempts = [];
		reads = 0;
		waiting = null;
	});

	afterEach(function() {
		// A refused save would be retried for ever and keep Node.js running
		syncer.processTaskQueue = function() {};
		clearTimeout(syncer.taskTimerId);
	});

	// A is refused for good. B has to be saved once, and A has to be retried
	it("should save the other tiddlers and keep retrying the refused one", async function() {
		createSyncer(20);
		refused = ["A"];
		wiki.addTiddler({title: "A"});
		wiki.addTiddler({title: "B"});
		await saveAttempts(5);
		expect(attempts).toEqual(["A","B","A","A","A"]);
	});

	// A and B are both refused. Neither of them may keep the other one from being retried
	it("should take turns when several tiddlers are refused", async function() {
		createSyncer(20);
		refused = ["A","B"];
		wiki.addTiddler({title: "A"});
		wiki.addTiddler({title: "B"});
		await saveAttempts(4);
		expect(attempts).toEqual(["A","B","A","B"]);
	});

	// A is refused, then edited while C is new. C goes first, and A does not wait for the retry interval of an hour
	it("should try an edited tiddler at once, but after the others", async function() {
		createSyncer(60 * 60 * 1000);
		refused = ["A"];
		wiki.addTiddler({title: "A"});
		await saveAttempts(1);
		refused = [];
		wiki.addTiddler({title: "A", text: "edited"});
		wiki.addTiddler({title: "C"});
		await saveAttempts(3);
		expect(attempts).toEqual(["A","C","A"]);
		expect(syncer.isDirty()).toBe(false);
	});

	// A is refused and waits for its retry while B is saved. Reading from the server now could overwrite the unsaved edit of A
	it("should not read from the server while a save is refused", async function() {
		createSyncer(60 * 60 * 1000);
		refused = ["A"];
		wiki.addTiddler({title: "A"});
		await saveAttempts(1);
		var readsBefore = reads;
		syncer.forceSyncFromServer = true;
		wiki.addTiddler({title: "B"});
		await saveAttempts(2);
		expect(attempts).toEqual(["A","B"]);
		expect(reads).toBe(readsBefore);
	});

	// The server answers a PUT request with this result, so it has to come for every tiddler
	describe("waitForSave", function() {

		function waitForSave(title) {
			return new Promise(function(resolve) {
				syncer.waitForSave(title,resolve);
			});
		}

		it("should report success only after the tiddler was saved", async function() {
			createSyncer(20);
			wiki.addTiddler({title: "A"});
			expect(attempts).toEqual([]);
			expect(await waitForSave("A")).toBe(null);
			expect(attempts).toEqual(["A"]);
		});

		// A is refused, B is not. Each of them gets its own result
		it("should report the error of a refused tiddler, and only of this one", async function() {
			createSyncer(20);
			refused = ["A"];
			wiki.addTiddler({title: "A"});
			wiki.addTiddler({title: "B"});
			expect(await Promise.all([waitForSave("A"),waitForSave("B")])).toEqual(["refused",null]);
		});

		// System tiddlers are not in the sync filter of this test, so they are never saved
		it("should not wait for a tiddler that is not synced", async function() {
			createSyncer(20);
			wiki.addTiddler({title: "$:/not/synced"});
			expect(await waitForSave("$:/not/synced")).toBe(null);
			expect(attempts).toEqual([]);
		});

		it("should not wait for ever if the tiddler is deleted before it is saved", async function() {
			createSyncer(20);
			wiki.addTiddler({title: "A"});
			var result = waitForSave("A");
			wiki.deleteTiddler("A");
			expect(await result).toBe(null);
			expect(attempts).toEqual([]);
		});
	});

});
