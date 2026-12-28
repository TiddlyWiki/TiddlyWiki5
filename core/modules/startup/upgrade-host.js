/*\
title: $:/core/modules/startup/upgrade-host.js
type: application/javascript
module-type: startup

Upgrade this wiki by way of an upgrade page shown in a modal
The wiki is sent to the upgrade page which returns it upgraded on the same channel

\*/

"use strict";

// Export name and synchronous status
exports.name = "upgrade-host";
exports.platforms = ["browser"];
exports.after = ["startup"];
exports.synchronous = true;

const URL_TITLE = "$:/config/Upgrade/URL",
	DEFAULT_URL = "https://tiddlywiki.com/upgrade.html",
	MODAL_TITLE = "$:/core/ui/Modals/UpgradeWiki",
	STATUS_TITLE = "$:/temp/upgrade-host/status",
	PAGE_VERSION_TITLE = "$:/temp/upgrade-host/page-version",
	FRAME_CLASS = "tc-upgrade-frame",
	CONNECT_TIMEOUT = 30000;

/*
One attempt at upgrading the wiki. The state tiddler holds one of:

* "confirm": waiting for the user to confirm that the wiki is backed up
* "connecting": waiting for the upgrade page to say that it is ready
* "upgrading": the wiki has been sent to the upgrade page
* "valid": the upgraded wiki has passed the checks, and is waiting for the user to save it
* "saved": a saver has taken the upgraded wiki, whether it overwrote this file or downloaded a new one
* "not-a-wiki", "older" or "not-encrypted": the upgraded wiki has been rejected
* "timeout": the upgrade page did not say that it was ready
* "invalid-url": the upgrade page address is not an HTTP or HTTPS address
* "unsupported": this wiki is not a single file wiki
*
*
* State tiddlers are deleted when the modal is closed
*/
function UpgradeHost() {
	this.port = null;
	this.timer = null;
	this.stopMessages = null;
	this.document = null;
	this.url = "";
	this.origin = "";
	this.result = null;
}

UpgradeHost.prototype.setStatus = function(status) {
	this.status = status;
	$tw.wiki.addTiddler({title: STATUS_TITLE, text: status});
};

/*
Show the modal and ask the user to confirm
The event is the tm-upgrade-wiki message
*/
UpgradeHost.prototype.open = function(event) {
	let status = "confirm",
		url;
	try {
		url = new URL($tw.wiki.getTiddlerText(URL_TITLE,"").trim() || DEFAULT_URL);
	} catch(e) {
		url = null;
	}
	if($tw.syncadaptor) {
		status = "unsupported";
	} else if(!url || (url.protocol !== "http:" && url.protocol !== "https:")) {
		status = "invalid-url";
	} else {
		this.url = url.href;
		this.origin = url.origin;
	}
	this.setStatus(status);
	$tw.modal.display(MODAL_TITLE,{
		variables: {"upgrade-url": this.url, "upgrade-origin": this.origin},
		event: event
	});
	// The modal is added to the document of the window that sent the message
	this.document = $tw.modal.srcDocument;
};

/*
Load the upgrade page and wait for it, once the user has confirmed
*/
UpgradeHost.prototype.start = function() {
	const self = this;
	if(this.status !== "confirm") {
		return;
	}
	// The frame is added by the change of status, so the listener is in place before the page loads
	this.setStatus("connecting");
	// The wiki is only sent to the frame, and only while it has the origin of the upgrade page
	this.stopMessages = $tw.utils.listenForMessages({
		win: this.document.defaultView,
		source: function() {
			const frame = self.document.querySelector("iframe." + FRAME_CLASS);
			return frame && frame.contentWindow;
		},
		origin: this.origin,
		handlers: {
			"UPGRADE-READY": function(data,event) {
				// The version is only shown to the user, and an upgrade page need not give one
				if(typeof data.version === "string" && $tw.utils.parseVersion(data.version)) {
					$tw.wiki.addTiddler({title: PAGE_VERSION_TITLE, text: data.version});
				}
				self.sendWiki(event.source);
			}
		}
	});
	this.timer = window.setTimeout(function() {
		self.stopListening();
		self.setStatus("timeout");
	},CONNECT_TIMEOUT);
};

UpgradeHost.prototype.stopListening = function() {
	if(this.stopMessages) {
		this.stopMessages();
		this.stopMessages = null;
	}
	window.clearTimeout(this.timer);
};

/*
Send the wiki to the framed upgrade page, which has said that it is ready
*/
UpgradeHost.prototype.sendWiki = function(target) {
	const self = this;
	this.stopListening();
	// Render as saving does, so that unsaved changes are included and an encrypted wiki stays encrypted
	const template = $tw.wiki.getTiddlerText("$:/config/SaveWikiButton/Template","$:/core/save/all").trim(),
		text = $tw.wiki.renderTiddler("text/plain",template),
		encrypted = $tw.crypto.hasPassword(),
		channel = new MessageChannel();
	// The upgrade page sends one result
	this.port = new $tw.utils.BrowserMessagingPort(channel.port1,{
		"UPGRADE-RESULT": function(data) {
			if(self.status !== "upgrading") {
				return;
			}
			const reason = $tw.utils.checkUpgradedWiki(data.body,{version: $tw.version, encrypted: encrypted});
			// A result that is rejected is not kept, so there is nothing to save
			self.result = reason ? null : data.body;
			self.finish(reason || "valid");
		}
	});
	// The browser only delivers the wiki if the frame still has the origin of the upgrade page
	target.postMessage({verb: "UPGRADE-OPEN", body: text},this.origin,[channel.port2]);
	this.setStatus("upgrading");
};

/*
Save the upgraded wiki, at the request of the user
A saver that fails reports the error itself, and the user can try again
*/
UpgradeHost.prototype.save = function() {
	const self = this;
	if(this.status !== "valid") {
		return;
	}
	$tw.saverHandler.saveText(this.result,{
		method: "save",
		callback: function() {
			// The modal may have been closed while the saver was still at work
			if(self.status === "valid") {
				self.result = null;
				self.setStatus("saved");
			}
		}
	});
};

/*
End the exchange with the upgrade page
*/
UpgradeHost.prototype.finish = function(status) {
	this.port.close();
	this.port = null;
	this.setStatus(status);
};

/*
End the upgrade when the modal is closed
*/
UpgradeHost.prototype.close = function() {
	this.stopListening();
	if(this.port) {
		this.port.close();
		this.port = null;
	}
	this.status = "closed";
	$tw.wiki.deleteTiddler(STATUS_TITLE);
	$tw.wiki.deleteTiddler(PAGE_VERSION_TITLE);
};

exports.startup = function() {
	let upgradeHost = null;
	$tw.rootWidget.addEventListener("tm-upgrade-wiki",function(event) {
		// Only one upgrade at a time
		if(!upgradeHost) {
			upgradeHost = new UpgradeHost();
			upgradeHost.open(event);
		}
	});
	$tw.rootWidget.addEventListener("tm-upgrade-wiki-start",function() {
		if(upgradeHost) {
			upgradeHost.start();
		}
	});
	$tw.rootWidget.addEventListener("tm-upgrade-wiki-save",function() {
		if(upgradeHost) {
			upgradeHost.save();
		}
	});
	$tw.rootWidget.addEventListener("tm-upgrade-wiki-close",function() {
		if(upgradeHost) {
			upgradeHost.close();
			upgradeHost = null;
		}
	});
};
