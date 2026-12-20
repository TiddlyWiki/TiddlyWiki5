/*\
title: $:/plugins/tiddlywiki/prosemirror/blocks/block-actions.js
type: application/javascript
module-type: library
\*/

"use strict";

const commands = require("$:/plugins/tiddlywiki/prosemirror/core/editor-commands.js");
const { OpaqueSourceSandbox } = require("$:/plugins/tiddlywiki/prosemirror/blocks/opaque-sandbox.js");

class BlockActions {
	constructor(owner) {
		this.owner = owner;
		this.wiki = owner.parentWidget && owner.parentWidget.wiki || $tw.wiki;
		owner.dom.classList.add("pm-source-block");
		const makeButton = (icon, label, name, action) => {
			const button = owner._createButton(icon, label, label);
			button.classList.add("pm-nodeview-btn-" + name);
			button.addEventListener("mousedown", (event) => event.preventDefault());
			button.addEventListener("click", (event) => {
				event.preventDefault();
				event.stopPropagation();
				action();
			});
			return button;
		};
		const insert = (container) => {
			const descriptor = this.wiki.getTiddler("$:/plugins/tiddlywiki/prosemirror/EditorCommand/insert-below");
			if(!descriptor) return;
			const fields = descriptor.fields;
			container.appendChild(makeButton(fields.icon, fields.caption, "insert", () => {
				commands.executeEditorCommand({
					view: owner.view, wiki: this.wiki, blockPos: owner.getPos(), blockNode: owner.node
				}, commands.createCommand(fields["command-id"], { direction: fields["command-direction"] }));
			}));
		};
		insert(owner.editBtn.parentNode);
		const type = owner.parentWidget && (owner.parentWidget.type || owner.parentWidget.editType);
		if(!type || type === "text/vnd.tiddlywiki") {
			this.preview = makeButton("$:/core/images/preview-open", this.wiki.getTiddlerText("$:/language/Buttons/Preview/Caption","Preview"), "preview", () => this.togglePreview());
			this.preview.setAttribute("aria-expanded","false");
			owner.header.insertBefore(this.preview, owner.header.firstChild);
		}
		if(owner.window && owner.window.ResizeObserver) {
			this.observer = new owner.window.ResizeObserver(() => {
				if(owner._destroyed || owner.isEditMode) return;
				const tall = owner.contentContainer.offsetHeight > 240;
				if(tall && !this.footer) {
					this.footer = owner.document.createElement("span");
					this.footer.className = "pm-nodeview-header pm-block-footer";
					this.footer.contentEditable = "false";
					this.footer.appendChild(makeButton("$:/core/images/edit-button", owner.editBtn.title, "edit-bottom", () => {
						owner.enterEditMode();
						owner.header.scrollIntoView({ block: "nearest" });
					}));
					insert(this.footer);
					owner.dom.appendChild(this.footer);
				} else if(!tall && this.footer) {
					this.footer.remove();
					this.footer = null;
				}
			});
			this.observer.observe(owner.contentContainer);
		}
	}

	startEditing() {
		const editor = this.owner.contentContainer.querySelector("textarea");
		if(editor && this.preview) editor.addEventListener("input", () => this.closePreview());
	}

	// This snapshot is deliberately disconnected from the outer edit preview
	// state. A keystroke only discards it; rendering requires an explicit click.
	togglePreview() {
		if(this.panel) return this.closePreview();
		const owner = this.owner;
		const source = owner.getEditValue();
		this.panel = owner.document.createElement("div");
		this.panel.className = "pm-block-preview tc-tiddler-body";
		this.panel.setAttribute("inert","");
		owner.contentContainer.appendChild(this.panel);
		this.preview.setAttribute("aria-expanded","true");
		let widget, sandbox;
		try {
			const variables = {};
			if(owner.opaqueSandbox) {
				sandbox = new OpaqueSourceSandbox(this.wiki, () => {}, { sourceTitle: owner.opaqueSandbox.sourceTitle });
				sandbox.ensure(source);
				Object.assign(variables, sandbox.getVariables());
			}
			const preamble = owner.widgetInfo && owner.parentWidget && owner.parentWidget.getPragmaPreamble ? owner.parentWidget.getPragmaPreamble() : "";
			widget = this.wiki.makeWidget(this.wiki.parseText("text/vnd.tiddlywiki", preamble + source), {
				document: owner.document, parentWidget: owner.parentWidget, variables
			});
			const output = owner.document.createElement("div");
			widget.render(output,null);
			this.panel.appendChild(output.cloneNode(true));
		} catch(error) {
			this.panel.textContent = error.message;
		} finally{
			if(widget) widget.destroy();
			if(sandbox) sandbox.destroy();
		}
	}

	closePreview() {
		if(!this.panel) return;
		this.panel.remove();
		this.panel = null;
		this.preview.setAttribute("aria-expanded","false");
	}

	destroy() {
		if(this.observer) this.observer.disconnect();
		this.closePreview();
	}
}

exports.BlockActions = BlockActions;
