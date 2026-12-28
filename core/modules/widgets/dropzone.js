/*\
title: $:/core/modules/widgets/dropzone.js
type: application/javascript
module-type: widget

Dropzone widget

With receiveUpgrade="yes" a dropzone in a framed page also imports a wiki sent by the framing window, and sends it back on tm-upgrade-send-wiki. This happens only if $tw.config.allowUpgradeExchange is set, which the upgrade plugin does, so that wikitext alone cannot make a wiki send itself to a framing page. Its content can tell whether the page is framed from the variable tv-upgrade-framed, which is "yes" or "no"

\*/

"use strict";

var IMPORT_TITLE = "$:/Import";

var UPGRADE_READY_VERB = "UPGRADE-READY",
	UPGRADE_OPEN_VERB = "UPGRADE-OPEN",
	UPGRADE_RESULT_VERB = "UPGRADE-RESULT",
	UPGRADE_FILENAME = "wiki.html",
	UPGRADE_STATUS_TITLE = "$:/temp/upgrade/send-status";

// Set when a wiki to upgrade has been accepted, after which the page accepts no other. It is not kept in a tiddler, which the wiki being upgraded could replace
var hasOpenedUpgrade = false;

// The port on which to send the upgraded wiki. It is not kept on the widget, which can be rebuilt
var upgradePort = null;

// A file with no store area is read as a single HTML tiddler named after the file
function isWiki(tiddlerFieldsArray) {
	var first = tiddlerFieldsArray[0];
	return tiddlerFieldsArray.length > 1 || (!!first && !(first.title === UPGRADE_FILENAME && first.type === "text/html"));
}

var Widget = require("$:/core/modules/widgets/widget.js").widget;

var DropZoneWidget = function(parseTreeNode,options) {
	this.initialise(parseTreeNode,options);
};

/*
Inherit from the base widget class
*/
DropZoneWidget.prototype = new Widget();

/*
Render this widget into the DOM
*/
DropZoneWidget.prototype.render = function(parent,nextSibling) {
	// Remember parent
	this.parentDomNode = parent;
	// Compute attributes and execute state
	this.computeAttributes();
	this.execute();
	// Create element
	var domNode = this.document.createElement("div");
	this.domNode = domNode;
	domNode.className = this.dropzoneClass || "tc-dropzone";
	// Add event handlers
	if(this.dropzoneEnable) {
		$tw.utils.addEventListeners(domNode,[
			{name: "dragenter", handlerObject: this, handlerMethod: "handleDragEnterEvent"},
			{name: "dragover", handlerObject: this, handlerMethod: "handleDragOverEvent"},
			{name: "dragleave", handlerObject: this, handlerMethod: "handleDragLeaveEvent"},
			{name: "drop", handlerObject: this, handlerMethod: "handleDropEvent"},
			{name: "paste", handlerObject: this, handlerMethod: "handlePasteEvent"},
			{name: "dragend", handlerObject: this, handlerMethod: "handleDragEndEvent"}
		]);
	}
	// Insert element
	parent.insertBefore(domNode,nextSibling);
	this.renderChildren(domNode,null);
	this.domNodes.push(domNode);
	// Stack of outstanding enter/leave events
	this.currentlyEntered = [];
	this.stopReceivingUpgrade();
	// Only a framed page can receive a wiki
	if(this.receiveUpgrade && this.framed && $tw.config.allowUpgradeExchange) {
		this.startReceivingUpgrade();
	}
};

/*
Listen for a wiki from the window that frames the page, and tell that window that the page is ready for it
*/
DropZoneWidget.prototype.startReceivingUpgrade = function() {
	var self = this;
	this.addEventListener("tm-upgrade-send-wiki","handleUpgradeSendEvent");
	this.stopUpgradeMessages = $tw.utils.listenForMessages({
		source: window.parent,
		handlers: {
			[UPGRADE_OPEN_VERB]: function(data,event) {
				self.handleUpgradeOpen(data,event);
			}
		}
	});
	if(!hasOpenedUpgrade) {
		// The message holds nothing private (only the version of this page), and a page loaded from a local file has no origin that could be named, so it is sent to any origin
		window.parent.postMessage({verb: UPGRADE_READY_VERB, version: $tw.version},"*");
	}
};

DropZoneWidget.prototype.stopReceivingUpgrade = function() {
	if(this.stopUpgradeMessages) {
		this.stopUpgradeMessages();
		this.stopUpgradeMessages = null;
	}
};

