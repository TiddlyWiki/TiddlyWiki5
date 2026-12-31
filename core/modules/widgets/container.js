/*\
title: $:/core/modules/widgets/container.js
type: application/javascript
module-type: widget

Container widget. Wraps its content in a DOM element, optionally making the dimensions of the element available as the fields of a tiddler and as CSS custom properties

\*/

"use strict";

var Widget = require("$:/core/modules/widgets/widget.js").widget;

// For each wiki, a map from the title of each bound tiddler to the observer that currently owns it
var ownersByWiki = new WeakMap();

function getOwners(wiki) {
	if(!ownersByWiki.has(wiki)) {
		ownersByWiki.set(wiki,new Map());
	}
	return ownersByWiki.get(wiki);
}

function roundDimension(value) {
	return (Math.round(value * 100) / 100).toString();
}

/*
Remove the dimensions from a bound tiddler, deleting it if there is nothing else in it
*/
function clearDimensions(wiki,title) {
	var tiddler = wiki.getTiddler(title);
	if(tiddler) {
		var clearedTiddler = new $tw.Tiddler(tiddler,{width: undefined, height: undefined});
		if(Object.keys(clearedTiddler.fields).length > 1) {
			wiki.addTiddler(clearedTiddler);
		} else {
			wiki.deleteTiddler(title);
		}
	}
}

var ContainerWidget = function(parseTreeNode,options) {
	this.initialise(parseTreeNode,options);
};

/*
Inherit from the base widget class
*/
ContainerWidget.prototype = new Widget();

/*
Render this widget into the DOM
*/
ContainerWidget.prototype.render = function(parent,nextSibling) {
	// Remember parent
	this.parentDomNode = parent;
	// Compute attributes and execute state
	this.computeAttributes();
	this.execute();
	// Create element
	var tag = $tw.utils.makeTagNameSafe(this.containerTag,this.parseTreeNode.isBlock ? "div" : "span"),
		domNode = this.document.createElement(tag);
	this.assignDomNodeAttributes(domNode,this.attributes);
	// Insert element
	parent.insertBefore(domNode,nextSibling);
	this.domNodes.push(domNode);
	this.renderChildren(domNode,null);
	this.startTracking();
};

/*
Compute the internal state of the widget
*/
ContainerWidget.prototype.execute = function() {
	// Get attributes
	this.containerTag = this.getAttribute("tag");
	// Make child widgets
	this.makeChildWidgets();
};

/*
Assign those of the changed attributes that are passed through to the DOM node
*/
ContainerWidget.prototype.assignDomNodeAttributes = function(domNode,changedAttributes) {
	var self = this;
	if(changedAttributes["class"]) {
		domNode.className = this.getAttribute("class","");
	}
	$tw.utils.each(["data-","aria-"],function(prefix) {
		self.assignAttributes(domNode,{
			changedAttributes: changedAttributes,
			sourcePrefix: prefix,
			destPrefix: prefix
		});
	});
};

/*
Start copying the dimensions of the DOM node to the bound tiddler and the custom properties, whichever are in use
*/
ContainerWidget.prototype.startTracking = function() {
	var self = this,
		// The observer must come from the window that displays the DOM node. There is no window on the fakedom
		srcWindow = this.document.defaultView;
	this.containerBind = this.getAttribute("bind");
	this.containerProperties = this.getAttribute("properties","");
	// Without the leading dashes the names could be those of standard properties, such as max-width
	if(this.containerProperties.indexOf("--") !== 0) {
		this.containerProperties = null;
	}
	if(!(this.containerBind || this.containerProperties) || !srcWindow || !srcWindow.ResizeObserver) {
		return;
	}
	var observer = new srcWindow.ResizeObserver(function(entries) {
		self.dimensions = self.measure(entries[entries.length - 1]);
		if(self.containerBind) {
			self.saveDimensions();
		}
		if(self.containerProperties) {
			// Wait for the next frame, because resizing the DOM node from within the observer causes a "ResizeObserver loop" error
			srcWindow.requestAnimationFrame(function() {
				if(self.observer === observer) {
					self.setProperties();
				}
			});
		}
	});
	this.observer = observer;
	observer.observe(this.domNodes[0],{box: "border-box"});
	if(this.containerBind) {
		getOwners(this.wiki).set(this.containerBind,observer);
	}
};

