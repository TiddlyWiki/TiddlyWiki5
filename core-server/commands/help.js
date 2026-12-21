/*\
title: $:/core/modules/commands/help.js
type: application/javascript
module-type: command

Help command

\*/

"use strict";

exports.info = {
	name: "help",
	synchronous: true
};

var Command = function(params,commander) {
	this.params = params;
	this.commander = commander;
};

Command.prototype.execute = function() {
	var self = this,
		subhelp = this.params[0] || "default",
		text;
	if(subhelp === "all") {
		// The same lists as the overview in $:/language/Help/default, deprecated commands last
		var listFilter = "[commands[]] [all[shadows+tiddlers]removeprefix[$:/language/Help/]] -default -notfound +[sort[title]]",
			wiki = this.commander.wiki,
			names = wiki.filterTiddlers(listFilter + " :filter[addprefix[$:/language/Help/]!tag[$:/deprecated]]")
				.concat(wiki.filterTiddlers(listFilter + " :filter[addprefix[$:/language/Help/]tag[$:/deprecated]]"));
		text = this.renderHelp("default");
		$tw.utils.each(names,function(name) {
			text += "\n## --" + name + "\n" + self.renderHelp(name);
		});
	} else {
		text = this.renderHelp(subhelp);
	}
	this.commander.streams.output.write(text);
};

Command.prototype.renderHelp = function(subhelp) {
	var helpBase = "$:/language/Help/",
		text;
	if(!this.commander.wiki.getTiddler(helpBase + subhelp)) {
		subhelp = "notfound";
	}
	// Wikify the help as formatted text (ie block elements generate newlines)
	text = this.commander.wiki.renderTiddler("text/plain-formatted",helpBase + subhelp);
	// Remove any leading linebreaks and add a single one for spacing
	text = "\n" + text.replace(/^(\r?\n)*/g,"");
	// Show version in main help
	if(subhelp === "default") {
		text = "\nTiddlyWiki version: " + $tw.version + "\n" + text;
	}
	// Collapse runs of blank lines into a single blank line
	text = text.replace(/(\r?\n){3,}/g,"\n\n");
	// Ensure trailing newline
	if(!/\n$/.test(text)) {
		text = text + "\n";
	}
	return text;
};

exports.Command = Command;
