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

// Intersect the viewport with clipping ancestors, then convert to popup coordinates.
function popupBounds(node,absolute) {
	const doc = node.ownerDocument, win = doc.defaultView, parent = node.offsetParent, view = win.visualViewport;
	let left = view ? view.offsetLeft : 0, top = view ? view.offsetTop : 0,
		right = view ? left + view.width : doc.documentElement.clientWidth,
		bottom = view ? top + view.height : doc.documentElement.clientHeight,
		x = -win.scrollX, y = -win.scrollY;
	for(let el = parent; el && el !== doc.documentElement; el = el.parentElement) {
		const style = win.getComputedStyle(el);
		if(el === doc.body && style.position === "static") {
			break;
		}
		const rect = el.getBoundingClientRect(), l = rect.left + el.clientLeft, t = rect.top + el.clientTop;
		if(el === parent) {
			x = l - el.scrollLeft;
			y = t - el.scrollTop;
		}
		if((el === parent && !absolute) || style.overflowX !== "visible") {
			left = Math.max(left,l);
			right = Math.min(right,l + el.clientWidth);
		}
		if((el === parent && !absolute) || style.overflowY !== "visible") {
			top = Math.max(top,t);
			bottom = Math.min(bottom,t + el.clientHeight);
		}
	}
	// Match the coordinate conversion used by Popup.show for @ states.
	if(absolute) {
		for(let el = parent; el; el = el.offsetParent) {
			x -= el.offsetLeft;
			y -= el.offsetTop;
		}
	}
	return {left: left-x+5,top: top-y+5,right: right-x-5,bottom: bottom-y-5,rtl: win.getComputedStyle(node).direction === "rtl"};
}

function computePopupCoordinates(popup,position,popupWidth,popupHeight) {
	let left,top;
	switch(position) {
		case "left":
			left = popup.left - popupWidth;
			top = popup.top;
			break;
		case "above":
			left = popup.left;
			top = popup.top - popupHeight;
			break;
		case "aboveright":
			left = popup.left + popup.width;
			top = popup.top + popup.height - popupHeight;
			break;
		case "belowright":
			left = popup.left + popup.width;
			top = popup.top + popup.height;
			break;
		case "right":
			left = popup.left + popup.width;
			top = popup.top;
			break;
		case "belowleft":
			left = popup.left + popup.width - popupWidth;
			top = popup.top + popup.height;
			break;
		case "aboveleft":
			left = popup.left - popupWidth;
			top = popup.top - popupHeight;
			break;
		default:
			left = popup.left;
			top = popup.top + popup.height;
			position = "below";
			break;
	}
	return {position,left,top};
}

// Keep the preferred alignment on ties. Only slide parallel to the trigger edge.
function autoPosition(p,preferred,w,h,b) {
	const sides = preferred === "left" || preferred === "right" ? ["left","right"] : ["above","below"];
	let best;
	for(const side of[preferred,...sides]) {
		let{left,top} = computePopupCoordinates(p,side,w,h),
			width = b.right - b.left, height = b.bottom - b.top;
		if(side === "left" || side === "right" || side === "aboveright") {
			width = side === "left" ? p.left - b.left : b.right - left;
			top = Math.max(b.top,Math.min(top,b.bottom - h));
		} else {
			if(b.rtl && (side === "above" || side === "below")) {
				left = p.left + p.width - w;
			}
			height = top < p.top ? p.top - b.top : b.bottom - top;
			left = Math.max(b.left,Math.min(left,b.right - w));
		}
		const overflow = Math.max(0,w - width) + Math.max(0,h - height);
		if(!best || overflow < best.overflow) {
			best = {left,top,width,height,overflow};
		}
		if(!overflow) {
			break;
		}
	}
	return best;
}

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

RevealWidget.prototype.watchPopup = function(node) {
	const win = node.ownerDocument.defaultView,
		targets = win.visualViewport ? [win,win.visualViewport] : [win],
		update = () => this.positionPopup(node),
		observer = win.ResizeObserver && new win.ResizeObserver(update);
	if(observer) {
		observer.observe(node);
		if(node.offsetParent) {
			observer.observe(node.offsetParent);
		}
	}
	for(const target of targets) {
		target.addEventListener("resize",update);
		target.addEventListener("scroll",update,true);
	}
	this.positionerCleanup = () => {
		for(const target of targets) {
			target.removeEventListener("resize",update);
			target.removeEventListener("scroll",update,true);
		}
		if(observer) {
			observer.disconnect();
		}
	};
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
	// A custom positioner owns both the initial placement and subsequent updates.
	const hardClamp = ["right","bottom","both"].includes(this.clampToParent);
	if(!hardClamp && this.clampToParent !== "none" && this.clampToParent !== "auto") {
		if(!this.popupPositioners) {
			RevealWidget.prototype.popupPositioners = $tw.modules.applyMethods("popup-positioner");
		}
		const positioner = this.popupPositioners[this.clampToParent];
		if(typeof positioner === "function") {
			this.disposePopupPositioner();
			this.positionerCleanup = positioner(this,domNode);
			if(this.positionerCleanup !== false) {
				return;
			}
		}
	}
	const popupWidth = domNode.offsetWidth,
		popupHeight = domNode.offsetHeight;
	let{left,top,position} = computePopupCoordinates(this.popup,this.position,popupWidth,popupHeight);
	if(this.clampToParent === "auto") {
		const result = autoPosition(this.popup,position,popupWidth,popupHeight,popupBounds(domNode,this.popup.absolute));
		left = result.left;
		top = result.top;
		domNode.style.setProperty("--tw-popup-width",Math.max(0,result.width) + "px");
		domNode.style.setProperty("--tw-popup-height",Math.max(0,result.height) + "px");
		if(!this.positionerCleanup) {
			this.watchPopup(domNode);
		}
	} else if(hardClamp) {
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
	if(this.clampToParent !== "auto" && !this.positionAllowNegative) {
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
	if(changedAttributes.state || changedAttributes.type || changedAttributes.text || changedAttributes.position || changedAttributes.clamp || changedAttributes.updatePopupPosition || changedAttributes.positionAllowNegative || changedAttributes["default"] || changedAttributes.animate || changedAttributes.stateTitle || changedAttributes.stateField || changedAttributes.stateIndex) {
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
