/*\
title: $:/plugins/tiddlywiki/filesystempaths/filepath.js
type: application/javascript
module-type: library

Computes the file path a Node.js save would give a tiddler, without Node.js

\*/

"use strict";

const OTP_TITLE = "$:/config/OriginalTiddlerPaths";

// Path relative to the wiki's tiddlers folder, "/" separated
function computePath(tiddler,wiki) {
	const title = tiddler.fields.title,
		otp = wiki.getTiddlerDataCached(OTP_TITLE,{});
	if(otp[title]) {
		return otp[title];
	}
	const extension = $tw.utils.getTiddlerFileType(tiddler,{extFilters: readFilters(wiki,"$:/config/FileSystemExtensions"),wiki: wiki}).extension,
		pinnedDir = pinnedCollectionDir(tiddler,wiki,otp),
		flatTitle = title.replace(/\/|\\/g,"_");
	let raw = flatTitle;
	if(pinnedDir === null) {
		raw = $tw.utils.generateTiddlerPathFromFilters(title,{pathFilters: readFilters(wiki,"$:/config/FileSystemPaths"),wiki: wiki}) || flatTitle;
	}
	const sanitized = $tw.utils.sanitizeTiddlerFilepath(raw,{title: title,extension: extension});
	return joinPath(pinnedDir || "",sanitized.filepath + sanitized.extension);
}

// Which part of the cascade decides the path: {how, line, rule}, line counted in the text of $:/config/FileSystemPaths
function matchingRule(tiddler,wiki) {
	const title = tiddler.fields.title,
		otp = wiki.getTiddlerDataCached(OTP_TITLE,{});
	if(otp[title]) {
		return {how: "pinned"};
	}
	if(pinnedCollectionDir(tiddler,wiki,otp) !== null) {
		return {how: "collection"};
	}
	const rules = readFilters(wiki,"$:/config/FileSystemPaths");
	for(let i = 0; i < rules.length; i++) {
		if(wiki.filterTiddlers(rules[i],null,wiki.makeTiddlerIterator([title])).length > 0) {
			return {how: "rule", line: i + 1, rule: rules[i]};
		}
	}
	return {how: "default"};
}

// A tag whose tiddlers all sit in one pinned folder (e.g. community/people) places new tiddlers there too
function pinnedCollectionDir(tiddler,wiki,otp) {
	const tags = tiddler.fields.tags || [];
	for(const tag of tags) {
		const members = wiki.getTiddlersWithTag(tag).filter((t) => t !== tiddler.fields.title);
		if(members.length === 0 || !members.every((t) => otp[t])) {
			continue;
		}
		const dirs = new Set(members.map((t) => dirname(otp[t])));
		if(dirs.size === 1) {
			return dirs.values().next().value;
		}
	}
	return null;
}

// Folders differing only in case are one folder on Windows and two on Linux, so they must never coexist
function findCaseConflict(filepath,wiki) {
	const known = wiki.getGlobalCache("filesystempaths-folders",() => {
		const folders = new Map();
		wiki.each((tiddler) => {
			if(!tiddler.hasField("draft.of")) {
				addFolders(folders,computePath(tiddler,wiki));
			}
		});
		return folders;
	});
	for(const prefix of prefixes(dirname(filepath))) {
		const spellings = known.get(prefix.toLowerCase());
		if(spellings) {
			for(const spelling of spellings) {
				if(spelling !== prefix) {
					return spelling;
				}
			}
		}
	}
	return null;
}

// Records every folder of a path under its lower-cased form
function addFolders(folders,filepath) {
	for(const prefix of prefixes(dirname(filepath))) {
		const key = prefix.toLowerCase();
		if(!folders.has(key)) {
			folders.set(key,new Set());
		}
		folders.get(key).add(prefix);
	}
}

// Lets the rules see a tiddler that is not in the store, without change events or syncing; its own filter cache makes compiled filters use these lookups
function overlayWiki(wiki,tiddler) {
	const title = tiddler.fields.title,
		overlay = Object.create(wiki);
	overlay.filterCache = Object.create(null);
	overlay.filterCacheCount = 0;
	overlay.getTiddler = (t) => (t === title ? tiddler : wiki.getTiddler(t));
	overlay.tiddlerExists = (t) => t === title || wiki.tiddlerExists(t);
	// tag[] reads the tag index, not the tiddler
	overlay.getTiddlersWithTag = (tag) => {
		const list = wiki.getTiddlersWithTag(tag);
		return tiddler.hasTag(tag) && !list.includes(title) ? list.concat([title]) : list;
	};
	return overlay;
}

function readFilters(wiki,title) {
	return wiki.tiddlerExists(title) ? wiki.getTiddlerText(title,"").split("\n") : [];
}

function dirname(p) {
	return p.split("/").slice(0,-1).join("/");
}

// "a/b/c" gives "a", "a/b", "a/b/c"
function prefixes(dir) {
	const segments = dir ? dir.split("/") : [];
	return segments.map((s,i) => segments.slice(0,i + 1).join("/"));
}

// Joins and normalises "/" paths, resolving "." and ".."
function joinPath(base,rel) {
	const out = [];
	const segments = (base ? base.split("/") : []).concat(rel.split("/"));
	for(const segment of segments) {
		if(segment === "..") {
			if(out.length > 0 && out[out.length - 1] !== "..") {
				out.pop();
			} else {
				out.push("..");
			}
		} else if(segment && segment !== ".") {
			out.push(segment);
		}
	}
	return out.join("/");
}

exports.computePath = computePath;
exports.matchingRule = matchingRule;
exports.findCaseConflict = findCaseConflict;
exports.addFolders = addFolders;
exports.overlayWiki = overlayWiki;
exports.joinPath = joinPath;
