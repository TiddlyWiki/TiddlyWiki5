/*\
title: $:/core/modules/widgets/droppable.js
type: application/javascript
module-type: widget

Droppable widget

\*/

"use strict";

var Widget = require("$:/core/modules/widgets/widget.js").widget;

var DroppableWidget = function(parseTreeNode,options) {
	this.initialise(parseTreeNode,options);
};

/*
Inherit from the base widget class
*/
DroppableWidget.prototype = new Widget();

/*
Render this widget into the DOM
*/
DroppableWidget.prototype.render = function(parent,nextSibling) {
	var tag = this.parseTreeNode.isBlock ? "div" : "span",
		domNode;
	// Remember parent
	this.parentDomNode = parent;
	// Compute attributes and execute state
	this.computeAttributes();
	this.execute();
	tag = $tw.utils.makeTagNameSafe(this.droppableTag,tag);
	// Create element and assign classes
	domNode = this.document.createElement(tag);
	this.domNode = domNode;
	this.assignDomNodeClasses();
	// Assign data- attributes and style. attributes
	this.assignAttributes(domNode,{
		sourcePrefix: "data-",
		destPrefix: "data-"
	});
	// Add event handlers. Each handler checks whether the widget is currently interested in drags
	$tw.utils.addEventListeners(domNode,[
		{name: "dragenter", handlerObject: this, handlerMethod: "handleDragEnterEvent"},
		{name: "dragover", handlerObject: this, handlerMethod: "handleDragOverEvent"},
		{name: "dragleave", handlerObject: this, handlerMethod: "handleDragLeaveEvent"},
		{name: "drop", handlerObject: this, handlerMethod: "handleDropEvent"}
	]);
	// Insert element
	parent.insertBefore(domNode,nextSibling);
	this.domNodes.push(domNode);
	this.renderChildren(domNode,null);
	// Stack of outstanding enter/leave events
	this.currentlyEntered = [];
};

DroppableWidget.prototype.hasDropActions = function() {
	return !!(this.droppableActions || this.droppableListActions);
};

/*
A disabled widget ignores drags, an enabled one handles them if it has actions, or has been told to always consume them
*/
DroppableWidget.prototype.handlesDrag = function() {
	return this.droppableEnable && (this.hasDropActions() || this.droppableStopPropagation === "always");
};

/*
An effect of "none" refuses the drop: there is no highlighting and no actions are performed
*/
DroppableWidget.prototype.acceptsDrop = function() {
	return this.droppableEffect !== "none";
};

DroppableWidget.prototype.updateHighlight = function() {
	if(this.currentlyEntered.length > 0 && this.acceptsDrop()) {
		$tw.utils.addClass(this.domNodes[0],"tc-dragover");
	} else {
		$tw.utils.removeClass(this.domNodes[0],"tc-dragover");
	}
};

DroppableWidget.prototype.applyStopPropagation = function(event) {
	if(this.droppableStopPropagation === "always" || (this.droppableStopPropagation === "onaction" && this.hasDropActions())) {
		event.stopPropagation();
	}
};

DroppableWidget.prototype.enterDrag = function(event) {
	if(this.currentlyEntered.indexOf(event.target) === -1) {
		this.currentlyEntered.push(event.target);
	}
	this.updateHighlight();
};

DroppableWidget.prototype.leaveDrag = function(event) {
	var pos = this.currentlyEntered.indexOf(event.target);
	if(pos !== -1) {
		this.currentlyEntered.splice(pos,1);
	}
	// Remove highlighting if we're leaving externally. The hacky second condition is to resolve a problem with Firefox whereby there is an erroneous dragenter event if the node being dragged is within the dropzone
	if(this.currentlyEntered.length === 0 || (this.currentlyEntered.length === 1 && this.currentlyEntered[0] === $tw.dragInProgress)) {
		this.currentlyEntered = [];
		if(this.domNodes[0]) {
			$tw.utils.removeClass(this.domNodes[0],"tc-dragover");
		}
	}
};

DroppableWidget.prototype.handleDragEnterEvent  = function(event) {
	if(!this.handlesDrag()) {
		return false;
	}
	this.enterDrag(event);
	// Tell the browser that we're ready to handle the drop
	event.preventDefault();
	// Possibly tell the browser not to ripple the drag up to any parent drop handlers
	this.applyStopPropagation(event);
	return false;
};

