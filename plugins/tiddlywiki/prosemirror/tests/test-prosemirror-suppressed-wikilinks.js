/*\
title: test-prosemirror-suppressed-wikilinks.js
type: application/javascript
tags: [[$:/tags/test-spec]]
\*/

"use strict";

describe("ProseMirror suppressed WikiLinks", () => {
	const shared = require("$:/plugins/tiddlywiki/prosemirror/core/editor-shared.js");
	const schema = require("$:/plugins/tiddlywiki/prosemirror/core/schema.js").buildSchema();
	const { EditorState, TextSelection } = require("prosemirror-state");
	const { toggleSuppression } = require("$:/plugins/tiddlywiki/prosemirror/core/wikiwords.js");

	function parse(source) {
		const doc = schema.nodeFromJSON(shared.parseWikiTextToDoc($tw.wiki,"text/vnd.tiddlywiki",source));
		doc.check();
		expect(shared.serializeDocJSON(doc.toJSON())).toBe(source);
		return doc;
	}

	["", "* "].forEach((prefix) => {
		const source = prefix + "Choose how to get started quickly with ~TiddlyWiki.";
		it("keeps suppression when editing both sides of " + source, () => {
			const doc = parse(source);
			expect(doc.firstChild.type.name).toBe(prefix ? "list" : "paragraph");
			const paragraph = prefix ? doc.firstChild.firstChild : doc.firstChild;
			expect(paragraph.type.name).toBe("paragraph");
			expect(paragraph.childCount).toBe(3);
			const word = paragraph.child(1);
			expect(word.isText).toBe(true);
			expect(word.text).toBe("TiddlyWiki");
			expect(schema.marks.suppress_wikilink.isInSet(word.marks)).toBeTruthy();
			const start = prefix ? 2 : 1;
			const tr = EditorState.create({doc: doc}).tr;
			tr.insertText(" today",start + paragraph.content.size - 1);
			tr.insertText("Now choose",start,start + "Choose".length);
			const output = shared.serializeDocJSON(tr.doc.toJSON());
			expect(output).toBe(prefix + "Now choose how to get started quickly with ~TiddlyWiki today.");
			const reopened = parse(output);
			expect((prefix ? reopened.firstChild.firstChild : reopened.firstChild).child(1).eq(word)).toBe(true);
		});
	});

	it("edits individual letters and drops the prefix when the result is ordinary text", () => {
		const doc = parse("~TiddlyWiki.");
		const state = EditorState.create({doc});
		const edited = state.tr.insertText("New",7).doc;
		expect(shared.serializeDocJSON(edited.toJSON())).toBe("~TiddlyNewWiki.");
		const lowercase = state.tr.insertText("w",7,8).doc;
		expect(shared.serializeDocJSON(lowercase.toJSON())).toBe("Tiddlywiki.");
		const split = state.tr.insertText(" ",7).doc;
		expect(shared.serializeDocJSON(split.toJSON())).toBe("Tiddly Wiki.");
	});

	it("toggles the complete word at the cursor inside bold text", () => {
		const doc = parse("''~TiddlyWiki''.");
		let state = EditorState.create({doc,selection: TextSelection.create(doc,4)});
		const dispatch = (tr) => { state = state.apply(tr); };
		expect(toggleSuppression(state,dispatch)).toBe(true);
		expect(shared.serializeDocJSON(state.doc.toJSON())).toBe("''TiddlyWiki''.");
		expect(toggleSuppression(state,dispatch)).toBe(true);
		expect(shared.serializeDocJSON(state.doc.toJSON())).toBe("''~TiddlyWiki''.");
	});

	it("keeps surrounding emphasis open across a suppressed word", () => {
		for(const delimiter of["''","//","__"]) {
			const source = delimiter + "Before ~TiddlyWiki after" + delimiter;
			const doc = parse(source);
			expect(doc.firstChild.type.name).toBe("paragraph");
			const edited = EditorState.create({doc}).tr.insertText("New",14).doc;
			expect(shared.serializeDocJSON(edited.toJSON())).toBe(source.replace("Wiki","NewWiki"));
		}
	});

	it("toggles selected automatic links together, leaving explicit links and code alone", () => {
		const source = "WikiWord and ~TiddlyWiki, [[FooBar]] and `CodeWord`.";
		const doc = parse(source);
		let state = EditorState.create({doc,selection: TextSelection.create(doc,1,doc.content.size - 1)});
		const dispatch = (tr) => { state = state.apply(tr); };
		expect(toggleSuppression(state,dispatch)).toBe(true);
		expect(shared.serializeDocJSON(state.doc.toJSON())).toBe("~" + source);
		expect(toggleSuppression(state,dispatch)).toBe(true);
		expect(shared.serializeDocJSON(state.doc.toJSON())).toBe(source.replace("~",""));
	});

	it("leaves unrelated text and code blocks alone", () => {
		for(const source of["plain words","prefixWikiWord","[[WikiWord]]","`WikiWord`","```\nWikiWord\n```"]) {
			const doc = parse(source);
			const state = EditorState.create({doc,selection: TextSelection.create(doc,1,doc.content.size - 1)});
			expect(toggleSuppression(state)).withContext(source).toBe(false);
		}
	});

	it("only offers the suppression command when the editor wiki enables CamelCase links", () => {
		const commands = require("$:/plugins/tiddlywiki/prosemirror/core/editor-commands.js");
		const command = commands.createCommand("toggle-wikilink-suppression");
		const wiki = new $tw.Wiki();
		const doc = parse("~TiddlyWiki");
		const state = EditorState.create({doc,selection: TextSelection.create(doc,4)});
		const context = {wiki,view: {state}};
		const title = "$:/config/WikiParserRules/Inline/wikilink";
		wiki.addTiddler({title,text: "disable"});
		expect(commands.canExecuteEditorCommand(context,command)).toBe(false);
		expect(commands.executeEditorCommand(context,command)).toBe(false);
		wiki.addTiddler({title,text: "enable"});
		expect(commands.canExecuteEditorCommand(context,command)).toBe(true);
	});

	it("leaves literal tildes and malformed links editable", () => {
		const source = "Before ~notalink and ~[[unfinished";
		const paragraph = parse(source).firstChild;
		expect(paragraph.type.name).toBe("paragraph");
		expect(paragraph.textContent).toBe(source);
	});
});
