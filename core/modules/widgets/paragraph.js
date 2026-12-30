/*\
title: $:/core/modules/widgets/paragraph.js
type: application/javascript
module-type: widget

Paragraph widget

Renders a parsed paragraph and removes the <p> again if its content is block level or empty, which only shows after rendering, eg: a transclusion

\*/

"use strict";

var Widget = require("$:/core/modules/widgets/widget.js").widget;

var ParagraphWidget = function(parseTreeNode,options) {
	this.initialise(parseTreeNode,options);
};

ParagraphWidget.prototype = new Widget();

ParagraphWidget.prototype.render = function(parent,nextSibling) {
	this.parentDomNode = parent;
	this.computeAttributes();
	this.execute();
	var domNode = this.document.createElement("p");
	parent.insertBefore(domNode,nextSibling);
	this.renderChildren(domNode,null);
	if(containsBlockElement(domNode.childNodes) || !hasContent(domNode.childNodes)) {
		this.unwrap(parent,domNode);
	} else {
		this.decorate(domNode);
		this.domNodes.push(domNode);
		this.wrappedInParagraph = true;
	}
};

// @@.myClass around a <div> puts its class on the paragraph, so it has to move to the nodes that replace it
ParagraphWidget.prototype.decorate = function(domNode) {
	var className = this.getAttribute("class"),
		style = this.getAttribute("style");
	if(className) {
		var present = ($tw.utils.trim(domNode.getAttribute("class") || "")).split(/\s+/),
			adding = [];
		$tw.utils.each(className.split(/\s+/),function(name) {
			if(name && !present.includes(name)) {
				adding.push(name);
			}
		});
		if(adding.length) {
			domNode.setAttribute("class",present.concat(adding).join(" ").replace(/^\s+/,""));
		}
	}
	if(style) {
		// The node's own style comes last, so that it wins
		var existingStyle = domNode.getAttribute("style") || "";
		if(!existingStyle.includes(style)) {
			domNode.setAttribute("style",existingStyle ? style + ";" + existingStyle : style);
		}
	}
};

// Splits a mixed run the way a browser does, eg: text on both sides of a <pre>
ParagraphWidget.prototype.unwrap = function(parent,domNode) {
	var self = this,
		currentParagraph = null,
		nodes = Array.prototype.slice.call(domNode.childNodes),
		// Moving an iframe reloads it and loses what was written into it, eg: a framed editor
		kept = iframeStretch(nodes),
		before = domNode,
		// Moving a focused input blurs it, eg: the search box
		focused = this.document.activeElement,
		hadFocus = !!focused && focused !== domNode && domNode.contains(focused);
	// Whitespace between two blocks must not become an empty paragraph
	var flush = function() {
		if(currentParagraph && !hasContent(currentParagraph.childNodes)) {
			while(currentParagraph.firstChild) {
				var lifted = currentParagraph.firstChild;
				currentParagraph.removeChild(lifted);
				parent.insertBefore(lifted,currentParagraph);
				self.domNodes.push(lifted);
			}
			parent.removeChild(currentParagraph);
			self.domNodes.splice(self.domNodes.indexOf(currentParagraph),1);
		}
		currentParagraph = null;
	};
	$tw.utils.each(nodes,function(node) {
		if(kept.includes(node)) {
			if(before === domNode) {
				flush();
				self.decorate(domNode);
				self.domNodes.push(domNode);
				before = domNode.nextSibling;
			}
			return;
		}
		domNode.removeChild(node);
		if(isBlockNode(node)) {
			flush();
			parent.insertBefore(node,before);
			self.decorate(node);
			self.domNodes.push(node);
		} else {
			if(!currentParagraph) {
				currentParagraph = self.document.createElement("p");
				parent.insertBefore(currentParagraph,before);
				self.decorate(currentParagraph);
				self.domNodes.push(currentParagraph);
			}
			currentParagraph.appendChild(node);
		}
	});
	flush();
	if(!kept.length) {
		parent.removeChild(domNode);
	}
	// Otherwise a later refresh renders into the removed paragraph, without an error
	reparent(this,domNode,parent,null);
	this.wrappedInParagraph = false;
	if(hadFocus && focused.isConnected && this.document.activeElement !== focused) {
		focused.focus();
	}
};

function reparent(widget,oldNode,fallback,after) {
	var children = widget.children || [];
	$tw.utils.each(children,function(child,index) {
		var next = firstDomNode(children.slice(index + 1)) || after;
		if(child.parentDomNode === oldNode) {
			// $let owns no node, so ask its descendants, and a false conditional drew nothing, so use the node after it
			var placed = (child.domNodes && child.domNodes[0]) || collectDomNodes(child)[0] || next;
			child.parentDomNode = (placed && placed.parentNode) || fallback;
		}
		reparent(child,oldNode,fallback,next);
	});
}

