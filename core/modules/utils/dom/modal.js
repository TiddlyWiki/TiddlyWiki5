/*\
title: $:/core/modules/utils/dom/modal.js
type: application/javascript
module-type: utils

Modal message mechanism

\*/

"use strict";

var navigator = require("$:/core/modules/widgets/navigator.js");

var Modal = function(wiki) {
	this.wiki = wiki;
	this.modalCount = 0;
	this.modalStacks = new WeakMap();
};

/*
Get a customisation option for a modal
A parameter from the message, named with the prefix "modal-" takes precedence over the field of the tiddler with the unprefixed name
Returns undefined if neither is present
*/
Modal.prototype.getCustomisation = function(name,tiddler,params) {
	var paramName = "modal-" + name;
	if(params && paramName in params) {
		return params[paramName];
	}
	if(tiddler.fields && name in tiddler.fields) {
		return tiddler.fields[name];
	}
	return undefined;
};

/*
Make a widget to render wikitext supplied as a message parameter
*/
Modal.prototype.makeWidgetForParameter = function(text,options) {
	var tree = this.wiki.parseText("text/vnd.tiddlywiki",text,{parseAsInline: true}).tree;
	if(options.importPageMacros) {
		tree = [this.wiki.makeImportVariablesParseTreeNode("$:/core/config/GlobalImportFilter",{filterType: "indirect",children: tree})];
	}
	return this.wiki.makeWidget({tree: [{
		type: "element",
		tag: "div",
		children: tree
	}]},options);
};

/*
Only the top modal in each document handles close requests
*/
Modal.prototype.updateCloseHandler = function(doc) {
	var stack = this.modalStacks.get(doc),
		modal = stack.modals[stack.modals.length - 1],
		keyboard = $tw.keyboardManager,
		watcher;
	if(stack.removeListeners) {
		stack.removeListeners();
	}
	if(!modal || !modal.close) {
		stack.removeListeners = null;
		return;
	}
	function watch() {
		watcher = new doc.defaultView.CloseWatcher();
		watcher.onclose = requestClose;
	}
	function requestClose(nativeEvent) {
		var popupCount = $tw.popup && $tw.popup.popups.length;
		if(popupCount && modal.wrapper.querySelector(".tc-popup:not([hidden])")) {
			$tw.popup.cancel(popupCount - 1);
			// Native close requests consume the watcher
			if(nativeEvent) {
				watch();
			}
		} else {
			modal.close();
		}
	}
	function keydown(event) {
		// Capture keys when focus is behind the modal. Inside it, let widgets handle the key before it bubbles to the wrapper.
		var deferToWidgets = event.currentTarget === doc.body && modal.wrapper.contains(event.target);
		if(deferToWidgets || event.defaultPrevented || event.isComposing) {
			return;
		}
		if(keyboard.checkKeyDescriptors(event,keyboard.parseKeyDescriptors("((close-dialog))"))) {
			event.preventDefault();
			event.stopPropagation();
			requestClose();
		} else if(watcher && event.key === "Escape") {
			// Don't let CloseWatcher bypass a customised shortcut
			event.preventDefault();
		}
	}
	doc.body.addEventListener("keydown",keydown,true);
	modal.wrapper.addEventListener("keydown",keydown,false);
	if(doc.defaultView.CloseWatcher) {
		watch();
	}
	stack.removeListeners = function() {
		doc.body.removeEventListener("keydown",keydown,true);
		modal.wrapper.removeEventListener("keydown",keydown,false);
		if(watcher) {
			watcher.destroy();
		}
	};
};

