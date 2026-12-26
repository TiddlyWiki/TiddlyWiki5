/*\
title: $:/plugins/tiddlywiki/prosemirror/blocks/block-actions.js
type: application/javascript
module-type: library
\*/

"use strict";

const commands = require("$:/plugins/tiddlywiki/prosemirror/core/editor-commands.js");
const { OpaqueSourceSandbox } = require("$:/plugins/tiddlywiki/prosemirror/blocks/opaque-sandbox.js");
const OUTPUT = "$:/core/ui/EditTemplate/body/preview/output";
const DIFF = "$:/core/ui/EditTemplate/body/preview/diffs-current";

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
				const view = owner.view;
				const pos = owner.getPos();
				if(typeof pos !== "number") return;
				// A standalone inline rendering still lives inside a paragraph.
				const blockPos = owner.node.isInline ? view.state.doc.resolve(pos).before(1) : pos;
				commands.executeEditorCommand({
					view, wiki: this.wiki, blockPos, blockNode: view.state.doc.nodeAt(blockPos)
				}, commands.createCommand(fields["command-id"], { direction: fields["command-direction"] }));
			}));
		};
		const type = owner.parentWidget && (owner.parentWidget.type || owner.parentWidget.editType);
		if(owner.blockType !== "pragma" && (!type || type === "text/vnd.tiddlywiki")) {
			this.preview = makeButton("$:/core/images/preview-closed", this.wiki.getTiddlerText("$:/language/Buttons/Preview/Caption","Preview"), "preview", () => this.togglePreview());
			this.preview.setAttribute("aria-expanded","false");
			owner.header.insertBefore(this.preview, owner.header.firstChild);
		}
		if(owner.window && owner.window.ResizeObserver) {
			const updateFooter = () => {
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
			};
			// Adding a footer resizes the enclosing editor. Defer layout writes
			// until after all nested resize observers have finished measuring.
			this.observer = new owner.window.ResizeObserver(() => owner.scheduleAnimationFrame(updateFooter));
			this.observer.observe(owner.contentContainer);
		}
	}

	startEditing() {
		const editor = this.owner.contentContainer.querySelector("textarea");
		if(!editor || !this.preview) return;
		this.original = editor.value;
		if(!this.types) this.createPreviewTypes();
		editor.addEventListener("input", () => this.closePreview());
	}

	createPreviewTypes() {
		const owner = this.owner;
		const wrapper = owner.document.createElement("span");
		wrapper.className = "pm-nodeview-btn pm-preview-types";
		owner.setButtonIcon(wrapper,"$:/core/images/chevron-down","▾");
		const select = this.types = owner.document.createElement("select");
		select.setAttribute("aria-label",this.wiki.getTiddlerText("$:/language/Buttons/PreviewType/Caption","Preview type"));
		const context = $tw.rootWidget.makeFakeWidgetWithVariables({ "tv-editor-type": "prosemirror" });
		for(const title of this.wiki.filterTiddlers("[all[shadows+tiddlers]tag[$:/tags/EditPreview]!has[draft.of]]")) {
			// A block has neither a shadow revision nor a second source editor.
			if(title === "$:/core/ui/EditTemplate/body/preview/diffs-shadow" ||
				title === "$:/plugins/tiddlywiki/prosemirror/EditTemplate/body/preview/source") continue;
			const fields = this.wiki.getTiddler(title).fields;
			if(fields.condition && !this.wiki.filterTiddlers(fields.condition,context).length) continue;
			const option = owner.document.createElement("option");
			option.value = title;
			option.textContent = this.wiki.renderText("text/plain","text/vnd.tiddlywiki",fields.caption || title,{parseAsInline: true});
			select.appendChild(option);
		}
		select.value = OUTPUT;
		select.addEventListener("change", () => {
			this.closePreview();
			this.togglePreview();
		});
		wrapper.appendChild(select);
		this.preview.after(wrapper);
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
		owner.setButtonIcon(this.preview,"$:/core/images/preview-open","Preview");
		let widget, sandbox;
		try {
			const variables = {};
			const type = this.types.value || OUTPUT;
			const local = owner.opaqueSandbox || owner.sandbox;
			if(local || type !== OUTPUT) {
				sandbox = new OpaqueSourceSandbox(this.wiki, () => {}, { sourceTitle: local && local.sourceTitle });
				sandbox.ensure(source);
				Object.assign(variables, sandbox.getVariables());
			}
			const preamble = owner.widgetInfo && owner.parentWidget && owner.parentWidget.getPragmaPreamble ? owner.parentWidget.getPragmaPreamble() : "";
			let markup = preamble + source;
			if(type === DIFF) {
				variables.original = this.original;
				variables.edited = source;
				markup = "<$diff-text source=<<original>> dest=<<edited>>/>";
			} else if(type !== OUTPUT) {
				variables.previewType = type;
				markup = "<$transclude $tiddler=<<previewType>>/>";
			}
			widget = this.wiki.makeWidget(this.wiki.parseText("text/vnd.tiddlywiki", markup, { parseAsInline: type === OUTPUT && owner.node.isInline }), {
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
		this.owner.setButtonIcon(this.preview,"$:/core/images/preview-closed","Preview");
	}

	destroy() {
		if(this.observer) this.observer.disconnect();
		this.closePreview();
	}
}

exports.BlockActions = BlockActions;
