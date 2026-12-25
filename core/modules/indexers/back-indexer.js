/*\
title: $:/core/modules/indexers/back-indexer.js
type: application/javascript
module-type: indexer

By parsing the tiddler text, indexes the tiddlers' back links, back transclusions, block level back links.

\*/
function BackIndexer(wiki) {
	this.wiki = wiki;
}

BackIndexer.prototype.init = function() {
	this.subIndexers = {
		link: new BackSubIndexer(this,"extractLinks"),
		transclude: new BackSubIndexer(this,"extractTranscludes"),
	};
};

BackIndexer.prototype.rebuild = function() {
	$tw.utils.each(this.subIndexers,function(subIndexer) {
		subIndexer.rebuild();
	});
};

BackIndexer.prototype.update = function(updateDescriptor) {
	var oldState = updateDescriptor.old,
		newState = updateDescriptor.new;
	// Links and transclusions depend only on the title, type and text, so other edits keep the index valid without re-parsing
	if(oldState.exists && newState.exists && oldState.tiddler.fields.text === newState.tiddler.fields.text && oldState.tiddler.fields.type === newState.tiddler.fields.type) {
		return;
	}
	// Lazy indexes that have not been built yet need no update
	var builtIndexers = Object.values(this.subIndexers).filter(function(subIndexer) {
		return subIndexer.index !== null;
	});
	if(builtIndexers.length === 0) {
		return;
	}
	// Parse each side once and share the trees between the sub-indexers
	var oldTree = this.getSourceTree(oldState),
		newTree = this.getSourceTree(newState);
	$tw.utils.each(builtIndexers,function(subIndexer) {
		subIndexer.update(updateDescriptor,oldTree,newTree);
	});
};

// The parse tree of one side of an update, or null if that side is not indexed as a source
BackIndexer.prototype.getSourceTree = function(state) {
	// System tiddlers are never indexed as sources, matching the _init() scan
	if(!state.exists || this.wiki.isSystemTiddler(state.tiddler.fields.title)) {
		return null;
	}
	return this.parse(state.tiddler);
};

BackIndexer.prototype.parse = function(tiddler) {
	// Check the type of this version of the tiddler: isBinaryTiddler() takes a title, and would look up the version in the store
	var contentTypeInfo = $tw.config.contentTypeInfo[tiddler.fields.type || "text/vnd.tiddlywiki"];
	if(contentTypeInfo && contentTypeInfo.encoding === "base64") {
		return null;
	}
	var parser = this.wiki.parseText(tiddler.fields.type, tiddler.fields.text, {});
	return parser ? parser.tree : null;
};
function BackSubIndexer(indexer,extractor) {
	this.wiki = indexer.wiki;
	this.indexer = indexer;
	this.extractor = extractor;
	/**
	 * {
	 *   [target title, e.g. tiddler title being linked to]:
	 *     {
	 * 		   [source title, e.g. tiddler title that has link syntax in its text]: true
	 * 	   }
	 * }
	 */
	this.index = null;
}

BackSubIndexer.prototype.init = function() {
	// lazy init until first lookup
	this.index = null;
};

BackSubIndexer.prototype._init = function() {
	this.index = Object.create(null);
	var self = this;
	this.wiki.forEachTiddler(function(sourceTitle,tiddler) {
		var newTargets = self._getTarget(tiddler);
		$tw.utils.each(newTargets, function(target) {
			if(!self.index[target]) {
				self.index[target] = Object.create(null);
			}
			self.index[target][sourceTitle] = true;
		});
	});
};

BackSubIndexer.prototype.rebuild = function() {
	this.index = null;
};

/*
* Get things that is being referenced in the text, e.g. tiddler names in the link syntax.
*/
BackSubIndexer.prototype._getTarget = function(tiddler) {
	return this._extract(this.indexer.parse(tiddler),tiddler);
};

BackSubIndexer.prototype._extract = function(tree,tiddler) {
	return tree ? this.wiki[this.extractor](tree, tiddler.fields.title) : [];
};

BackSubIndexer.prototype.update = function(updateDescriptor,oldTree,newTree) {
	var self = this,
		oldTargets = oldTree ? this._extract(oldTree,updateDescriptor.old.tiddler) : [],
		newTargets = newTree ? this._extract(newTree,updateDescriptor.new.tiddler) : [];

	$tw.utils.each(oldTargets,function(target) {
		if(self.index[target]) {
			delete self.index[target][updateDescriptor.old.tiddler.fields.title];
		}
	});
	$tw.utils.each(newTargets,function(target) {
		if(!self.index[target]) {
			self.index[target] = Object.create(null);
		}
		self.index[target][updateDescriptor.new.tiddler.fields.title] = true;
	});
};

BackSubIndexer.prototype.lookup = function(title) {
	if(!this.index) {
		this._init();
	}
	if(this.index[title]) {
		return Object.keys(this.index[title]);
	} else {
		return [];
	}
};

exports.BackIndexer = BackIndexer;
