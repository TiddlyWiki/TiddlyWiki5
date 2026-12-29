/*\
title: $:/core/modules/utils/dom.js
type: application/javascript
module-type: utils

Various static DOM-related utility functions.

\*/

"use strict";

var Popup = require("$:/core/modules/utils/dom/popup.js");


/*
Select text in a an input or textarea (setSelectionRange crashes on certain input types)
*/
exports.setSelectionRangeSafe = function(node,start,end,direction) {
	try {
		node.setSelectionRange(start,end,direction);
	} catch(e) {
		node.select();
	}
};

/*
Select the text in an input or textarea by position
*/
exports.setSelectionByPosition = function(node,selectFromStart,selectFromEnd) {
	$tw.utils.setSelectionRangeSafe(node,selectFromStart,node.value.length - selectFromEnd);
};

exports.removeChildren = function(node) {
	while(node.hasChildNodes()) {
		node.removeChild(node.firstChild);
	}
};

/*
Get the first parent element that has scrollbars or use the body as fallback.
*/
exports.getScrollContainer = function(el) {
	var doc = el.ownerDocument;
	while(el.parentNode) {
		el = el.parentNode;
		if(el.scrollTop) {
			return el;
		}
	}
	return doc.body;
};

/*
Get the scroll position of the viewport
Returns:
	{
		x: horizontal scroll position in pixels,
		y: vertical scroll position in pixels
	}
*/
exports.getScrollPosition = function(srcWindow) {
	var scrollWindow = srcWindow || window;
	if("scrollX" in scrollWindow) {
		return {x: scrollWindow.scrollX, y: scrollWindow.scrollY};
	} else {
		return {x: scrollWindow.document.documentElement.scrollLeft, y: scrollWindow.document.documentElement.scrollTop};
	}
};

/*
Adjust the height of a textarea to fit its content, preserving scroll position, and return the height
*/
exports.resizeTextAreaToFit = function(domNode,minHeight) {
	// Get the scroll container and register the current scroll position
	var container = $tw.utils.getScrollContainer(domNode),
		scrollTop = container.scrollTop;
	// Measure the specified minimum height
	// Measure the specified minimum height
	domNode.style.height = minHeight;
	var measuredHeight = domNode.offsetHeight || parseInt(minHeight,10);
	// Temporarily force rows=1 during auto-measurement so the intrinsic floor
	// is one row rather than the HTML default of two; restore afterwards
	var hadRowsAttr = domNode.hasAttribute("rows"),
		savedRows = hadRowsAttr ? domNode.getAttribute("rows") : null;
	if(!hadRowsAttr) {
		domNode.setAttribute("rows","1");
	}
	// Set its height to auto so that it snaps to the correct height
	domNode.style.height = "auto";
	// Calculate the revised height. The +1 covers the subpixel shortfall from
	// scrollHeight, offsetHeight and clientHeight all being rounded to integers
	var newHeight = Math.max(domNode.scrollHeight + domNode.offsetHeight - domNode.clientHeight + 1,measuredHeight);
	// Restore the original rows attribute state
	if(!hadRowsAttr) {
		domNode.removeAttribute("rows");
	} else {
		domNode.setAttribute("rows",savedRows);
	}
	// Only try to change the height if it has changed
	if(newHeight !== domNode.offsetHeight) {
		domNode.style.height = newHeight + "px";
		// Make sure that the dimensions of the textarea are recalculated
		$tw.utils.forceLayout(domNode);
		// Set the container to the position we registered at the beginning
		container.scrollTop = scrollTop;
	}
	return newHeight;
};

/*
Gets the bounding rectangle of an element in absolute page coordinates
*/
exports.getBoundingPageRect = function(element) {
	var scrollPos = $tw.utils.getScrollPosition(element.ownerDocument.defaultView),
		clientRect = element.getBoundingClientRect();
	return {
		left: clientRect.left + scrollPos.x,
		width: clientRect.width,
		right: clientRect.right + scrollPos.x,
		top: clientRect.top + scrollPos.y,
		height: clientRect.height,
		bottom: clientRect.bottom + scrollPos.y
	};
};

/*
Saves a named password in the browser
*/
exports.savePassword = function(name,password) {
	var done = false;
	try {
		window.localStorage.setItem("tw5-password-" + name,password);
		done = true;
	} catch(e) {
	}
	if(!done) {
		$tw.savedPasswords = $tw.savedPasswords || Object.create(null);
		$tw.savedPasswords[name] = password;
	}
};

