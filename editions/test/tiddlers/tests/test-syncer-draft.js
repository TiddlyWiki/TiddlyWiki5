/*\
title: test-syncer-draft.js
type: application/javascript
tags: [[$:/tags/test-spec]]
\*/
"use strict";

describe("Skinny draft loading",function() {
	const Syncer = require("$:/core/modules/syncer.js").Syncer,
		original = {title:"Original",text:"Saved journal",tags:["Journal"]},
		draft = {title:"Draft","draft.of":"Original","draft.title":"Renamed"},
		skinnyDraft = Object.assign({},draft,{_is_skinny:""});
	let wiki, syncer, loads, saves, finishLoad;

	function loadedDraft(text) {
		return Object.assign({},draft,{text:text});
	}

	beforeEach(function() {
		wiki = new $tw.Wiki();
		wiki.addTiddler({title:"$:/config/SyncFilter",text:"[!is[system]]"});
		wiki.addTiddler({title:"Original",_is_skinny:""});
		loads = [];
		saves = [];
		finishLoad = undefined;
		syncer = new Syncer({
			wiki: wiki, disableUI: true, logging: false,
			syncadaptor: {
				supportsLazyLoading: true,
				getTiddlerInfo: () => ({}),
				loadTiddler: function(title,callback) {
					loads.push(title);
					finishLoad = callback;
				},
				saveTiddler: function(tiddler,callback) {
					saves.push(tiddler);
					callback(null);
				}
			}
		});
		syncer.triggerTimeout = jasmine.createSpy();
		syncer.displayError = jasmine.createSpy();
		// disableUI avoids global browser listeners, so wire just the wiki's lazy load event.
		wiki.addEventListener("lazyLoad",syncer.handleLazyLoadEvent.bind(syncer));
		wiki.addTiddler(new $tw.Tiddler(skinnyDraft,{text:"",tags:["Journal","Local"]}));
	});

	afterEach(function() {
		wiki.clearTiddlerEventQueue();
	});

	["before","after"].forEach(function(when) {
		it("saves a new draft once when the original arrives " + when + " the editor requests it",function() {
			wiki.getTiddlerText("Original");
			if(when === "before") {
				finishLoad(null,original);
			}
			wiki.getTiddlerText("Draft");
			if(when === "after") {
				expect(saves).toEqual([]);
				finishLoad(null,original);
			}
			syncer.processTaskQueue();
			const saved = wiki.getTiddler("Draft");
			expect(loads).toEqual(["Original"]);
			expect(saves).toEqual([saved]);
			expect(saved.fields.text).toBe(original.text);
			expect(saved.fields.tags).toEqual(["Journal","Local"]);
			expect(saved.fields["draft.title"]).toBe("Renamed");
			expect(saved.hasField("_is_skinny")).toBe(false);
		});
	});

	it("keeps an intentionally empty server draft even when the original arrives first",function() {
		syncer.storeTiddler(skinnyDraft);
		wiki.getTiddlerText("Original");
		wiki.getTiddlerText("Draft");
		finishLoad(null,original);
		expect(loads).toEqual(["Original","Draft"]);
		expect(wiki.getTiddler("Draft").hasField("_is_skinny")).toBe(true);
		finishLoad(null,loadedDraft(""));
		expect(wiki.getTiddlerText("Draft")).toBe("");
		expect(saves).toEqual([]);
	});

	it("defers to a remote draft queued while the original is loading",function() {
		wiki.getTiddlerText("Draft");
		syncer.enqueueLoadTiddler("Draft");
		finishLoad(null,original);
		expect(loads).toEqual(["Original","Draft"]);
		finishLoad(null,loadedDraft("Remote edits"));
		expect(wiki.getTiddlerText("Draft")).toBe("Remote edits");
		expect(saves).toEqual([]);
	});

	it("keeps an in-flight remote draft authoritative before its first revision arrives",function() {
		syncer.storeTiddler(original);
		syncer.enqueueLoadTiddler("Draft");
		wiki.getTiddlerText("Draft");
		expect(wiki.getTiddler("Draft").hasField("_is_skinny")).toBe(true);
		finishLoad("Not found");
		wiki.getTiddlerText("Draft");
		expect(loads).toEqual(["Draft","Draft"]);
		finishLoad(null,loadedDraft("Remote edits"));
		expect(wiki.getTiddlerText("Draft")).toBe("Remote edits");
		expect(saves).toEqual([]);
	});

	it("does not save an empty draft if the response is still skinny",function() {
		wiki.getTiddlerText("Draft");
		finishLoad(null,{title:"Original",_is_skinny:""});
		expect(wiki.getTiddler("Draft").hasField("_is_skinny")).toBe(true);
		expect(saves).toEqual([]);
		wiki.getTiddlerText("Draft");
		finishLoad(null,original);
		expect(wiki.getTiddlerText("Draft")).toBe(original.text);
	});

	it("retries a still-skinny original when the draft is opened later",function() {
		wiki.getTiddlerText("Original");
		finishLoad(null,{title:"Original",_is_skinny:""});
		wiki.getTiddlerText("Draft");
		expect(loads).toEqual(["Original","Original"]);
		expect(saves).toEqual([]);
		finishLoad(null,original);
		expect(wiki.getTiddlerText("Draft")).toBe(original.text);
	});

	["HTTP error: 404",new Error("Offline")].forEach(function(error) {
		it("reports " + error + " and retries the server draft instead of copying the original",function() {
			syncer.storeTiddler(original);
			syncer.storeTiddler(skinnyDraft);
			const pending = wiki.getTiddler("Draft");
			wiki.getTiddlerText("Draft");
			finishLoad(error);
			expect(syncer.displayError.calls.first().args[1]).toBe(error);
			expect(wiki.getTiddler("Draft")).toBe(pending);
			wiki.getTiddlerText("Draft");
			expect(loads).toEqual(["Draft","Draft"]);
			finishLoad(null,loadedDraft("Recovered"));
			expect(wiki.getTiddlerText("Draft")).toBe("Recovered");
			expect(saves).toEqual([]);
		});
	});

	it("leaves a new draft unsaved until a retry loads its original",function() {
		wiki.getTiddlerText("Draft");
		finishLoad("HTTP error: 503");
		expect(wiki.getTiddler("Draft").hasField("_is_skinny")).toBe(true);
		expect(saves).toEqual([]);
		wiki.getTiddlerText("Draft");
		expect(loads).toEqual(["Original","Original"]);
		finishLoad(null,original);
		expect(wiki.getTiddlerText("Draft")).toBe(original.text);
		expect(saves).toEqual([wiki.getTiddler("Draft")]);
	});

	it("does not recreate a cancelled draft when the original arrives",function() {
		wiki.getTiddlerText("Draft");
		wiki.deleteTiddler("Draft");
		finishLoad(null,original);
		expect(wiki.tiddlerExists("Draft")).toBe(false);
		expect(saves).toEqual([]);
	});

	it("ignores a stale response after the server draft has been replaced",function() {
		syncer.storeTiddler(skinnyDraft);
		wiki.getTiddlerText("Draft");
		syncer.storeTiddler(loadedDraft("Newer edits"));
		finishLoad(null,loadedDraft("Stale edits"));
		expect(wiki.getTiddlerText("Draft")).toBe("Newer edits");
		expect(saves).toEqual([]);
	});
});