/*
Handle a request from the window that frames the page, which carries the HTML of a wiki in its body. Only the first is accepted, even if it carries no wiki
*/
DropZoneWidget.prototype.handleUpgradeOpen = function(data,event) {
	var self = this;
	if(hasOpenedUpgrade) {
		return;
	}
	hasOpenedUpgrade = true;
	// Keep the port for the reply
	if(event.ports && event.ports[0]) {
		upgradePort = event.ports[0];
		this.setUpgradeStatus("ready");
	}
	if(typeof data.body !== "string" || !data.body) {
		this.endUpgrade("not-a-wiki");
		return;
	}
	// Read the wiki as a file, so that it is imported in the same way as a dropped file
	var file = new File([data.body],UPGRADE_FILENAME,{type: "text/html"});
	this.wiki.readFiles([file],{
		callback: function(tiddlerFieldsArray) {
			if(!isWiki(tiddlerFieldsArray)) {
				self.endUpgrade("not-a-wiki");
				return;
			}
			self.readFileCallback(tiddlerFieldsArray);
		},
		cancelCallback: function() {
			self.endUpgrade("cancelled");
		},
		deserializer: this.dropzoneDeserializer
	});
};

/*
Render the upgraded wiki with the template named by the message and send it. Only one result is sent, and no reply to it is expected
*/
DropZoneWidget.prototype.handleUpgradeSendEvent = function(event) {
	if(upgradePort) {
		// The host wiki gets the upgraded wiki without the report of what was imported
		var text = this.wiki.renderTiddler("text/plain",event.param,{variables: {"tv-upgrade-exclude-title": "$:/Import"}});
		upgradePort.postMessage({verb: UPGRADE_RESULT_VERB, body: text});
		this.endUpgrade("sent");
	}
	return false;
};

/*
Close the port and record how the upgrade ended: "sent", "cancelled" or "not-a-wiki"
*/
DropZoneWidget.prototype.endUpgrade = function(status) {
	if(upgradePort) {
		upgradePort.close();
		upgradePort = null;
	}
	this.setUpgradeStatus(status);
};

// The state tiddler is for the content of the dropzone to show: "ready" while the upgraded wiki can be sent, then how the upgrade ended
DropZoneWidget.prototype.setUpgradeStatus = function(status) {
	this.wiki.addTiddler({title: UPGRADE_STATUS_TITLE, text: status});
};

/*
Stop listening for messages when the widget is destroyed
*/
DropZoneWidget.prototype.onDestroy = function() {
	this.stopReceivingUpgrade();
};

// Handler for transient event listeners added when the dropzone has an active drag in progress
DropZoneWidget.prototype.handleEvent = function(event) {
	if(event.type === "click") {
		if(this.currentlyEntered.length) {
			this.resetState();
		}
	} else if(event.type === "dragenter") {
		if(event.target && event.target !== this.domNode && !$tw.utils.domContains(this.domNode,event.target)) {
			this.resetState();
		}
	} else if(event.type === "dragleave") {
		// Check if drag left the window
		if(event.relatedTarget === null || (event.relatedTarget && event.relatedTarget.nodeName === "HTML")) {
			this.resetState();
		}
	}
};

// Reset the state of the dropzone after a drag has ended
DropZoneWidget.prototype.resetState = function() {
	$tw.utils.removeClass(this.domNode,"tc-dragover");
	this.currentlyEntered = [];
	this.document.body.removeEventListener("click",this,true);
	this.document.body.removeEventListener("dragenter",this,true);
	this.document.body.removeEventListener("dragleave",this,true);
	this.dragInProgress = false;
};

DropZoneWidget.prototype.enterDrag = function(event) {
	if(this.currentlyEntered.indexOf(event.target) === -1) {
		this.currentlyEntered.push(event.target);
	}
	if(!this.dragInProgress) {
		this.dragInProgress = true;
		// If we're entering for the first time we need to apply highlighting
		$tw.utils.addClass(this.domNodes[0],"tc-dragover");
		this.document.body.addEventListener("click",this,true);
		this.document.body.addEventListener("dragenter",this,true);
		this.document.body.addEventListener("dragleave",this,true);
	}
};

DropZoneWidget.prototype.leaveDrag = function(event) {
	var pos = this.currentlyEntered.indexOf(event.target);
	if(pos !== -1) {
		this.currentlyEntered.splice(pos,1);
	}
	// Remove highlighting if we're leaving externally
	if(this.currentlyEntered.length === 0) {
		this.resetState();
	}
};

