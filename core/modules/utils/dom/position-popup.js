/*\
title: $:/core/modules/utils/dom/position-popup.js
type: application/javascript
module-type: utils

Popup placement for reveal widgets and other DOM clients

\*/

"use strict";

// Work in the floating element's offset-parent coordinates throughout.
function measure(node,reference) {
	const doc = node.ownerDocument, win = doc.defaultView, parent = node.offsetParent, view = win.visualViewport;
	let left = view ? view.offsetLeft : 0, top = view ? view.offsetTop : 0,
		right = view ? left + view.width : doc.documentElement.clientWidth,
		bottom = view ? top + view.height : doc.documentElement.clientHeight,
		x = -win.scrollX, y = -win.scrollY;
	for(let el = parent; el && el !== doc.documentElement; el = el.parentElement) {
		const style = win.getComputedStyle(el);
		if(el === doc.body && style.position === "static") {
			break;
		}
		const rect = el.getBoundingClientRect(), l = rect.left + el.clientLeft, t = rect.top + el.clientTop;
		if(el === parent) {
			x = l - el.scrollLeft;
			y = t - el.scrollTop;
		}
		if((el === parent && !reference.absolute) || style.overflowX !== "visible") {
			left = Math.max(left,l);
			right = Math.min(right,l + el.clientWidth);
		}
		if((el === parent && !reference.absolute) || style.overflowY !== "visible") {
			top = Math.max(top,t);
			bottom = Math.min(bottom,t + el.clientHeight);
		}
	}
	const bounds = {left: left-x+5,top: top-y+5,right: right-x-5,bottom: bottom-y-5};
	let anchor;
	if(reference.getBoundingClientRect) {
		const rect = reference.getBoundingClientRect();
		anchor = {left: rect.left-x,top: rect.top-y,width: rect.width,height: rect.height};
	} else {
		anchor = Object.assign({},reference);
		if(reference.absolute) {
			for(let el = parent; el; el = el.offsetParent) {
				anchor.left -= el.offsetLeft;
				anchor.top -= el.offsetTop;
			}
		}
	}
	return {bounds,anchor,rtl: win.getComputedStyle(node).direction === "rtl"};
}

exports.popupCoordinates = function(p,position,w,h) {
	let left = p.left, top = p.top;
	switch(position) {
		case "left": left -= w; break;
		case "right": left += p.width; break;
		case "above": top -= h; break;
		case "aboveright": left += p.width; top += p.height-h; break;
		case "aboveleft": left -= w; top -= h; break;
		case "belowright": left += p.width; top += p.height; break;
		case "belowleft": left += p.width-w; top += p.height; break;
		default: top += p.height; position = "below"; break;
	}
	return {position,left,top};
};

exports.positionPopup = function(options) {
	const {floating: node,reference,position = "below",modifiers = []} = options;
	node.style.position = "absolute";
	const state = measure(node,reference);
	const sides = position === "left" || position === "right" ? ["left","right"] : ["above","below"];
	state.candidates = [position,...sides.filter((side) => side !== position)];
	for(const mod of modifiers) {
		if(mod.before) {
			mod.before(state,options);
		}
	}
	const {anchor: p,bounds: b} = state, w = node.offsetWidth, h = node.offsetHeight;
	let best;
	// Keep the preferred direction on ties and slide parallel to the trigger edge.
	for(const candidate of state.candidates.length ? state.candidates : [position]) {
		let{left,top,position: side} = exports.popupCoordinates(p,candidate,w,h),
			width = b.right - b.left, height = b.bottom - b.top;
		if(side === "left" || side === "right" || side === "aboveright") {
			width = side === "left" ? p.left - b.left : b.right - left;
			top = Math.max(b.top,Math.min(top,b.bottom - h));
		} else {
			if(state.rtl && (side === "above" || side === "below")) {
				left = p.left + p.width - w;
			}
			height = top < p.top ? p.top - b.top : b.bottom - top;
			left = Math.max(b.left,Math.min(left,b.right - w));
		}
		const overflow = Math.max(0,w - width) + Math.max(0,h - height);
		if(!best || overflow < best.overflow) {
			best = {left,top,width,height,position: side,overflow};
		}
		if(!overflow) {
			break;
		}
	}
	for(const mod of modifiers) {
		if(mod.after) {
			mod.after(best,state,options);
		}
	}
	node.style.setProperty("--tw-popup-width",Math.max(0,best.width) + "px");
	node.style.setProperty("--tw-popup-height",Math.max(0,best.height) + "px");
	node.style.left = best.left + "px";
	node.style.top = best.top + "px";
	return best;
};

exports.watchPopup = function(options) {
	const {floating: node,modifiers = []} = options, win = node.ownerDocument.defaultView,
		targets = win.visualViewport ? [win,win.visualViewport] : [win],
		update = () => exports.positionPopup(options),
		observer = win.ResizeObserver && new win.ResizeObserver(update);
	update();
	if(observer) {
		observer.observe(node);
		if(options.reference.nodeType === 1) {
			observer.observe(options.reference);
		}
		if(node.offsetParent) {
			observer.observe(node.offsetParent);
		}
	}
	for(const target of targets) {
		target.addEventListener("resize",update);
		target.addEventListener("scroll",update,true);
	}
	const cleanups = modifiers.map((mod) => mod.watch && mod.watch(update,options));
	return () => {
		for(const target of targets) {
			target.removeEventListener("resize",update);
			target.removeEventListener("scroll",update,true);
		}
		if(observer) {
			observer.disconnect();
		}
		for(const dispose of cleanups) {
			if(typeof dispose === "function") {
				dispose();
			}
		}
	};
};
