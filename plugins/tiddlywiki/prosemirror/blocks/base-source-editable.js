/*\
title: $:/plugins/tiddlywiki/prosemirror/blocks/base-source-editable.js
type: application/javascript
module-type: library

Base class for node views that have an edit badge (images, widgets, links, etc.)
All subclasses share a unified bottom-right badge pattern.

\*/

"use strict";

const NodeSelection = require("prosemirror-state").NodeSelection;

class BaseSourceEditableNodeView {
	constructor(node, view, getPos, parentWidget) {
		this.node = node;
		this.view = view;
		this.getPos = getPos;
		this.parentWidget = parentWidget;
		this.document = view.dom.ownerDocument;
		this.window = this.document.defaultView;

		this.dom = null;
		this.header = null;
		this.editBtn = null;
		this.deleteBtn = null;
		this.cancelBtn = null;
		this.contentContainer = null;
		this.selected = false;
		this.isEditMode = false;
		this._titleEl = null;
		this._renderedContentMouseDownHandler = this.handleRenderedContentMouseDown.bind(this);
		this._renderedContentSelectionGuardsInstalled = false;
		this._destroyed = false;
		this._pendingTimeouts = [];
		this._pendingAnimationFrames = [];
	}

	static getLanguageString(suffix, fallback) {
		return $tw.wiki.getTiddlerText("$:/plugins/tiddlywiki/prosemirror/language/" + suffix, fallback);
	}

	static getSvgIcon(tiddlerTitle, ownerDocument, size = "1em") {
		try {
			const htmlStr = $tw.wiki.renderTiddler("text/html", tiddlerTitle, {
				variables: { size }
			});
			if(!htmlStr) return null;
			if(!ownerDocument) return null;
			const container = ownerDocument.createElement("div");
			container.innerHTML = htmlStr;
			return container.querySelector("svg") || null;
		} catch(e) {
			return null;
		}
	}

	setButtonIcon(button, tiddlerTitle, fallbackText) {
		const svgEl = this.constructor.getSvgIcon(tiddlerTitle, this.document);
		if(svgEl) {
			button.innerHTML = "";
			button.appendChild(this.document.importNode(svgEl, true));
		} else {
			button.textContent = fallbackText || "\u2022";
		}
	}

	createHeader(titleText) {
		const header = this.document.createElement("span");
		header.className = "pm-nodeview-header";
		header.contentEditable = "false";

		const title = this.document.createElement("span");
		title.className = "pm-nodeview-title";
		title.textContent = titleText;

		const buttons = this.document.createElement("span");
		buttons.className = "pm-nodeview-buttons";

		const editBtn = this._createButton("$:/core/images/edit-button", "E", this.constructor.getLanguageString("Buttons/Edit", "Edit"));
		const deleteBtn = this._createButton("$:/core/images/delete-button", "\u00D7", this.constructor.getLanguageString("Buttons/Delete", "Delete"));
		const cancelBtn = this._createButton("$:/core/images/cancel-button", "\u00D7", this.constructor.getLanguageString("Buttons/Cancel", "Cancel"));

		editBtn.classList.add("pm-nodeview-btn-edit");
		deleteBtn.classList.add("pm-nodeview-btn-delete");
		cancelBtn.classList.add("pm-nodeview-btn-cancel");

		deleteBtn.style.display = "none";
		cancelBtn.style.display = "none";

		editBtn.addEventListener("click", (e) => {
			e.preventDefault();
			e.stopPropagation();
			e.stopImmediatePropagation();
			if(this.isEditMode) {
				this.commitEdit();
			} else {
				this.enterEditMode();
			}
			return false;
		}, true);

		editBtn.addEventListener("mousedown", (e) => {
			e.preventDefault();
			e.stopPropagation();
			e.stopImmediatePropagation();
		}, true);

		deleteBtn.addEventListener("click", (e) => {
			e.preventDefault();
			e.stopPropagation();
			e.stopImmediatePropagation();
			this.handleDelete();
		}, true);

		deleteBtn.addEventListener("mousedown", (e) => {
			e.preventDefault();
			e.stopPropagation();
			e.stopImmediatePropagation();
		}, true);

		cancelBtn.addEventListener("click", (e) => {
			e.preventDefault();
			e.stopPropagation();
			this.cancelEdit();
		}, true);

		cancelBtn.addEventListener("mousedown", (e) => {
			e.preventDefault();
			e.stopPropagation();
			e.stopImmediatePropagation();
		}, true);

		buttons.appendChild(deleteBtn);
		buttons.appendChild(cancelBtn);
		buttons.appendChild(editBtn);
		header.appendChild(title);
		header.appendChild(buttons);

		this.header = header;
		this.editBtn = editBtn;
		this.deleteBtn = deleteBtn;
		this.cancelBtn = cancelBtn;
		this._titleEl = title;

		return header;
	}