/*
Stop tracking, and clear the bound tiddler unless another container has taken it over
*/
ContainerWidget.prototype.stopTracking = function() {
	if(!this.observer) {
		return;
	}
	var observer = this.observer,
		title = this.containerBind,
		wiki = this.wiki,
		owners = getOwners(wiki);
	observer.disconnect();
	this.observer = null;
	this.dimensions = null;
	// Wait for the current refresh to finish, so that a container that is merely re-rendered doesn't briefly lose its dimensions
	setTimeout(function() {
		if(owners.get(title) === observer) {
			owners.delete(title);
			clearDimensions(wiki,title);
		}
	},0);
};

/*
Get the border box dimensions of the DOM node. Unlike getBoundingClientRect() they are not affected by CSS transforms, such as those used by storyview animations
*/
ContainerWidget.prototype.measure = function(entry) {
	var domNode = entry.target,
		size = entry.borderBoxSize && entry.borderBoxSize[0];
	// Older browsers don't report the border box
	if(!size) {
		return {width: roundDimension(domNode.offsetWidth), height: roundDimension(domNode.offsetHeight)};
	}
	var isHorizontal = domNode.ownerDocument.defaultView.getComputedStyle(domNode).writingMode.indexOf("horizontal") === 0;
	return {
		width: roundDimension(isHorizontal ? size.inlineSize : size.blockSize),
		height: roundDimension(isHorizontal ? size.blockSize : size.inlineSize)
	};
};

/*
Write the most recent dimensions to the bound tiddler, avoiding needless changes
*/
ContainerWidget.prototype.saveDimensions = function() {
	var tiddler = this.wiki.getTiddler(this.containerBind);
	if(!tiddler || tiddler.fields.width !== this.dimensions.width || tiddler.fields.height !== this.dimensions.height) {
		this.wiki.addTiddler(new $tw.Tiddler(tiddler,{title: this.containerBind},this.dimensions));
	}
};

/*
Restore the dimensions if they have been removed from the bound tiddler. Other changes are left alone, so that containers sharing a tiddler can't keep overwriting each other
*/
ContainerWidget.prototype.restoreDimensions = function() {
	var tiddler = this.wiki.getTiddler(this.containerBind);
	if(this.dimensions && !(tiddler && tiddler.hasField("width") && tiddler.hasField("height"))) {
		this.saveDimensions();
	}
};

/*
Write the most recent dimensions to the custom properties of the DOM node
*/
ContainerWidget.prototype.setProperties = function() {
	var style = this.domNodes[0].style;
	style.setProperty(this.containerProperties + "-width",this.dimensions.width + "px");
	style.setProperty(this.containerProperties + "-height",this.dimensions.height + "px");
};

/*
Remove the custom properties from the DOM node
*/
ContainerWidget.prototype.removeProperties = function() {
	var style = this.domNodes[0].style;
	style.removeProperty(this.containerProperties + "-width");
	style.removeProperty(this.containerProperties + "-height");
};

/*
Selectively refreshes the widget if needed. Returns true if the widget or any of its children needed re-rendering
*/
ContainerWidget.prototype.refresh = function(changedTiddlers) {
	var changedAttributes = this.computeAttributes();
	if(changedAttributes.tag) {
		return this.refreshSelf();
	}
	this.assignDomNodeAttributes(this.domNodes[0],changedAttributes);
	if(changedAttributes.bind || changedAttributes.properties) {
		if(changedAttributes.properties && this.containerProperties && this.observer) {
			this.removeProperties();
		}
		this.stopTracking();
		this.startTracking();
	} else if(changedTiddlers[this.containerBind]) {
		this.restoreDimensions();
	}
	return this.refreshChildren(changedTiddlers);
};

/*
Clean up when the widget is destroyed
*/
ContainerWidget.prototype.onDestroy = function() {
	this.stopTracking();
};

exports.container = ContainerWidget;
