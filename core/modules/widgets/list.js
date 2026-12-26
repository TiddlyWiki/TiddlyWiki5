/*\
title: $:/core/modules/widgets/list.js
type: application/javascript
module-type: widget

List and list item widgets

\*/

"use strict";

var Widget = require("$:/core/modules/widgets/widget.js").widget;

/*
The list widget creates list element sub-widgets that reach back into the list widget for their configuration
*/

var ListWidget = function(parseTreeNode,options) {
	// Main initialisation inherited from widget.js
	this.initialise(parseTreeNode,options);
};

/*
Inherit from the base widget class
*/
ListWidget.prototype = new Widget();

ListWidget.prototype.initialise = function(parseTreeNode,options) {
	// Bail if parseTreeNode is undefined, meaning that the ListWidget constructor was called without any arguments so that it can be subclassed
	if(parseTreeNode === undefined) {
		return;
	}
	// First call parent constructor to set everything else up
	Widget.prototype.initialise.call(this,parseTreeNode,options);
	// Now look for <$list-template> and <$list-empty> widgets as immediate child widgets
	// This is safe to do during initialization because parse trees never change after creation
	this.findExplicitTemplates();
};

/*
Render this widget into the DOM
*/
ListWidget.prototype.render = function(parent,nextSibling) {
	// Initialise the storyviews if they've not been done already
	if(!this.storyViews) {
		ListWidget.prototype.storyViews = {};
		$tw.modules.applyMethods("storyview",this.storyViews);
	}
	this.parentDomNode = parent;
	var changedAttributes = this.computeAttributes();
	this.execute(changedAttributes);
	this.renderChildren(parent,nextSibling);
	// Construct the storyview
	var StoryView = this.storyViews[this.storyViewName];
	if(this.storyViewName && !StoryView) {
		StoryView = this.storyViews["classic"];
	}
	if(StoryView && !this.document.isTiddlyWikiFakeDom) {
		this.storyview = new StoryView(this);
	} else {
		this.storyview = null;
	}
	if(this.storyview && this.storyview.renderEnd) {
		this.storyview.renderEnd();
	}
};

/*
Compute the internal state of the widget
*/
ListWidget.prototype.execute = function(changedAttributes) {
	var self = this;
	// Get our attributes
	this.template = this.getAttribute("template");
	this.editTemplate = this.getAttribute("editTemplate");
	this.variableName = this.getAttribute("variable","currentTiddler");
	this.counterName = this.getAttribute("counter");
	this.storyViewName = this.getAttribute("storyview");
	this.historyTitle = this.getAttribute("history");
	// Create join template only if needed
	if(this.join === undefined || (changedAttributes && changedAttributes.join)) {
		this.join = this.makeJoinTemplate();
	}
	// Compose the list elements
	this.list = this.getTiddlerList();
	var members = [],
		self = this;
	// Check for an empty list
	if(this.list.length === 0) {
		members = this.getEmptyMessage();
	} else {
		$tw.utils.each(this.list,function(title,index) {
			members.push(self.makeItemTemplate(title,index));
		});
	}
	// Construct the child widgets
	this.makeChildWidgets(members);
	// Clear the last history
	this.history = [];
};

ListWidget.prototype.findExplicitTemplates = function() {
	var self = this;
	this.explicitListTemplate = null;
	this.explicitEmptyTemplate = null;
	this.explicitJoinTemplate = null;
	this.hasTemplateInBody = false;
	var searchChildren = function(childNodes) {
		var foundInlineTemplate = false;
		$tw.utils.each(childNodes,function(node) {
			if(node.type === "list-template") {
				// Self-closing <$list-template/> has children === undefined; treat as empty
				self.explicitListTemplate = node.children || [];
			} else if(node.type === "list-empty") {
				self.explicitEmptyTemplate = node.children;
			} else if(node.type === "list-join") {
				self.explicitJoinTemplate = node.children;
			} else if(node.type === "element" && node.tag === "p") {
				searchChildren(node.children);
				foundInlineTemplate = true;
			} else {
				foundInlineTemplate = true;
			}
		});
		return foundInlineTemplate;
	};
	this.hasTemplateInBody = searchChildren(this.parseTreeNode.children);
};

