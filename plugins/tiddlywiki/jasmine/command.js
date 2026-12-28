/*\
title: $:/plugins/tiddlywiki/jasmine/command.js
type: application/javascript
module-type: command

The command which executes jasmine on the command line for TiddlyWiki5

\*/
"use strict";

var jasmine = require("./jasmine-plugin.js");

exports.info = {
	name: "test",
	synchronous: false,
	namedParameterMode: true
};

var Command = function(params,commander,callback) {
	this.params = params;
	this.commander = commander;
	this.callback = callback;
};

Command.prototype.execute = function() {
	var specFilter = this.params.spec;
	var seed = this.params.seed;
	jasmine.runTests(this.callback,specFilter,seed,{file: this.params.file});
};

exports.Command = Command;
