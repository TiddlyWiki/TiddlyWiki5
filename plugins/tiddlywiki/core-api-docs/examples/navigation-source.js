/*\
title: $:/plugins/tiddlywiki/core-api-docs/examples/navigation-source.js
type: application/javascript
module-type: macro

Compile the navigation example to literal WikiText, never to live widgets.
\*/
"use strict";

exports.name = "core-api-navigation-source";
exports.params = [{name: "state"}];

// WikiText attributes don't use HTML entities or JavaScript backslash escapes.
// Accept a delimiter only when the parser consumes the entire literal unchanged.
function quote(value) {
	for(const delimiter of["\"","'","\"\"\"","[["]) {
		const source = delimiter + value + (delimiter === "[[" ? "]]" : delimiter),
			literal = $tw.utils.parseStringLiteral(source,0);
		if(literal && literal.end === source.length && literal.value === value) {
			return source;
		}
	}
}

exports.run = function(state) {
	const wiki = this.wiki,
		root = "$:/docs/widgets/ActionNavigateWidget",
		widget = wiki.getTiddler(root),
		tag = widget && widget.fields["widget-tag-name"],
		draft = wiki.getTiddler(state),
		included = draft ? draft.getFieldList("list") : [],
		attributes = [];
	if(tag !== "$action-navigate") {
		return "Expected the navigation widget descriptor.";
	}
	const descriptors = wiki.filterTiddlers("[all[shadows+tiddlers]prefix[" + root + "/attributes/]!is[draft]schema[$:/schemas/WidgetAttributeDocs]]")
		.map((title) => wiki.getTiddler(title).fields);
	for(const name of included) {
		const matches = descriptors.filter((fields) => fields["attribute-name"] === name);
		if(matches.length !== 1 || !/^\$[a-z][a-z0-9-]*$/.test(name)) {
			return "Expected a unique attribute descriptor for " + name;
		}
		const fields = matches[0],
			type = fields["field-type"];
		if(type !== "yes-no" && type !== "tiddler-title") {
			return "Unsupported literal type for " + name;
		}
		const inputs = wiki.filterTiddlers("[all[shadows+tiddlers]tag[SchemaDemoInput]!is[draft]field:field-type[" + type + "]]");
		if(inputs.length !== 1 || !wiki.getTiddlerText(inputs[0],"").trim()) {
			return "Expected one input template for " + name;
		}
		const initial = type === "yes-no" ? (fields["default-kind"] === "literal" && fields["default-value"] === "yes" ? "yes" : "no") : "",
			value = draft.hasField(name) ? draft.getFieldString(name) : initial;
		if(type === "yes-no" && value !== "yes" && value !== "no") {
			return "Expected yes or no for " + name;
		}
		const literal = quote(value);
		if(!literal) {
			return "Cannot quote " + name + " without changing its value.";
		}
		attributes.push(" " + name + "=" + literal);
	}
	return "<" + tag + attributes.join("") + "/>";
};
