/*\
title: $:/core/modules/widgets/checkbox.js
type: application/javascript
module-type: widget

Checkbox widget

\*/

"use strict";

var Widget = require("$:/core/modules/widgets/widget.js").widget;

var CheckboxWidget = function(parseTreeNode,options) {
	this.initialise(parseTreeNode,options);
};

/*
Inherit from the base widget class
*/
CheckboxWidget.prototype = new Widget();

/*
Render this widget into the DOM
*/
CheckboxWidget.prototype.render = function(parent,nextSibling) {
	var isChecked;
	// Save the parent dom node
	this.parentDomNode = parent;
	// Compute our attributes
	this.computeAttributes();
	// Execute our logic
	this.execute();
	// Create our elements
	this.labelDomNode = this.document.createElement("label");
	this.labelDomNode.setAttribute("class","tc-checkbox " + this.checkboxClass);
	this.inputDomNode = this.document.createElement("input");
	this.inputDomNode.setAttribute("type","checkbox");
	if(this.isWikitextCheckbox && !this.checkboxSourceTitle) {
		this.inputDomNode.setAttribute("disabled",true);
	}
	isChecked = this.getValue();
	this.currentValue = isChecked;
	if(isChecked) {
		this.inputDomNode.setAttribute("checked","true");
		$tw.utils.addClass(this.labelDomNode,"tc-checkbox-checked");
	}
	if(isChecked === undefined && this.checkboxIndeterminate === "yes") {
		this.inputDomNode.indeterminate = true;
	}
	if(this.tabIndex) {
		this.inputDomNode.setAttribute("tabindex", this.tabIndex);
	}
	if(this.isDisabled === "yes") {
		this.inputDomNode.setAttribute("disabled",true);
	}
	this.labelDomNode.appendChild(this.inputDomNode);
	this.spanDomNode = this.document.createElement("span");
	this.labelDomNode.appendChild(this.spanDomNode);
	// Assign data- attributes
	this.assignAttributes(this.inputDomNode,{
		sourcePrefix: "data-",
		destPrefix: "data-"
	});
	// Add a click event handler
	$tw.utils.addEventListeners(this.inputDomNode,[
		{name: "change", handlerObject: this, handlerMethod: "handleChangeEvent"}
	]);
	// Insert the label into the DOM and render any children
	parent.insertBefore(this.labelDomNode,nextSibling);
	this.domNodes.push(this.labelDomNode);
	this.renderChildren(this.spanDomNode,null);
};