ListWidget.prototype.getTiddlerList = function() {
	var limit = $tw.utils.getInt(this.getAttribute("limit",""),undefined);
	var defaultFilter = "[!is[system]sort[title]]";
	var results = this.wiki.filterTiddlers(this.getAttribute("filter",defaultFilter),this);
	if(limit !== undefined) {
		if(limit >= 0) {
			results = results.slice(0,limit);
		} else {
			results = results.slice(limit);
		}
	}
	return results;
};

ListWidget.prototype.getEmptyMessage = function() {
	var parser,
		emptyMessage = this.getAttribute("emptyMessage");
	// If emptyMessage attribute is not present or empty then look for an explicit empty template
	if(!emptyMessage) {
		if(this.explicitEmptyTemplate) {
			return this.explicitEmptyTemplate;
		} else {
			return [];
		}
	}
	parser = this.wiki.parseText("text/vnd.tiddlywiki",emptyMessage,{parseAsInline: true});
	if(parser) {
		return parser.tree;
	} else {
		return [];
	}
};

/*
Compose the template for a join between list items
*/
ListWidget.prototype.makeJoinTemplate = function() {
	var parser,
		join = this.getAttribute("join","");
	if(join) {
		parser = this.wiki.parseText("text/vnd.tiddlywiki",join,{parseAsInline:true});
		if(parser) {
			return parser.tree;
		} else {
			return [];
		}
	} else {
		return this.explicitJoinTemplate; // May be null, and that's fine
	}
};

/*
Compose the template for a list item
*/
ListWidget.prototype.makeItemTemplate = function(title,index) {
	// Check if the tiddler is a draft
	var tiddler = this.wiki.getTiddler(title),
		isDraft = tiddler && tiddler.hasField("draft.of"),
		template = this.template,
		join = this.join,
		templateTree;
	if(isDraft && this.editTemplate) {
		template = this.editTemplate;
	}
	// Compose the transclusion of the template
	if(template) {
		templateTree = [{type: "transclude", attributes: {tiddler: {type: "string", value: template}}}];
	} else {
		// Check for child nodes of the list widget
		if(this.parseTreeNode.children && this.parseTreeNode.children.length > 0) {
			// Check for a <$list-item> widget
			if(this.explicitListTemplate) {
				templateTree = this.explicitListTemplate;
			} else if(this.hasTemplateInBody) {
				templateTree = this.parseTreeNode.children;
			}
		}
		// Only use the default link template when no explicit <$list-template> was declared
		if((!templateTree || templateTree.length === 0) && !this.explicitListTemplate) {
			// Default template is a link to the title
			templateTree = [{type: "element", tag: this.parseTreeNode.isBlock ? "div" : "span", children: [{type: "link", attributes: {to: {type: "string", value: title}}, children: [
				{type: "text", text: title}
			]}]}];
		}
	}
	// Return the list item
	var parseTreeNode = {type: "listitem", itemTitle: title, variableName: this.variableName, children: templateTree, join: join};
	parseTreeNode.isLast = index === this.list.length - 1;
	if(this.counterName) {
		parseTreeNode.counter = (index + 1).toString();
		parseTreeNode.counterName = this.counterName;
		parseTreeNode.isFirst = index === 0;
	}
	return parseTreeNode;
};

/*
Selectively refreshes the widget if needed. Returns true if the widget or any of its children needed re-rendering
*/
ListWidget.prototype.refresh = function(changedTiddlers) {
	var changedAttributes = this.computeAttributes(),
		result;
	// Call the storyview
	if(this.storyview && this.storyview.refreshStart) {
		this.storyview.refreshStart(changedTiddlers,changedAttributes);
	}
	// Completely refresh if any of our attributes have changed
	if(changedAttributes.filter || changedAttributes.variable || changedAttributes.counter || changedAttributes.template || changedAttributes.editTemplate || changedAttributes.join || changedAttributes.emptyMessage || changedAttributes.storyview || changedAttributes.history) {
		if(changedAttributes.join) {
			this.join = undefined;
		}
		this.refreshSelf();
		result = true;
	} else {
		// Handle any changes to the list
		result = this.handleListChanges(changedTiddlers);
		// Handle any changes to the history stack
		if(this.historyTitle && changedTiddlers[this.historyTitle]) {
			this.handleHistoryChanges();
		}
	}
	// Call the storyview
	if(this.storyview && this.storyview.refreshEnd) {
		this.storyview.refreshEnd(changedTiddlers,changedAttributes);
	}
	return result;
};