/*
Display a modal dialogue
	title: Title of tiddler to display
	options: see below
Options include:
	downloadLink: Text of a big download link to include
	event: widget event
	variables: from event.paramObject

The following parameters in options.variables take precedence over the field of the same name, without the "modal-" prefix, in the tiddler being displayed:
	modal-subtitle, modal-footer (wikitext), modal-class, modal-help, modal-mask-closable, modal-shortcut-closable
*/
Modal.prototype.display = function(title,options) {
	options = options || {};
	this.srcDocument = options.variables && (options.variables.rootwindow === "true" ||
				options.variables.rootwindow === "yes") ? document :
		(options.event && options.event.event && options.event.event.target ? options.event.event.target.ownerDocument : document);
	this.srcWindow = this.srcDocument.defaultView;
	var self = this,
		refreshHandler,
		duration = $tw.utils.getAnimationDuration(),
		tiddler = this.wiki.getTiddler(title);
	// Don't do anything if the tiddler doesn't exist
	if(!tiddler) {
		return;
	}
	// Create the variables
	var variables = $tw.utils.extend({
		currentTiddler: title,
		"tv-story-list": (options.event && options.event.widget ? options.event.widget.getVariable("tv-story-list") : ""),
		"tv-history-list": (options.event && options.event.widget ? options.event.widget.getVariable("tv-history-list") : "")
	},options.variables);
	var params = options.variables || {},
		customisation = function(name) {
			return self.getCustomisation(name,tiddler,params);
		};
	var inherit = options.event && options.event.widget && variables.inherit === "yes";

	// Create the wrapper divs
	var wrapper = this.srcDocument.createElement("div"),
		modalBackdrop = this.srcDocument.createElement("div"),
		modalWrapper = this.srcDocument.createElement("div"),
		modalHeader = this.srcDocument.createElement("div"),
		headerTitle = this.srcDocument.createElement("h3"),
		modalBody = this.srcDocument.createElement("div"),
		modalLink = this.srcDocument.createElement("a"),
		modalFooter = this.srcDocument.createElement("div"),
		modalFooterHelp = this.srcDocument.createElement("span"),
		modalFooterButtons = this.srcDocument.createElement("span");
	// Up the modal count and adjust the body class
	this.modalCount++;
	this.adjustPageClass(this.srcDocument,true);
	// Add classes
	$tw.utils.addClass(wrapper,"tc-modal-wrapper");
	var extraClass = customisation("class");
	if(extraClass) {
		$tw.utils.addClass(wrapper,extraClass);
	}
	$tw.utils.addClass(modalBackdrop,"tc-modal-backdrop");
	$tw.utils.addClass(modalWrapper,"tc-modal");
	$tw.utils.addClass(modalHeader,"tc-modal-header");
	$tw.utils.addClass(modalBody,"tc-modal-body");
	$tw.utils.addClass(modalFooter,"tc-modal-footer");
	// Join them together
	wrapper.appendChild(modalBackdrop);
	wrapper.appendChild(modalWrapper);
	modalHeader.appendChild(headerTitle);
	modalWrapper.appendChild(modalHeader);
	modalWrapper.appendChild(modalBody);
	modalFooter.appendChild(modalFooterHelp);
	modalFooter.appendChild(modalFooterButtons);
	modalWrapper.appendChild(modalFooter);
	// Set the initial styles for the message
	$tw.utils.setStyle(modalBackdrop,[
		{opacity: "0"}
	]);
	$tw.utils.setStyle(modalWrapper,[
		{transformOrigin: "0% 0%"},
		{transform: "translateY(" + (-this.srcWindow.innerHeight) + "px)"}
	]);
	// Put the message into the document before rendering, so that widgets can take focus
	this.srcDocument.body.appendChild(wrapper);
	var navigatorTree = {
		"type": "navigator",
		"attributes": {
			"story": {
				"name": "story",
				"type": "string",
				"value": variables["tv-story-list"]
			},
			"history": {
				"name": "history",
				"type": "string",
				"value": variables["tv-history-list"]
			},
			// Repeated from the page navigator, which never sees a modal's messages
			"openLinkFromInsideRiver": {
				"name": "openLinkFromInsideRiver",
				"type": "string",
				"value": this.wiki.getTiddlerText("$:/config/Navigation/openLinkFromInsideRiver","")
			},
			"openLinkFromOutsideRiver": {
				"name": "openLinkFromOutsideRiver",
				"type": "string",
				"value": this.wiki.getTiddlerText("$:/config/Navigation/openLinkFromOutsideRiver","")
			},
			"relinkOnRename": {
				"name": "relinkOnRename",
				"type": "string",
				"value": this.wiki.getTiddlerText("$:/config/RelinkOnRename","")
			}
		},
		"tag": "$navigator",
		"isBlock": true,
		"children": []
	};
	var navigatorWidgetNode = new navigator.navigator(navigatorTree, {
		wiki: this.wiki,
		document : this.srcDocument,
		parentWidget: inherit ? options.event.widget : $tw.rootWidget
	});
	navigatorWidgetNode.render(modalBody,null);

	// Render the title of the message
	var widgetOptions = {
		parentWidget: navigatorWidgetNode,
		document: this.srcDocument,
		variables: variables,
		importPageMacros: true
	};
	var headerWidgetNode = "modal-subtitle" in params ?
		this.makeWidgetForParameter(params["modal-subtitle"],widgetOptions) :
		this.wiki.makeTranscludeWidget(title,$tw.utils.extend({
			field: "subtitle",
			mode: "inline",
			children: [{
				type: "text",
				attributes: {
					text: {
						type: "string",
						value: title
					}}}]
		},widgetOptions));
	headerWidgetNode.render(headerTitle,null);
	// Render the body of the message
	var bodyWidgetNode = this.wiki.makeTranscludeWidget(title,{
		parentWidget: navigatorWidgetNode,
		document: this.srcDocument,
		variables: variables,
		importPageMacros: true
	});

	bodyWidgetNode.render(modalBody,null);
	// Setup the link if present
	if(options.downloadLink) {
		modalLink.href = options.downloadLink;
		modalLink.appendChild(this.srcDocument.createTextNode("Right-click to save changes"));
		modalBody.appendChild(modalLink);
	}
	// Render the footer of the message
	var help = customisation("help");
	if(help) {
		var link = this.srcDocument.createElement("a");
		link.setAttribute("href",help);
		link.setAttribute("target","_blank");
		link.setAttribute("rel","noopener noreferrer");
		link.setAttribute("class","tc-tiddlylink-external");
		link.appendChild(this.srcDocument.createTextNode("Help"));
		modalFooterHelp.appendChild(link);
		modalFooterHelp.style.float = "left";
	}
	var footerWidgetNode;
	if("modal-footer" in params) {
		footerWidgetNode = this.makeWidgetForParameter(params["modal-footer"],widgetOptions);
	} else {
		footerWidgetNode = this.wiki.makeTranscludeWidget(title,$tw.utils.extend({
			field: "footer",
			mode: "inline",
			children: [{
				type: "button",
				attributes: {
					message: {
						type: "string",
						value: "tm-close-tiddler"
					}
				},
				children: [{
					type: "text",
					attributes: {
						text: {
							type: "string",
							value: $tw.language.getString("Buttons/Close/Caption")
						}}}
				]}]
		},widgetOptions));
	}
	footerWidgetNode.render(modalFooterButtons,null);
	// Set up the refresh handler
	refreshHandler = function(changes) {
		headerWidgetNode.refresh(changes,modalHeader,null);
		bodyWidgetNode.refresh(changes,modalBody,null);
		footerWidgetNode.refresh(changes,modalFooterButtons,null);
	};
	this.wiki.addEventListener("change",refreshHandler);
	// Add the close event handler
	var doc = this.srcDocument,
		stack = this.modalStacks.get(doc) || {modals: []},
		modal = {wrapper: wrapper};
	var closeHandler = function() {
		var index = stack.modals.indexOf(modal);
		if(index === -1) {
			return false;
		}
		stack.modals.splice(index,1);
		self.updateCloseHandler(doc);
		// Remove our refresh handler
		self.wiki.removeEventListener("change",refreshHandler);
		// Decrease the modal count and adjust the body class
		self.modalCount--;
		self.adjustPageClass(doc,stack.modals.length > 0);
		// Force layout and animate the modal message away
		$tw.utils.forceLayout(modalBackdrop);
		$tw.utils.forceLayout(modalWrapper);
		$tw.utils.setStyle(modalBackdrop,[
			{opacity: "0"}
		]);
		$tw.utils.setStyle(modalWrapper,[
			{transform: "translateY(" + doc.defaultView.innerHeight + "px)"}
		]);
		// Set up an event for the transition end
		doc.defaultView.setTimeout(function() {
			if(wrapper.parentNode) {
				// Remove the modal message from the DOM
				doc.body.removeChild(wrapper);
			}
		},duration);
		// Don't let anyone else handle the tm-close-tiddler message
		return false;
	};
	headerWidgetNode.addEventListener("tm-close-tiddler",closeHandler,false);
	bodyWidgetNode.addEventListener("tm-close-tiddler",closeHandler,false);
	footerWidgetNode.addEventListener("tm-close-tiddler",closeHandler,false);
	// Mask clicks and close requests can be disabled independently.
	var enabled = function(name) {
		return [undefined,"yes","true",""].includes(customisation(name));
	};
	if(enabled("mask-closable")) {
		modalBackdrop.addEventListener("click",closeHandler,false);
	}
	modal.close = enabled("shortcut-closable") ? closeHandler : null;
	stack.modals.push(modal);
	this.modalStacks.set(doc,stack);
	this.updateCloseHandler(doc);
	// Set up animation for the styles
	$tw.utils.setStyle(modalBackdrop,[
		{transition: "opacity " + duration + "ms ease-out"}
	]);
	$tw.utils.setStyle(modalWrapper,[
		{transition: $tw.utils.roundTripPropertyName("transform") + " " + duration + "ms ease-in-out"}
	]);
	// Force layout
	$tw.utils.forceLayout(modalBackdrop);
	$tw.utils.forceLayout(modalWrapper);
	// Set final animated styles
	$tw.utils.setStyle(modalBackdrop,[
		{opacity: "0.7"}
	]);
	$tw.utils.setStyle(modalWrapper,[
		{transform: "translateY(0px)"}
	]);
};

Modal.prototype.adjustPageClass = function(doc,displayed) {
	var windowContainer = $tw.pageContainer && doc.body.firstChild;
	if(windowContainer) {
		$tw.utils.toggleClass(windowContainer,"tc-modal-displayed",displayed);
	}
	$tw.utils.toggleClass(doc.body,"tc-modal-prevent-scroll",displayed);
};

exports.Modal = Modal;
