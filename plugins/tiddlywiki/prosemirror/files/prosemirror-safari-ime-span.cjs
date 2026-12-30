Object.defineProperty(exports, Symbol.toStringTag, { value: "Module" });
let prosemirror_state = require("prosemirror-state");
let prosemirror_view = require("prosemirror-view");
// src/browser.ts
const nav = typeof navigator != "undefined" ? navigator : null;
const agent = nav && nav.userAgent || "";
const ie_edge = /Edge\/(\d+)/.exec(agent);
const ie_upto10 = /MSIE \d/.exec(agent);
const ie_11up = /Trident\/(?:[7-9]|\d{2,})\..*rv:(\d+)/.exec(agent);
const safari = !!!(ie_upto10 || ie_11up || ie_edge) && !!nav && /Apple Computer/.test(nav.vendor);
// src/index.ts
const key = new prosemirror_state.PluginKey("safari-ime-span");
let isComposing = false;
const spec = {
	key,
	props: {
		decorations: createDecorations,
		handleDOMEvents: {
			compositionstart: () => {
				isComposing = true;
			},
			compositionend: () => {
				isComposing = false;
			}
		}
	},
	view: () => ({ update: updateLayout })
};
function updateLayout(view) {
	if (isComposing) view.dom.offsetHeight;
}
function createDecorations(state) {
	const { $from, $to, to } = state.selection;
	if (isComposing && $from.sameParent($to)) {
		const deco = prosemirror_view.Decoration.widget(to, createSpan, {
			ignoreSelection: true,
			key: "safari-ime-span"
		});
		return prosemirror_view.DecorationSet.create(state.doc, [deco]);
	}
}
function createSpan(view) {
	const span = view.dom.ownerDocument.createElement("span");
	span.className = "ProseMirror-safari-ime-span";
	return span;
}
/**
* A plugin as a workaround for a bug in Safari that causes the composition
* based IME to remove the empty HTML element with CSS `position: relative`.
*
* See also https://github.com/ProseMirror/prosemirror/issues/934
*
* @public @group Plugins
*/
const imeSpan = new prosemirror_state.Plugin(safari ? spec : { key });
exports.imeSpan = imeSpan;