/*
Handle any changes to the history list
*/
ListWidget.prototype.handleHistoryChanges = function() {
	// Get the history data
	var newHistory = this.wiki.getTiddlerDataCached(this.historyTitle,[]);
	// Ignore any entries of the history that match the previous history
	var entry = 0;
	while(entry < newHistory.length && entry < this.history.length && newHistory[entry].title === this.history[entry].title) {
		entry++;
	}
	// Navigate forwards to each of the new tiddlers
	while(entry < newHistory.length) {
		if(this.storyview && this.storyview.navigateTo) {
			this.storyview.navigateTo(newHistory[entry]);
		}
		entry++;
	}
	// Update the history
	this.history = newHistory;
};

/*
Process any changes to the list
*/
ListWidget.prototype.handleListChanges = function(changedTiddlers) {
	// Get the new list
	var prevList = this.list;
	this.list = this.getTiddlerList();
	// Check for an empty list
	if(this.list.length === 0) {
		// Check if it was empty before
		if(prevList.length === 0) {
			// If so, just refresh the empty message
			return this.refreshChildren(changedTiddlers);
		} else {
			// Replace the previous content with the empty message
			for(t=this.children.length-1; t>=0; t--) {
				this.removeListItem(t);
			}
			var nextSibling = this.findNextSiblingDomNode();
			this.makeChildWidgets(this.getEmptyMessage());
			this.renderChildren(this.parentDomNode,nextSibling);
			return true;
		}
	} else {
		// If the list was empty then we need to remove the empty message
		if(prevList.length === 0) {
			this.removeChildDomNodes();
			this.children = [];
		}
		// A counter depends on an item's position, so items with a counter cannot be moved
		var hasRefreshed = false,t;
		if(this.counterName) {
			// Reuse an item only if its title, position and "last" status are all unchanged
			for(t=0; t<this.list.length; t++) {
				var child = this.children[t];
				if(child && child.parseTreeNode.itemTitle === this.list[t] && child.parseTreeNode.isLast === (t === this.list.length-1)) {
					var childRefreshed = child.refresh(changedTiddlers);
					hasRefreshed = hasRefreshed || childRefreshed;
				} else {
					if(child) {
						this.removeListItem(t);
					}
					this.insertListItem(t,this.list[t]);
					hasRefreshed = true;
				}
			}
		} else {
			// Move the reused items into their new order
			var matched = this.reorderListItems();
			hasRefreshed = matched.hasChanged;
			// Cycle through the list, refreshing the reused items and inserting the new ones
			var position = 0;
			for(t=0; t<this.list.length; t++) {
				if(matched.items[t]) {
					while(matched.departed.has(this.children[position])) {
						position++;
					}
					var refreshed = this.children[position].refresh(changedTiddlers);
					hasRefreshed = hasRefreshed || refreshed;
				} else {
					this.insertListItem(t,this.list[t],position);
					hasRefreshed = true;
				}
				position++;
			}
			// Now remove the departed items
			for(t=this.children.length-1; t>=0; t--) {
				if(matched.departed.has(this.children[t])) {
					this.removeListItem(t);
				}
			}
		}
		// Remove any left over items
		for(t=this.children.length-1; t>=this.list.length; t--) {
			this.removeListItem(t);
			hasRefreshed = true;
		}
		return hasRefreshed;
	}
};

