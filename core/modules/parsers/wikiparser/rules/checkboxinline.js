/*\
title: $:/core/modules/parsers/wikiparser/rules/checkboxinline.js
type: application/javascript
module-type: wikirule

Wiki text inline rule for checkboxes anywhere in a line, disabled by default. For example:

Pick one: [ ] tea [x] coffee

\*/

"use strict";

const checkbox = require("$:/core/modules/parsers/wikiparser/rules/checkbox.js");

exports.name = "checkboxinline";
exports.types = {inline: true};

exports.init = checkbox.init;
exports.parse = checkbox.parse;
