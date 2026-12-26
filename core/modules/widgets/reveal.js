/*\
title: $:/core/modules/widgets/reveal.js
type: application/javascript
module-type: widget

Reveal widget

\*/

"use strict";

var Widget = require("$:/core/modules/widgets/widget.js").widget;

var Popup = require("$:/core/modules/utils/dom/popup.js");

var RevealWidget = function(parseTreeNode,options) {
	this.initialise(parseTreeNode,options);
};

/*
Inherit from the base widget class
*/
RevealWidget.prototype = new Widget();

/*
Render this widget into the DOM
*/
RevealWidget.prototype.render = function(parent,nextSibling) {
	this.parentDomNode = parent;
	this.computeAttributes();
	this.execute();
	var tag = this.parseTreeNode.isBlock ? "div" : "span";
	tag = $tw.utils.makeTagNameSafe(this.revealTag,tag);
	var domNode = this.document.createElement(tag);
	this.domNode = domNode;
	this.assignDomNodeClasses();
	if(this.style) {
		domNode.setAttribute("style",this.style);
	}
	parent.insertBefore(domNode,nextSibling);
	this.domNodes.push(domNode);
	this.renderChildren(domNode,null);
	if(!domNode.isTiddlyWikiFakeDom && this.type === "popup" && this.isOpen) {
		this.positionPopup(domNode);
	}
	if(!this.isOpen) {
		domNode.setAttribute("hidden","true");
	}
};

RevealWidget.prototype.disposePopupPositioner = function() {
	const dispose = this.positionerCleanup;
	// Detach first so a reentrant cleanup cannot dispose the same resources twice.
	this.positionerCleanup = null;
	if(typeof dispose === "function") {
		dispose();
	}
};

RevealWidget.prototype.onDestroy = function() {
	this.disposePopupPositioner();
};

RevealWidget.prototype.positionPopup = function(domNode) {
	domNode.classList.add("tc-popup"); // Clicks inside the popup must not dismiss it.
	domNode.style.position = "absolute";
	domNode.style.zIndex = "1000";
	this.disposePopupPositioner();
	const hardClamp = ["right","bottom","both"].includes(this.clampToParent);
	if(!hardClamp && this.clampToParent !== "none") {
		if(!this.popupPositioners) {
			RevealWidget.prototype.popupPositioners = $tw.modules.applyMethods("popup-positioner");
		}
		if(this.clampToParent === "auto") {
			const modifiers = $tw.utils.parseStringArray(this.getAttribute(this.legacyMode ? "popupModifiers" : "$popupModifiers",""))
				.map((name) => this.popupPositioners[name]).filter(Boolean);
			this.positionerCleanup = $tw.utils.watchPopup({
				reference: this.popup,floating: domNode,position: this.position,widget: this,
				modifiers: $tw.hooks.invokeHook("th-popup-modifiers",modifiers,this)
			});
			return;
		}
		const positioner = this.popupPositioners[this.clampToParent];
		if(typeof positioner === "function") {
			this.positionerCleanup = positioner(this,domNode);
			if(this.positionerCleanup !== false) {
				return;
			}
		}
	}
	const popupWidth = domNode.offsetWidth,
		popupHeight = domNode.offsetHeight;
	const coords = Popup.popupCoordinates(this.popup,this.position,popupWidth,popupHeight);
	if(hardClamp) {
		const parent = domNode.offsetParent, win = domNode.ownerDocument.defaultView;
		if(this.clampToParent !== "bottom") {
			coords.left = Math.min(coords.left,(this.popup.absolute ? win.innerWidth : parent.offsetWidth) - popupWidth);
		}
		if(this.clampToParent !== "right") {
			coords.top = Math.min(coords.top,(this.popup.absolute ? win.innerHeight : parent.offsetHeight) - popupHeight);
		}
	}
	if(!this.positionAllowNegative) {
		coords.left = Math.max(0,coords.left);
		coords.top = Math.max(0,coords.top);
	}
	if(this.popup.absolute) {
		Popup.offsetPopup(coords,domNode,-1);
	}
	domNode.style.left = coords.left + "px";
	domNode.style.top = coords.top + "px";
};