/*
Match the existing list items to the new list by title, remove the unmatched ones and reorder the rest
Returns an object with:
	items: array with the reused widget for each position in the new list, or undefined where a new item is needed
	hasChanged: true if any item was removed or moved
*/
ListWidget.prototype.reorderListItems = function() {
	var self = this,
		hasJoin = !!(this.join && this.join.length),
		lastIndex = this.list.length - 1,
		items = new Array(this.list.length),
		canReuse = function(widget,index) {
			// With a join, an item that gains or loses the last position must be recreated
			return !hasJoin || widget.parseTreeNode.isLast === (index === lastIndex);
		};
	// If unchanged or appended list, where nothing needs to be removed or moved, return early
	if(this.children.length <= this.list.length && this.children.every(function(widget,index) {
		return widget.parseTreeNode.itemTitle === self.list[index] && canReuse(widget,index);
	})) {
		$tw.utils.each(this.children,function(widget,index) {
			items[index] = widget;
		});
		return {items: items, departed: new Set(), hasChanged: false};
	}
	var available = new Map(),
		kept = [],
		hasChanged = false,
		widget,queue,t;
	// Index the existing items by title. Titles can be repeated
	for(t=0; t<this.children.length; t++) {
		widget = this.children[t];
		queue = available.get(widget.parseTreeNode.itemTitle);
		if(queue) {
			queue.push(widget);
		} else {
			available.set(widget.parseTreeNode.itemTitle,[widget]);
		}
	}
	for(t=0; t<this.list.length; t++) {
		queue = available.get(this.list[t]);
		var match = queue ? queue.findIndex(function(candidate) {
			return canReuse(candidate,t);
		}) : -1;
		if(match !== -1) {
			widget = queue.splice(match,1)[0];
			items[t] = widget;
			kept.push(widget);
		}
	}
	// Move as few items as possible: the longest run already in the right relative order stays put
	var reused = new Set(kept),
		departed = new Set(),
		oldIndexes = new Map();
	for(t=0; t<this.children.length; t++) {
		oldIndexes.set(this.children[t],t);
		if(!reused.has(this.children[t])) {
			departed.add(this.children[t]);
			hasChanged = true;
		}
	}
	var positions = kept.map(function(item) {
			return oldIndexes.get(item);
		}),
		stationary = findLongestIncreasingSubsequence(positions),
		canMoveBefore = !!this.parentDomNode.moveBefore;
	var stationaryItems = new Set(kept.filter(function(item,index) {
			return stationary.has(index);
		})),
		leading = [],
		following = new Map(),
		group = leading;
	this.children.forEach(function(item) {
		if(stationaryItems.has(item)) {
			group = [];
			following.set(item,group);
		} else if(departed.has(item)) {
			group.push(item);
		}
	});
	var children = leading.slice(0);
	kept.forEach(function(item) {
		children.push(item);
		Array.prototype.push.apply(children,following.get(item) || []);
	});
	this.children = children;
	if(stationary.size < kept.length) {
		// Work backwards so that the DOM node to insert before is already in its final place
		var nextSibling = this.findNextSiblingDomNode();
		for(t=children.length-1; t>=0; t--) {
			var domNodes = this.findItemDomNodes(children[t]);
			if(!stationaryItems.has(children[t]) && !departed.has(children[t])) {
				for(var n=0; n<domNodes.length; n++) {
					if(canMoveBefore) {
						this.parentDomNode.moveBefore(domNodes[n],nextSibling);
					} else {
						// Detach first because the fake DOM does not do it as part of insertBefore()
						this.parentDomNode.removeChild(domNodes[n]);
						this.parentDomNode.insertBefore(domNodes[n],nextSibling);
					}
				}
			}
			nextSibling = domNodes[0] || nextSibling;
		}
		hasChanged = true;
	}
	return {items: items, departed: departed, hasChanged: hasChanged};
};

/*
Find the outermost DOM nodes of a list item that are direct children of the list's parent DOM node
*/
ListWidget.prototype.findItemDomNodes = function(widget) {
	var parentDomNode = this.parentDomNode,
		results = [];
	var collect = function(widget) {
		if(widget.domNodes.length > 0) {
			$tw.utils.each(widget.domNodes,function(domNode) {
				if(domNode.parentNode === parentDomNode) {
					results.push(domNode);
				}
			});
		} else {
			$tw.utils.each(widget.children,collect);
		}
	};
	collect(widget);
	return results;
};

/*
Find the list item with a given title, starting from a specified position
*/
ListWidget.prototype.findListItem = function(startIndex,title) {
	while(startIndex < this.children.length) {
		if(this.children[startIndex].parseTreeNode.itemTitle === title) {
			return startIndex;
		}
		startIndex++;
	}
	return undefined;
};

/*
Insert a new list item at the specified index
*/
ListWidget.prototype.insertListItem = function(index,title,position) {
	// position is the place in this.children, which differs from the list index while items are departing
	position = position === undefined ? index : position;
	// Create, insert and render the new child widgets
	var widget = this.makeChildWidget(this.makeItemTemplate(title,index));
	widget.parentDomNode = this.parentDomNode; // Hack to enable findNextSiblingDomNode() to work
	this.children.splice(position,0,widget);
	var nextSibling = widget.findNextSiblingDomNode();
	widget.render(this.parentDomNode,nextSibling);
	// Animate the insertion if required
	if(this.storyview && this.storyview.insert) {
		this.storyview.insert(widget);
	}
	return true;
};

