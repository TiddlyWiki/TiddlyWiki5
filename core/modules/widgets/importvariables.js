/*\
title: $:/core/modules/widgets/importvariables.js
type: application/javascript
module-type: widget

Import variable definitions from other tiddlers

\*/

"use strict";

var Widget = require("$:/core/modules/widgets/widget.js").widget;

var ImportVariablesWidget = function(parseTreeNode,options) {
	this.initialise(parseTreeNode,options);
};

/*
Inherit from the base widget class
*/
ImportVariablesWidget.prototype = new Widget();

/*
Render this widget into the DOM
*/
ImportVariablesWidget.prototype.render = function(parent,nextSibling) {
	this.parentDomNode = parent;
	this.computeAttributes();
	this.execute();
	this.renderChildren(parent,nextSibling);
};

/*
Get the first node that is not whitespace text or an empty void node (inline comment)
*/
function getFirstSignificantNode(nodes) {
	for(var i=0; nodes && i<nodes.length; i++) {
		var node = nodes[i],
			isBlankText = node.type === "text" && node.text.trim() === "",
			isEmptyVoid = node.type === "void" && !(node.children && node.children.length);
		if(!isBlankText && !isEmptyVoid) {
			return node;
		}
	}
	return null;
}

ImportVariablesWidget.prototype.processTiddlerList = function(tiddlerList, widgetPointer, processedTiddlers) {
	var self = this;
	// We accumulate the relevant widgets from each tiddler
	$tw.utils.each(tiddlerList, function(title) {
		if(processedTiddlers.has(title)) {
			return; // We skip already processed tiddlers
		}
		processedTiddlers.add(title);

		var parser = self.wiki.parseTiddler(title, {parseAsInline:true, configTrimWhiteSpace:false});
		if(parser) {
			var parseTreeNode = getFirstSignificantNode(parser.tree);
			// We added "void" in PR #8258 since which we parse commentblocks into nodes of type "void"
			while(parseTreeNode && ["setvariable","set","parameters","importvariables","void"].indexOf(parseTreeNode.type) !== -1) {
				if(parseTreeNode.type === "importvariables") {
					// We extract the nested filter and recursively process these tiddlers
					var nestedFilter = parseTreeNode.attributes.filter.value;
					// A child of widgetPointer sees the variables folded into widgetPointer so far
					var nestedTiddlerList = self.wiki.filterTiddlers(nestedFilter, new Widget({type: "widget"}, {wiki: self.wiki, parentWidget: widgetPointer}));
					widgetPointer = self.processTiddlerList(nestedTiddlerList, widgetPointer, processedTiddlers);
				} else {
					var node = {
						type: "set",
						attributes: parseTreeNode.attributes,
						params: parseTreeNode.params,
						isMacroDefinition: parseTreeNode.isMacroDefinition,
						isFunctionDefinition: parseTreeNode.isFunctionDefinition,
						isProcedureDefinition: parseTreeNode.isProcedureDefinition,
						isWidgetDefinition: parseTreeNode.isWidgetDefinition,
						configTrimWhiteSpace: parseTreeNode.configTrimWhiteSpace
					};
					if(parseTreeNode.type === "set" || parseTreeNode.type === "setvariable") {
						var isDefinition = parseTreeNode.isMacroDefinition || parseTreeNode.isProcedureDefinition || parseTreeNode.isWidgetDefinition || parseTreeNode.isFunctionDefinition;
						// Fold definitions only into this widget, because a $set widget in the chain would overwrite a folded variable of its name when it executes
						if(isDefinition && widgetPointer === self) {
							var widget = widgetPointer.makeChildWidget(node);
							widget.computeAttributes();
							widget.execute();
							// We SHALLOW copy over all variables in widget. We can't use $tw.utils.assign, because that copies up the prototype chain, which we don't want.
							$tw.utils.each(Object.keys(widget.variables), function(key) {
								widgetPointer.variables[key] = widget.variables[key];
							});
						} else {
							// No more regenerating children for this widget. If it needs to refresh, it'll do so along with the the whole importvariable tree.
							widgetPointer.children = [widgetPointer.makeChildWidget(node)];
							if(widgetPointer != self) {
								widgetPointer.makeChildWidgets = function(){};
							}
							widgetPointer = widgetPointer.children[0];
						}
					}
				}
				parseTreeNode = getFirstSignificantNode(parseTreeNode.children);
			}
		}
	});
	return widgetPointer;
};

/*
Compute the internal state of the widget
*/
ImportVariablesWidget.prototype.execute = function(tiddlerList) {
	var widgetPointer = this;
	// We flush all the accumulated variables
	this.variables = Object.create(null);
	if(this.parentWidget) {
		Object.setPrototypeOf(this.variables, this.parentWidget.variables);
	}
	// Get our parameters
	this.filter = this.getAttribute("filter");
	// Compute the filter
	this.tiddlerList = tiddlerList || this.wiki.filterTiddlers(this.filter, this);

	// We call the recursive processing logic and track which tiddlers were processed
	var processedTiddlers = new Set();
	widgetPointer = this.processTiddlerList(this.tiddlerList, widgetPointer, processedTiddlers);

	// We store the list of processed tiddlers for refresh checking
	this.allProcessedTiddlers = Array.from(processedTiddlers);

	if(widgetPointer != this) {
		widgetPointer.parseTreeNode.children = this.parseTreeNode.children;
	} else {
		widgetPointer.makeChildWidgets();
	}
};

/*
Selectively refreshes the widget if needed. Returns true if the widget or any of its children needed re-rendering
*/
ImportVariablesWidget.prototype.refresh = function(changedTiddlers) {
	var self = this;
	// Recompute our attributes and the filter list
	var changedAttributes = this.computeAttributes(),
		tiddlerList = this.wiki.filterTiddlers(this.getAttribute("filter"),this);
	// Refresh if the filter has changed, or the list of tiddlers has changed, or any of the tiddlers in the list has changed
	function haveListedTiddlersChanged() {
		var changed = false;
		var allTiddlers = self.allProcessedTiddlers || tiddlerList;
		allTiddlers.forEach(function(title) {
			if(changedTiddlers[title]) {
				changed = true;
			}
		});
		return changed;
	}
	if(changedAttributes.filter || !$tw.utils.isArrayEqual(this.tiddlerList,tiddlerList) || haveListedTiddlersChanged()) {
		// Compute the filter
		this.removeChildDomNodes();
		this.execute(tiddlerList);
		this.renderChildren(this.parentDomNode,this.findNextSiblingDomNode());
		return true;
	} else {
		return this.refreshChildren(changedTiddlers);
	}
};

exports.importvariables = ImportVariablesWidget;