/*
Retrieve a named password from the browser
*/
exports.getPassword = function(name) {
	var value;
	try {
		value = window.localStorage.getItem("tw5-password-" + name);
	} catch(e) {
	}
	if(value !== undefined) {
		return value;
	} else {
		return ($tw.savedPasswords || Object.create(null))[name] || "";
	}
};

/*
The ancestor of a node that a column layout, such as the masonry story river, lays out
*/
exports.getColumnLayoutItem = function(domNode) {
	var view = domNode && domNode.ownerDocument && domNode.ownerDocument.defaultView;
	if(!view || !view.getComputedStyle) {
		return null;
	}
	for(var node = domNode; node && node.nodeType === 1; node = node.parentNode) {
		var parent = node.parentNode;
		if(parent && parent.nodeType === 1) {
			var style = view.getComputedStyle(parent);
			if(style && (style.columnCount !== "auto" || style.columnWidth !== "auto")) {
				return node;
			}
		}
	}
	return null;
};

exports.isInColumnLayout = function(domNode) {
	return !!exports.getColumnLayoutItem(domNode);
};

exports.pinColumnLayout = function(domNode) {
	var item = exports.getColumnLayoutItem(domNode),
		container = item && item.parentNode;
	if(!container) {
		return;
	}
	var blocks = [],
		heights = [],
		t;
	var view = container.ownerDocument && container.ownerDocument.defaultView;
	for(t=0; t<container.children.length; t++) {
		var child = container.children[t],
			position = view && view.getComputedStyle && view.getComputedStyle(child).position;
		// Anything taken out of the flow is not laid out by the columns and has no size to hold
		if(child.style && position !== "absolute" && position !== "fixed") {
			blocks.push(child);
		}
	}
	for(t=0; t<blocks.length; t++) {
		heights.push(blocks[t].offsetHeight);
	}
	for(t=0; t<blocks.length; t++) {
		blocks[t].setAttribute("data-column-pinned","yes");
		blocks[t].style.height = heights[t] + "px";
	}
};

/*
Let them size themselves to their content again
*/
exports.releaseColumnLayout = function(document) {
	if(!document || !document.querySelectorAll) {
		return;
	}
	$tw.utils.each(document.querySelectorAll("[data-column-pinned]"),function(node) {
		node.removeAttribute("data-column-pinned");
		node.style.height = "";
	});
};

/*
Hold the column item containing a node at its height, so the columns do not reflow around it
while it is still moving
*/
exports.holdColumnItemHeight = function(domNode,duration) {
	var item = exports.getColumnLayoutItem(domNode);
	if(!item || item === domNode) {
		return;
	}
	$tw.utils.setStyle(item,[
		{height: item.offsetHeight + "px"}
	]);
	setTimeout(function() {
		$tw.utils.setStyle(item,[
			{height: ""}
		]);
	},duration);
};

/*
Take a node out of the flow where it stands, so that what surrounds it can close over the space
while it goes on animating. Pass a {left,top,width,height} to put back one that has since left
the document
*/
exports.detachFromFlow = function(domNode,geometry) {
	if(!domNode || !domNode.style) {
		return;
	}
	geometry = geometry || {
		left: domNode.offsetLeft,
		top: domNode.offsetTop,
		width: domNode.offsetWidth,
		height: domNode.offsetHeight
	};
	var left = geometry.left,
		top = geometry.top,
		width = geometry.width,
		height = geometry.height;
	domNode.setAttribute("data-animate-detached","yes");
	$tw.utils.setStyle(domNode,[
		{width: width + "px"},
		{height: height + "px"},
		{left: left + "px"},
		{top: top + "px"},
		{margin: "0"},
		{position: "absolute"},
		{"z-index": "500"}
	]);
};

/*
Mark a node kept on the page only long enough to be played away, so that anything else reading
the page passes over it
*/
exports.markLeaving = function(domNode) {
	if(domNode && domNode.setAttribute) {
		domNode.setAttribute("data-animate-leaving","yes");
	}
};

/*
Mark a node a storyview is playing in, so that anything else leaves it where the storyview puts it
*/
exports.markEntering = function(domNode,duration) {
	if(!domNode || !domNode.setAttribute) {
		return;
	}
	domNode.setAttribute("data-animate-entering","yes");
	setTimeout(function() {
		if(domNode.removeAttribute) {
			domNode.removeAttribute("data-animate-entering");
		}
	},duration);
};

/*
Reading element.offsetWidth, forces layout reflow of a dom node and its descendents
*/
exports.forceLayout = function(element) {
	void element.offsetWidth;
};

