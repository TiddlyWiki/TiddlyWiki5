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
	if(this.revealTag && $tw.config.htmlUnsafeElements.indexOf(this.revealTag) === -1) {
		tag = this.revealTag;
	}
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
		$tw.utils.addClass(domNode,"tc-popup"); // Make sure that clicks don't dismiss popups within the revealed content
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
	domNode.style.position = "absolute";
	domNode.style.zIndex = "1000";
	this.disposePopupPositioner();
	const hardClamp = ["right","bottom","both"].includes(this.clampToParent);
	if(!hardClamp && this.clampToParent !== "none") {
		if(!this.popupPositioners) {
			RevealWidget.prototype.popupPositioners = $tw.modules.applyMethods("popup-positioner");
		}
		if(this.clampToParent === "auto") {
			const modifiers = $tw.utils.parseStringArray(this.getAttribute("popupModifiers",""))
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
	let{left,top} = $tw.utils.popupCoordinates(this.popup,this.position,popupWidth,popupHeight);
	if(hardClamp) {
		// Hard-clamp mode: shift coordinates without flipping direction.
		let parentWidth,parentHeight;
		if(this.popup.absolute) {
			parentWidth = window.innerWidth;
			parentHeight = window.innerHeight;
		} else {
			parentWidth = domNode.offsetParent.offsetWidth;
			parentHeight = domNode.offsetParent.offsetHeight;
		}
		const right = left + popupWidth,
			bottom = top + popupHeight;
		if((this.clampToParent === "both" || this.clampToParent === "right") && right > parentWidth) {
			left = parentWidth - popupWidth;
		}
		if((this.clampToParent === "both" || this.clampToParent === "bottom") && bottom > parentHeight) {
			top = parentHeight - popupHeight;
		}
		// clamping on left and top sides is taken care of by positionAllowNegative
	}
	if(!this.positionAllowNegative) {
		left = Math.max(0,left);
		top = Math.max(0,top);
	}
	if(this.popup.absolute) {
		// Traverse the offsetParent chain and correct the offset to make it relative to the parent node.
		for(let offsetParentDomNode = domNode.offsetParent; offsetParentDomNode; offsetParentDomNode = offsetParentDomNode.offsetParent) {
			left -= offsetParentDomNode.offsetLeft;
			top -= offsetParentDomNode.offsetTop;
		}
	}
	domNode.style.left = left + "px";
	domNode.style.top = top + "px";
};

/*
Compute the internal state of the widget
*/
RevealWidget.prototype.execute = function() {
	// Get our parameters
	this.state = this.getAttribute("state");
	this.revealTag = this.getAttribute("tag");
	this.type = this.getAttribute("type");
	this.text = this.getAttribute("text");
	this.position = this.getAttribute("position");
	this.positionAllowNegative = this.getAttribute("positionAllowNegative") === "yes";
	// class attribute handled in assignDomNodeClasses()
	this.style = this.getAttribute("style","");
	this["default"] = this.getAttribute("default","");
	this.animate = this.getAttribute("animate","no");
	this.retain = this.getAttribute("retain","no");
	this.openAnimation = this.animate === "no" ? undefined : "open";
	this.closeAnimation = this.animate === "no" ? undefined : "close";
	this.updatePopupPosition = this.getAttribute("updatePopupPosition","no") === "yes";
	this.clampToParent = this.getAttribute("clamp","none");
	// Compute the title of the state tiddler and read it
	this.stateTiddlerTitle = this.state;
	this.stateTitle = this.getAttribute("stateTitle");
	this.stateField = this.getAttribute("stateField");
	this.stateIndex = this.getAttribute("stateIndex");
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
		reservedClasses: "tc-reveal"
	});
};

/*
Selectively refreshes the widget if needed. Returns true if the widget or any of its children needed re-rendering
*/
RevealWidget.prototype.refresh = function(changedTiddlers) {
	var changedAttributes = this.computeAttributes();
	if(changedAttributes.state || changedAttributes.type || changedAttributes.text || changedAttributes.position || changedAttributes.clamp || changedAttributes.popupModifiers || changedAttributes.updatePopupPosition || changedAttributes.positionAllowNegative || changedAttributes["default"] || changedAttributes.animate || changedAttributes.stateTitle || changedAttributes.stateField || changedAttributes.stateIndex) {
		this.refreshSelf();
		return true;
	} else {
		var currentlyOpen = this.isOpen;
		this.readState();
		if(changedAttributes.style) {
			this.domNode.style = this.getAttribute("style","");
		}
		if(this.isOpen !== currentlyOpen) {
			if(this.retain === "yes" || (this.animate !== "no" && $tw.anim)) {
				this.updateState();
			} else {
				this.refreshSelf();
				return true;
			}
		} else if(this.type === "popup" && this.isOpen && !this.domNode.isTiddlyWikiFakeDom &&
			(changedAttributes.style || (this.updatePopupPosition && (changedTiddlers[this.state] || changedTiddlers[this.stateTitle])))) {
			this.positionPopup(this.domNode);
		}
		if(changedAttributes["class"]) {
			this.assignDomNodeClasses();
		}
		return this.refreshChildren(changedTiddlers);
	}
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
			$tw.utils.addClass(domNode,"tc-popup"); // Make sure that clicks don't dismiss popups within the revealed content
		}
		$tw.anim.perform(this.openAnimation,domNode);
	} else {
		this.disposePopupPositioner();
		$tw.anim.perform(this.closeAnimation,domNode,{callback: function() {
			//make sure that the state hasn't changed during the close animation
			self.readState();
			if(!self.isOpen) {
				if(self.retain === "yes") {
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