function firstDomNode(widgets) {
	for(var t=0; t<widgets.length; t++) {
		var nodes = (widgets[t].domNodes && widgets[t].domNodes.length) ? widgets[t].domNodes : collectDomNodes(widgets[t]);
		if(nodes.length) {
			return nodes[0];
		}
	}
	return null;
}

function collectDomNodes(widget) {
	var nodes = [];
	$tw.utils.each(widget.children,function(child) {
		if(child.domNodes && child.domNodes.length) {
			nodes.push.apply(nodes,child.domNodes);
		} else {
			nodes.push.apply(nodes,collectDomNodes(child));
		}
	});
	return nodes;
}

// An empty element counts, because an attribute can make it visible, eg: <span style="width:1em;background:LightPink">
function hasContent(nodes) {
	for(var t=0; t<nodes.length; t++) {
		var node = nodes[t];
		if(node.nodeType === 1 && !$tw.config.htmlMetadataElements.includes((node.tagName || "").toLowerCase())) {
			return true;
		}
		if(node.nodeType === 3 && /\S/.test(node.textContent || "")) {
			return true;
		}
	}
	return false;
}

// Only one stretch can stay in the original paragraph, so an iframe in a later one is still moved
function iframeStretch(nodes) {
	var stretch = [];
	for(var t=0; t<nodes.length; t++) {
		if(isBlockNode(nodes[t])) {
			if(holdsIframe(stretch)) {
				return stretch;
			}
			stretch = [];
		} else {
			stretch.push(nodes[t]);
		}
	}
	return holdsIframe(stretch) ? stretch : [];
}

function holdsIframe(nodes) {
	for(var t=0; t<nodes.length; t++) {
		if((nodes[t].tagName || "").toLowerCase() === "iframe" || (nodes[t].childNodes && holdsIframe(nodes[t].childNodes))) {
			return true;
		}
	}
	return false;
}

function isBlockNode(node) {
	var tag = (node.tagName || "").toLowerCase();
	if(tag && $tw.config.htmlParagraphClosingElements.includes(tag)) {
		return true;
	}
	return !!(node.childNodes && node.childNodes.length && containsBlockElement(node.childNodes));
}

// this.domNodes misses the nodes of a child that rendered again, so the children remove their own first
ParagraphWidget.prototype.removeChildDomNodes = function() {
	$tw.utils.each(this.children,function(child) {
		child.removeChildDomNodes();
	});
	$tw.utils.each(this.domNodes,function(node) {
		if(node.parentNode) {
			node.parentNode.removeChild(node);
		}
	});
	this.domNodes = [];
};

ParagraphWidget.prototype.execute = function() {
	this.makeChildWidgets();
};

ParagraphWidget.prototype.refresh = function(changedTiddlers) {
	if(this.refreshChildren(changedTiddlers)) {
		// this.domNodes goes stale when a child renders again, so ask the children
		var nodes = this.wrappedInParagraph ? this.domNodes[0].childNodes : collectDomNodes(this),
			shouldWrap = !containsBlockElement(nodes) && hasContent(nodes);
		if(shouldWrap !== this.wrappedInParagraph || (!this.wrappedInParagraph && !splitHolds(this,nodes))) {
			this.refreshSelf();
		} else if(!this.wrappedInParagraph) {
			// A child that sets its attributes again drops the class and style of the styleblock
			var self = this;
			$tw.utils.each(nodes,function(node) {
				if(node.nodeType === 1 && node.parentNode === self.parentDomNode) {
					self.decorate(node);
				}
			});
		}
		return true;
	}
	return false;
};

// A child that rendered again can leave inline content outside the split's paragraphs, or one of them empty
function splitHolds(widget,nodes) {
	var paragraphs = widget.domNodes.filter(function(node) {
		return !nodes.includes(node) && node.parentNode === widget.parentDomNode && (node.tagName || "").toLowerCase() === "p";
	});
	for(var p=0; p<paragraphs.length; p++) {
		if(!hasContent(paragraphs[p].childNodes)) {
			return false;
		}
	}
	for(var t=0; t<nodes.length; t++) {
		var node = nodes[t],
			placed = isBlockNode(node) ? node.parentNode === widget.parentDomNode : (!hasContent([node]) || paragraphs.includes(node.parentNode));
		if(!placed) {
			return false;
		}
	}
	return true;
}

// At any depth, because a browser closes the paragraph before the <div> in <p><strong><div> too
function containsBlockElement(nodes) {
	for(var t=0; t<nodes.length; t++) {
		var node = nodes[t],
			tag = (node.tagName || "").toLowerCase();
		if(tag && $tw.config.htmlParagraphClosingElements.includes(tag)) {
			return true;
		}
		if(node.childNodes && node.childNodes.length && containsBlockElement(node.childNodes)) {
			return true;
		}
	}
	return false;
}

exports.paragraph = ParagraphWidget;
