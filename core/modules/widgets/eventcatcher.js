/*\
title: $:/core/modules/widgets/eventcatcher.js
type: application/javascript
module-type: widget

Event handler widget

\*/

"use strict";

var Widget = require("$:/core/modules/widgets/widget.js").widget;

var EventWidget = function(parseTreeNode,options) {
	this.initialise(parseTreeNode,options);
};

/*
Inherit from the base widget class
*/
EventWidget.prototype = new Widget();

/*
Render this widget into the DOM
*/
EventWidget.prototype.render = function(parent,nextSibling) {
	// Remember parent
	this.parentDomNode = parent;
	// Compute attributes and execute state
	this.computeAttributes();
	this.execute();
	// Create element
	var tag = this.parseTreeNode.isBlock ? "div" : "span";
	tag = $tw.utils.makeTagNameSafe(this.elementTag,tag);
	var domNode = this.document.createElement(tag);
	this.domNode = domNode;
	// Assign classes
	this.assignDomNodeClasses();
	// Add our event handlers
	this.toggleListeners();
	// Insert element
	parent.insertBefore(domNode,nextSibling);
	this.domNodes.push(domNode);
	this.renderChildren(domNode,null);
};

/*
Compute the internal state of the widget
*/
EventWidget.prototype.execute = function() {
	var self = this;
	this.types = [];
	$tw.utils.each(this.attributes,function(value,key) {
		if(key.charAt(0) === "$" && key !== "$timestamp") {
			self.types.push(key.slice(1));
		}
	});
	this.pointerCaptureMode = this.getAttribute("pointerCapture","no");
	this.elementTag = this.getAttribute("tag");
	this._eventListeners = null;
	this._lostCaptureListener = null;
	this._captureActiveListeners = Object.create(null);
	this._capturePointerId = undefined;
	this._captureTarget = undefined;
	// Make child widgets
	this.makeChildWidgets();
};

/*
Cache and pre-create all event listeners, called when first needed
*/
EventWidget.prototype.cacheEventListeners = function() {
	if(this._eventListeners) {
		return;
	}
	this._eventListeners = Object.create(null);
	this._captureActiveListeners = Object.create(null);
	this._dynamicOnlyEvents = ["pointerup","pointercancel","pointermove"];

	const clearPointerCapture = (event) => {
		if(Number.isInteger(this._capturePointerId) && event.pointerId === this._capturePointerId) {
			this.stopPointerCapture(this._capturePointerId);
		}
	};

	const attachDynamicOnlyListeners = () => {
		this._dynamicOnlyEvents.forEach((dt) => {
			const listener = this._eventListeners[dt];
			if(listener) {
				this._captureActiveListeners[dt] = listener;
				this.domNode.addEventListener(dt, listener, false);
			}
		});
	};
	if(this.pointerCaptureMode === "dynamic") {
		["pointerdown","pointerup","pointercancel"].forEach((type) => {
			if(!this.types.includes(type)) {
				this.types.push(type);
			}
		});
	}

	// Create the listeners
	this.types.forEach((type) => {
		this._eventListeners[type] = (event) => {
			const selectedNode = this.checkEvent(event, type);
			if(type === "pointerup" || type === "pointercancel") {
				clearPointerCapture(event);
				// Keep the dynamic listeners while another pointer is still captured
				if(!Number.isInteger(this._capturePointerId)) {
					this.cleanupDynamicListeners();
				}
			}
			if(!selectedNode) {
				return false;
			}
			// Handle pointer capture for pointerdown
			if(type === "pointerdown") {
				if(this.pointerCaptureMode !== "no") {
					this.startPointerCapture(event.pointerId, event.target);
				}
				if(this.pointerCaptureMode === "dynamic") {
					attachDynamicOnlyListeners();
				}
			}
			return this.handleEvent(event, type, selectedNode);
		};
	});
	if(this.pointerCaptureMode !== "no") {
		this._lostCaptureListener = (event) => {
			if(event.target === this.domNode && (!Number.isInteger(this._capturePointerId) || event.pointerId === this._capturePointerId)) {
				this._capturePointerId = undefined;
				this._captureTarget = undefined;
				this.cleanupDynamicListeners();
			}
		};
	}
};

/*
Check if an event qualifies and return the matching selected node
*/
EventWidget.prototype.checkEvent = function(event, type) {
	const domNode = this.domNode;
	let node = event.target;

	// Use capture target if valid
	if(this._captureTarget && event.pointerId === this._capturePointerId) {
		if(domNode.contains(this._captureTarget)) {
			node = this._captureTarget;
		} else {
			// Clear stale reference
			this.stopPointerCapture(this._capturePointerId);
		}
	}

	if(node && node.nodeType === 3) {
		node = node.parentNode;
	}
	if(!node || node.nodeType !== 1) {
		return null;
	}

	const selector = this.getAttribute("selector"),
		matchSelector = this.getAttribute("matchSelector");

	try {
		if(matchSelector && !node.matches(matchSelector)) {
			return null;
		}
		if(selector) {
			const match = node.closest(selector);
			if(!match || match === domNode || !domNode.contains(match)) {
				return null;
			}
			return match;
		}
	} catch(e) {
		if(e && e.name === "SyntaxError") {
			if(!this._warnedInvalidSelector) {
				this._warnedInvalidSelector = true;
				console.log("eventcatcher widget: invalid selector: " + e.message);
			}
			return null;
		}
		throw e;
	}
	return node;
};

