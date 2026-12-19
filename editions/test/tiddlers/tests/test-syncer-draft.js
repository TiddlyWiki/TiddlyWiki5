/*\
title: test-syncer-draft.js
type: application/javascript
tags: [[$:/tags/test-spec]]
\*/
"use strict";

describe("Skinny draft loading",function() {
	var Syncer = require("$:/core/modules/syncer.js").Syncer, syncer;

	beforeEach(function() {
		syncer = Object.create(Syncer.prototype);
		syncer.wiki = new $tw.Wiki();
		syncer.wiki.addTiddler({title:"Draft","draft.of":"Original",_is_skinny:"yes"});
		syncer.tiddlerInfo = {};
		syncer.titlesToBeLoaded = {Draft:true};
		syncer.getSyncedTiddlers = () => ["Draft"];
		syncer.logger = {log: jasmine.createSpy()};
		syncer.storeTiddler = jasmine.createSpy();
		syncer.enqueueDraftHydration = jasmine.createSpy();
	});

	function load(error,fields) {
		var done = jasmine.createSpy();
		syncer.syncadaptor = {loadTiddler: (title,callback) => callback(error,fields)};
		syncer.chooseNextTask().run(done);
		expect(done).toHaveBeenCalledTimes(1);
		return done.calls.first().args[0];
	}

	it("keeps a deliberately emptied server draft",function() {
		var fields = {title:"Draft",text:""};
		expect(load(null,fields)).toBeNull();
		expect(syncer.storeTiddler).toHaveBeenCalledWith(fields);
		expect(syncer.enqueueDraftHydration).not.toHaveBeenCalled();
	});

	it("reports a server error without replacing the draft",function() {
		expect(load("HTTP error: 503")).toBe("HTTP error: 503");
		expect(syncer.enqueueDraftHydration).not.toHaveBeenCalled();
		expect(syncer.storeTiddler).not.toHaveBeenCalled();
	});

	it("hydrates a missing draft on 404",function() {
		expect(load("HTTP error: 404")).toBeNull();
		expect(syncer.enqueueDraftHydration).toHaveBeenCalledTimes(1);
	});

	it("hydrates a draft whose body is absent",function() {
		expect(load(null,{title:"Draft"})).toBeNull();
		expect(syncer.enqueueDraftHydration).toHaveBeenCalledTimes(1);
	});
});
