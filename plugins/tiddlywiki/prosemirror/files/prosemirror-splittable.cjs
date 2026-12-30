var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);
var stdin_exports = {};
__export(stdin_exports, {
  inheritSplittableAttrs: () => inheritSplittableAttrs,
  splitBlockAs: () => splitBlockAs,
  splitSplittableBlock: () => splitSplittableBlock
});
module.exports = __toCommonJS(stdin_exports);
var import_prosemirror_state = require("prosemirror-state");
var import_prosemirror_transform = require("prosemirror-transform");
const splitSplittableBlock = splitBlockAs((node, atEnd, $from) => {
  if (!atEnd) return null;
  const defaultType = $from.depth == 0 ? null : defaultBlockAt($from.node(-1).contentMatchAt($from.indexAfter(-1)));
  if (!defaultType) return null;
  const attrs = inheritSplittableAttrs(node, defaultType);
  return attrs ? {
    type: defaultType,
    attrs
  } : null;
});
function splitBlockAs(splitNode) {
  return (state, dispatch) => {
    let { $from, $to } = state.selection;
    if (state.selection instanceof import_prosemirror_state.NodeSelection && state.selection.node.isBlock) {
      if (!$from.parentOffset || !(0, import_prosemirror_transform.canSplit)(state.doc, $from.pos)) return false;
      if (dispatch) dispatch(state.tr.split($from.pos).scrollIntoView());
      return true;
    }
    if (!$from.parent.isBlock) return false;
    if (dispatch) {
      let atEnd = $to.parentOffset == $to.parent.content.size;
      let tr = state.tr;
      if (state.selection instanceof import_prosemirror_state.TextSelection || state.selection instanceof import_prosemirror_state.AllSelection) tr.deleteSelection();
      let deflt = $from.depth == 0 ? null : defaultBlockAt($from.node(-1).contentMatchAt($from.indexAfter(-1)));
      let splitType = splitNode && splitNode($to.parent, atEnd, $from);
      let types = splitType ? [splitType] : atEnd && deflt ? [{ type: deflt }] : void 0;
      let can = (0, import_prosemirror_transform.canSplit)(tr.doc, tr.mapping.map($from.pos), 1, types);
      if (!types && !can && (0, import_prosemirror_transform.canSplit)(tr.doc, tr.mapping.map($from.pos), 1, deflt ? [{ type: deflt }] : void 0)) {
        if (deflt) types = [{ type: deflt }];
        can = true;
      }
      if (can) {
        tr.split(tr.mapping.map($from.pos), 1, types);
        if (!atEnd && !$from.parentOffset && $from.parent.type != deflt) {
          let first = tr.mapping.map($from.before()), $first = tr.doc.resolve(first);
          if (deflt && $from.node(-1).canReplaceWith($first.index(), $first.index() + 1, deflt)) tr.setNodeMarkup(tr.mapping.map($from.before()), deflt);
        }
      }
      dispatch(tr.scrollIntoView());
    }
    return true;
  };
}
function inheritSplittableAttrs(prev, type) {
  const prevAttrs = findSplittableAttrs(prev.type, true);
  const nextAttrs = findSplittableAttrs(type, true);
  const attrs = prevAttrs.filter((attr) => nextAttrs.includes(attr));
  if (attrs.length === 0) return null;
  return Object.fromEntries(attrs.map((attr) => [attr, prev.attrs[attr]]));
}
function findSplittableAttrs(type, splittable) {
  var _a;
  const attrs = [];
  for (const [attr, spec] of Object.entries((_a = type.spec.attrs) != null ? _a : {})) if (spec.splittable === splittable) attrs.push(attr);
  return attrs;
}
function defaultBlockAt(match) {
  for (let i = 0; i < match.edgeCount; i++) {
    const { type } = match.edge(i);
    if (type.isTextblock && !type.hasRequiredAttrs()) return type;
  }
  return null;
}