DroppableWidget.prototype.handleDragOverEvent  = function(event) {
	// Check for being over a TEXTAREA or INPUT
	if(["TEXTAREA","INPUT"].indexOf(event.target.tagName) !== -1) {
		return false;
	}
	if(!this.handlesDrag()) {
		return false;
	}
	// Tell the browser that we're still interested in the drop
	event.preventDefault();
	// Set the drop effect
	event.dataTransfer.dropEffect = this.droppableEffect;
	// Stop enclosing elements from replacing the drop effect
	this.applyStopPropagation(event);
	return false;
};

DroppableWidget.prototype.handleDragLeaveEvent  = function(event) {
	this.leaveDrag(event);
	return false;
};

DroppableWidget.prototype.handleDropEvent  = function(event) {
	var self = this;
	this.leaveDrag(event);
	// Check for being over a TEXTAREA or INPUT
	if(["TEXTAREA","INPUT"].indexOf(event.target.tagName) !== -1) {
		return false;
	}
	if(!this.handlesDrag()) {
		return false;
	}
	if(!this.acceptsDrop()) {
		event.preventDefault();
		this.applyStopPropagation(event);
		return false;
	}
	var dataTransfer = event.dataTransfer;
	// Remove highlighting
	$tw.utils.removeClass(this.domNodes[0],"tc-dragover");
	// Try to import the various data types we understand
	if(this.droppableActions) {
		$tw.utils.importDataTransfer(dataTransfer,null,function(fieldsArray) {
			fieldsArray.forEach(function(fields) {
				self.performActions(fields.title || fields.text,event);
			});
		});
	}
	// Send a TitleList to performListActions
	if(this.droppableListActions) {
		$tw.utils.importDataTransfer(dataTransfer,null,function(fieldsArray) {
			var titleList = [];
			fieldsArray.forEach(function(fields) {
				titleList.push(fields.title || fields.text);
			});
			self.performListActions($tw.utils.stringifyList(titleList),event);
		});
	}
	// Tell the browser that we handled the drop
	event.preventDefault();
	// Possibly stop the drop ripple up to any parent handlers
	this.applyStopPropagation(event);
	return false;
};

DroppableWidget.prototype.performListActions = function(titleList,event) {
	if(this.droppableListActions) {
		var modifierKey = $tw.keyboardManager.getEventModifierKeyDescriptor(event);
		this.invokeActionString(this.droppableListActions,this,event,{actionTiddlerList: titleList, modifier: modifierKey});
	}
};

DroppableWidget.prototype.performActions = function(title,event) {
	if(this.droppableActions) {
		var modifierKey = $tw.keyboardManager.getEventModifierKeyDescriptor(event);
		this.invokeActionString(this.droppableActions,this,event,{actionTiddler: title, modifier: modifierKey});
	}
};

/*
Compute the internal state of the widget
*/
DroppableWidget.prototype.execute = function() {
	this.readAttributes();
	// Make child widgets
	this.makeChildWidgets();
};

DroppableWidget.prototype.readAttributes = function() {
	this.droppableActions = this.getAttribute("actions");
	this.droppableListActions = this.getAttribute("listActions");
	this.droppableEffect = this.getAttribute("effect","copy");
	this.droppableTag = this.getAttribute("tag");
	this.droppableEnable = (this.getAttribute("enable") || "yes") === "yes";
	this.disabledClass = this.getAttribute("disabledClass","");
	this.droppableStopPropagation = this.getAttribute("stopPropagation","always");
};

DroppableWidget.prototype.assignDomNodeClasses = function() {
	this.appliedClass = this.applyDomNodeClasses(this.domNode,{
		oldClassString: this.appliedClass,
		newClassString: [this.getAttribute("class",""),this.droppableEnable ? "" : this.disabledClass].join(" ").trim(),
		reservedClasses: "tc-droppable"
	});
};

/*
Selectively refreshes the widget if needed. Returns true if the widget or any of its children needed re-rendering
*/
DroppableWidget.prototype.refresh = function(changedTiddlers) {
	var changedAttributes = this.computeAttributes();
	if(changedAttributes.tag) {
		this.refreshSelf();
		return true;
	}
	// Update in place so an ongoing drag from within is not interrupted
	this.readAttributes();
	if(changedAttributes["class"] || changedAttributes.enable || changedAttributes.disabledClass) {
		this.assignDomNodeClasses();
	}
	if(!this.handlesDrag()) {
		this.currentlyEntered = [];
		$tw.utils.removeClass(this.domNodes[0],"tc-dragover");
	} else {
		// The effect may have changed during a drag
		this.updateHighlight();
	}
	this.assignAttributes(this.domNodes[0],{
		changedAttributes: changedAttributes,
		sourcePrefix: "data-",
		destPrefix: "data-"
	});
	return this.refreshChildren(changedTiddlers);
};

exports.droppable = DroppableWidget;
