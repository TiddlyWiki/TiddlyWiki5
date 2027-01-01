/*\
title: $:/core/modules/widgets/action-stopevent.js
type: application/javascript
module-type: widget

Action widget that cancel the default behaviour of the DOM event that triggered the actions and prevent its propagation

\*/

"use strict";

var Widget = require("$:/core/modules/widgets/widget.js").widget;

var ActionStopEventWidget = function(parseTreeNode,options) {
	this.initialise(parseTreeNode,options);
};

ActionStopEventWidget.prototype = new Widget();

ActionStopEventWidget.prototype.render = function(parent,nextSibling) {
	this.computeAttributes();
	this.execute();
};

ActionStopEventWidget.prototype.invokeAction = function(triggeringWidget,event) {
	if(event) {
		if(this.getAttribute("preventDefault") !== "no" && event.preventDefault) {
			event.preventDefault();
		}
		if(this.getAttribute("stopPropagation") !== "no" && event.stopPropagation) {
			event.stopPropagation();
		}
	}
	return true;
};

exports["action-stopevent"] = ActionStopEventWidget;