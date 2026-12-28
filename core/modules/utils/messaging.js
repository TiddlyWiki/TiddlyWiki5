/*\
title: $:/core/modules/utils/messaging.js
type: application/javascript
module-type: utils-browser

Messaging utilities for use with window.postMessage() etc.

This module intentionally has no dependencies so that it can be included in non-TiddlyWiki projects

\*/

"use strict";

var RESPONSE_TIMEOUT = 2 * 1000;

function hasHandler(handlers,verb) {
	return typeof verb === "string" && Object.prototype.hasOwnProperty.call(handlers,verb);
}

/*
Listen for window messages, and pass each one that passes the checks to the handler for its verb. Returns a function that stops listening. Options are:

handlers: Object with a function for each verb, invoked with (data,event,match)
win: Window that receives the messages, defaults to the current window
source: Optional window that must have sent the message, or a function returning it. If the option is present but there is no such window, every message is ignored
origin: Optional origin that the sender must have
filter: Optional function invoked with the event, after the other checks. It returns a truthy value to accept the message, which is passed to the handler as match
*/
function listenForMessages(options) {
	const win = options.win || window,
		checkSource = "source" in options;
	function listener(event) {
		const data = event.data,
			verb = data && data.verb;
		if(!hasHandler(options.handlers,verb)) {
			return;
		}
		if(checkSource) {
			const source = typeof options.source === "function" ? options.source() : options.source;
			if(!source || event.source !== source) {
				return;
			}
		}
		if(options.origin !== undefined && event.origin !== options.origin) {
			return;
		}
		const match = options.filter ? options.filter(event) : true;
		if(match) {
			options.handlers[verb](data,event,match);
		}
	}
	win.addEventListener("message",listener);
	return function() {
		win.removeEventListener("message",listener);
	};
}

exports.listenForMessages = listenForMessages;

/*
Class to exchange messages over a MessagePort

port: The MessagePort
handlers: Object with a function for each verb that can be received, invoked with (data,event)
*/
function BrowserMessagingPort(port,handlers) {
	this.port = port;
	port.onmessage = function(event) {
		const data = event.data,
			verb = data && data.verb;
		if(hasHandler(handlers,verb)) {
			handlers[verb](data,event);
		}
	};
}

BrowserMessagingPort.prototype.send = function(message) {
	this.port.postMessage(message);
};

/*
Close the port, first sending the last message if one is given
*/
BrowserMessagingPort.prototype.close = function(message) {
	if(message) {
		this.send(message);
	}
	this.port.close();
};

exports.BrowserMessagingPort = BrowserMessagingPort;

/*
Class to handle subscribing to publishers

target: Target window (eg iframe.contentWindow)
type: String indicating type of item for which subscriptions are being provided (eg "SAVING")
onsubscribe: Function to be invoked with err parameter when the subscription is established, or there is a timeout
onmessage: Function to be invoked when a new message arrives, invoked with (data,callback). The callback is invoked with the argument (response)
targetOrigin: Optional origin that the target window must have to receive the subscription request. Defaults to "*", which allows any origin
*/
function BrowserMessagingSubscriber(options) {
	var self = this;
	this.target = options.target;
	this.type = options.type;
	this.onsubscribe = options.onsubscribe || function() {};
	this.onmessage = options.onmessage;
	this.targetOrigin = options.targetOrigin || "*";
	this.hasConfirmed = false;
	this.channel = new MessageChannel();
	this.channel.port1.addEventListener("message",function(event) {
		if(this.timerID) {
			clearTimeout(this.timerID);
			this.timerID = null;		
		}
		if(event.data) {
			if(event.data.verb === "SUBSCRIBED") {
				self.hasConfirmed = true;
				self.onsubscribe(null);
			} else if(event.data.verb === self.type) {
				self.onmessage(event.data,function(response) {
					// Send the response back on the supplied port, and then close it
					event.ports[0].postMessage(response);
					event.ports[0].close();
				});
			}
		}
	});
	// Set a timer so that if we don't hear from the iframe before a timeout we alert the user
	this.timerID = setTimeout(function() {
		if(!self.hasConfirmed) {
			self.onsubscribe("NO_RESPONSE");				
		}
	},RESPONSE_TIMEOUT);
	this.channel.port1.start();
	this.target.postMessage({verb: "SUBSCRIBE",to: self.type},this.targetOrigin,[this.channel.port2]);
}

exports.BrowserMessagingSubscriber = BrowserMessagingSubscriber;

/*
Returns true if the sender of a message event has the same origin as the window that received it. Local files and opaque origins never match

event: Message event
win: Window that received the event, defaults to the current window
*/
function isSameOrigin(event,win) {
	win = win || window;
	return win.location.protocol !== "file:" && win.origin !== "null" && event.origin === win.origin;
}

exports.isSameOrigin = isSameOrigin;

/*
Class to handle publishing subscriptions

type: String indicating type of item for which subscriptions are being provided (eg "SAVING")
onsubscribe: Function to be invoked when a subscription occurs
isTrusted: Optional function invoked with a subscription request event, returning true to accept it. Defaults to accepting the same origin only
*/
function BrowserMessagingPublisher(options) {
	var self = this;
	this.type = options.type;
	this.hostIsListening = false;
	this.port = null;
	var isTrusted = options.isTrusted || isSameOrigin;
	// Listen to connection requests from the host
	listenForMessages({
		// Untrusted requests get no reply, and leave any existing subscription in place
		filter: function(event) {
			return event.data.to === self.type && isTrusted(event);
		},
		handlers: {
			SUBSCRIBE: function(data,event) {
				self.hostIsListening = true;
				// Acknowledge
				self.port = event.ports[0];
				self.port.postMessage({verb: "SUBSCRIBED", to: self.type});
				if(options.onsubscribe) {
					options.onsubscribe(data);
				}
			}
		}
	});
}

BrowserMessagingPublisher.prototype.canSend = function() {
	return !!this.hostIsListening && !!this.port;
};

BrowserMessagingPublisher.prototype.send = function(data,callback) {
	var self = this;
	callback = callback || function() {};
	// Check that we've been initialised by the host
	if(!this.hostIsListening || !this.port) {
		return false;
	}
	// Create a channel for the confirmation
	var channel = new MessageChannel();
	channel.port1.addEventListener("message",function(event) {
		if(event.data && event.data.verb === "OK") {
			callback(null);
		} else {
			callback("BrowserMessagingPublisher for " +  self.type + " error: " + (event.data || {}).verb);
		}
		channel.port1.close();
	});
	channel.port1.start();
	// Send the save request with the port for the response
	this.port.postMessage(data,[channel.port2]);
};

BrowserMessagingPublisher.prototype.close = function() {
	if(this.port) {
		this.port.close();
		this.hostIsListening = false;
		this.port = null;		
	}
};

exports.BrowserMessagingPublisher = BrowserMessagingPublisher;