CheckboxWidget.prototype.getValue = function() {
	// Wikitext inline mode: state comes directly from the parse tree node
	if(this.isWikitextCheckbox) {
		return !!this.parseTreeNode.checked;
	}
	var tiddler = this.wiki.getTiddler(this.checkboxTitle);
	if(tiddler || this.checkboxFilter) {
		if(tiddler && this.checkboxTag) {
			if(this.checkboxInvertTag === "yes") {
				return !tiddler.hasTag(this.checkboxTag);
			} else {
				return tiddler.hasTag(this.checkboxTag);
			}
		}
		if(tiddler && (this.checkboxField || this.checkboxIndex)) {
			// Same logic applies to fields and indexes
			var value;
			if(this.checkboxField) {
				if($tw.utils.hop(tiddler.fields,this.checkboxField)) {
					value = tiddler.fields[this.checkboxField] || "";
				} else {
					value = this.checkboxDefault || "";
				}
			} else {
				value = this.wiki.extractTiddlerDataItem(tiddler,this.checkboxIndex,this.checkboxDefault || "");
			}
			if(value === this.checkboxChecked) {
				return true;
			}
			if(value === this.checkboxUnchecked) {
				return false;
			}
			// Neither value found: were both specified?
			if(this.checkboxChecked && !this.checkboxUnchecked) {
				return false; // Absence of checked value
			}
			if(this.checkboxUnchecked && !this.checkboxChecked) {
				return true; // Absence of unchecked value
			}
			if(this.checkboxChecked && this.checkboxUnchecked) {
				// Both specified but neither found: indeterminate or false, depending
				if(this.checkboxIndeterminate === "yes") {
					return undefined;
				} else {
					return false;
				}
			}
		}
		if(this.checkboxListField || this.checkboxListIndex || this.checkboxFilter) {
			// Same logic applies to lists and filters
			var list;
			if(this.checkboxListField) {
				if($tw.utils.hop(tiddler.fields,this.checkboxListField)) {
					list = tiddler.getFieldList(this.checkboxListField) || [];
				} else {
					list = $tw.utils.parseStringArray(this.checkboxDefault || "") || [];
				}
			} else if(this.checkboxListIndex) {
				list = $tw.utils.parseStringArray(this.wiki.extractTiddlerDataItem(tiddler,this.checkboxListIndex,this.checkboxDefault || "")) || [];
			} else {
				list = this.wiki.filterTiddlers(this.checkboxFilter,this) || [];
			}
			if(list.indexOf(this.checkboxChecked) !== -1) {
				return true;
			}
			if(list.indexOf(this.checkboxUnchecked) !== -1) {
				return false;
			}
			// Neither one present
			if(this.checkboxChecked && !this.checkboxUnchecked) {
				return false; // Absence of checked value
			}
			if(this.checkboxUnchecked && !this.checkboxChecked) {
				return true; // Absence of unchecked value
			}
			if(this.checkboxChecked && this.checkboxUnchecked) {
				// Both specified but neither found: indeterminate or false, depending
				if(this.checkboxIndeterminate === "yes") {
					return undefined;
				} else {
					return false;
				}
			}
			// Neither specified, so empty list is false, non-empty is true
			return !!list.length;
		}
	} else {
		if(this.checkboxTag) {
			return false;
		}
		if(this.checkboxField || this.checkboxIndex) {
			if(this.checkboxDefault === this.checkboxChecked) {
				return true;
			}
			if(this.checkboxDefault === this.checkboxUnchecked) {
				return false;
			}
		}
	}
	return false;
};

/*
Handle a click on a wikitext inline checkbox: splice [x] or [ ] into the
source tiddler's text field at the position recorded in the parse tree node.
*/
CheckboxWidget.prototype.handleTextCheckboxChange = function(checked) {
	let sourceTiddler = this.wiki.getTiddler(this.checkboxSourceTitle),
		text,
		tokenStart = this.parseTreeNode.start,
		tokenEnd = this.parseTreeNode.end,
		markerStart = this.parseTreeNode.markerStart,
		markerEnd = this.parseTreeNode.markerEnd,
		marker,
		replacement,
		newText;
	if(!sourceTiddler) {
		return false;
	}
	text = sourceTiddler.fields.text || "";
	if(typeof tokenStart !== "number" || typeof tokenEnd !== "number" ||
		typeof markerStart !== "number" || typeof markerEnd !== "number" ||
		tokenEnd !== tokenStart + 3 || markerStart !== tokenStart + 1 ||
		markerEnd !== markerStart + 1 || markerEnd !== tokenEnd - 1 ||
		tokenStart < 0 || tokenEnd > text.length) {
		return false;
	}
	if(text.charAt(tokenStart) !== "[" || text.charAt(tokenEnd - 1) !== "]") {
		return false;
	}
	marker = text.substring(markerStart, markerEnd);
	if(marker !== " " && marker !== "x" && marker !== "X") {
		return false;
	}
	replacement = checked ? "x" : " ";
	if(marker === replacement) {
		return true;
	}
	newText = text.substring(0, markerStart) + replacement + text.substring(markerEnd);
	this.wiki.addTiddler(new $tw.Tiddler(
		this.wiki.getCreationFields(),
		sourceTiddler,
		{text: newText},
		this.wiki.getModificationFields()
	));
	return true;
};