/*
Collect the attributes we need, in the process determining whether we're being used in legacy mode
*/
RevealWidget.prototype.collectAttributes = function() {
	// Detect legacy mode: true if no attributes start with $
	this.legacyMode = this.isLegacyMode();
	// Get the attributes for the appropriate mode
	const prefix = this.legacyMode ? "" : "$";
	this.state = this.getAttribute(prefix + "state");
	this.revealTag = this.getAttribute(prefix + "tag");
	this.type = this.getAttribute(prefix + "type");
	this.text = this.getAttribute(prefix + "text");
	this.position = this.getAttribute(prefix + "position");
	this.positionAllowNegative = this.getAttribute(prefix + "positionAllowNegative") === "yes";
	// class attribute handled in assignDomNodeClasses()
	this.style = this.getAttribute(prefix + "style","");
	this["default"] = this.getAttribute(prefix + "default","");
	this.animate = this.getAttribute(prefix + "animate","no");
	this.openAnimation = this.animate === "no" ? undefined : "open";
	this.closeAnimation = this.animate === "no" ? undefined : "close";
	this.updatePopupPosition = this.getAttribute(prefix + "updatePopupPosition","no") === "yes";
	this.clampToParent = this.getAttribute(prefix + "clamp","none");
	// Compute the title of the state tiddler and read it
	this.stateTiddlerTitle = this.state;
	this.stateTitle = this.getAttribute(prefix + "stateTitle");
	this.stateField = this.getAttribute(prefix + "stateField");
	this.stateIndex = this.getAttribute(prefix + "stateIndex");
};

/*
Compute the internal state of the widget
*/
RevealWidget.prototype.execute = function() {
	// Get our parameters
	this.collectAttributes();
	this.popup = null;
	this.readState();
	// Construct the child widgets
	var childNodes = this.isOpen ? this.parseTreeNode.children : [];
	this.hasChildNodes = this.isOpen;
	this.makeChildWidgets(childNodes);
};

/*
Read the state tiddler
*/
RevealWidget.prototype.readState = function() {
	// Read the information from the state tiddler
	var state,
		defaultState = this["default"];
	if(this.stateTitle) {
		var stateTitleTiddler = this.wiki.getTiddler(this.stateTitle);
		if(this.stateField) {
			state = stateTitleTiddler ? stateTitleTiddler.getFieldString(this.stateField) || defaultState : defaultState;
		} else if(this.stateIndex) {
			state = stateTitleTiddler ? this.wiki.extractTiddlerDataItem(this.stateTitle,this.stateIndex) || defaultState : defaultState;
		} else if(stateTitleTiddler) {
			state = this.wiki.getTiddlerText(this.stateTitle) || defaultState;
		} else {
			state = defaultState;
		}
	} else {
		state = this.stateTiddlerTitle ? this.wiki.getTextReference(this.state,this["default"],this.getVariable("currentTiddler")) : this["default"];
	}
	if(state === null) {
		state = this["default"];
	}
	switch(this.type) {
		case "popup":
			this.readPopupState(state);
			break;
		case "match":
			this.isOpen = this.text === state;
			break;
		case "nomatch":
			this.isOpen = this.text !== state;
			break;
		case "lt":
			this.isOpen = !!(this.compareStateText(state) < 0);
			break;
		case "gt":
			this.isOpen = !!(this.compareStateText(state) > 0);
			break;
		case "lteq":
			this.isOpen = !(this.compareStateText(state) > 0);
			break;
		case "gteq":
			this.isOpen = !(this.compareStateText(state) < 0);
			break;
	}
};

RevealWidget.prototype.compareStateText = function(state) {
	return state.localeCompare(this.text,undefined,{numeric: true,sensitivity: "case"});
};

RevealWidget.prototype.readPopupState = function(state) {
	const popup = Popup.parseCoordinates(state);
	// Scroll and resize must use the opening coordinates unless updates are enabled.
	if(!this.popup || !popup || this.updatePopupPosition) {
		this.popup = popup;
	}
	this.isOpen = !!popup;
};

