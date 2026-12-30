/*\
title: $:/core/modules/background-actions.js
type: application/javascript
module-type: global

Class to dispatch actions when filters change

\*/

"use strict";

class BackgroundActionDispatcher {
	constructor(filterTracker, wiki) {
		this.filterTracker = filterTracker;
		this.wiki = wiki;
		this.nextSubscriberId = 1;
		this.subscribers = new Map(); // One entry per background action tiddler
		this.trackedFilters = new Map(); // One entry per unique track-filter string
		// Track the filter for the background actions
		this.filterTracker.track({
			filterString: "[all[tiddlers+shadows]tag[$:/tags/BackgroundAction]!is[draft]]",
			fnEnter: (title) => this.trackFilter(title),
			fnLeave: (title, enterValue) => this.untrackFilter(enterValue),
			fnChange: (title, enterValue) => {
				this.untrackFilter(enterValue);
				return this.trackFilter(title);
			},
			fnProcess: (changes) => this.process(changes)
		});
	}

	trackFilter(title) {
		const filterString = this.wiki.getTiddler(title).fields["track-filter"];
		let trackedFilter = this.trackedFilters.get(filterString),
			hadResults;
		if(trackedFilter) {
			// The stored results may be out of date while a change event is being handled
			hadResults = this.wiki.filterTiddlers(filterString).length > 0;
		} else {
			trackedFilter = new TrackedFilter(this.wiki,filterString);
			this.trackedFilters.set(filterString,trackedFilter);
			hadResults = trackedFilter.hasResults();
		}
		const id = this.nextSubscriberId++;
		this.subscribers.set(id,{title, filterString, hadResults, isNew: true});
		return id;
	}

	untrackFilter(enterValue) {
		const subscriber = this.subscribers.get(enterValue);
		if(!subscriber) {
			return;
		}
		this.subscribers.delete(enterValue);
		const isShared = Array.from(this.subscribers.values()).some((other) => other.filterString === subscriber.filterString);
		if(!isShared) {
			this.trackedFilters.delete(subscriber.filterString);
		}
	}

	/*
	Each filter is evaluated at most once per change event, and only when the first of its subscribers is reached
	Subscribers are visited in the order they were added
	*/
	process(changes) {
		const results = new Map();
		for(const subscriber of this.subscribers.values()) {
			const {filterString} = subscriber;
			if(!results.has(filterString)) {
				results.set(filterString,this.trackedFilters.get(filterString).process(changes));
			}
			const {hasChanged,hasResults} = results.get(filterString);
			// A new subscriber runs if its filter has, or had when it was added, any results
			const isTriggered = subscriber.isNew ? (subscriber.hadResults || hasResults) : hasChanged;
			subscriber.isNew = false;
			if(isTriggered) {
				this.invokeActions(subscriber.title);
			}
		}
	}

	invokeActions(title) {
		const tiddler = this.wiki.getTiddler(title);
		if(!tiddler) {
			return;
		}
		if(tiddler.fields.platforms) {
			const platforms = $tw.utils.parseStringArray(tiddler.fields.platforms);
			if(!(($tw.browser && platforms.includes("browser")) || ($tw.node && platforms.includes("node")))) {
				return;
			}
		}
		console.log("Processing background action", title);
		this.wiki.invokeActionString(
			tiddler.fields.text,
			null,
			{
				currentTiddler: title
			},{
				parentWidget: $tw.rootWidget
			}
		);
	}
}

/*
Tracks changes to the membership of the results of a filter, shared by all the background actions with that filter
*/
class TrackedFilter {
	constructor(wiki,filterString) {
		this.hasChanged = false;
		this.resultCount = 0;
		this.filterTracker = new $tw.FilterTracker(wiki);
		this.filterTracker.track({
			filterString,
			fnEnter: () => { this.resultCount++; this.hasChanged = true; },
			fnLeave: () => { this.resultCount--; this.hasChanged = true; }
		});
		// The initial results are not a change
		this.hasChanged = false;
	}

	hasResults() {
		return this.resultCount > 0;
	}

	/*
	Re-evaluate the filter and report whether titles have entered or left the results since the last call
	*/
	process(changes) {
		this.filterTracker.handleChangeEvent(changes);
		const hasChanged = this.hasChanged;
		this.hasChanged = false;
		return {hasChanged, hasResults: this.hasResults()};
	}
}

exports.BackgroundActionDispatcher = BackgroundActionDispatcher;
