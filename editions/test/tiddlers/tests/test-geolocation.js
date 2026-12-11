/*\
title: test-geolocation.js
type: application/javascript
tags: [[$:/tags/test-spec]]

Tests the tm-request-geolocation message of the geospatial plugin.

\*/

/* eslint-env node, browser, jasmine */
/* eslint no-mixed-spaces-and-tabs: ["error", "smart-tabs"]*/
"use strict";

describe("Geolocation message tests", function() {

	// The fake navigator goes into the Node.js plugin sandbox, which doesn't exist in the browser
	var skipInBrowser = function() {
		if($tw.browser) {
			pending("Node.js only: needs the plugin sandbox - the browser has the real handler and navigator");
			return true;
		}
		return false;
	};

	// The geospatial startup task never runs in Node.js, so install its message handler by hand
	beforeEach(function() {
		if($tw.browser) {
			return;
		}
		require("$:/plugins/tiddlywiki/geospatial/startup.js").startup();
	});

	afterEach(function() {
		if($tw.browser) {
			return;
		}
		delete $tw.rootWidget.eventListeners["tm-request-geolocation"];
		delete $tw.utils.sandbox.navigator;
	});

	var resultTitle = "$:/temp/test-geolocation/result";

	function requestLocation(coords) {
		// Plugin modules run in their own sandbox in Node.js, so that is where the fake browser API goes
		$tw.utils.sandbox.navigator = {
			geolocation: {
				getCurrentPosition: function(successHandler) {
					successHandler({timestamp: 0,coords: coords});
				}
			}
		};
		// The success actions run under the root widget, so they act on $tw.wiki
		$tw.rootWidget.dispatchEvent({
			type: "tm-request-geolocation",
			widget: $tw.rootWidget,
			paramObject: {
				actionsSuccess: "<$action-setfield $tiddler='" + resultTitle + "' latitude=<<latitude>> longitude=<<longitude>> altitude=<<altitude>> accuracy=<<accuracy>>/>"
			}
		});
		var fields = $tw.wiki.getTiddler(resultTitle).fields;
		$tw.wiki.deleteTiddler(resultTitle);
		return fields;
	}

	it("should limit latitude and longitude to 7 decimal places", function() {
		if(skipInBrowser()) { return; }
		var result = requestLocation({
			latitude: 51.50735091234567,
			longitude: -0.12775829876543,
			altitude: 12.123456789,
			accuracy: 20.123456789
		});
		expect(result.latitude).toBe("51.5073509");
		expect(result.longitude).toBe("-0.1277583");
		expect(result.altitude).toBe("12.123456789");
		expect(result.accuracy).toBe("20.123456789");
	});

	it("should not pad coordinates that have fewer than 7 decimal places", function() {
		if(skipInBrowser()) { return; }
		var result = requestLocation({
			latitude: 51.5,
			longitude: -3,
			altitude: null,
			accuracy: 5
		});
		expect(result.latitude).toBe("51.5");
		expect(result.longitude).toBe("-3");
		expect(result.altitude).toBe("null");
	});

});