RevealWidget.prototype.assignDomNodeClasses = function() {
	this.appliedClass = this.applyDomNodeClasses(this.domNode,{
		oldClassString: this.appliedClass,
		newClassString: this.getAttribute(this.legacyMode ? "class" : "$class",""),
		reservedClasses: "tc-reveal"
	});
};

const refreshAttributes = [
	"state","type","text","position","clamp","popupModifiers",
	"updatePopupPosition","positionAllowNegative","default","animate",
	"stateTitle","stateField","stateIndex","tag"
];

/*
Selectively refreshes the widget if needed. Returns true if the widget or any of its children needed re-rendering
*/
RevealWidget.prototype.refresh = function(changedTiddlers) {
	var changedAttributes = this.computeAttributes();
	if(this.hasChangedAttributes(refreshAttributes,changedAttributes)) {
		this.refreshSelf();
		return true;
	} else {
		var currentlyOpen = this.isOpen;
		this.readState();
		if(this.hasChangedAttributes(["style"],changedAttributes)) {
			this.domNode.setAttribute("style",this.getAttribute(this.legacyMode ? "style" : "$style",""));
		}
		if(this.hasChangedAttributes(["class"],changedAttributes)) {
			this.assignDomNodeClasses();
		}
		if(this.isOpen !== currentlyOpen) {
			if(this.getAttribute(this.legacyMode ? "retain" : "$retain","no") === "yes" || (this.animate !== "no" && $tw.anim)) {
				this.updateState();
			} else {
				this.refreshSelf();
				return true;
			}
		} else if(this.type === "popup" && this.isOpen && !this.domNode.isTiddlyWikiFakeDom &&
			(Object.keys(changedAttributes).length || (this.updatePopupPosition && this.hasStateChanged(changedTiddlers)))) {
			// Positioners can read arbitrary attributes. Keep the popup's children intact.
			this.positionPopup(this.domNode);
		}
		return this.refreshChildren(changedTiddlers);
	}
};

/*
The state attribute is a text reference so check whether the tiddler has changed
*/
RevealWidget.prototype.hasStateChanged = function(changedTiddlers) {
	var stateTitle = this.stateTitle;
	if(!stateTitle && this.state) {
		stateTitle = $tw.utils.parseTextReference(this.state).title || this.getVariable("currentTiddler");
	}
	return !!stateTitle && !!changedTiddlers[stateTitle];
};

/*
Called by refresh() to dynamically show or hide the content
*/
RevealWidget.prototype.updateState = function() {
	var self = this;
	// Read the current state
	this.readState();
	// Construct the child nodes if needed
	var domNode = this.domNodes[0];
	if(this.isOpen && !this.hasChildNodes) {
		this.hasChildNodes = true;
		this.makeChildWidgets(this.parseTreeNode.children);
		this.renderChildren(domNode,null);
	}
	// Animate our DOM node
	if(this.isOpen) {
		domNode.removeAttribute("hidden");
		// Position popup after making it visible to ensure correct dimensions
		if(!domNode.isTiddlyWikiFakeDom && this.type === "popup") {
			this.positionPopup(domNode);
		}
		$tw.anim.perform(this.openAnimation,domNode);
	} else {
		this.disposePopupPositioner();
		$tw.anim.perform(this.closeAnimation,domNode,{callback: function() {
			//make sure that the state hasn't changed during the close animation
			self.readState();
			if(!self.isOpen) {
				if(self.getAttribute(self.legacyMode ? "retain" : "$retain","no") === "yes") {
					domNode.setAttribute("hidden","true");
				} else if(self.isStillRendered(domNode)) {
					self.refreshSelf();
				}
			}
		}});
	}
};

/*
Check that this widget is still in the widget tree and still owns the given DOM node.
*/
RevealWidget.prototype.isStillRendered = function(domNode) {
	return this.domNodes[0] === domNode && !!this.parentWidget && this.parentWidget.children.includes(this);
};

exports.reveal = RevealWidget;