/*
Pulse an element for debugging purposes
*/
exports.pulseElement = function(element) {
	var eventName = $tw.utils.convertEventName("animationEnd");
	// Event handler to remove the class at the end
	element.addEventListener(eventName,function handler(event) {
		element.removeEventListener(eventName,handler,false);
		$tw.utils.removeClass(element,"tc-pulse");
	},false);
	// Apply the pulse class
	$tw.utils.removeClass(element,"tc-pulse");
	$tw.utils.forceLayout(element);
	$tw.utils.addClass(element,"tc-pulse");
};

/*
Attach specified event handlers to a DOM node
domNode: where to attach the event handlers
events: array of event handlers to be added (see below)
Each entry in the events array is an object with these properties:
handlerFunction: optional event handler function
handlerObject: optional event handler object
handlerMethod: optionally specifies object handler method name (defaults to `handleEvent`)
*/
exports.addEventListeners = function(domNode,events) {
	$tw.utils.each(events,function(eventInfo) {
		var handler;
		if(eventInfo.handlerFunction) {
			handler = eventInfo.handlerFunction;
		} else if(eventInfo.handlerObject) {
			if(eventInfo.handlerMethod) {
				handler = function(event) {
					eventInfo.handlerObject[eventInfo.handlerMethod].call(eventInfo.handlerObject,event);
				};
			} else {
				handler = eventInfo.handlerObject;
			}
		}
		domNode.addEventListener(eventInfo.name,handler,false);
	});
};

/*
Get the computed styles applied to an element as an array of strings of individual CSS properties
*/
exports.getComputedStyles = function(domNode) {
	// Nodes within an iframe are styled by the view of their own document
	var view = (domNode.ownerDocument && domNode.ownerDocument.defaultView) || window,
		textAreaStyles = view.getComputedStyle(domNode,null),
		styleDefs = [],
		name;
	for(var t=0; t<textAreaStyles.length; t++) {
		name = textAreaStyles[t];
		styleDefs.push(name + ": " + textAreaStyles.getPropertyValue(name) + ";");
	}
	return styleDefs;
};

/*
Apply a set of styles passed as an array of strings of individual CSS properties
*/
exports.setStyles = function(domNode,styleDefs) {
	domNode.style.cssText = styleDefs.join("");
};

/*
Copy the computed styles from a source element to a destination element
*/
exports.copyStyles = function(srcDomNode,dstDomNode) {
	$tw.utils.setStyles(dstDomNode,$tw.utils.getComputedStyles(srcDomNode));
};

/*
Copy plain text to the clipboard on browsers that support it
*/
exports.copyToClipboard = function(text,options) {
	options = options || {};
	text = text || "";
	var textArea = document.createElement("textarea");
	textArea.style.position = "fixed";
	textArea.style.top = 0;
	textArea.style.left = 0;
	textArea.style.fontSize = "12pt";
	textArea.style.width = "2em";
	textArea.style.height = "2em";
	textArea.style.padding = 0;
	textArea.style.border = "none";
	textArea.style.outline = "none";
	textArea.style.boxShadow = "none";
	textArea.style.background = "transparent";
	textArea.value = text;
	document.body.appendChild(textArea);
	textArea.select();
	textArea.setSelectionRange(0,text.length);
	var succeeded = false;
	try {
		succeeded = document.execCommand("copy");
	} catch(err) {
	}
	if(!options.doNotNotify) {
		var successNotification = options.successNotification || "$:/language/Notifications/CopiedToClipboard/Succeeded",
			failureNotification = options.failureNotification || "$:/language/Notifications/CopiedToClipboard/Failed";
		$tw.notifier.display(succeeded ? successNotification : failureNotification);
	}
	document.body.removeChild(textArea);
};