DropZoneWidget.prototype.handleDragEnterEvent  = function(event) {
	if($tw.dragInProgress) {
		return false;
	}
	if(this.filesOnly && !$tw.utils.dragEventContainsFiles(event)) {
		return false;
	}
	this.enterDrag(event);
	// Tell the browser that we're ready to handle the drop
	event.preventDefault();
	// Tell the browser not to ripple the drag up to any parent drop handlers
	event.stopPropagation();
};

DropZoneWidget.prototype.handleDragOverEvent  = function(event) {
	// Check for being over a TEXTAREA or INPUT
	if(["TEXTAREA","INPUT"].indexOf(event.target.tagName) !== -1) {
		return false;
	}
	// Check for this window being the source of the drag
	if($tw.dragInProgress) {
		return false;
	}
	// Tell the browser that we're still interested in the drop
	event.preventDefault();
	// Check if this is a synthetic event, IE does not allow accessing dropEffect outside of original event handler
	if(event.isTrusted) {
		event.dataTransfer.dropEffect = "copy"; // Explicitly show this is a copy
	}
};

DropZoneWidget.prototype.handleDragLeaveEvent  = function(event) {
	this.leaveDrag(event);
};

DropZoneWidget.prototype.handleDragEndEvent = function(event) {
	this.resetState();
};

DropZoneWidget.prototype.filterByContentTypes = function(tiddlerFieldsArray) {
	var filteredTypes,
		filtered = [],
		types = [];
	$tw.utils.each(tiddlerFieldsArray,function(tiddlerFields) {
		types.push(tiddlerFields.type || "");
	});
	filteredTypes = this.wiki.filterTiddlers(this.contentTypesFilter,this,this.wiki.makeTiddlerIterator(types));
	$tw.utils.each(tiddlerFieldsArray,function(tiddlerFields) {
		if(filteredTypes.indexOf(tiddlerFields.type) !== -1) {
			filtered.push(tiddlerFields);
		}
	});
	return filtered;
};

DropZoneWidget.prototype.readFileCallback = function(tiddlerFieldsArray) {
	if(this.contentTypesFilter) {
		tiddlerFieldsArray = this.filterByContentTypes(tiddlerFieldsArray);
	}
	if(tiddlerFieldsArray.length) {
		this.dispatchEvent({type: "tm-import-tiddlers", param: JSON.stringify(tiddlerFieldsArray), autoOpenOnImport: this.autoOpenOnImport, importTitle: this.importTitle});
		if(this.actions) {
			this.invokeActionString(this.actions,this,event,{importTitle: this.importTitle});
		}
	}
};

DropZoneWidget.prototype.handleDropEvent  = function(event) {
	var self = this,
		readFileCallback = function(tiddlerFieldsArray) {
			self.readFileCallback(tiddlerFieldsArray);
		};
	this.leaveDrag(event);
	// Check for being over a TEXTAREA or INPUT
	if(["TEXTAREA","INPUT"].indexOf(event.target.tagName) !== -1) {
		return false;
	}
	// Check for this window being the source of the drag
	if($tw.dragInProgress) {
		return false;
	}
	var self = this,
		dataTransfer = event.dataTransfer;
	// Remove highlighting
	this.resetState();
	// Import any files in the drop
	var numFiles = 0;
	// If we have type text/vnd.tiddlywiki then skip trying to import files
	if(dataTransfer.files && !$tw.utils.dragEventContainsType(event,"text/vnd.tiddler")) {
		numFiles = this.wiki.readFiles(dataTransfer.files,{
			callback: readFileCallback,
			deserializer: this.dropzoneDeserializer
		});
	}
	// Try to import the various data types we understand
	if(numFiles === 0) {
		var fallbackTitle = self.wiki.generateNewTitle("Untitled");
		//Use the deserializer specified if any
		if(this.dropzoneDeserializer) {
			for(var t= 0; t<dataTransfer.items.length; t++) {
				var item = dataTransfer.items[t];
				if(item.kind === "string") {
					item.getAsString(function(str){
						var tiddlerFields = self.wiki.deserializeTiddlers(null,str,{title: fallbackTitle},{deserializer:self.dropzoneDeserializer});
						if(tiddlerFields && tiddlerFields.length) {
							readFileCallback(tiddlerFields);
						}
					});
				}
			}
		} else {
			$tw.utils.importDataTransfer(dataTransfer,fallbackTitle,readFileCallback);
		}
	}
	// Tell the browser that we handled the drop
	event.preventDefault();
	// Stop the drop ripple up to any parent handlers
	event.stopPropagation();
};