CheckboxWidget.prototype.handleChangeEvent = function(event) {
	const checked = this.inputDomNode.checked;
	if(this.isWikitextCheckbox) {
		if(!this.handleTextCheckboxChange(checked)) {
			this.inputDomNode.checked = !checked;
			return;
		}
	} else {
		let tiddler = this.wiki.getTiddler(this.checkboxTitle),
			fallbackFields = {text: ""},
			newFields = {title: this.checkboxTitle},
			hasChanged = false,
			tagCheck = false,
			hasTag = tiddler && tiddler.hasTag(this.checkboxTag),
			value = checked ? this.checkboxChecked : this.checkboxUnchecked,
			notValue = checked ? this.checkboxUnchecked : this.checkboxChecked;
		if(this.checkboxTag && this.checkboxInvertTag === "yes") {
			tagCheck = hasTag === checked;
		} else {
			tagCheck = hasTag !== checked;
		}
		// Set the tag if specified
		if(this.checkboxTag && (!tiddler || tagCheck)) {
			newFields.tags = tiddler ? (tiddler.fields.tags || []).slice(0) : [];
			const pos = newFields.tags.indexOf(this.checkboxTag);
			if(pos !== -1) {
				newFields.tags.splice(pos,1);
			}
			if(this.checkboxInvertTag === "yes" && !checked) {
				newFields.tags.push(this.checkboxTag);
			} else if(this.checkboxInvertTag !== "yes" && checked) {
				newFields.tags.push(this.checkboxTag);
			}
			hasChanged = true;
		}
		// Set the field if specified
		if(this.checkboxField) {
			if(!tiddler || tiddler.fields[this.checkboxField] !== value) {
				newFields[this.checkboxField] = value;
				hasChanged = true;
			}
		}
		// Set the index if specified
		if(this.checkboxIndex) {
			const indexValue = this.wiki.extractTiddlerDataItem(this.checkboxTitle,this.checkboxIndex);
			if(!tiddler || indexValue !== value) {
				hasChanged = true;
			}
		}
		// Set the list field (or index) if specified
		let listContents;
		if(this.checkboxListField || this.checkboxListIndex) {
			let fieldContents;
			if(this.checkboxListField) {
				fieldContents = (tiddler ? tiddler.fields[this.checkboxListField] : undefined) || [];
			} else {
				fieldContents = this.wiki.extractTiddlerDataItem(this.checkboxTitle,this.checkboxListIndex);
			}
			if($tw.utils.isArray(fieldContents)) {
				// Make a copy so we can modify it without changing original that's refrenced elsewhere
				listContents = fieldContents.slice(0);
			} else if(fieldContents === undefined) {
				listContents = [];
			} else if(typeof fieldContents === "string") {
				listContents = $tw.utils.parseStringArray(fieldContents);
				// No need to copy since parseStringArray returns a fresh array, not refrenced elsewhere
			} else {
				// Field was neither an array nor a string; it's probably something that shouldn't become
				// an array (such as a date field), so bail out *without* triggering actions
				return;
			}
			const oldPos = notValue ? listContents.indexOf(notValue) : -1,
				newPos = value ? listContents.indexOf(value) : -1;
			if(oldPos === -1 && newPos !== -1) {
				// old value absent, new value present: no change needed
			} else if(oldPos === -1) {
				// neither one was present
				if(value) {
					listContents.push(value);
					hasChanged = true;
				} else {
					// value unspecified? then leave list unchanged
				}
			} else if(newPos === -1) {
				// old value present, new value absent
				if(value) {
					listContents[oldPos] = value;
					hasChanged = true;
				} else {
					listContents.splice(oldPos, 1);
					hasChanged = true;
				}
			} else {
				// both were present: just remove the old one, leave new alone
				listContents.splice(oldPos, 1);
				hasChanged = true;
			}
			if(this.checkboxListField) {
				newFields[this.checkboxListField] = $tw.utils.stringifyList(listContents);
			}
			// The listIndex case will be handled in the if(hasChanged) block below
		}
		if(hasChanged) {
			const options = this.getTimestampOptions();
			if(this.checkboxIndex) {
				this.wiki.setText(this.checkboxTitle,"",this.checkboxIndex,value,options);
			} else if(this.checkboxListIndex) {
				const listIndexValue = (listContents && listContents.length) ? $tw.utils.stringifyList(listContents) : undefined;
				this.wiki.setText(this.checkboxTitle,"",this.checkboxListIndex,listIndexValue,options);
			} else {
				const {creationFields, modificationFields} = this.getTimestampFields();
				this.wiki.addTiddler(new $tw.Tiddler(creationFields,fallbackFields,tiddler,newFields,modificationFields));
			}
		}
	}
	// Trigger actions (always run regardless of mode)
	var actions = this.getAttribute("actions"),
		checkActions = this.getAttribute("checkactions"),
		uncheckActions = this.getAttribute("uncheckactions");
	if(actions) {
		this.invokeActionString(actions,this,event);
	}
	if(checkActions && checked) {
		this.invokeActionString(checkActions,this,event);
	}
	if(uncheckActions && !checked) {
		this.invokeActionString(uncheckActions,this,event);
	}
};