	_createButton(iconTiddler, fallback, tooltip) {
		const btn = this.document.createElement("button");
		btn.className = "pm-nodeview-btn";
		btn.title = tooltip;
		btn.type = "button";
		btn.contentEditable = "false";
		this.setButtonIcon(btn, iconTiddler, fallback);
		return btn;
	}

	installBlockActions() {
		const BlockActions = require("$:/plugins/tiddlywiki/prosemirror/blocks/block-actions.js").BlockActions;
		this.blockActions = new BlockActions(this);
	}

	enterEditMode() {
		if(this.isEditMode) return;
		this.isEditMode = true;
		if(this.dom) this.dom.classList.add("pm-nodeview-editing");

		this.setButtonIcon(this.editBtn, "$:/core/images/done-button", "\u2713");
		this.editBtn.title = this.constructor.getLanguageString("Buttons/SaveChanges", "Save changes");

		if(this.deleteBtn) this.deleteBtn.style.display = "";
		if(this.cancelBtn) this.cancelBtn.style.display = "";

		this.renderEditMode();
		if(this.blockActions) this.blockActions.startEditing();
	}

	cancelEdit() {
		if(!this.isEditMode) return;
		if(this.blockActions) this.blockActions.closePreview();
		this.isEditMode = false;
		if(this.dom) this.dom.classList.remove("pm-nodeview-editing");

		this.setButtonIcon(this.editBtn, "$:/core/images/edit-button", "E");
		this.editBtn.title = this.constructor.getLanguageString("Buttons/Edit", "Edit");

		if(this.deleteBtn) this.deleteBtn.style.display = "none";
		if(this.cancelBtn) this.cancelBtn.style.display = "none";

		this.renderViewMode();
	}

	commitEdit() {
		if(!this.isEditMode) return;
		if(this.blockActions) this.blockActions.closePreview();
		const editValue = this.getEditValue();
		this.isEditMode = false;
		if(this.dom) this.dom.classList.remove("pm-nodeview-editing");

		this.setButtonIcon(this.editBtn, "$:/core/images/edit-button", "E");
		this.editBtn.title = this.constructor.getLanguageString("Buttons/Edit", "Edit");

		if(this.deleteBtn) this.deleteBtn.style.display = "none";
		if(this.cancelBtn) this.cancelBtn.style.display = "none";

		this.saveEdit(editValue);
		this.renderViewMode();
	}

	createEditTextarea(initialValue, rows = 2) {
		const textarea = this.document.createElement("textarea");
		textarea.className = "pm-nodeview-editor";
		textarea.value = initialValue;
		textarea.rows = rows;

		textarea.addEventListener("keydown", (e) => {
			if(e.isComposing || e.keyCode === 229) { return; }
			if(e.key === "Escape") {
				e.preventDefault();
				this.cancelEdit();
			} else if(e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
				e.preventDefault();
				this.commitEdit();
			}
		});

		return textarea;
	}