DropZoneWidget.prototype.handlePasteEvent  = function(event) {
	var self = this;
	var	readFileCallback = function(tiddlerFieldsArray) {
		self.readFileCallback(tiddlerFieldsArray);
	};
	var getItem = function(type) {
		type = type || "text/plain";
		return function(str) {
			// Use the deserializer specified if any
			if(self.dropzoneDeserializer) {
				tiddlerFields = self.wiki.deserializeTiddlers(null,str,{title: self.wiki.generateNewTitle("Untitled " + type)},{deserializer:self.dropzoneDeserializer});
				if(tiddlerFields && tiddlerFields.length) {
					readFileCallback(tiddlerFields);
				}
			} else {
				tiddlerFields = {
					title: self.wiki.generateNewTitle("Untitled " + type),
					text: str,
					type: type
				};
				if($tw.log.IMPORT) {
					console.log("Importing string '" + str + "', type: '" + type + "'");
				}
				readFileCallback([tiddlerFields]);
			}
		};
	};
	// Let the browser handle it if we're in a textarea or input box
	if(["TEXTAREA","INPUT"].indexOf(event.target.tagName) == -1 && !event.target.isContentEditable && !event.twEditor) {
		var self = this,
			items = event.clipboardData.items;
		// Enumerate the clipboard items
		for(var t = 0; t<items.length; t++) {
			var item = items[t];
			if(item.kind === "file") {
				// Import any files
				this.wiki.readFile(item.getAsFile(),{
					callback: readFileCallback,
					deserializer: this.dropzoneDeserializer
				});
			} else if(item.kind === "string" && !["text/html", "text/plain", "Text"].includes(item.type) && $tw.utils.itemHasValidDataType(item)) {
				// Try to import the various data types we understand
				var fallbackTitle = self.wiki.generateNewTitle("Untitled");
				//Use the deserializer specified if any
				if(this.dropzoneDeserializer) {
					item.getAsString(function(str){
						var tiddlerFields = self.wiki.deserializeTiddlers(null,str,{title: fallbackTitle},{deserializer:self.dropzoneDeserializer});
						if(tiddlerFields && tiddlerFields.length) {
							readFileCallback(tiddlerFields);
						}
					});
				} else {
					$tw.utils.importPaste(item,fallbackTitle,readFileCallback);
				}
			} else if(item.kind === "string") {
				// Create tiddlers from string items
				var tiddlerFields;
				// It's important to give getAsString a closure with the right type
				// So it can be added to the import queue
				item.getAsString(getItem(item.type));
			}
		}
		// Tell the browser that we've handled the paste
		event.stopPropagation();
		event.preventDefault();
	}
};

/*
Compute the internal state of the widget
*/
DropZoneWidget.prototype.execute = function() {
	this.dropzoneClass = this.getAttribute("class");
	this.dropzoneDeserializer = this.getAttribute("deserializer");
	this.dropzoneEnable = (this.getAttribute("enable") || "yes") === "yes";
	this.autoOpenOnImport = this.getAttribute("autoOpenOnImport");
	this.importTitle = this.getAttribute("importTitle",IMPORT_TITLE);
	this.actions = this.getAttribute("actions");
	this.contentTypesFilter = this.getAttribute("contentTypesFilter");
	this.filesOnly = this.getAttribute("filesOnly","no") === "yes";
	this.receiveUpgrade = this.getAttribute("receiveUpgrade","no") === "yes";
	if(this.receiveUpgrade) {
		this.framed = !!$tw.browser && window.parent !== window;
		this.setVariable("tv-upgrade-framed",this.framed ? "yes" : "no");
	}
	// Make child widgets
	this.makeChildWidgets();
};

/*
Selectively refreshes the widget if needed. Returns true if the widget or any of its children needed re-rendering
*/
DropZoneWidget.prototype.refresh = function(changedTiddlers) {
	var changedAttributes = this.computeAttributes();
	if($tw.utils.count(changedAttributes) > 0) {
		this.refreshSelf();
		return true;
	}
	return this.refreshChildren(changedTiddlers);
};

exports.dropzone = DropZoneWidget;
