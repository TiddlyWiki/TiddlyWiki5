/*\
title: test-reveal-popup-position.js
type: application/javascript
tags: [[$:/tags/test-spec]]

Tests popup auto positioning behavior in the Reveal widget.

\*/

"use strict";

describe("Reveal popup positioning tests", function() {
	const RevealWidget = require("$:/core/modules/widgets/reveal.js").reveal;

	// Use a 600x500 container, matching the demo container, so tests exercise real bounds.
	function createDomNode(width,height,containerWidth,containerHeight) {
		const parent = {
			clientWidth: containerWidth || 600,clientHeight: containerHeight || 500,
			scrollLeft: 0,scrollTop: 0,clientLeft: 0,clientTop: 0,
			offsetLeft: 0,offsetTop: 0,
			getBoundingClientRect: () => ({left: 0,top: 0})
		};
		parent.offsetWidth = parent.clientWidth;
		parent.offsetHeight = parent.clientHeight;
		return {
			classList: {add: function() {}},
			style: {setProperty: function(name,value) {this[name] = value;}},
			ownerDocument: {
				documentElement: {clientWidth: parent.clientWidth,clientHeight: parent.clientHeight},
				defaultView: {scrollX: 0,scrollY: 0,addEventListener: function() {},getComputedStyle: () => ({overflowX: "visible",overflowY: "visible"})}
			},
			offsetWidth: width,
			offsetHeight: height,
			offsetParent: parent
		};
	}

	it("insets the measured bounds by five pixels unless padding is specified",function() {
		const node = createDomNode(100,80), anchor = {left: 10,top: 20,width: 30,height: 40};
		for(const padding of[undefined,0,12]) {
			const inset = padding === undefined ? 5 : padding;
			expect($tw.utils.measurePopupGeometry(node,anchor,padding).bounds).toEqual({
				left: inset,top: inset,right: 600-inset,bottom: 500-inset
			});
		}
	});

	it("positions immediately, coalesces events and cancels work on disposal",function() {
		const popup = require("$:/core/modules/utils/dom/popup.js"),
			node = createDomNode(100,80), win = node.ownerDocument.defaultView,
			events = {}, frames = [], cleanup = jasmine.createSpy("cleanup");
		win.addEventListener = (name,fn) => {events[name] = fn;};
		win.removeEventListener = (name) => {delete events[name];};
		win.requestAnimationFrame = (fn) => frames.push(fn) - 1;
		win.cancelAnimationFrame = jasmine.createSpy("cancel");
		spyOn(popup,"positionPopup");
		const dispose = popup.watchPopup({floating: node,reference: {},modifiers: [{watch: () => cleanup}]});
		expect(popup.positionPopup.calls.count()).toBe(1);
		events.scroll();
		events.resize();
		expect(frames.length).toBe(1);
		frames[0]();
		expect(popup.positionPopup.calls.count()).toBe(2);
		events.resize();
		dispose();
		dispose();
		expect(win.cancelAnimationFrame).toHaveBeenCalledWith(1);
		expect(events).toEqual({});
		expect(cleanup.calls.count()).toBe(1);
		frames[1]();
		expect(popup.positionPopup.calls.count()).toBe(2);
	});

	describe("computePopupPosition",function() {
		const geometry = Object.freeze({
				anchor: Object.freeze({left: 180,top: 120,width: 20,height: 20}),
				bounds: Object.freeze({left: 0,top: 0,right: 200,bottom: 200}),
				rtl: false
			}), candidates = Object.freeze(["below","above"]);

		it("shifts along the edge before trying another direction",function() {
			expect($tw.utils.computePopupPosition(geometry,candidates,80,60)).toEqual({
				left: 120,top: 140,width: 200,height: 60,position: "below",overflow: 0
			});
		});

		it("flips when only the second direction fits",function() {
			expect($tw.utils.computePopupPosition(geometry,candidates,80,100).position).toBe("above");
		});

		it("minimises overflow when neither direction fits",function() {
			const result = $tw.utils.computePopupPosition(geometry,candidates,80,150);
			expect(result.position).toBe("above");
			expect(result.overflow).toBe(30);
		});

		it("keeps the first direction on equal nonzero overflow",function() {
			const centred = {bounds: geometry.bounds,anchor: {left: 90,top: 90,width: 20,height: 20}};
			for(const order of[candidates,["above","below"]]) {
				expect($tw.utils.computePopupPosition(centred,order,80,100).position).toBe(order[0]);
			}
		});
	});

	function createRevealWidgetState(popup,position,clamp) {
		return Object.assign(Object.create(RevealWidget.prototype),{
			popup: popup,
			position: position,
			clampToParent: clamp,
			positionAllowNegative: false,
			attributes: {}
		});
	}

	it("detaches a disposer before invoking it, even during reentrant cleanup",function() {
		const widget = createRevealWidgetState(null,"below","auto"),
			next = jasmine.createSpy("next");
		widget.positionerCleanup = function() {
			widget.disposePopupPositioner();
			widget.positionerCleanup = next;
		};
		widget.disposePopupPositioner();
		expect(next).not.toHaveBeenCalled();
		widget.onDestroy();
		expect(next).toHaveBeenCalledTimes(1);
	});

	// Container: 600x500. Trigger at left=50, top=430 (near bottom).
	// popup 120x80: below top=450, bottom=530 > 500. above top=350, bottom=430 fits. Expect flip to above.
	it("should flip to above when below overflows container bottom", function() {
		const domNode = createDomNode(120,80),
			widgetState = createRevealWidgetState({
				absolute: false,
				left: 50,
				top: 430,
				width: 20,
				height: 20
			},"below","auto");
		RevealWidget.prototype.positionPopup.call(widgetState,domNode);
		expect(domNode.style.left).toBe("50px");
		expect(domNode.style.top).toBe("350px");
	});

	// Container: 600x500. Trigger at left=50, top=200. popup 120x80.
	// below top=220, bottom=300 fits. Expect preferred direction kept.
	it("should keep preferred direction when it fits", function() {
		const domNode = createDomNode(120,80),
			widgetState = createRevealWidgetState({
				absolute: false,
				left: 50,
				top: 200,
				width: 20,
				height: 20
			},"below","auto");
		RevealWidget.prototype.positionPopup.call(widgetState,domNode);
		expect(domNode.style.left).toBe("50px");
		expect(domNode.style.top).toBe("220px");
	});

	// Container: 600x500. Trigger at left=520, top=200. popup 200x80.
	// below left=520, right=720 > 600-5=595. Shift left to 595-200=395.
	it("should shift horizontally to stay inside container", function() {
		const domNode = createDomNode(200,80),
			widgetState = createRevealWidgetState({
				absolute: false,
				left: 520,
				top: 200,
				width: 20,
				height: 20
			},"below","auto");
		RevealWidget.prototype.positionPopup.call(widgetState,domNode);
		expect(domNode.style.left).toBe("395px");
		expect(domNode.style.top).toBe("220px");
	});

	it("keeps the trigger clickable when the editor is too short for either direction", function() {
		const domNode = createDomNode(380,138,802,144),
			widgetState = createRevealWidgetState({left: 138,top: 10,width: 14,height: 24},"below","auto");
		RevealWidget.prototype.positionPopup.call(widgetState,domNode);
		expect(domNode.style.top).toBe("34px");
	});

	it("keeps a wide side menu clear of its trigger in a narrow parent", function() {
		const domNode = createDomNode(180,80,200,300),
			widgetState = createRevealWidgetState({left: 20,top: 100,width: 20,height: 20},"right","auto");
		RevealWidget.prototype.positionPopup.call(widgetState,domNode);
		expect(domNode.style.left).toBe("40px");
	});

	[
		["below",250,220],["above",250,120],["left",130,200],["right",270,200],
		["belowleft",150,220],["belowright",270,220],["aboveleft",130,120],["aboveright",270,140]
	].forEach(function([position,x,y]) {
		it("preserves " + position + " when it fits",function() {
			const node = createDomNode(120,80),
				state = createRevealWidgetState({left: 250,top: 200,width: 20,height: 20},position,"auto");
			RevealWidget.prototype.positionPopup.call(state,node);
			expect([node.style.left,node.style.top]).toEqual([x+"px",y+"px"]);
		});
	});

	["above","below","left","right"].forEach(function(position) {
		it("aligns to the start edge in RTL but preserves physical " + position + " placement",function() {
			const node = createDomNode(120,80),
				state = createRevealWidgetState({left: 250,top: 200,width: 20,height: 20},position,"auto");
			node.ownerDocument.defaultView.getComputedStyle = () => ({direction: "rtl"});
			RevealWidget.prototype.positionPopup.call(state,node);
			expect(node.style.left).toBe(({left: "130px",right: "270px"})[position] || "150px");
		});
	});

	it("uses the visible viewport when the keyboard reduces the available height",function() {
		const node = createDomNode(120,80),
			state = createRevealWidgetState({left: 50,top: 200,width: 20,height: 20},"below","auto");
		node.ownerDocument.defaultView.visualViewport = {offsetTop: 70,offsetLeft: 10,width: 500,height: 190,addEventListener: function() {}};
		RevealWidget.prototype.positionPopup.call(state,node);
		expect(node.style.top).toBe("120px");
		expect(node.style["--tw-popup-height"]).toBe("125px");
		expect(node.style["--tw-popup-width"]).toBe("490px");
	});

	[["none",540,470],["right",480,470],["bottom",540,420],["both",480,420],["missing-plugin",540,470]].forEach(function([mode,x,y]) {
		it("keeps the legacy " + mode + " clamp",function() {
			const node = createDomNode(120,80),
				state = createRevealWidgetState({left: 540,top: 450,width: 20,height: 20},"below",mode);
			RevealWidget.prototype.positionPopup.call(state,node);
			expect([node.style.left,node.style.top]).toEqual([x+"px",y+"px"]);
		});
	});

	it("converts absolute coordinates through nested offset parents without moving the stored anchor",function() {
		const node = createDomNode(120,80), parent = node.offsetParent;
		parent.offsetLeft = 40;
		parent.offsetTop = 10;
		parent.offsetParent = {offsetLeft: 35,offsetTop: 20};
		const anchor = $tw.utils.offsetPopup({left: 200,top: 100,width: 20,height: 20,absolute: true},node,1);
		expect([anchor.left,anchor.top]).toEqual([275,130]);
		for(const clamp of["none","auto"]) {
			createRevealWidgetState(anchor,"below",clamp).positionPopup(node);
			expect([node.style.left,node.style.top]).toEqual(["200px","120px"]);
			expect([anchor.left,anchor.top]).toEqual([275,130]);
		}
	});

	// clamp="none": raw coordinates placed without adjustment.
	it("should keep legacy fixed-direction behavior when clamp is none", function() {
		const domNode = createDomNode(120,80),
			widgetState = createRevealWidgetState({
				absolute: false,
				left: 50,
				top: 430,
				width: 20,
				height: 20
			},"below","none");
		RevealWidget.prototype.positionPopup.call(widgetState,domNode);
		expect(domNode.style.left).toBe("50px");
		expect(domNode.style.top).toBe("450px");
	});
});