	createEditForm(fields) {
		const form = this.document.createElement("div");
		form.className = "pm-nodeview-form";

		for(const field of fields) {
			const row = this.document.createElement("div");
			row.className = "pm-nodeview-form-row";

			const label = this.document.createElement("label");
			label.className = "pm-nodeview-form-label";
			label.textContent = field.label;

			const input = this.document.createElement("input");
			input.className = "pm-nodeview-form-input";
			input.type = field.type || "text";
			input.value = field.value || "";
			input.dataset.key = field.key;
			input.placeholder = field.placeholder || "";

			input.addEventListener("keydown", (e) => {
				if(e.isComposing || e.keyCode === 229) { return; }
				if(e.key === "Escape") {
					e.preventDefault();
					this.cancelEdit();
				} else if(e.key === "Enter") {
					e.preventDefault();
					this.commitEdit();
				}
			});

			row.appendChild(label);
			row.appendChild(input);
			form.appendChild(row);
		}

		return form;
	}

	getEditValue() {
		if(this.contentContainer) {
			const textarea = this.contentContainer.querySelector(".pm-nodeview-editor");
			if(textarea) return textarea.value;
			const form = this.contentContainer.querySelector(".pm-nodeview-form");
			if(form) {
				const result = {};
				for(const input of form.querySelectorAll(".pm-nodeview-form-input")) {
					result[input.dataset.key] = input.value;
				}
				return result;
			}
		}
		return "";
	}

	getEmptyPlaceholderText() {
		return this.constructor.getLanguageString("Placeholder/Empty", "(empty)");
	}

	renderEmptyPlaceholder(text) {
		if(!this.contentContainer) return;
		this.clearEmptyPlaceholder();
		const placeholder = this.document.createElement("div");
		placeholder.className = "pm-nodeview-empty-placeholder";
		placeholder.textContent = text || this.getEmptyPlaceholderText();
		this.contentContainer.appendChild(placeholder);
	}

	clearEmptyPlaceholder() {
		if(!this.contentContainer) return;
		const existing = this.contentContainer.querySelector(".pm-nodeview-empty-placeholder");
		if(existing) existing.remove();
	}

	handleDelete() {
		const pos = this.getPos();
		if(typeof pos !== "number") return;
		const tr = this.view.state.tr.delete(pos, pos + this.node.nodeSize);
		this.view.dispatch(tr);
	}

	selectNode() {
		this.selected = true;
		if(this.dom) this.dom.classList.add("pm-nodeview-selected");
	}

	deselectNode() {
		this.selected = false;
		if(this.dom) this.dom.classList.remove("pm-nodeview-selected");
	}

	update(node) {
		if(node.type !== this.node.type) return false;
		this.node = node;
		this.updateTitle();
		if(!this.isEditMode) {
			this.renderViewMode();
		}
		return true;
	}

	destroy() {
		this._destroyed = true;
		if(this.blockActions) this.blockActions.destroy();
		if(this.window) {
			this._pendingTimeouts.forEach((id) => this.window.clearTimeout(id));
			this._pendingAnimationFrames.forEach((id) => this.window.cancelAnimationFrame(id));
		}
		this._pendingTimeouts.length = 0;
		this._pendingAnimationFrames.length = 0;
		if(this._renderedContentSelectionGuardsInstalled && this.contentContainer) {
			this.contentContainer.removeEventListener("mousedown", this._renderedContentMouseDownHandler, true);
			this._renderedContentSelectionGuardsInstalled = false;
		}
	}

	scheduleTimeout(callback, delay) {
		if(!this.window || this._destroyed) {
			return null;
		}
		const id = this.window.setTimeout(() => {
			const index = this._pendingTimeouts.indexOf(id);
			if(index !== -1) {
				this._pendingTimeouts.splice(index, 1);
			}
			if(!this._destroyed) {
				callback();
			}
		}, delay || 0);
		this._pendingTimeouts.push(id);
		return id;
	}

	scheduleAnimationFrame(callback) {
		if(!this.window || this._destroyed) {
			return null;
		}
		const id = this.window.requestAnimationFrame(() => {
			const index = this._pendingAnimationFrames.indexOf(id);
			if(index !== -1) {
				this._pendingAnimationFrames.splice(index, 1);
			}
			if(!this._destroyed) {
				callback();
			}
		});
		this._pendingAnimationFrames.push(id);
		return id;
	}

