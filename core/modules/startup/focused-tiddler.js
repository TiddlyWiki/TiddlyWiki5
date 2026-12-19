/*\
title: $:/core/modules/startup/focused-tiddler.js
type: application/javascript
module-type: startup

Track the currently focused (most prominently visible) tiddler in the story river
and write its title to $:/temp/focussedTiddler.

A tiddler is considered "focused" when:
- It is clicked inside the story river, OR
- It is the topmost tiddler whose top edge is within `topOffset` pixels of the
  viewport top after a scroll, OR
- The story list changes (e.g. navigation), after the animation completes.

\*/
"use strict";

// Export name and synchronous status
exports.name = "focused-tiddler";
exports.platforms = ["browser"];
exports.after = ["render","story"];
exports.synchronous = true;

const FOCUSED_TIDDLER_TITLE = "$:/temp/focussedTiddler";
const TOP_OFFSET_CONFIG = "$:/config/FocussedTiddler/TopOffset";
const DEFAULT_TOP_OFFSET = 100;

exports.startup = function() {
	let topOffset = DEFAULT_TOP_OFFSET;

	function updateTopOffset() {
		const val = parseInt($tw.wiki.getTiddlerText(TOP_OFFSET_CONFIG,String(DEFAULT_TOP_OFFSET)),10);
		topOffset = isNaN(val) ? DEFAULT_TOP_OFFSET : val;
	}

	let previousDom = null;

	function update(dom) {
		if(dom === previousDom) {
			return;
		}
		let title;
		if(dom) {
			title = dom.getAttribute("data-tiddler-title");
			if(!title) {
				const titleEl = dom.querySelector(".tc-tiddler-title .tc-titlebar .tc-title");
				title = titleEl ? titleEl.textContent : "";
			}
		}
		$tw.wiki.addTiddler({
			title: FOCUSED_TIDDLER_TITLE,
			text: title || ""
		});
		if(previousDom) {
			$tw.utils.removeClass(previousDom,"tc-focused-tiddler");
		}
		if(dom) {
			$tw.utils.addClass(dom,"tc-focused-tiddler");
		}
		previousDom = dom;
	}

	function check() {
		const tiddlers = document.querySelectorAll(".tc-story-river .tc-tiddler-frame");
		if(tiddlers.length === 0) {
			update(null);
			return;
		}
		// Walk from last to first: find the last tiddler whose top is at or above topOffset
		for(let i = tiddlers.length - 1; i >= 0; i--) {
			const rect = tiddlers[i].getBoundingClientRect();
			if(rect.top > topOffset) {
				continue;
			}
			update(tiddlers[i]);
			return;
		}
		// All tiddlers are below topOffset — focus the first one
		update(tiddlers[0]);
	}

	updateTopOffset();
	// initialize focused tiddler after the initial render completes
	setTimeout(function() {
		check();
	},0);

	// Debounced scroll handler (captures scroll on any scrolling element)
	let scrollTimer;
	window.addEventListener("scroll",function() {
		if(scrollTimer !== undefined) {
			return;
		}
		scrollTimer = setTimeout(function() {
			scrollTimer = undefined;
			check();
		},250);
	},true);

	// Click handler — immediately focus the clicked tiddler
	window.addEventListener("click",function(event) {
		const storyRiver = document.querySelector(".tc-story-river");
		if(!storyRiver || !storyRiver.contains(event.target)) {
			return;
		}
		const tiddlers = document.querySelectorAll(".tc-story-river .tc-tiddler-frame");
		for(let i = tiddlers.length - 1; i >= 0; i--) {
			if(tiddlers[i].contains(event.target)) {
				update(tiddlers[i]);
				return;
			}
		}
	});

	// Wiki change handler — re-check after navigation/story changes
	$tw.wiki.addEventListener("change",function(changes) {
		if(changes[TOP_OFFSET_CONFIG]) {
			updateTopOffset();
			check();
		}
		if(changes["$:/HistoryList"] || changes["$:/StoryList"]) {
			setTimeout(function() {
				check();
			},$tw.utils.getAnimationDuration() + 100);
		}
	});
};