/*
Collect DOM variables
*/
exports.collectDOMVariables = function(selectedNode,domNode,event) {
	var variables = {},
		selectedNodeRect,
		domNodeRect;
	if(selectedNode) {
		$tw.utils.each(selectedNode.attributes,function(attribute) {
			variables["dom-" + attribute.name] = attribute.value.toString();
		});
		
		if("offsetLeft" in selectedNode) {
			// Add variables with a (relative and absolute) popup coordinate string for the selected node
			var nodeRect = {
				left: selectedNode.offsetLeft,
				top: selectedNode.offsetTop,
				width: selectedNode.offsetWidth,
				height: selectedNode.offsetHeight
			};
			variables["tv-popup-coords"] = Popup.buildCoordinates(Popup.coordinatePrefix.csOffsetParent,nodeRect);

			var absRect = Popup.offsetPopup($tw.utils.extend({},nodeRect),selectedNode,1);
			variables["tv-popup-abs-coords"] = Popup.buildCoordinates(Popup.coordinatePrefix.csAbsolute,absRect);

			// Add variables for offset of selected node
			variables["tv-selectednode-posx"] = selectedNode.offsetLeft.toString();
			variables["tv-selectednode-posy"] = selectedNode.offsetTop.toString();
			variables["tv-selectednode-width"] = selectedNode.offsetWidth.toString();
			variables["tv-selectednode-height"] = selectedNode.offsetHeight.toString();
			if(selectedNode.getBoundingClientRect) {
				var selectedNodeExactRect = selectedNode.getBoundingClientRect();
				variables["tv-selectednode-exact-width"] = selectedNodeExactRect.width.toString();
				variables["tv-selectednode-exact-height"] = selectedNodeExactRect.height.toString();
			}
		}
	}
	
	if(domNode && ("offsetWidth" in domNode)) {
		variables["tv-widgetnode-width"] = domNode.offsetWidth.toString();
		variables["tv-widgetnode-height"] = domNode.offsetHeight.toString();
	}

	if(event && ("clientX" in event) && ("clientY" in event)) {
		if(selectedNode) {
			// Add variables for event X and Y position relative to selected node
			selectedNodeRect = selectedNode.getBoundingClientRect();
			variables["event-fromselected-posx"] = (event.clientX - selectedNodeRect.left).toString();
			variables["event-fromselected-posy"] = (event.clientY - selectedNodeRect.top).toString();
		}
		
		if(domNode) {
			// Add variables for event X and Y position relative to event catcher node
			domNodeRect = domNode.getBoundingClientRect();
			variables["event-fromcatcher-posx"] = (event.clientX - domNodeRect.left).toString();
			variables["event-fromcatcher-posy"] = (event.clientY - domNodeRect.top).toString();
		}

		// Add variables for event X and Y position relative to the viewport
		variables["event-fromviewport-posx"] = event.clientX.toString();
		variables["event-fromviewport-posy"] = event.clientY.toString();
	}
	return variables;
};

/*
Make sure the CSS selector is not invalid
*/
exports.querySelectorSafe = function(selector,baseElement) {
	baseElement = baseElement || document;
	try {
		return baseElement.querySelector(selector);
	} catch(e) {
		console.log("Invalid selector: ",selector);
	}
};

exports.querySelectorAllSafe = function(selector,baseElement) {
	baseElement = baseElement || document;
	try {
		return baseElement.querySelectorAll(selector);
	} catch(e) {
		console.log("Invalid selector: ",selector);
	}
};

/*
Sanitize HTML tag- and custom web component names
	Check function parameters for invalid character ranges up to \uFFFF. This detects problems in a range JS RegExp can handle
	We assume that everything out of js RegExp-range is valid, which is OK for \u10000-\uEFFFF according to the spec
	Unicode overview: https://symbl.cc/en/unicode-table/
*/
exports.makeTagNameSafe = function(tag,defaultTag) {
	const tagLower = (tag || "").toLowerCase();

	if( $tw.config.htmlStandardElements.includes(tagLower) ||
		$tw.config.SvgStandardElements.includes(tagLower) ||
		$tw.config.MathMlElements.includes(tagLower)
	) {
		// Return early for standard HTML, SVG and MathML elements
		return tag;
	}

	// Web-components spec 2017 see: https://html.spec.whatwg.org/#valid-custom-element-name
	const regxSanitizeChars = new RegExp($tw.config.htmlCustomPrimitives.sanitizePCENChar,"mg");
	const sanitizedDefaultTag = defaultTag.replace(regxSanitizeChars,"") || "SPAN";

	tag = tag || sanitizedDefaultTag;

	// Sanitize inputs. If empty use default
	let result = tag.replace(regxSanitizeChars,"") || sanitizedDefaultTag;

	// Custom elements have to have a hyphen in the name and have to be lower case
	result = (result.includes("-")) ? result.toLowerCase() : result;
	// Check for unsafe tag and unsafe defaultTag
	if($tw.config.htmlUnsafeElements.includes(result.toLowerCase())) {
		result = ($tw.config.htmlUnsafeElements.includes(sanitizedDefaultTag.toLowerCase())) ? "safe-" + sanitizedDefaultTag : sanitizedDefaultTag;
	}
	return result;
};