/*
Compute the internal state of the widget
*/
CheckboxWidget.prototype.execute = function() {
	// Get the parameters from the attributes
	this.checkboxTitle = this.getAttribute("tiddler",this.getVariable("currentTiddler"));
	this.checkboxTag = this.getAttribute("tag");
	this.checkboxField = this.getAttribute("field");
	this.checkboxIndex = this.getAttribute("index");
	this.checkboxListField = this.getAttribute("listField");
	this.checkboxListIndex = this.getAttribute("listIndex");
	this.checkboxFilter = this.getAttribute("filter");
	this.checkboxChecked = this.getAttribute("checked");
	this.checkboxUnchecked = this.getAttribute("unchecked");
	this.checkboxDefault = this.getAttribute("default");
	this.checkboxIndeterminate = this.getAttribute("indeterminate","no");
	this.checkboxClass = this.getAttribute("class","");
	this.checkboxInvertTag = this.getAttribute("invertTag","");
	this.isDisabled = this.getAttribute("disabled","no");
	this.tabIndex = this.getAttribute("tabindex");
	this.setTimestampVariable();
	this.isWikitextCheckbox = this.parseTreeNode.checked !== undefined
		&& typeof this.parseTreeNode.start === "number"
		&& typeof this.parseTreeNode.end === "number"
		&& typeof this.parseTreeNode.markerStart === "number"
		&& typeof this.parseTreeNode.markerEnd === "number";
	// A node without sourceTitle comes from text that is not a whole tiddler, such as a macro body, so it stays read-only
	this.checkboxSourceTitle = this.isWikitextCheckbox ? this.parseTreeNode.sourceTitle : undefined;
	this.makeChildWidgets();
};

/*
Selectively refreshes the widget if needed. Returns true if the widget or any of its children needed re-rendering
*/
CheckboxWidget.prototype.refresh = function(changedTiddlers) {
	var changedAttributes = this.computeAttributes();
	if(changedAttributes.tiddler || changedAttributes.tag || changedAttributes.invertTag || changedAttributes.field || changedAttributes.index || changedAttributes.listField || changedAttributes.listIndex || changedAttributes.filter || changedAttributes.checked || changedAttributes.unchecked || changedAttributes["default"] || changedAttributes.indeterminate || changedAttributes["class"] || changedAttributes.disabled || changedAttributes.tabindex || changedAttributes["$timestamp"]) {
		this.refreshSelf();
		return true;
	} else {
		var refreshed = false,
			titleChanged = !!changedTiddlers[this.checkboxTitle];
		if(!this.isWikitextCheckbox && (titleChanged || this.checkboxFilter)) {
			var isChecked = this.getValue();
			if(titleChanged || isChecked !== this.currentValue) {
				this.currentValue = isChecked;
				this.inputDomNode.checked = !!isChecked;
				this.inputDomNode.indeterminate = (isChecked === undefined && this.checkboxIndeterminate === "yes");
				refreshed = true;
				if(isChecked) {
					$tw.utils.addClass(this.labelDomNode,"tc-checkbox-checked");
				} else {
					$tw.utils.removeClass(this.labelDomNode,"tc-checkbox-checked");
				}
			}
		}
		this.assignAttributes(this.inputDomNode,{
			changedAttributes: changedAttributes,
			sourcePrefix: "data-",
			destPrefix: "data-"
		});
		return this.refreshChildren(changedTiddlers) || refreshed;
	}
};

exports.checkbox = CheckboxWidget;
