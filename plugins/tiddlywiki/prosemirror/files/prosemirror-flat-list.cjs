var __defProp = Object.defineProperty;
var __defProps = Object.defineProperties;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropDescs = Object.getOwnPropertyDescriptors;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __getOwnPropSymbols = Object.getOwnPropertySymbols;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __propIsEnum = Object.prototype.propertyIsEnumerable;
var __defNormalProp = (obj, key2, value) => key2 in obj ? __defProp(obj, key2, { enumerable: true, configurable: true, writable: true, value }) : obj[key2] = value;
var __spreadValues = (a, b) => {
  for (var prop in b || (b = {}))
    if (__hasOwnProp.call(b, prop))
      __defNormalProp(a, prop, b[prop]);
  if (__getOwnPropSymbols)
    for (var prop of __getOwnPropSymbols(b)) {
      if (__propIsEnum.call(b, prop))
        __defNormalProp(a, prop, b[prop]);
    }
  return a;
};
var __spreadProps = (a, b) => __defProps(a, __getOwnPropDescs(b));
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key2 of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key2) && key2 !== except)
        __defProp(to, key2, { get: () => from[key2], enumerable: !(desc = __getOwnPropDesc(from, key2)) || desc.enumerable });
  }
  return to;
};
var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);
var stdin_exports = {};
__export(stdin_exports, {
  ListDOMSerializer: () => ListDOMSerializer,
  backspaceCommand: () => backspaceCommand,
  bulletListInputRule: () => bulletListInputRule,
  createDedentListCommand: () => createDedentListCommand,
  createIndentListCommand: () => createIndentListCommand,
  createListClipboardPlugin: () => createListClipboardPlugin,
  createListEventPlugin: () => createListEventPlugin,
  createListInputRuleHandler: () => createListInputRuleHandler,
  createListKeymap: () => createListKeymap,
  createListNodeView: () => createListNodeView,
  createListPlugins: () => createListPlugins,
  createListRenderingPlugin: () => createListRenderingPlugin,
  createListSpec: () => createListSpec,
  createMoveListCommand: () => createMoveListCommand,
  createParseDomRules: () => createParseDomRules,
  createSafariInputMethodWorkaroundPlugin: () => createSafariInputMethodWorkaroundPlugin,
  createSplitListCommand: () => createSplitListCommand,
  createToggleCollapsedCommand: () => createToggleCollapsedCommand,
  createToggleListCommand: () => createToggleListCommand,
  createUnwrapListCommand: () => createUnwrapListCommand,
  createWrapInListCommand: () => createWrapInListCommand,
  defaultAttributesGetter: () => defaultAttributesGetter,
  defaultListClickHandler: () => defaultListClickHandler,
  defaultMarkerGetter: () => defaultMarkerGetter,
  deleteCommand: () => deleteCommand,
  doSplitList: () => doSplitList,
  enterCommand: () => enterCommand,
  enterWithoutLift: () => enterWithoutLift,
  findCheckboxInListItem: () => findCheckboxInListItem,
  findListsRange: () => findListsRange,
  flatListGroup: () => flatListGroup,
  getListType: () => getListType,
  handleListMarkerMouseDown: () => handleListMarkerMouseDown,
  isCollapsedListNode: () => isCollapsedListNode,
  isListNode: () => isListNode,
  isListType: () => isListType,
  isListsRange: () => isListsRange,
  joinCollapsedListBackward: () => joinCollapsedListBackward,
  joinListElements: () => joinListElements,
  joinListUp: () => joinListUp,
  listInputRules: () => listInputRules,
  listKeymap: () => listKeymap,
  listToDOM: () => listToDOM,
  migrateDocJSON: () => migrateDocJSON,
  normalizeTaskListElements: () => normalizeTaskListElements,
  orderedListInputRule: () => orderedListInputRule,
  parseInteger: () => parseInteger,
  protectCollapsed: () => protectCollapsed,
  rangeToString: () => rangeToString,
  setSafeSelection: () => setSafeSelection,
  taskListInputRule: () => taskListInputRule,
  toggleListInputRule: () => toggleListInputRule,
  unwrapListSlice: () => unwrapListSlice,
  wrappingListInputRule: () => wrappingListInputRule
});
module.exports = __toCommonJS(stdin_exports);
var import_prosemirror_model = require("prosemirror-model");
var import_prosemirror_transform = require("prosemirror-transform");
var import_prosemirror_state = require("prosemirror-state");
var import_prosemirror_commands = require("prosemirror-commands");
var import_prosemirror_splittable = require("prosemirror-splittable");
var import_prosemirror_inputrules = require("prosemirror-inputrules");
var import_prosemirror_safari_ime_span = require("prosemirror-safari-ime-span");
function findCheckboxInListItem(node, depth = 0, maxDepth = 3) {
  if (node.nodeName === "INPUT" && node.getAttribute("type") === "checkbox") return node;
  if (depth > 0 && [
    "UL",
    "OL",
    "LI"
  ].includes(node.nodeName)) return;
  if (depth >= maxDepth) return;
  for (const child of node.children) {
    const checkbox = findCheckboxInListItem(child, depth + 1, maxDepth);
    if (checkbox) return checkbox;
  }
}
function parseInteger(attr) {
  if (attr == null) return null;
  const int = Number.parseInt(attr, 10);
  if (Number.isSafeInteger(int)) return int;
  return null;
}
function createParseDomRules() {
  return [
    {
      tag: "div[data-list-kind]",
      getAttrs: (element) => {
        if (typeof element === "string") return {};
        return {
          kind: element.getAttribute("data-list-kind") || "bullet",
          order: parseInteger(element.getAttribute("data-list-order")),
          checked: element.hasAttribute("data-list-checked"),
          collapsed: element.hasAttribute("data-list-collapsed")
        };
      }
    },
    {
      tag: "div[data-list]",
      getAttrs: (element) => {
        if (typeof element === "string") return {};
        return {
          kind: element.getAttribute("data-list-kind") || "bullet",
          order: parseInteger(element.getAttribute("data-list-order")),
          checked: element.hasAttribute("data-list-checked"),
          collapsed: element.hasAttribute("data-list-collapsed")
        };
      }
    },
    {
      tag: "ul > li",
      getAttrs: (element) => {
        var _a;
        if (typeof element !== "string") {
          const checkbox = findCheckboxInListItem(element);
          if (checkbox) return {
            kind: "task",
            checked: checkbox.hasAttribute("checked")
          };
          if (element.hasAttribute("data-task-list-item") || element.getAttribute("data-list-kind") === "task") return {
            kind: "task",
            checked: element.hasAttribute("data-list-checked") || element.hasAttribute("data-checked")
          };
          if (element.hasAttribute("data-toggle-list-item") || element.getAttribute("data-list-kind") === "toggle") return {
            kind: "toggle",
            collapsed: element.hasAttribute("data-list-collapsed")
          };
          if (((_a = element.firstChild) == null ? void 0 : _a.nodeType) === 3) {
            const textContent = element.firstChild.textContent;
            if (textContent && /^\[[\sx|]\]\s{1,2}/.test(textContent)) {
              element.firstChild.textContent = textContent.replace(/^\[[\sx|]\]\s{1,2}/, "");
              return {
                kind: "task",
                checked: textContent.startsWith("[x]")
              };
            }
          }
        }
        return { kind: "bullet" };
      }
    },
    {
      tag: "ol > li",
      getAttrs: (element) => {
        if (typeof element === "string") return { kind: "ordered" };
        return {
          kind: "ordered",
          order: parseInteger(element.getAttribute("data-list-order"))
        };
      }
    },
    {
      tag: ":is(ul, ol) > :is(ul, ol)",
      getAttrs: () => {
        return { kind: "bullet" };
      }
    }
  ];
}
function listToDOM(options) {
  const { node, nativeList = false, getMarkers = defaultMarkerGetter, getAttributes = defaultAttributesGetter } = options;
  const attrs = node.attrs;
  const markers = isHiddenWrapper(node) ? null : getMarkers(node);
  const domAttrs = getAttributes(node);
  const contentContainer = [
    "div",
    { class: "list-content" },
    0
  ];
  const markerContainer = markers && [
    "div",
    {
      class: "list-marker list-marker-click-target",
      contenteditable: "false"
    },
    ...markers
  ];
  if (nativeList) {
    const listTag = attrs.kind === "ordered" ? "ol" : "ul";
    if (markerContainer) return [listTag, [
      "li",
      domAttrs,
      markerContainer,
      contentContainer
    ]];
    else return [listTag, [
      "li",
      domAttrs,
      0
    ]];
  } else if (markerContainer) return [
    "div",
    domAttrs,
    markerContainer,
    contentContainer
  ];
  else return [
    "div",
    domAttrs,
    contentContainer
  ];
}
function defaultMarkerGetter(node) {
  const attrs = node.attrs;
  switch (attrs.kind) {
    case "task":
      return [["label", ["input", {
        type: "checkbox",
        checked: attrs.checked ? "" : void 0
      }]]];
    case "toggle":
      return [];
    default:
      return null;
  }
}
function defaultAttributesGetter(node) {
  var _a;
  const attrs = node.attrs;
  return {
    class: "prosemirror-flat-list",
    "data-list-kind": ((_a = node.firstChild) == null ? void 0 : _a.type) === node.type ? void 0 : attrs.kind || "bullet",
    "data-list-order": attrs.order != null ? String(attrs.order) : void 0,
    "data-list-checked": attrs.checked ? "" : void 0,
    "data-list-collapsed": attrs.collapsed ? "" : void 0,
    "data-list-collapsable": node.childCount >= 2 ? "" : void 0,
    style: attrs.order != null ? `--prosemirror-flat-list-order: ${attrs.order};` : void 0
  };
}
const flatListGroup = "flatList";
function createListSpec() {
  return {
    content: "block+",
    group: `${flatListGroup} block`,
    definingForContent: true,
    definingAsContext: false,
    attrs: {
      kind: {
        default: "bullet",
        splittable: true
      },
      order: { default: null },
      checked: { default: false },
      collapsed: { default: false }
    },
    toDOM: (node) => {
      return listToDOM({ node });
    },
    parseDOM: createParseDomRules()
  };
}
const key = "PROSEMIRROR_FLAT_LIST_TYPE_NAME";
function getListTypeName(schema) {
  let name = schema.cached[key];
  if (!name) {
    for (const type of Object.values(schema.nodes)) if ((type.spec.group || "").split(" ").includes("flatList")) {
      name = type.name;
      break;
    }
    if (!name) throw new TypeError("[prosemirror-flat-list] Unable to find a flat list type in the schema");
    schema.cached[key] = name;
    return name;
  }
  return name;
}
function isListType(type) {
  return getListTypeName(type.schema) === type.name;
}
function isListNode(node) {
  if (!node) return false;
  return isListType(node.type);
}
function isHiddenWrapper(node) {
  return isListNode(node) && isListNode(node == null ? void 0 : node.firstChild);
}
function patchCommand(patch) {
  const withPatch = (command) => {
    const patchedCommand = (state, dispatch, view) => {
      return command(state, dispatch ? (tr) => dispatch(patch(tr)) : void 0, view);
    };
    return patchedCommand;
  };
  return withPatch;
}
function* getTransactionRanges(tr) {
  const ranges = [];
  let i = 0;
  while (true) {
    for (; i < tr.mapping.maps.length; i++) {
      const map = tr.mapping.maps[i];
      for (let j = 0; j < ranges.length; j++) ranges[j] = map.map(ranges[j]);
      map.forEach((_oldStart, _oldEnd, newStart, newEnd) => {
        ranges.push(newStart, newEnd);
      });
    }
    yield ranges;
  }
}
function findBoundaries(positions, doc, prediction) {
  const boundaries = /* @__PURE__ */ new Set();
  const joinable = [];
  for (const pos of positions) {
    const $pos = doc.resolve(pos);
    for (let depth = $pos.depth; depth >= 0; depth--) {
      const boundary = $pos.before(depth + 1);
      if (boundaries.has(boundary)) break;
      boundaries.add(boundary);
      const index = $pos.index(depth);
      const parent = $pos.node(depth);
      const before = parent.maybeChild(index - 1);
      if (!before) continue;
      const after = parent.maybeChild(index);
      if (!after) continue;
      if (prediction(before, after, parent, index)) joinable.push(boundary);
    }
  }
  return joinable.sort((a, b) => b - a);
}
function isListJoinable(before, after) {
  return isListNode(before) && isHiddenWrapper(after);
}
function isListSplitable(before, after, parent, index) {
  if (index === 1 && isListNode(parent) && isListNode(before) && !isListNode(after)) return true;
  return false;
}
function fixList(tr) {
  const ranges = getTransactionRanges(tr);
  const joinable = findBoundaries(ranges.next().value, tr.doc, isListJoinable);
  for (const pos of joinable) if ((0, import_prosemirror_transform.canJoin)(tr.doc, pos)) tr.join(pos);
  const splitable = findBoundaries(ranges.next().value, tr.doc, isListSplitable);
  for (const pos of splitable) if ((0, import_prosemirror_transform.canSplit)(tr.doc, pos)) tr.split(pos);
  return tr;
}
const withAutoFixList = /* @__PURE__ */ patchCommand(fixList);
function atStartBlockBoundary($pos, depth) {
  for (let d = depth; d <= $pos.depth; d++) {
    if ($pos.node(d).isTextblock) continue;
    if ($pos.index(d) !== 0) return false;
  }
  return true;
}
function atEndBlockBoundary($pos, depth) {
  for (let d = depth; d <= $pos.depth; d++) {
    if ($pos.node(d).isTextblock) continue;
    if ($pos.index(d) !== $pos.node(d).childCount - 1) return false;
  }
  return true;
}
function getListType(schema) {
  return schema.nodes[getListTypeName(schema)];
}
function findListsRange($from, $to = $from) {
  if ($to.pos < $from.pos) return findListsRange($to, $from);
  let range = $from.blockRange($to);
  while (range) {
    if (isListsRange(range)) return range;
    if (range.depth <= 0) break;
    range = new import_prosemirror_model.NodeRange($from, $to, range.depth - 1);
  }
  return null;
}
function isListsRange(range) {
  const { startIndex, endIndex, parent } = range;
  for (let i = startIndex; i < endIndex; i++) if (!isListNode(parent.child(i))) return false;
  return true;
}
function mapPos(tr, pos) {
  let nextStepIndex = tr.steps.length;
  const getPos = () => {
    if (nextStepIndex < tr.steps.length) {
      const mapping = tr.mapping.slice(nextStepIndex);
      nextStepIndex = tr.steps.length;
      pos = mapping.map(pos);
    }
    return pos;
  };
  return getPos;
}
function safeLift(tr, range) {
  const target = (0, import_prosemirror_transform.liftTarget)(range);
  if (target == null) return false;
  tr.lift(range, target);
  return true;
}
function safeLiftFromTo(tr, from, to) {
  const $from = tr.doc.resolve(from);
  const $to = tr.doc.resolve(to);
  const range = $from.blockRange($to);
  if (!range) return false;
  return safeLift(tr, range);
}
function zoomInRange(range) {
  const { $from, $to, depth, start, end } = range;
  const doc = $from.doc;
  const deeper = ($from.pos > start ? $from : doc.resolve(start + 1)).blockRange($to.pos < end ? $to : doc.resolve(end - 1));
  if (deeper && deeper.depth > depth) return deeper;
  return null;
}
function isCollapsedListNode(node) {
  return !!(isListNode(node) && node.attrs.collapsed);
}
function setNodeAttributes(tr, pos, oldAttrs, newAttrs) {
  let needUpdate = false;
  for (const [key2, newValue] of Object.entries(newAttrs)) if (newValue !== oldAttrs[key2]) {
    tr.setNodeAttribute(pos, key2, newValue);
    needUpdate = true;
  }
  return needUpdate;
}
function setListAttributes(tr, pos, attrs) {
  const node = tr.doc.resolve(pos).nodeAfter;
  if (node && isListNode(node)) {
    const oldAttrs = node.attrs;
    return setNodeAttributes(tr, pos, oldAttrs, __spreadValues(__spreadValues({}, oldAttrs), attrs));
  }
  return false;
}
function moveOutOfCollapsed($pos, minDepth) {
  for (let depth = minDepth; depth <= $pos.depth; depth++) if (isCollapsedListNode($pos.node(depth)) && $pos.index(depth) >= 1) {
    const before = $pos.posAtIndex(1, depth);
    const $before = $pos.doc.resolve(before);
    return import_prosemirror_state.TextSelection.near($before, -1);
  }
  return null;
}
function setSafeSelection(tr) {
  const { $from, $to, to } = tr.selection;
  const selection = moveOutOfCollapsed($from, 0) || moveOutOfCollapsed($to, $from.sharedDepth(to));
  if (selection) tr.setSelection(selection);
  return tr;
}
const withSafeSelection = /* @__PURE__ */ patchCommand(setSafeSelection);
function getSafeSelection(selection) {
  var _a, _b;
  const { $anchor, $head } = selection;
  const anchor = moveOutOfCollapsed($anchor, 0);
  if (selection.empty) return anchor != null ? anchor : selection;
  const head = moveOutOfCollapsed($head, anchor ? 0 : $anchor.sharedDepth($head.pos));
  if (!anchor && !head) return selection;
  return import_prosemirror_state.TextSelection.between((_a = anchor == null ? void 0 : anchor.$head) != null ? _a : $anchor, (_b = head == null ? void 0 : head.$head) != null ? _b : $head);
}
function getCollapsedPosition($pos, minDepth) {
  for (let depth = minDepth; depth <= $pos.depth; depth++) if (isCollapsedListNode($pos.node(depth)) && $pos.index(depth) >= 1) return $pos.before(depth);
  return null;
}
function setVisibleSelection(tr) {
  var _a;
  const { $from, $to, to } = tr.selection;
  const pos = (_a = getCollapsedPosition($from, 0)) != null ? _a : getCollapsedPosition($to, $from.sharedDepth(to));
  if (pos != null) {
    tr.doc.resolve(pos);
    setListAttributes(tr, pos, { collapsed: false });
  }
  return tr;
}
const withVisibleSelection = /* @__PURE__ */ patchCommand(setVisibleSelection);
function createDedentListCommand(options) {
  const dedentListCommand = (state, dispatch) => {
    var _a;
    const tr = state.tr;
    const range = findListsRange((options == null ? void 0 : options.from) == null ? tr.selection.$from : tr.doc.resolve(options.from), (options == null ? void 0 : options.to) == null ? tr.selection.$to : tr.doc.resolve(options.to));
    if (!range) return false;
    if (dedentRange(range, tr, (_a = options == null ? void 0 : options.strict) != null ? _a : false)) {
      dispatch == null ? void 0 : dispatch(tr);
      return true;
    }
    return false;
  };
  return withVisibleSelection(withAutoFixList(dedentListCommand));
}
function dedentRange(range, tr, strict, startBoundary, endBoundary) {
  const { depth, $from, $to } = range;
  startBoundary = startBoundary || atStartBlockBoundary($from, depth + 1);
  if (!startBoundary) {
    const { startIndex, endIndex } = range;
    if (endIndex - startIndex === 1) {
      const contentRange = zoomInRange(range);
      return contentRange ? dedentRange(contentRange, tr, strict) : false;
    } else return splitAndDedentRange(range, tr, strict, startIndex + 1);
  }
  endBoundary = endBoundary || atEndBlockBoundary($to, depth + 1);
  if (!endBoundary) {
    fixEndBoundary(range, tr, strict);
    const endOfParent = $to.end(depth);
    range = new import_prosemirror_model.NodeRange(tr.doc.resolve($from.pos), tr.doc.resolve(endOfParent), depth);
    return dedentRange(range, tr, strict, void 0, true);
  }
  if (range.startIndex === 0 && range.endIndex === range.parent.childCount && isListNode(range.parent)) return dedentNodeRange(new import_prosemirror_model.NodeRange($from, $to, depth - 1), tr, strict);
  return dedentNodeRange(range, tr, strict);
}
function splitAndDedentRange(range, tr, strict, splitIndex) {
  const { $from, $to, depth } = range;
  const splitPos = $from.posAtIndex(splitIndex, depth);
  const range1 = $from.blockRange(tr.doc.resolve(splitPos - 1));
  if (!range1) return false;
  const getRange2From = mapPos(tr, splitPos + 1);
  const getRange2To = mapPos(tr, $to.pos);
  dedentRange(range1, tr, strict, void 0, true);
  let range2 = tr.doc.resolve(getRange2From()).blockRange(tr.doc.resolve(getRange2To()));
  if (range2 && range2.depth >= depth) {
    range2 = new import_prosemirror_model.NodeRange(range2.$from, range2.$to, depth);
    dedentRange(range2, tr, strict, true, void 0);
  }
  return true;
}
function dedentNodeRange(range, tr, strict) {
  if (isListNode(range.parent)) return safeLiftRange(tr, range, strict);
  else if (isListsRange(range)) return dedentOutOfList(tr, range);
  else return safeLiftRange(tr, range, strict);
}
function safeLiftRange(tr, range, strict) {
  if (strict && planTrailingSiblings(range) === 3) {
    const endOfParent = range.$to.end(range.depth);
    range = new import_prosemirror_model.NodeRange(range.$from, tr.doc.resolve(endOfParent), range.depth);
    return safeLift(tr, range);
  }
  if (moveRangeSiblings(tr, range)) {
    const $from = tr.doc.resolve(range.$from.pos);
    const $to = tr.doc.resolve(range.$to.pos);
    range = new import_prosemirror_model.NodeRange($from, $to, range.depth);
  }
  return safeLift(tr, range);
}
function planTrailingSiblings(range) {
  const { $to, depth, end, parent, endIndex } = range;
  if (end >= $to.end(depth)) return 0;
  const lastChild = parent.maybeChild(endIndex - 1);
  if (!lastChild) return 0;
  if (lastChild.canReplace(lastChild.childCount, lastChild.childCount, parent.content, endIndex, parent.childCount)) return 1;
  return isListNode(parent.child(endIndex)) ? 3 : 2;
}
function moveRangeSiblings(tr, range) {
  const plan = planTrailingSiblings(range);
  if (plan === 0) return false;
  const listType = getListType(tr.doc.type.schema);
  const { $to, depth, end } = range;
  const endOfParent = $to.end(depth);
  if (plan === 1) tr.step(new import_prosemirror_transform.ReplaceAroundStep(end - 1, endOfParent, end, endOfParent, new import_prosemirror_model.Slice(import_prosemirror_model.Fragment.from(listType.create(null)), 1, 0), 0, true));
  else tr.step(new import_prosemirror_transform.ReplaceAroundStep(end, endOfParent, end, endOfParent, new import_prosemirror_model.Slice(import_prosemirror_model.Fragment.from(listType.create(null)), 0, 0), 1, true));
  return true;
}
function fixEndBoundary(range, tr, strict) {
  if (range.endIndex - range.startIndex >= 2) range = new import_prosemirror_model.NodeRange(range.$to.doc.resolve(range.$to.posAtIndex(range.endIndex - 1, range.depth)), range.$to, range.depth);
  const contentRange = zoomInRange(range);
  if (contentRange) {
    fixEndBoundary(contentRange, tr, strict);
    range = new import_prosemirror_model.NodeRange(tr.doc.resolve(range.$from.pos), tr.doc.resolve(range.$to.pos), range.depth);
  }
  if (strict && planTrailingSiblings(range) === 3) return;
  moveRangeSiblings(tr, range);
}
function dedentOutOfList(tr, range) {
  const { startIndex, endIndex, parent } = range;
  const getRangeStart = mapPos(tr, range.start);
  const getRangeEnd = mapPos(tr, range.end);
  for (let end2 = getRangeEnd(), i = endIndex - 1; i > startIndex; i--) {
    end2 -= parent.child(i).nodeSize;
    tr.delete(end2 - 1, end2 + 1);
  }
  const $start = tr.doc.resolve(getRangeStart());
  const listNode = $start.nodeAfter;
  if (!listNode) return false;
  const start = range.start;
  const end = start + listNode.nodeSize;
  if (getRangeEnd() !== end) return false;
  if (!$start.parent.canReplace(startIndex, startIndex + 1, import_prosemirror_model.Fragment.from(listNode))) return false;
  tr.step(new import_prosemirror_transform.ReplaceAroundStep(start, end, start + 1, end - 1, new import_prosemirror_model.Slice(import_prosemirror_model.Fragment.empty, 0, 0), 0, true));
  return true;
}
const enterWithoutLift = /* @__PURE__ */ (0, import_prosemirror_commands.chainCommands)(import_prosemirror_commands.newlineInCode, import_prosemirror_commands.createParagraphNear, import_prosemirror_commands.splitBlock);
function inCollapsedList($pos) {
  for (let depth = $pos.depth; depth >= 0; depth--) {
    const node = $pos.node(depth);
    if (isListNode(node)) {
      if (node.attrs.collapsed) return true;
    }
  }
  return false;
}
function createIndentListCommand(options) {
  const indentListCommand = (state, dispatch) => {
    var _a;
    const tr = state.tr;
    const $from = (options == null ? void 0 : options.from) == null ? tr.selection.$from : tr.doc.resolve(options.from);
    const $to = (options == null ? void 0 : options.to) == null ? tr.selection.$to : tr.doc.resolve(options.to);
    const range = findListsRange($from, $to) || $from.blockRange($to);
    if (!range) return false;
    if (indentRange(range, tr, (_a = options == null ? void 0 : options.strict) != null ? _a : false)) {
      dispatch == null ? void 0 : dispatch(tr);
      return true;
    }
    return false;
  };
  return withVisibleSelection(withAutoFixList(indentListCommand));
}
function indentRange(range, tr, strict, startBoundary, endBoundary) {
  const { depth, $from, $to } = range;
  startBoundary = startBoundary || atStartBlockBoundary($from, depth + 1);
  if (!startBoundary) {
    const { startIndex, endIndex } = range;
    if (endIndex - startIndex === 1) {
      const contentRange = zoomInRange(range);
      return contentRange ? indentRange(contentRange, tr, strict) : false;
    } else return splitAndIndentRange(range, tr, strict, startIndex + 1);
  }
  endBoundary = endBoundary || atEndBlockBoundary($to, depth + 1);
  if (!endBoundary && !inCollapsedList($to)) {
    const { startIndex, endIndex } = range;
    if (endIndex - startIndex === 1) {
      const contentRange = zoomInRange(range);
      return contentRange ? indentRange(contentRange, tr, strict) : false;
    } else return splitAndIndentRange(range, tr, strict, endIndex - 1);
  }
  return indentNodeRange(range, tr, strict);
}
function splitAndIndentRange(range, tr, strict, splitIndex) {
  const { $from, $to, depth } = range;
  const splitPos = $from.posAtIndex(splitIndex, depth);
  const range1 = $from.blockRange(tr.doc.resolve(splitPos - 1));
  if (!range1) return false;
  const getRange2From = mapPos(tr, splitPos + 1);
  const getRange2To = mapPos(tr, $to.pos);
  const ok1 = indentRange(range1, tr, strict, void 0, true);
  if (strict && !ok1) return false;
  const range2 = tr.doc.resolve(getRange2From()).blockRange(tr.doc.resolve(getRange2To()));
  if (range2) {
    const ok2 = indentRange(range2, tr, strict, true, void 0);
    if (strict && !ok2) return false;
  }
  return true;
}
function indentNodeRange(range, tr, strict) {
  const listType = getListType(tr.doc.type.schema);
  const { parent, startIndex } = range;
  const prevChild = startIndex >= 1 && parent.maybeChild(startIndex - 1);
  if (prevChild && isListNode(prevChild)) {
    const { start, end } = range;
    tr.step(new import_prosemirror_transform.ReplaceAroundStep(start - 1, end, start, end, new import_prosemirror_model.Slice(import_prosemirror_model.Fragment.from(listType.create(null)), 1, 0), 0, true));
    return true;
  }
  const isParentListNode = isListNode(parent);
  const isFirstChildListNode = isListNode(parent.maybeChild(startIndex));
  if (startIndex === 0 && isParentListNode || isFirstChildListNode) {
    if (strict && !willWrapperBeJoined(range, isFirstChildListNode)) return false;
    const { start, end } = range;
    const listAttrs = isFirstChildListNode ? parent.child(startIndex).attrs : isParentListNode ? parent.attrs : null;
    tr.step(new import_prosemirror_transform.ReplaceAroundStep(start, end, start, end, new import_prosemirror_model.Slice(import_prosemirror_model.Fragment.from(listType.create(listAttrs)), 0, 0), 1, true));
    return true;
  }
  return false;
}
function willWrapperBeJoined(range, isFirstChildListNode) {
  const { $from, depth, parent, startIndex } = range;
  const [container, index] = isFirstChildListNode ? [parent, startIndex] : [$from.node(depth - 1), $from.index(depth - 1)];
  const before = index >= 1 && container.maybeChild(index - 1);
  return !!before && isListNode(before);
}
function atTextblockStart(state, view) {
  const { $cursor } = state.selection;
  if (!$cursor || (view ? !view.endOfTextblock("backward", state) : $cursor.parentOffset > 0)) return null;
  return $cursor;
}
function joinTextblocksAround(tr, $cut, dispatch) {
  let beforeText = $cut.nodeBefore;
  let beforePos = $cut.pos - 1;
  for (; !beforeText.isTextblock; beforePos--) {
    if (beforeText.type.spec.isolating) return false;
    const child = beforeText.lastChild;
    if (!child) return false;
    beforeText = child;
  }
  let afterText = $cut.nodeAfter;
  let afterPos = $cut.pos + 1;
  for (; !afterText.isTextblock; afterPos++) {
    if (afterText.type.spec.isolating) return false;
    const child = afterText.firstChild;
    if (!child) return false;
    afterText = child;
  }
  const step = (0, import_prosemirror_transform.replaceStep)(tr.doc, beforePos, afterPos, import_prosemirror_model.Slice.empty);
  if (!step || step.from != beforePos || step instanceof import_prosemirror_transform.ReplaceStep && step.slice.size >= afterPos - beforePos) return false;
  if (dispatch) {
    tr.step(step);
    tr.setSelection(import_prosemirror_state.TextSelection.create(tr.doc, beforePos));
    dispatch(tr.scrollIntoView());
  }
  return true;
}
const joinCollapsedListBackward = (state, dispatch, view) => {
  const $cursor = atTextblockStart(state, view);
  if (!$cursor) return false;
  const $cut = findCutBefore($cursor);
  if (!$cut) return false;
  const { nodeBefore, nodeAfter } = $cut;
  if (nodeBefore && nodeAfter && isListNode(nodeBefore) && nodeBefore.attrs.collapsed && nodeAfter.isBlock) {
    const tr = state.tr;
    const listPos = $cut.pos - nodeBefore.nodeSize;
    tr.delete($cut.pos, $cut.pos + nodeAfter.nodeSize);
    const insert = listPos + 1 + nodeBefore.child(0).nodeSize;
    tr.insert(insert, nodeAfter);
    const $insert = tr.doc.resolve(insert);
    tr.setSelection(import_prosemirror_state.TextSelection.near($insert));
    if (joinTextblocksAround(tr, $insert, dispatch)) return true;
  }
  return false;
};
function findCutBefore($pos) {
  if (!$pos.parent.type.spec.isolating) for (let i = $pos.depth - 1; i >= 0; i--) {
    if ($pos.index(i) > 0) return $pos.doc.resolve($pos.before(i + 1));
    if ($pos.node(i).type.spec.isolating) break;
  }
  return null;
}
const joinListUp = (state, dispatch, view) => {
  const $cursor = atTextblockStart(state, view);
  if (!$cursor) return false;
  const { depth } = $cursor;
  if (depth < 2) return false;
  const listDepth = depth - 1;
  const listNode = $cursor.node(listDepth);
  if (!isListNode(listNode)) return false;
  const indexInList = $cursor.index(listDepth);
  if (indexInList === 0) {
    if (dispatch) liftListContent(state, dispatch, $cursor);
    return true;
  }
  if (indexInList === listNode.childCount - 1) {
    if (dispatch) liftParent(state, dispatch, $cursor);
    return true;
  }
  return false;
};
function liftListContent(state, dispatch, $cursor) {
  const tr = state.tr;
  const listDepth = $cursor.depth - 1;
  if (safeLift(tr, new import_prosemirror_model.NodeRange($cursor, tr.doc.resolve($cursor.end(listDepth)), listDepth))) dispatch(tr);
}
function liftParent(state, dispatch, $cursor) {
  const tr = state.tr;
  const range = $cursor.blockRange();
  if (range && safeLift(tr, range)) dispatch(tr);
}
const protectCollapsed = (state, dispatch) => {
  const { selection, doc } = state;
  if (selection instanceof import_prosemirror_state.AllSelection) return false;
  const tr = state.tr;
  let found = false;
  const { from, to } = selection;
  doc.nodesBetween(from, to, (node, pos, parent, index) => {
    if (found && !dispatch) return false;
    if (parent && isCollapsedListNode(parent) && index >= 1) {
      found = true;
      if (!dispatch) return false;
      const $pos = doc.resolve(pos);
      tr.setNodeAttribute($pos.before($pos.depth), "collapsed", false);
    }
  });
  if (found) dispatch == null ? void 0 : dispatch(tr);
  return found;
};
function createAndFill(type, attrs, content, marks) {
  const node = type.createAndFill(attrs, content, marks);
  if (!node) throw new RangeError(`Failed to create '${type.name}' node`);
  node.check();
  return node;
}
function isNodeSelection(selection) {
  return Boolean(selection.node);
}
function isBlockNodeSelection(selection) {
  return isNodeSelection(selection) && selection.node.type.isBlock;
}
function isTextSelection(value) {
  return Boolean(value && value instanceof import_prosemirror_state.TextSelection);
}
function createSplitListCommand(options) {
  var _a;
  const strict = (_a = options == null ? void 0 : options.strict) != null ? _a : false;
  return withAutoFixList((0, import_prosemirror_commands.chainCommands)(splitBlockNodeSelectionInListCommand, createSplitListInnerCommand(strict)));
}
function deriveListAttributes(listNode) {
  var _a;
  return (_a = (0, import_prosemirror_splittable.inheritSplittableAttrs)(listNode, listNode.type)) != null ? _a : {};
}
const splitBlockNodeSelectionInListCommand = (state, dispatch) => {
  if (!isBlockNodeSelection(state.selection)) return false;
  const { $to, node } = state.selection;
  const parent = $to.parent;
  if (isListNode(node) || !isListNode(parent) || parent.childCount !== 1 || parent.firstChild !== node) return false;
  const listType = parent.type;
  const nextList = listType.createAndFill(deriveListAttributes(parent));
  if (!nextList) return false;
  if (dispatch) {
    const tr = state.tr;
    const cutPoint = $to.pos;
    tr.replace(cutPoint, cutPoint, new import_prosemirror_model.Slice(import_prosemirror_model.Fragment.fromArray([listType.create(), nextList]), 1, 1));
    const newSelection = import_prosemirror_state.TextSelection.near(tr.doc.resolve(cutPoint));
    if (isTextSelection(newSelection)) {
      tr.setSelection(newSelection);
      dispatch(tr);
    }
  }
  return true;
};
function createSplitListInnerCommand(strict) {
  return (state, dispatch) => {
    if (isBlockNodeSelection(state.selection)) return false;
    const { $from, $to } = state.selection;
    if (!$from.sameParent($to)) return false;
    if ($from.depth < 2) return false;
    const listDepth = $from.depth - 1;
    const listNode = $from.node(listDepth);
    if (!isListNode(listNode)) return false;
    const parent = $from.parent;
    const indexInList = $from.index(listDepth);
    const parentEmpty = parent.content.size === 0;
    if (indexInList === 0) {
      if (parentEmpty) {
        const $listEnd = state.doc.resolve($from.end(listDepth));
        const listParentDepth = listDepth - 1;
        const listParent = $from.node(listParentDepth);
        const range = $from.index(listParentDepth) === listParent.childCount - 1 ? new import_prosemirror_model.NodeRange($from, $listEnd, listParentDepth) : new import_prosemirror_model.NodeRange($from, $listEnd, listDepth);
        const tr = state.tr;
        if (range && dedentNodeRange(range, tr, strict)) {
          dispatch == null ? void 0 : dispatch(tr);
          return true;
        }
        return false;
      } else return doSplitList(state, listNode, dispatch);
    } else if (parentEmpty) return enterWithoutLift(state, dispatch);
    else return false;
  };
}
function doSplitList(state, listNode, dispatch) {
  const tr = state.tr;
  const listType = listNode.type;
  const attrs = listNode.attrs;
  const newAttrs = deriveListAttributes(listNode);
  tr.delete(tr.selection.from, tr.selection.to);
  const { $from, $to } = tr.selection;
  const { parentOffset } = $to;
  const atStart = parentOffset == 0;
  const atEnd = parentOffset == $to.parent.content.size;
  if (atStart) {
    if (dispatch) {
      const pos = $from.before(-1);
      tr.insert(pos, createAndFill(listType, newAttrs));
      dispatch(tr.scrollIntoView());
    }
    return true;
  }
  if (atEnd && attrs.collapsed) {
    if (dispatch) {
      const pos = $from.after(-1);
      tr.insert(pos, createAndFill(listType, newAttrs));
      tr.setSelection(import_prosemirror_state.Selection.near(tr.doc.resolve(pos)));
      dispatch(tr.scrollIntoView());
    }
    return true;
  }
  const nextType = atEnd ? listNode.contentMatchAt(0).defaultType : void 0;
  const typesAfter = [{
    type: listType,
    attrs: newAttrs
  }, nextType ? { type: nextType } : null];
  if (!(0, import_prosemirror_transform.canSplit)(tr.doc, $from.pos, 2, typesAfter)) return false;
  dispatch == null ? void 0 : dispatch(tr.split($from.pos, 2, typesAfter).scrollIntoView());
  return true;
}
const enterCommand = /* @__PURE__ */ createEnterCommand();
function createEnterCommand(options) {
  return (0, import_prosemirror_commands.chainCommands)(protectCollapsed, createSplitListCommand(options));
}
const backspaceCommand = /* @__PURE__ */ (0, import_prosemirror_commands.chainCommands)(protectCollapsed, import_prosemirror_commands.deleteSelection, joinListUp, joinCollapsedListBackward, import_prosemirror_commands.joinTextblockBackward, import_prosemirror_commands.selectNodeBackward);
const deleteCommand = /* @__PURE__ */ (0, import_prosemirror_commands.chainCommands)(protectCollapsed, import_prosemirror_commands.deleteSelection, import_prosemirror_commands.joinTextblockForward, import_prosemirror_commands.selectNodeForward);
function createListKeymap(options) {
  return {
    Enter: createEnterCommand(options),
    Backspace: backspaceCommand,
    Delete: deleteCommand,
    "Mod-[": createDedentListCommand(options),
    "Mod-]": createIndentListCommand(options)
  };
}
const listKeymap = /* @__PURE__ */ createListKeymap();
function cutByIndex(fragment, from, to) {
  return fragment.cutByIndex(from, to);
}
function createMoveListCommand(direction) {
  const moveList = (state, dispatch) => {
    const tr = state.tr;
    if (doMoveList(tr, direction, true, !!dispatch)) {
      dispatch == null ? void 0 : dispatch(tr);
      return true;
    }
    return false;
  };
  return withAutoFixList(moveList);
}
function doMoveList(tr, direction, canDedent, dispatch) {
  const { $from, $to } = tr.selection;
  const range = findListsRange($from, $to);
  if (!range) return false;
  const { parent, depth, startIndex, endIndex } = range;
  if (direction === "up") {
    if (startIndex >= 2 || startIndex === 1 && isListNode(parent.child(0))) {
      const before = cutByIndex(parent.content, startIndex - 1, startIndex);
      const selected = cutByIndex(parent.content, startIndex, endIndex);
      if (parent.canReplace(startIndex - 1, endIndex, selected.append(before))) {
        if (dispatch) {
          tr.insert($from.posAtIndex(endIndex, depth), before);
          tr.delete($from.posAtIndex(startIndex - 1, depth), $from.posAtIndex(startIndex, depth));
        }
        return true;
      } else return false;
    } else if (canDedent && isListNode(parent)) return safeLift(tr, range) && doMoveList(tr, direction, false, dispatch);
    else return false;
  } else if (endIndex < parent.childCount) {
    const selected = cutByIndex(parent.content, startIndex, endIndex);
    const after = cutByIndex(parent.content, endIndex, endIndex + 1);
    if (parent.canReplace(startIndex, endIndex + 1, after.append(selected))) {
      if (dispatch) {
        tr.delete($from.posAtIndex(endIndex, depth), $from.posAtIndex(endIndex + 1, depth));
        tr.insert($from.posAtIndex(startIndex, depth), after);
      }
      return true;
    } else return false;
  } else if (canDedent && isListNode(parent)) return safeLift(tr, range) && doMoveList(tr, direction, false, dispatch);
  else return false;
}
function createToggleCollapsedCommand(options = {}) {
  const { collapsed, isToggleable = defaultIsToggleable } = options;
  const toggleCollapsed = (state, dispatch) => {
    const { $from } = state.selection;
    for (let depth = $from.depth; depth >= 0; depth--) {
      const node = $from.node(depth);
      if (isListNode(node) && isToggleable(node)) {
        if (dispatch) {
          const pos = $from.before(depth);
          const attrs = node.attrs;
          const tr = state.tr;
          tr.setNodeAttribute(pos, "collapsed", collapsed != null ? collapsed : !attrs.collapsed);
          dispatch(setSafeSelection(tr));
        }
        return true;
      }
    }
    return false;
  };
  return toggleCollapsed;
}
function defaultIsToggleable(node) {
  return node.attrs.kind === "toggle" && node.childCount >= 2 && !isListNode(node.firstChild);
}
function createUnwrapListCommand(options) {
  const kind = options == null ? void 0 : options.kind;
  const unwrapList = (state, dispatch) => {
    const selection = state.selection;
    if (isNodeSelection(selection) && isTargetList(selection.node, kind)) {
      if (dispatch) {
        const tr = state.tr;
        safeLiftFromTo(tr, tr.selection.from + 1, tr.selection.to - 1);
        dispatch(tr.scrollIntoView());
      }
      return true;
    }
    const range = selection.$from.blockRange(selection.$to);
    if (range && isTargetListsRange(range, kind)) {
      const tr = state.tr;
      if (dedentOutOfList(tr, range)) {
        dispatch == null ? void 0 : dispatch(tr);
        return true;
      }
    }
    if (range && isTargetList(range.parent, kind)) {
      if (dispatch) {
        const tr = state.tr;
        safeLiftFromTo(tr, range.$from.start(range.depth), range.$to.end(range.depth));
        dispatch(tr.scrollIntoView());
      }
      return true;
    }
    return false;
  };
  return unwrapList;
}
function isTargetList(node, kind) {
  if (isListNode(node)) {
    if (kind) return node.attrs.kind === kind;
    return true;
  }
  return false;
}
function isTargetListsRange(range, kind) {
  const { startIndex, endIndex, parent } = range;
  for (let i = startIndex; i < endIndex; i++) if (!isTargetList(parent.child(i), kind)) return false;
  return true;
}
function createWrapInListCommand(getAttrs) {
  const wrapInList = (state, dispatch) => {
    const { $from, $to } = state.selection;
    let range = $from.blockRange($to);
    if (!range) return false;
    if (rangeAllowInlineContent(range) && isListNode(range.parent) && range.depth > 0 && range.startIndex === 0) range = new import_prosemirror_model.NodeRange($from, $to, range.depth - 1);
    const attrs = typeof getAttrs === "function" ? getAttrs(range) : getAttrs;
    if (!attrs) return false;
    if (!dispatch) return true;
    const { parent, startIndex, endIndex, depth } = range;
    const tr = state.tr;
    const listType = getListType(state.schema);
    for (let i = endIndex - 1; i >= startIndex; i--) {
      const node = parent.child(i);
      if (isListNode(node)) {
        const oldAttrs = node.attrs;
        const newAttrs = __spreadValues(__spreadValues({}, oldAttrs), attrs);
        setNodeAttributes(tr, $from.posAtIndex(i, depth), oldAttrs, newAttrs);
      } else {
        const beforeNode = $from.posAtIndex(i, depth);
        const afterNode = $from.posAtIndex(i + 1, depth);
        let nodeStart = beforeNode + 1;
        let nodeEnd = afterNode - 1;
        if (nodeStart > nodeEnd) [nodeStart, nodeEnd] = [nodeEnd, nodeStart];
        const range2 = new import_prosemirror_model.NodeRange(tr.doc.resolve(nodeStart), tr.doc.resolve(nodeEnd), depth);
        const wrapping = (0, import_prosemirror_transform.findWrapping)(range2, listType, attrs);
        if (wrapping) tr.wrap(range2, wrapping);
      }
    }
    dispatch(tr);
    return true;
  };
  return wrapInList;
}
function rangeAllowInlineContent(range) {
  const { parent, startIndex, endIndex } = range;
  for (let i = startIndex; i < endIndex; i++) if (parent.child(i).inlineContent) return true;
  return false;
}
function createToggleListCommand(attrs) {
  const unwrapList = createUnwrapListCommand({ kind: attrs.kind });
  const wrapInList = createWrapInListCommand(attrs);
  return (0, import_prosemirror_commands.chainCommands)(unwrapList, wrapInList);
}
function handleListMarkerMouseDown({ view, event, onListClick = defaultListClickHandler }) {
  const target = event.target;
  if (target == null ? void 0 : target.closest(".list-marker-click-target")) {
    event.preventDefault();
    return handleMouseDown(view.posAtDOM(target, -10, -10), onListClick)(view.state, (tr) => {
      return view.dispatch(tr);
    });
  }
  return false;
}
function handleMouseDown(pos, onListClick) {
  const mouseDown = (state, dispatch) => {
    const tr = state.tr;
    const $pos = tr.doc.resolve(pos);
    const list = $pos.parent;
    if (!isListNode(list)) return false;
    const listPos = $pos.before($pos.depth);
    const attrs = onListClick(list);
    if (setNodeAttributes(tr, listPos, list.attrs, attrs)) dispatch == null ? void 0 : dispatch(tr);
    return true;
  };
  return withSafeSelection(mouseDown);
}
const defaultListClickHandler = (node) => {
  const attrs = node.attrs;
  if (attrs.kind === "task") return __spreadProps(__spreadValues({}, attrs), {
    checked: !attrs.checked
  });
  else if (attrs.kind === "toggle") return __spreadProps(__spreadValues({}, attrs), {
    collapsed: !attrs.collapsed
  });
  else return attrs;
};
function createListInputRuleHandler(getAttrs) {
  return (state, match, start, end) => {
    const tr = state.tr;
    tr.deleteRange(start, end);
    const $pos = tr.selection.$from;
    const listNode = $pos.index(-1) === 0 && $pos.node(-1);
    if (listNode && isListNode(listNode)) {
      const oldAttrs = listNode.attrs;
      const newAttrs2 = typeof getAttrs === "function" ? getAttrs({
        match,
        attributes: oldAttrs
      }) : getAttrs;
      const entries = Object.entries(newAttrs2).filter(([key2, value]) => {
        return oldAttrs[key2] !== value;
      });
      if (entries.length === 0) return null;
      else {
        const pos = $pos.before(-1);
        for (const [key2, value] of entries) tr.setNodeAttribute(pos, key2, value);
        return tr;
      }
    }
    const range = tr.doc.resolve(start).blockRange();
    if (!range) return null;
    const newAttrs = typeof getAttrs === "function" ? getAttrs({ match }) : getAttrs;
    const wrapping = (0, import_prosemirror_transform.findWrapping)(range, getListType(state.schema), newAttrs);
    if (!wrapping) return null;
    return tr.wrap(range, wrapping);
  };
}
function wrappingListInputRule(regexp, getAttrs) {
  return new import_prosemirror_inputrules.InputRule(regexp, createListInputRuleHandler(getAttrs));
}
const bulletListInputRule = {
  regexp: /^\s?([*-])\s$/,
  getAttrs: {
    kind: "bullet",
    collapsed: false
  }
};
const orderedListInputRule = {
  regexp: /^\s?(\d{1,9})\.\s$/,
  getAttrs: ({ match }) => {
    const order = parseInteger(match[1]);
    return {
      kind: "ordered",
      collapsed: false,
      order: order != null && order >= 2 ? order : null
    };
  }
};
const taskListInputRule = {
  regexp: /^\s?\[([\sX]?)\]\s$/i,
  getAttrs: ({ match }) => {
    return {
      kind: "task",
      checked: ["x", "X"].includes(match[1]),
      collapsed: false
    };
  }
};
const toggleListInputRule = {
  regexp: /^\s?>>\s$/,
  getAttrs: { kind: "toggle" }
};
const listInputRules = /* @__PURE__ */ [
  bulletListInputRule,
  orderedListInputRule,
  taskListInputRule,
  toggleListInputRule
].map(({ regexp, getAttrs }) => wrappingListInputRule(regexp, getAttrs));
function migrateNodes(nodes) {
  var _a, _b, _c;
  const content = [];
  let updated = false;
  for (const node of nodes) if (node.type === "bullet_list" || node.type === "bulletList") {
    updated = true;
    for (const child of (_a = node.content) != null ? _a : []) content.push(migrateNode(child, { kind: "bullet" })[0]);
  } else if (node.type === "ordered_list" || node.type === "orderedList") {
    updated = true;
    for (const child of (_b = node.content) != null ? _b : []) content.push(migrateNode(child, { kind: "ordered" })[0]);
  } else if (node.type === "task_list" || node.type === "taskList") {
    updated = true;
    for (const child of (_c = node.content) != null ? _c : []) content.push(migrateNode(child, { kind: "task" })[0]);
  } else content.push(node);
  return [content, updated];
}
function migrateNode(node, { kind } = {}) {
  var _a;
  if (node.type === "list_item" || node.type === "listItem" || node.type === "taskListItem") return [__spreadProps(__spreadValues({}, node), {
    type: "list",
    attrs: __spreadProps(__spreadValues({
      collapsed: Boolean((_a = node.attrs) == null ? void 0 : _a.closed)
    }, node.attrs), {
      kind: kind != null ? kind : "bullet"
    }),
    content: node.content ? migrateNodes(node.content)[0] : void 0
  }), true];
  else if (node.content) {
    const [content, updated] = migrateNodes(node.content);
    return [__spreadProps(__spreadValues({}, node), {
      content
    }), updated];
  } else return [node, false];
}
function migrateDocJSON(docJSON) {
  const [migrated, updated] = migrateNode(docJSON);
  return updated ? migrated : null;
}
const nav = typeof navigator != "undefined" ? navigator : null;
const agent = nav && nav.userAgent || "";
const ie_edge = /Edge\/(\d+)/.exec(agent);
const ie_upto10 = /MSIE \d/.exec(agent);
const ie_11up = /Trident\/(?:[7-9]|\d{2,})\..*rv:(\d+)/.exec(agent);
const safari = !!!(ie_upto10 || ie_11up || ie_edge) && !!nav && /Apple Computer/.test(nav.vendor);
const createListNodeView = (node) => {
  var _a;
  let prevNode = node;
  const prevNested = isHiddenWrapper(node);
  const prevSingleChild = node.childCount === 1;
  const spec = node.type.spec.toDOM(node);
  const { dom, contentDOM } = import_prosemirror_model.DOMSerializer.renderSpec(document, spec);
  if (safari && node.attrs.kind === "toggle") (_a = dom.querySelector(".list-marker-click-target")) == null ? void 0 : _a.appendChild(document.createElement("span"));
  const update = (node2) => {
    if (!node2.sameMarkup(prevNode)) return false;
    const nested = isHiddenWrapper(node2);
    const singleChild = node2.childCount === 1;
    if (prevNested !== nested || prevSingleChild !== singleChild) return false;
    prevNode = node2;
    return true;
  };
  const marker = dom.querySelector(".list-marker");
  const ignoreMutation = (mutation) => {
    return mutation.type === "attributes" && marker != null && marker.contains(mutation.target);
  };
  return {
    dom,
    contentDOM,
    update,
    ignoreMutation
  };
};
var ListDOMSerializer = class ListDOMSerializer2 extends import_prosemirror_model.DOMSerializer {
  static nodesFromSchema(schema) {
    return __spreadProps(__spreadValues({}, super.nodesFromSchema(schema)), {
      list: (node) => {
        return listToDOM({
          node,
          nativeList: true,
          getMarkers: () => null
        });
      }
    });
  }
  static fromSchema(schema) {
    return schema.cached.listDomSerializer || (schema.cached.listDomSerializer = new ListDOMSerializer2(this.nodesFromSchema(schema), this.marksFromSchema(schema)));
  }
  serializeFragment(fragment, options, target) {
    return joinListElements(super.serializeFragment(fragment, options, target));
  }
};
function joinListElements(parent) {
  for (let i = 0; i < parent.childNodes.length; i++) {
    const child = parent.children.item(i);
    if (!child) continue;
    if (child.tagName === "UL" || child.tagName === "OL") {
      let next = null;
      while (next = child.nextElementSibling, (next == null ? void 0 : next.tagName) === child.tagName) {
        child.append(...Array.from(next.children));
        next.remove();
      }
    }
    joinListElements(child);
  }
  return parent;
}
function normalizeTaskListElements(parent) {
  if (parent.nodeType === 1) normalizeTaskListElement(parent);
  for (const child of parent.children) normalizeTaskListElements(child);
  return parent;
}
const TEXT_BLOCK_TAG_NAMES = [
  "P",
  "H1",
  "H2",
  "H3",
  "H4",
  "H5",
  "H6"
];
function normalizeTaskListElement(element) {
  if (!element.classList.contains("prosemirror-flat-list") || element.getAttribute("data-list-kind") !== "task" || element.children.length !== 2) return;
  const marker = element.children.item(0);
  if (!marker || !marker.classList.contains("list-marker")) return;
  const checkbox = findCheckboxInListItem(marker);
  if (!checkbox) return;
  const content = element.children.item(1);
  if (!content || !content.classList.contains("list-content")) return;
  const textBlock = content.children.item(0);
  if (!textBlock || !TEXT_BLOCK_TAG_NAMES.includes(textBlock.tagName)) return;
  element.replaceChildren(...content.children);
  textBlock.prepend(checkbox);
}
function unwrapListSlice(slice) {
  while (slice.openStart >= 2 && slice.openEnd >= 2 && slice.content.childCount === 1 && isListNode(slice.content.child(0))) slice = new import_prosemirror_model.Slice(slice.content.child(0).content, slice.openStart - 1, slice.openEnd - 1);
  return slice;
}
function createListClipboardPlugin(schema) {
  return new import_prosemirror_state.Plugin({ props: {
    clipboardSerializer: ListDOMSerializer.fromSchema(schema),
    transformCopied: unwrapListSlice
  } });
}
function createListEventPlugin() {
  return new import_prosemirror_state.Plugin({ props: { handleDOMEvents: { mousedown: (view, event) => handleListMarkerMouseDown({
    view,
    event
  }) } } });
}
function createListRenderingPlugin() {
  return new import_prosemirror_state.Plugin({ props: {
    nodeViews: { list: createListNodeView },
    adjustSelectionFromDOM: (_view, selection) => getSafeSelection(selection)
  } });
}
function createSafariInputMethodWorkaroundPlugin() {
  return import_prosemirror_safari_ime_span.imeSpan;
}
function createListPlugins(options) {
  const { schema } = options;
  return [
    createListEventPlugin(),
    createListRenderingPlugin(),
    createListClipboardPlugin(schema),
    createSafariInputMethodWorkaroundPlugin()
  ];
}
function rangeToString(range) {
  const { parent, startIndex, endIndex } = range;
  return cutByIndex(parent.content, startIndex, endIndex).toString();
}
