/*\
title: $:/plugins/tiddlywiki/prosemirror/blocks/opaque-sandbox.js
type: application/javascript
module-type: library

Block-local tiddler bridge for interactive opaque WikiText rules.

\*/

"use strict";

const SANDBOX_BASE_TITLE = "$:/temp/ProseMirror/RenderedBlock";

class OpaqueSourceSandbox {
	constructor(wiki, onTextChange, options) {
		options = options || {};
		this.wiki = wiki;
		this.onTextChange = onTextChange;
		this.sourceTitle = options.sourceTitle || "";
		this.title = null;
		this.sourceText = "";
		this._changeHandler = (changes) => this._handleWikiChange(changes);
	}

	ensure(sourceText) {
		this.sourceText = sourceText || "";
		const currentText = this.title ? this.wiki.getTiddlerText(this.title) : undefined;
		if(currentText === undefined) {
			if(!this.title) {
				this.title = this.wiki.generateNewTitle(SANDBOX_BASE_TITLE, { prefix: "/" });
				this.wiki.addEventListener("change", this._changeHandler);
			}
			const fields = {
				title: this.title,
				type: "text/vnd.tiddlywiki",
				text: this.sourceText
			};
			// Other rendering context is available via prosemirrorSourceTiddler.
			const source = this.sourceTitle && this.wiki.getTiddler(this.sourceTitle);
			if(source && source.fields.caption !== undefined) {
				fields.caption = source.fields.caption;
			}
			this.wiki.addTiddler(fields);
		} else if(currentText !== this.sourceText) {
			this.wiki.setText(this.title, "text", null, this.sourceText, {
				suppressTimestamp: true
			});
		}
		return this.title;
	}

	getVariables() {
		if(!this.title) {
			return {};
		}
		const variables = { currentTiddler: this.title };
		if(this.sourceTitle) {
			variables.prosemirrorSourceTiddler = this.sourceTitle;
		}
		return variables;
	}

	_handleWikiChange(changes) {
		if(!this.title || !changes || !changes[this.title]) {
			return;
		}
		// Removal is not a widget writing an empty string.
		const nextText = this.wiki.getTiddlerText(this.title);
		if(nextText === undefined) {
			this._detach();
		} else if(typeof nextText === "string" && nextText !== this.sourceText) {
			this.sourceText = nextText;
			this.onTextChange(nextText);
		}
	}

	_detach() {
		this.wiki.removeEventListener("change", this._changeHandler);
		this.title = null;
		this.sourceText = "";
	}

	destroy() {
		const title = this.title;
		if(title) {
			this._detach();
			this.wiki.deleteTiddler(title);
		}
	}
}

exports.OpaqueSourceSandbox = OpaqueSourceSandbox;
exports.SANDBOX_BASE_TITLE = SANDBOX_BASE_TITLE;
