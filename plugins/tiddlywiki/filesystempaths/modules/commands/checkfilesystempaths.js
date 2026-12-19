/*\
title: $:/plugins/tiddlywiki/filesystempaths/modules/commands/checkfilesystempaths.js
type: application/javascript
module-type: command

Checks that every tiddler file sits where FileSystemPaths puts it

\*/

"use strict";

exports.info = {
	name: "checkfilesystempaths",
	synchronous: true
};

const Command = function(params,commander,callback) {
	this.params = params;
	this.commander = commander;
	this.callback = callback;
};

Command.prototype.execute = function() {
	const path = require("path"),
		filepath = require("$:/plugins/tiddlywiki/filesystempaths/filepath.js"),
		wiki = this.commander.wiki,
		readFilters = (title) => (wiki.tiddlerExists(title) ? wiki.getTiddlerText(title,"").split("\n") : undefined),
		pathFilters = readFilters("$:/config/FileSystemPaths"),
		extFilters = readFilters("$:/config/FileSystemExtensions"),
		rel = (p) => path.relative($tw.boot.wikiTiddlersPath,p).split(path.sep).join("/"),
		// Optional filter for tiddlers whose file name is free, such as change notes named by their contributors
		folderOnly = new Set(this.params[0] ? wiki.filterTiddlers(this.params[0]) : []),
		inPlace = (title,actual,expected) => (folderOnly.has(title) ? path.posix.dirname(actual) === path.posix.dirname(expected) : actual === expected),
		misplaced = [],
		diverged = [],
		folders = new Map();
	let checked = 0;
	for(const title of Object.keys($tw.boot.files).sort()) {
		const bootInfo = $tw.boot.files[title],
			tiddler = wiki.getTiddler(title);
		if(!tiddler || bootInfo.filepath.endsWith(".multids")) {
			continue;
		}
		const actual = rel(bootInfo.filepath);
		// The server writes pinned files back in place, so they can never be misplaced
		if(bootInfo.pinFilepath) {
			filepath.addFolders(folders,actual);
			continue;
		}
		checked++;
		// overwrite disables the "_1" uniquifier, so a file that only got its name from a clash counts as misplaced
		const expected = rel($tw.utils.generateTiddlerFileInfo(tiddler,{
			directory: $tw.boot.wikiTiddlersPath,
			pathFilters: pathFilters,
			extFilters: extFilters,
			wiki: wiki,
			fileInfo: Object.assign({},bootInfo,{overwrite: true})
		}).filepath);
		if(!inPlace(title,actual,expected)) {
			misplaced.push(title + "\n  is:       " + actual + "\n  expected: " + expected);
		}
		const browser = filepath.computePath(tiddler,wiki);
		if(browser !== expected) {
			diverged.push(title + "\n  server:  " + expected + "\n  browser: " + browser);
		}
		filepath.addFolders(folders,expected);
	}
	const conflicts = [...folders.values()].filter((s) => s.size > 1).map((s) => [...s].join("  vs  "));
	misplaced.forEach((m) => console.log("MISPLACED  " + m));
	conflicts.forEach((c) => console.log("CASE       " + c));
	diverged.forEach((d) => console.log("DIVERGED   " + d));
	console.log("checkfilesystempaths: checked " + checked + ", misplaced " + misplaced.length + ", case conflicts " + conflicts.length + ", browser/server differences " + diverged.length);
	if(misplaced.length + conflicts.length + diverged.length > 0) {
		return "FileSystemPaths check failed";
	}
	return null;
};

exports.Command = Command;
