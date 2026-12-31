/*\
title: $:/plugins/tiddlywiki/upgrade/upgrade-dropzone.js
type: application/javascript
module-type: widget

A dropzone that, in a framed page, also imports a wiki sent by the framing window, and sends it back on tm-upgrade-send-wiki
It takes the same attributes as the dropzone widget
Its content can tell whether the page is framed from the variable tv-upgrade-framed, which is "yes" or "no"

\*/

"use strict";

var DropZoneWidget = require("$:/core/modules/widgets/dropzone.js").dropzone;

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

var UpgradeDropZoneWidget = function(parseTreeNode,options) {
	this.initialise(parseTreeNode,options);
};

/*
Inherit from the dropzone widget
*/
UpgradeDropZoneWidget.prototype = new DropZoneWidget();

UpgradeDropZoneWidget.prototype.render = function(parent,nextSibling) {
	DropZoneWidget.prototype.render.call(this,parent,nextSibling);
	this.stopReceivingUpgrade();
	// Only a framed page can receive a wiki
	if(this.framed) {
		this.startReceivingUpgrade();
	}
};

UpgradeDropZoneWidget.prototype.execute = function() {
	this.framed = !!$tw.browser && window.parent !== window;
	this.setVariable("tv-upgrade-framed",this.framed ? "yes" : "no");
	DropZoneWidget.prototype.execute.call(this);
};

/*
Listen for a wiki from the window that frames the page, and tell that window that the page is ready for it
*/
UpgradeDropZoneWidget.prototype.startReceivingUpgrade = function() {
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

UpgradeDropZoneWidget.prototype.stopReceivingUpgrade = function() {
	if(this.stopUpgradeMessages) {
		this.stopUpgradeMessages();
		this.stopUpgradeMessages = null;
	}
};

/*
Handle a request from the window that frames the page, which carries the HTML of a wiki in its body. Only the first is accepted, even if it carries no wiki
*/
UpgradeDropZoneWidget.prototype.handleUpgradeOpen = function(data,event) {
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
		deserializer: this.dropzoneDeserializer,
		promptText: "Enter the password of your wiki"
	});
};

/*
Render the upgraded wiki with the template named by the message and send it. Only one result is sent, and no reply to it is expected
*/
UpgradeDropZoneWidget.prototype.handleUpgradeSendEvent = function(event) {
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
UpgradeDropZoneWidget.prototype.endUpgrade = function(status) {
	if(upgradePort) {
		upgradePort.close();
		upgradePort = null;
	}
	this.setUpgradeStatus(status);
};

// The state tiddler is for the content of the dropzone to show: "ready" while the upgraded wiki can be sent, then how the upgrade ended
UpgradeDropZoneWidget.prototype.setUpgradeStatus = function(status) {
	this.wiki.addTiddler({title: UPGRADE_STATUS_TITLE, text: status});
};

/*
Stop listening for messages when the widget is destroyed
*/
UpgradeDropZoneWidget.prototype.onDestroy = function() {
	this.stopReceivingUpgrade();
};

exports["upgrade-dropzone"] = UpgradeDropZoneWidget;