/*
Remove the specified list item
*/
ListWidget.prototype.removeListItem = function(index) {
	var widget = this.children[index];
	// Animate the removal if required
	if(this.storyview && this.storyview.remove) {
		this.storyview.remove(widget);
	} else {
		widget.removeChildDomNodes();
	}
	// Remove the child widget
	this.children.splice(index,1);
};

/*
Return the set of positions in an array of numbers that form its longest increasing subsequence
*/
function findLongestIncreasingSubsequence(values) {
	var tails = [], // Position of the smallest tail of each subsequence length
		previous = new Array(values.length),
		results = new Set(),
		t;
	for(t=0; t<values.length; t++) {
		var low = 0,
			high = tails.length;
		while(low < high) {
			var middle = (low + high) >> 1;
			if(values[tails[middle]] < values[t]) {
				low = middle + 1;
			} else {
				high = middle;
			}
		}
		previous[t] = low > 0 ? tails[low - 1] : -1;
		tails[low] = t;
	}
	for(t=tails.length ? tails[tails.length - 1] : -1; t !== -1; t=previous[t]) {
		results.add(t);
	}
	return results;
}

exports.list = ListWidget;

var ListItemWidget = function(parseTreeNode,options) {
	this.initialise(parseTreeNode,options);
};

/*
Inherit from the base widget class
*/
ListItemWidget.prototype = new Widget();

/*
Render this widget into the DOM
*/
ListItemWidget.prototype.render = function(parent,nextSibling) {
	this.parentDomNode = parent;
	this.computeAttributes();
	this.execute();
	this.renderChildren(parent,nextSibling);
};

/*
Compute the internal state of the widget
*/
ListItemWidget.prototype.execute = function() {
	// Set the current list item title
	this.setVariable(this.parseTreeNode.variableName,this.parseTreeNode.itemTitle);
	if(this.parseTreeNode.counterName) {
		this.setVariable(this.parseTreeNode.counterName,this.parseTreeNode.counter);
		this.setVariable(this.parseTreeNode.counterName + "-first",this.parseTreeNode.isFirst ? "yes" : "no");
		this.setVariable(this.parseTreeNode.counterName + "-last",this.parseTreeNode.isLast ? "yes" : "no");
	}
	// Add join if needed
	var children = this.parseTreeNode.children,
		join = this.parseTreeNode.join;
	if(join && join.length && !this.parseTreeNode.isLast) {
		children = children.slice(0);
		$tw.utils.each(join,function(joinNode) {
			children.push(joinNode);
		});
	}
	// Construct the child widgets
	this.makeChildWidgets(children);
};

/*
Selectively refreshes the widget if needed. Returns true if the widget or any of its children needed re-rendering
*/
ListItemWidget.prototype.refresh = function(changedTiddlers) {
	return this.refreshChildren(changedTiddlers);
};

exports.listitem = ListItemWidget;

/*
Make <$list-template> and <$list-empty> widgets that do nothing
*/
var ListTemplateWidget = function(parseTreeNode,options) {
	// Main initialisation inherited from widget.js
	this.initialise(parseTreeNode,options);
};
ListTemplateWidget.prototype = new Widget();
ListTemplateWidget.prototype.render = function() {};
ListTemplateWidget.prototype.refresh = function() { return false; };

exports["list-template"] = ListTemplateWidget;

var ListEmptyWidget = function(parseTreeNode,options) {
	// Main initialisation inherited from widget.js
	this.initialise(parseTreeNode,options);
};
ListEmptyWidget.prototype = new Widget();
ListEmptyWidget.prototype.render = function() {};
ListEmptyWidget.prototype.refresh = function() { return false; };

exports["list-empty"] = ListEmptyWidget;

var ListJoinWidget = function(parseTreeNode,options) {
	// Main initialisation inherited from widget.js
	this.initialise(parseTreeNode,options);
};
ListJoinWidget.prototype = new Widget();
ListJoinWidget.prototype.render = function() {};
ListJoinWidget.prototype.refresh = function() { return false; };

exports["list-join"] = ListJoinWidget;