/*
Handle the event and execute actions
*/
EventWidget.prototype.handleEvent = function(event, type, selectedNode) {
	if(!selectedNode) {
		return false;
	}
	let actions = this.getAttribute("$"+type),
		stopPropagation = this.getAttribute("stopPropagation","onaction");

	if(actions) {
		let variables = $tw.utils.extend(
			{},
			$tw.utils.collectDOMVariables(selectedNode, this.domNode, event),
			{
				"eventJSON": JSON.stringify($tw.utils.copyObjectPropertiesSafe(event)),
				"modifier": $tw.keyboardManager.getEventModifierKeyDescriptor(event),
				"event-type": event.type.toString()
			}
		);

		if("button" in event) {
			const mouseButtonMap = {0:"left",1:"middle",2:"right"};
			variables["event-mousebutton"] = mouseButtonMap[event.button] || "";
		}
		this.invokeActionString(actions, this, event, variables);
	}

	if((actions && stopPropagation === "onaction") || stopPropagation === "always") {
		event.preventDefault();
		event.stopPropagation();
		return true;
	}
	return false;
};

EventWidget.prototype.startPointerCapture = function(pointerId, captureTarget) {
	// Start capture only if none active; pointerId can be 0
	if(!Number.isInteger(this._capturePointerId) && this.domNode && this.domNode.setPointerCapture) {
		try {
			this.domNode.setPointerCapture(pointerId);
		} catch(e) {
			return false;
		}
		this._capturePointerId = pointerId;
		this._captureTarget = captureTarget;
		return true;
	}
	return false;
};

EventWidget.prototype.stopPointerCapture = function(pointerId) {
	if(this.domNode && this.domNode.hasPointerCapture && this.domNode.hasPointerCapture(pointerId)) {
		this.domNode.releasePointerCapture(pointerId);
	}
	this._capturePointerId = undefined;
	this._captureTarget = undefined;
};

/*
Attach all relevant listeners
*/
EventWidget.prototype.attachListeners = function() {
	this.cacheEventListeners();
	const domNode = this.domNode;
	Object.keys(this._eventListeners).forEach((type) => {
		if(this.pointerCaptureMode === "dynamic" && this._dynamicOnlyEvents.includes(type)) {
			return; //skip dynamic-only events
		}
		domNode.addEventListener(type, this._eventListeners[type], false);
	});
	if(this._lostCaptureListener) {
		domNode.addEventListener("lostpointercapture", this._lostCaptureListener, false);
	}
};

/*
Remove dynamic active listeners
*/
EventWidget.prototype.cleanupDynamicListeners = function() {
	const domNode = this.domNode;
	Object.keys(this._captureActiveListeners || {}).forEach((type) => {
		domNode.removeEventListener(type, this._captureActiveListeners[type], false);
	});
	this._captureActiveListeners = Object.create(null);
};

/*
Remove all listeners
*/
EventWidget.prototype.removeAllListeners = function() {
	if(Number.isInteger(this._capturePointerId)) {
		this.stopPointerCapture(this._capturePointerId);
	}
	const domNode = this.domNode;
	Object.keys(this._eventListeners || {}).forEach((type) => {
		domNode.removeEventListener(type, this._eventListeners[type], false);
	});
	if(this._lostCaptureListener) {
		domNode.removeEventListener("lostpointercapture", this._lostCaptureListener, false);
	}
	this.cleanupDynamicListeners();
	this._capturePointerId = undefined;
	this._captureTarget = undefined;
};

EventWidget.prototype.isEnabled = function() {
	return this.getAttribute("enabled","yes") !== "no";
};

/*
Enable or disable listeners
*/
EventWidget.prototype.toggleListeners = function() {
	if(this.isEnabled()) {
		this.attachListeners();
	} else {
		this.removeAllListeners();
	}
};

/*
Assign DOM node classes
*/
EventWidget.prototype.assignDomNodeClasses = function() {
	this.appliedClass = this.applyDomNodeClasses(this.domNode,{
		oldClassString: this.appliedClass,
		reservedClasses: "tc-eventcatcher"
	});
};

/*
Refresh widget
*/
EventWidget.prototype.refresh = function(changedTiddlers) {
	const changedAttributes = this.computeAttributes();
	if(changedAttributes.tag || changedAttributes.pointerCapture) {
		this.refreshSelf();
		return true;
	}
	if(changedAttributes["class"]) {
		this.assignDomNodeClasses();
	}
	if(changedAttributes.enabled) {
		this.toggleListeners();
	}
	return this.refreshChildren(changedTiddlers);
};

exports.eventcatcher = EventWidget;
