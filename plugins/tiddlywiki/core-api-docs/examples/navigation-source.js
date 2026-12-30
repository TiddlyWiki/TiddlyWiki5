/*\
title: $:/plugins/tiddlywiki/core-api-docs/examples/navigation-source.js
type: application/javascript
module-type: macro

Compile a selected action descriptor to literal WikiText, never to live widgets.
\*/
"use strict";

exports.name = "core-api-navigation-source";
exports.params = [{name: "state"},{name: "action"}];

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

// Check the selected definition against the already loaded global widget.
// Do not require a module named in a tiddler or invoke an export getter.
function matchesWidget(wiki,widget,tag) {
	const title = widget.fields["module-title"],
		owner = widget.fields["owner-plugin"],
		info = $tw.modules.types.widget[title],
		name = tag.slice(1),
		exported = info && info.exports && Object.getOwnPropertyDescriptor(info.exports,name);
	return owner && !wiki.tiddlerExists(title) && wiki.getShadowSource(title) === owner &&
		wiki.getTiddlerText("$:/status/RequireReloadDueToPluginChange") !== "yes" &&
		exported && typeof exported.value === "function" && exported.value === $tw.rootWidget.widgetClasses[name];
}

exports.run = function(state,action) {
	const wiki = this.wiki,
		root = action || "$:/docs/widgets/ActionNavigateWidget",
		widget = wiki.getTiddler(root),
		tag = widget && widget.fields["widget-tag-name"],
		draft = wiki.getTiddler(state),
		included = draft ? draft.getFieldList("list") : [],
		attributes = [];
	if(!widget || widget.isDraft() || widget.fields.schema !== "$:/schemas/WidgetDocs" ||
		!/^\$action-[a-z][a-z0-9-]*$/.test(tag) || !matchesWidget(wiki,widget,tag)) {
		return "Expected a descriptor matching a loaded action widget.";
	}
	const context = $tw.rootWidget.makeFakeWidgetWithVariables({prefix: root + "/attributes/"}),
		descriptors = wiki.filterTiddlers("[all[shadows+tiddlers]prefix<prefix>!is[draft]schema[$:/schemas/WidgetAttributeDocs]]",context)
			.map((title) => wiki.getTiddler(title).fields);
	if(descriptors.some((fields) => fields.required !== "no")) {
		return "This example only supports optional attributes.";
	}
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