	shouldStopControlEvent(event) {
		if(!event || !event.target || !this.dom || !this.dom.contains(event.target)) {
			return false;
		}
		if(typeof event.target.closest !== "function") {
			return false;
		}
		return !!event.target.closest(
			".pm-nodeview-header, .pm-nodeview-btn, .pm-nodeview-editor, .pm-nodeview-form, .pm-nodeview-form-input"
		);
	}

	installRenderedContentSelectionGuards() {
		if(this._renderedContentSelectionGuardsInstalled || !this.contentContainer) {
			return;
		}
		this.contentContainer.addEventListener("mousedown", this._renderedContentMouseDownHandler, true);
		this._renderedContentSelectionGuardsInstalled = true;
	}

	selectBlockNode() {
		if(!this.view || typeof this.getPos !== "function") {
			return false;
		}
		const pos = this.getPos();
		if(typeof pos !== "number") {
			return false;
		}
		try {
			const tr = this.view.state.tr.setSelection(NodeSelection.create(this.view.state.doc, pos)).scrollIntoView();
			this.view.dispatch(tr);
			this.view.focus();
			return true;
		} catch(e) {
			return false;
		}
	}

	// eslint-disable-next-line class-methods-use-this
	usesExternalRenderedContent() {
		return false;
	}

	isRenderedContentInteractiveTarget(target) {
		if(!target || !this.contentContainer || typeof target.closest !== "function") {
			return false;
		}
		const interactive = target.closest(
			"input, textarea, button, select, option, label, a[href], summary, details, [contenteditable='true'], [contenteditable=''], [tabindex], [role='button'], [role='checkbox'], [role='textbox'], [role='combobox'], [role='link'], [role='menuitem'], audio[controls], video[controls]"
		);
		return !!(interactive && this.contentContainer.contains(interactive));
	}

	handleRenderedContentMouseDown(event) {
		if(this.isEditMode || !this.usesExternalRenderedContent() || !event || !event.target || !this.contentContainer) {
			return;
		}
		if(!this.contentContainer.contains(event.target)) {
			return;
		}
		if(this.isRenderedContentInteractiveTarget(event.target)) {
			return;
		}
		event.preventDefault();
		event.stopPropagation();
		this.selectBlockNode();
	}

	shouldStopRenderedContentEvent(event) {
		if(!this.usesExternalRenderedContent() || !event || !event.target || !this.contentContainer) {
			return false;
		}
		if(!this.contentContainer.contains(event.target)) {
			return false;
		}
		if(this.isRenderedContentInteractiveTarget(event.target)) {
			return true;
		}
		switch(event.type) {
			case "mousedown":
			case "mouseup":
			case "click":
			case "dblclick":
			case "focus":
			case "focusin":
			case "keydown":
			case "keypress":
			case "keyup":
			case "beforeinput":
			case "input":
			case "compositionstart":
			case "compositionupdate":
			case "compositionend":
			case "paste":
			case "cut":
			case "drop":
				return true;
			default:
				return false;
		}
	}

	stopEvent(event) {
		return this.shouldStopControlEvent(event) || this.isEditMode || this.shouldStopRenderedContentEvent(event);
	}

	// eslint-disable-next-line class-methods-use-this
	ignoreMutation() {
		return true;
	}

	// Override in subclasses
	updateTitle() {
		throw new Error(this.constructor.name + " must implement updateTitle()");
	}

	renderEditMode() {
		throw new Error(this.constructor.name + " must implement renderEditMode()");
	}

	renderViewMode() {
		throw new Error(this.constructor.name + " must implement renderViewMode()");
	}

	saveEdit(_value) {
		throw new Error(this.constructor.name + " must implement saveEdit()");
	}
}

exports.BaseSourceEditableNodeView = BaseSourceEditableNodeView;
