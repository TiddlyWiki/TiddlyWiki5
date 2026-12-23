/*\
title: $:/core/modules/indexers/list-indexer.js
type: application/javascript
module-type: indexer

Indexes the tiddlers by the titles named in their list fields

\*/

"use strict";

function ListIndexer(wiki) {
	this.wiki = wiki;
}

ListIndexer.prototype.init = function() {
	// Hashmap by field name of hashmap by listed title of array of tiddler titles, or null until first lookup
	this.index = null;
};

ListIndexer.prototype.rebuild = function() {
	this.index = null;
};

// The distinct titles listed in a field of one side of an update. Only real tiddlers are indexed as sources
ListIndexer.prototype.getListedTitles = function(state,fieldName) {
	var list = state.exists && $tw.utils.parseStringArray(state.tiddler.fields[fieldName]);
	return new Set(list || []);
};

ListIndexer.prototype.buildIndexForField = function(fieldName) {
	var self = this,
		listings = Object.create(null);
	this.wiki.each(function(tiddler,title) {
		self.getListedTitles({exists: true, tiddler: tiddler},fieldName).forEach(function(target) {
			listings[target] = listings[target] || [];
			listings[target].push(title);
		});
	});
	this.index = this.index || Object.create(null);
	this.index[fieldName] = listings;
};

ListIndexer.prototype.update = function(updateDescriptor) {
	// Nothing to do until an index has been built
	if(this.index === null) {
		return;
	}
	var self = this,
		oldState = updateDescriptor.old,
		newState = updateDescriptor.new,
		title = (newState.tiddler || oldState.tiddler).fields.title;
	$tw.utils.each(this.index,function(listings,fieldName) {
		// Most writes leave the field alone, so avoid parsing it
		if(oldState.exists && newState.exists && oldState.tiddler.fields[fieldName] === newState.tiddler.fields[fieldName]) {
			return;
		}
		var oldTargets = self.getListedTitles(oldState,fieldName),
			newTargets = self.getListedTitles(newState,fieldName);
		oldTargets.forEach(function(target) {
			if(!newTargets.has(target) && listings[target]) {
				var index = listings[target].indexOf(title);
				if(index !== -1) {
					listings[target].splice(index,1);
				}
				if(listings[target].length === 0) {
					delete listings[target];
				}
			}
		});
		newTargets.forEach(function(target) {
			if(!oldTargets.has(target)) {
				listings[target] = listings[target] || [];
				$tw.utils.insertSortedArray(listings[target],title);
			}
		});
	});
};

// Return the titles of the tiddlers that list the target title in the given field
ListIndexer.prototype.lookup = function(fieldName,target) {
	if(this.index === null || !this.index[fieldName]) {
		this.buildIndexForField(fieldName);
	}
	return this.index[fieldName][target] || [];
};

exports.ListIndexer = ListIndexer;
