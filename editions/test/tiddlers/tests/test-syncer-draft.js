/*\
title: test-syncer-draft.js
type: application/javascript
tags: [[$:/tags/test-spec]]
\*/
"use strict";

describe("Skinny draft loading",function() {
	const Syncer = require("$:/core/modules/syncer.js").Syncer;
	let syncer;

	beforeEach(function() {
		syncer = Object.create(Syncer.prototype);
		syncer.wiki = new $tw.Wiki();
		syncer.wiki.addTiddler({title:"Draft","draft.of":"Original","draft.title":"Renamed",_is_skinny:"yes"});
		syncer.tiddlerInfo = {};
		syncer.titlesToBeLoaded = {Draft:true};
		syncer.getSyncedTiddlers = () => ["Draft"];
		syncer.logger = {log: jasmine.createSpy()};
		syncer.storeTiddler = jasmine.createSpy();
		syncer.enqueueDraftHydration = jasmine.createSpy();
	});

	function load(error,fields,details) {
		const done = jasmine.createSpy();
		syncer.syncadaptor = {loadTiddler: (title,callback) => callback(error,fields,details)};
		syncer.chooseNextTask().run(done);
		expect(done).toHaveBeenCalledTimes(1);
		return done.calls.first().args[0];
	}

	it("keeps a deliberately emptied server draft",function() {
		const fields = {title:"Draft",text:""};
		expect(load(null,fields)).toBeNull();
		expect(syncer.storeTiddler).toHaveBeenCalledWith(fields);
		expect(syncer.enqueueDraftHydration).not.toHaveBeenCalled();
	});

	it("reports a server error without replacing the draft",function() {
		expect(load("HTTP error: 503")).toBe("HTTP error: 503");
		expect(syncer.enqueueDraftHydration).not.toHaveBeenCalled();
		expect(syncer.storeTiddler).not.toHaveBeenCalled();
	});

	it("does not infer absence from a legacy error message",function() {
		expect(load("HTTP error: 404")).toBe("HTTP error: 404");
		expect(syncer.enqueueDraftHydration).not.toHaveBeenCalled();
	});

	it("hydrates a draft reported missing by a non-HTTP adaptor",function() {
		expect(load("Missing",undefined,{code:"not-found"})).toBeNull();
		expect(syncer.enqueueDraftHydration).toHaveBeenCalledTimes(1);
	});

	it("hydrates a draft whose body is absent",function() {
		expect(load(null,{title:"Draft"})).toBeNull();
		expect(syncer.enqueueDraftHydration).toHaveBeenCalledTimes(1);
	});

	it("uses the same draft metadata whether the original arrives immediately or later",function() {
		const draft = syncer.wiki.getTiddler("Draft"),
			original = {title:"Original",text:"Body"};
		syncer.draftsFallenBackToOriginal = Object.create(null);
		syncer.titlesHaveBeenLazyLoaded = {};
		syncer.syncadaptor = {getTiddlerInfo: () => ({})};
		syncer.getTiddlerRevision = () => "1";
		delete syncer.enqueueDraftHydration;
		delete syncer.storeTiddler;
		syncer.enqueueDraftHydration("Draft",draft);
		expect(syncer.draftsFallenBackToOriginal.Draft).toBe(true);
		syncer.storeTiddler(original);
		const restored = syncer.wiki.getTiddler("Draft");
		expect(restored.fields.text).toBe("Body");
		expect(restored.fields["draft.title"]).toBe("Renamed");
		expect(restored.hasField("_is_skinny")).toBe(false);
		expect(syncer.draftsFallenBackToOriginal.Draft).toBeUndefined();
		syncer.wiki.addTiddler(draft);
		syncer.enqueueDraftHydration("Draft",draft);
		expect(syncer.wiki.getTiddler("Draft").fields).toEqual(restored.fields);
	});
});
