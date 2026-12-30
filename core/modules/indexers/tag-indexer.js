/*\
title: $:/core/modules/indexers/tag-indexer.js
type: application/javascript
module-type: indexer

Indexes the tiddlers with each tag

\*/

"use strict";

function TagIndexer(wiki) {
	this.wiki = wiki;
}

TagIndexer.prototype.init = function() {
	this.subIndexers = [
		new TagSubIndexer(this,"each"),
		new TagSubIndexer(this,"eachShadow"),
		new TagSubIndexer(this,"eachTiddlerPlusShadows"),
		new TagSubIndexer(this,"eachShadowPlusTiddlers")
	];
	$tw.utils.each(this.subIndexers,function(subIndexer) {
		subIndexer.addIndexMethod();
	});
};

TagIndexer.prototype.rebuild = function() {
	$tw.utils.each(this.subIndexers,function(subIndexer) {
		subIndexer.rebuild();
	});
};

TagIndexer.prototype.update = function(updateDescriptor) {
	$tw.utils.each(this.subIndexers,function(subIndexer) {
		subIndexer.update(updateDescriptor);
	});
};

function TagSubIndexer(indexer,iteratorMethod) {
	this.indexer = indexer;
	this.iteratorMethod = iteratorMethod;
	// Hashmap of tag title to {titles: [array in iteration order], sorted: [array] or null} or null if not yet initialised
	this.index = null;
}

TagSubIndexer.prototype.addIndexMethod = function() {
	var self = this;
	this.indexer.wiki[this.iteratorMethod].byTag = function(tag) {
		return self.lookup(tag).slice(0);
	};
};

TagSubIndexer.prototype.rebuild = function() {
	var self = this;
	this.index = Object.create(null);
	// Add all the tags
	this.indexer.wiki[this.iteratorMethod](function(tiddler,title) {
		$tw.utils.each(tiddler.fields.tags,function(tag) {
			if(!self.index[tag]) {
				self.index[tag] = {titles: [title], sorted: null};
			} else {
				self.index[tag].titles.push(title);
			}
		});
	});
};

// Whether the iterator method visits a tiddler in the given state
TagSubIndexer.prototype.isIncluded = function(state) {
	switch(this.iteratorMethod) {
		case "each":
			return state.exists;
		case "eachShadow":
			return state.shadow;
		default:
			return state.exists || state.shadow;
	}
};

// The iterator methods visit titles in two sorted groups; returns which one a tiddler in the given state belongs to
TagSubIndexer.prototype.getGroup = function(state) {
	switch(this.iteratorMethod) {
		case "eachTiddlerPlusShadows":
			return state.exists ? 0 : 1;
		case "eachShadowPlusTiddlers":
			return state.shadow ? 0 : 1;
		default:
			return 0;
	}
};

// Tags supplied as an array, not a string, are not de-duplicated, so compare how often each occurs
function countEntries(array,value) {
	return array.filter(function(entry) {
		return entry === value;
	}).length;
}

/*
Apply a single tiddler change to the index, leaving the tags that it cannot affect untouched
*/
TagSubIndexer.prototype.update = function(updateDescriptor) {
	// Nothing to do until the index has been built
	if(this.index === null) {
		return;
	}
	var oldState = updateDescriptor.old,
		newState = updateDescriptor.new,
		title = (newState.tiddler || oldState.tiddler).fields.title,
		oldFields = oldState.tiddler ? oldState.tiddler.fields : {},
		newFields = newState.tiddler ? newState.tiddler.fields : {},
		oldTags = (this.isIncluded(oldState) && oldFields.tags) || [],
		newTags = (this.isIncluded(newState) && newFields.tags) || [];
	// Membership and position in iteration order
	var isMoved = this.getGroup(oldState) !== this.getGroup(newState);
	if(isMoved || !$tw.utils.isArrayEqual(oldTags,newTags)) {
		// A tag that the tiddler keeps in the same position is left alone, so that it is not re-sorted
		var isAffected = function(tag) {
			return isMoved || countEntries(oldTags,tag) !== countEntries(newTags,tag);
		};
		this.removeTitle(title,oldTags.filter(isAffected));
		this.insertTitle(title,newTags.filter(isAffected),this.getGroup(newState));
	}
	// list-before and list-after can move members of any tag that refers to this tiddler, directly or through a chain
	if(oldFields["list-before"] !== newFields["list-before"] || oldFields["list-after"] !== newFields["list-after"]) {
		$tw.utils.each(this.index,function(record) {
			record.sorted = null;
		});
	}
	// The list field only orders the members of the tag with the same title
	if(this.index[title] && !$tw.utils.isArrayEqual(oldFields.list || [],newFields.list || [])) {
		this.index[title].sorted = null;
	}
};

TagSubIndexer.prototype.removeTitle = function(title,tags) {
	var self = this;
	$tw.utils.each(tags,function(tag) {
		var record = self.index[tag];
		if(record) {
			record.titles = record.titles.filter(function(member) {
				return member !== title;
			});
			record.sorted = null;
			if(record.titles.length === 0) {
				delete self.index[tag];
			}
		}
	});
};

TagSubIndexer.prototype.insertTitle = function(title,tags,group) {
	var self = this,
		wiki = this.indexer.wiki;
	$tw.utils.each(tags,function(tag) {
		var record = self.index[tag] = self.index[tag] || {titles: [], sorted: null},
			low = 0,
			high = record.titles.length;
		// Binary search for the position that a full rebuild would give this title
		while(low < high) {
			var mid = (low + high) >> 1,
				member = record.titles[mid],
				memberGroup = self.getGroup({exists: wiki.tiddlerExists(member), shadow: wiki.isShadowTiddler(member)});
			if(memberGroup < group || (memberGroup === group && member.localeCompare(title) <= 0)) {
				low = mid + 1;
			} else {
				high = mid;
			}
		}
		record.titles.splice(low,0,title);
		record.sorted = null;
	});
};

TagSubIndexer.prototype.lookup = function(tag) {
	// Update the index if it has yet to be built
	if(this.index === null) {
		this.rebuild();
	}
	var record = this.index[tag];
	if(!record) {
		return [];
	}
	if(!record.sorted) {
		record.sorted = this.indexer.wiki.sortByList ? this.indexer.wiki.sortByList(record.titles,tag) : record.titles;
	}
	return record.sorted;
};


exports.TagIndexer = TagIndexer;
