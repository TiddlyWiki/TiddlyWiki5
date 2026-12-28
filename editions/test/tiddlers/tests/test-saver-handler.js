/*\
title: test-saver-handler.js
type: application/javascript
tags: [[$:/tags/test-spec]]

Tests how the saver handler renders the wiki and hands it to savers

\*/

"use strict";

describe("Saver handler", function() {

	const ALL = ["save","autosave","download"];

	let originalNotifier, originalDisableAutoSave;

	beforeEach(function() {
		originalNotifier = $tw.notifier;
		originalDisableAutoSave = $tw.config.disableAutoSave;
		$tw.notifier = jasmine.createSpyObj("notifier",["display"]);
		$tw.config.disableAutoSave = false;
	});

	afterEach(function() {
		$tw.notifier = originalNotifier;
		$tw.config.disableAutoSave = originalDisableAutoSave;
	});

	function makeWiki(tiddlers) {
		const wiki = new $tw.Wiki();
		wiki.addTiddler({title: "$:/core/save/all", text: "default template"});
		wiki.addTiddlers(tiddlers || []);
		return wiki;
	}

	// A saver handler with the given savers, without the event handlers that the constructor installs
	function makeHandler(savers,tiddlers) {
		const handler = Object.create($tw.SaverHandler.prototype);
		handler.wiki = makeWiki(tiddlers);
		handler.savers = savers;
		handler.numChanges = 3;
		handler.logger = jasmine.createSpyObj("logger",["log"]);
		spyOn(handler,"updateDirtyStatus");
		return handler;
	}

	// A saver that records what it is given. It reports success or an error unless it declines
	function makeSaver(options) {
		options = options || {};
		const saver = {
			info: {name: "test", capabilities: options.capabilities || ALL},
			calls: [],
			save: function(text,method,callback,saveOptions) {
				saver.calls.push({text: text, method: method, options: saveOptions});
				if(options.declines) {
					return false;
				}
				callback(options.error || null);
				return true;
			}
		};
		return saver;
	}

	describe("saveWiki", function() {

		it("should render the default template and save it", function() {
			const saver = makeSaver(),
				handler = makeHandler([saver]);
			expect(handler.saveWiki()).toBe(true);
			expect(saver.calls).toEqual([{
				text: "default template",
				method: "save",
				options: {variables: {filename: undefined, type: undefined}}
			}]);
		});

		it("should use the configured template unless one is given", function() {
			const saver = makeSaver(),
				handler = makeHandler([saver],[
					{title: "$:/config/SaveWikiButton/Template", text: " Configured \n"},
					{title: "Configured", text: "configured template"},
					{title: "Given", text: "given template"}
				]);
			handler.saveWiki();
			handler.saveWiki({template: "Given"});
			expect(saver.calls.map((call) => call.text)).toEqual(["configured template","given template"]);
		});

		it("should render and check the autosave setting in the wiki that is given", function() {
			const saver = makeSaver(),
				handler = makeHandler([saver]),
				wiki = makeWiki([{title: "Other", text: "from the other wiki"}]);
			handler.saveWiki({wiki: wiki, template: "Other"});
			wiki.addTiddler({title: "$:/config/AutoSave", text: "no"});
			expect(handler.saveWiki({wiki: wiki, method: "autosave"})).toBe(false);
			expect(saver.calls.map((call) => call.text)).toEqual(["from the other wiki"]);
		});

		it("should pass variables to the template, and only the filename and type to the saver", function() {
			const saver = makeSaver(),
				handler = makeHandler([saver],[{title: "Template", text: "<$text text=<<extra>>/>"}]);
			handler.saveWiki({template: "Template", variables: {extra: "value", filename: "a.html", type: "text/html"}});
			expect(saver.calls[0].text).toBe("value");
			expect(saver.calls[0].options).toEqual({variables: {filename: "a.html", type: "text/html"}});
		});

		it("should try savers from last to first, skipping those that cannot handle the method", function() {
			const unused = makeSaver(),
				fallback = makeSaver(),
				declines = makeSaver({declines: true}),
				incapable = makeSaver({capabilities: ["download"]}),
				handler = makeHandler([unused,fallback,declines,incapable]);
			expect(handler.saveWiki()).toBe(true);
			expect(incapable.calls.length).toBe(0);
			expect(declines.calls.length).toBe(1);
			expect(fallback.calls.length).toBe(1);
			expect(unused.calls.length).toBe(0);
		});

		it("should return false when no saver can handle the save", function() {
			const handler = makeHandler([makeSaver({declines: true})]);
			expect(handler.saveWiki()).toBe(false);
			expect(handler.numChanges).toBe(3);
			expect($tw.notifier.display).not.toHaveBeenCalled();
		});

		it("should not autosave when autosave is disabled", function() {
			const saver = makeSaver(),
				handler = makeHandler([saver],[{title: "$:/config/AutoSave", text: "no"}]);
			expect(handler.saveWiki({method: "autosave"})).toBe(false);
			handler.wiki.deleteTiddler("$:/config/AutoSave");
			$tw.config.disableAutoSave = true;
			expect(handler.saveWiki({method: "autosave"})).toBe(false);
			expect(saver.calls.length).toBe(0);
		});

		it("should clear the unsaved changes, notify and call back after saving", function() {
			const handler = makeHandler([makeSaver()]),
				callback = jasmine.createSpy("callback");
			handler.saveWiki({callback: callback});
			expect(handler.numChanges).toBe(0);
			expect(handler.updateDirtyStatus).toHaveBeenCalled();
			expect($tw.notifier.display).toHaveBeenCalledWith(handler.titleSavedNotification);
			expect(callback).toHaveBeenCalled();
		});

		it("should keep the unsaved changes after a download", function() {
			const handler = makeHandler([makeSaver()]);
			handler.saveWiki({method: "download"});
			expect(handler.numChanges).toBe(3);
			expect($tw.notifier.display).toHaveBeenCalled();
		});

		it("should only alert when the saver reports an error", function() {
			if(!$tw.browser) { pending("browser-only: requires alert"); return; }
			spyOn(window,"alert");
			const handler = makeHandler([makeSaver({error: "broken"})]),
				callback = jasmine.createSpy("callback");
			handler.saveWiki({callback: callback});
			expect(window.alert.calls.mostRecent().args[0]).toContain("broken");
			expect(handler.numChanges).toBe(3);
			expect($tw.notifier.display).not.toHaveBeenCalled();
			expect(callback).not.toHaveBeenCalled();
		});

	});

	describe("saveText", function() {

		it("should hand the content to a saver unchanged, using the save method by default", function() {
			const saver = makeSaver(),
				handler = makeHandler([saver]);
			expect(handler.saveText("<<not rendered>>")).toBe(true);
			expect(saver.calls).toEqual([{
				text: "<<not rendered>>",
				method: "save",
				options: {variables: {filename: undefined, type: undefined}}
			}]);
			expect(handler.numChanges).toBe(0);
		});

		it("should use the given method, variables and callback", function() {
			const saver = makeSaver(),
				handler = makeHandler([saver]),
				callback = jasmine.createSpy("callback");
			handler.saveText("content",{method: "download", variables: {filename: "a.html"}, callback: callback});
			expect(saver.calls[0].method).toBe("download");
			expect(saver.calls[0].options.variables.filename).toBe("a.html");
			expect(handler.numChanges).toBe(3);
			expect(callback).toHaveBeenCalled();
		});

		it("should return false when no saver supports the method", function() {
			const handler = makeHandler([makeSaver({capabilities: ["download"]})]);
			expect(handler.saveText("content")).toBe(false);
		});

	});

});
