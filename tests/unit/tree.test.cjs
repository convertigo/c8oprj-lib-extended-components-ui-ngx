// Unit tests of the shared component tree: the code of its YAML (scriptContent) transpiled and run in Node, drawn in a jsdom
// element (its ViewChild treeHost), the Angular parts replaced by stubs, and its inputs, events and style read in the YAML.
// Needs typescript and jsdom, given by NODE_PATH (the node_modules of a built NGX application that has them):
// NODE_PATH=<node_modules> node --test tests/unit/*.test.cjs
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const ts = require("typescript");
const { JSDOM } = require("jsdom");

const dom = new JSDOM("<!doctype html><html lang=\"fr\"><body></body></html>");
const window = dom.window;
const document = window.document;

const YAML = fs.readFileSync(path.join(__dirname, "..", "..", "_c8oProject", "mobileSharedComponents", "tree.yaml"), "utf8");
const code = (() => {
	const lines = YAML.split("\n");
	let i = lines.indexOf("      →: |") + 1;
	const body = [];
	while (i < lines.length && lines[i].startsWith("        ")) {
		body.push(lines[i].substring(8));
		i++;
	}
	const text = body.join("\n").replace(/\n+$/, "");
	assert.ok(text.startsWith("'") && text.endsWith("'"), "quoted script");
	return text.substring(1, text.length - 1).replace(/''/g, "'");
})();

function section(name) {
	const match = new RegExp("/\\*Begin_c8o_" + name + "\\*/\\n([\\s\\S]*?)/\\*End_c8o_" + name + "\\*/").exec(code);
	return match ? match[1] : "";
}

class Emitter {
	constructor() {
		this.events = [];
	}
	emit(value) {
		this.events.push(value);
	}
}

const source = ts.transpileModule("class Tree {\n" + section("CompDeclaration") + "\n" +
	"ngOnChanges(changes) {\n" + section("CompChanges") + "\n}\n" +
	"ngAfterViewInit() {\n" + section("CompAfterViewInit") + "\n}\n" +
	"ngOnDestroy() {\n" + section("CompFinalization") + "\n}\n" +
	section("CompFunction") + "\n}\nmodule.exports = Tree;", { compilerOptions: { target: ts.ScriptTarget.ES2020, module: ts.ModuleKind.CommonJS } }).outputText;
const sandbox = { module: { exports: {} }, document, window, navigator: window.navigator, ResizeObserver: undefined, Intl, Math, JSON, setTimeout, clearTimeout, console };
require("node:vm").runInNewContext(source, sandbox);
const Tree = sandbox.module.exports;

const DEFAULTS = { nodes: [], columns: [], orientation: "list", openIds: null, openLevels: 2, selectedId: null, query: null, search: "filter", expandButtons: true, clickToggles: true, compactWidth: 480, nodeWidth: 0, maxHeight: 0, loading: false, locale: "fr", labels: {}, ariaLabel: "" };

/** A tree with its inputs (the defaults of the YAML otherwise), drawn in a host of the width given. */
function tree(inputs = {}, width = 1000) {
	const tree = new Tree();
	Object.assign(tree, DEFAULTS, inputs);
	tree.NodeClicked = new Emitter();
	tree.OpenChange = new Emitter();
	tree.QueryChange = new Emitter();
	const host = document.createElement("div");
	Object.defineProperty(host, "clientWidth", { value: width });
	document.body.appendChild(host);
	tree.treeHost = { nativeElement: host };
	tree.treeRender();
	return tree;
}
/** A tree that listens to its clicks and keys, as once ngAfterViewInit ran. */
function listening(inputs, width) {
	const t = tree(inputs, width);
	t.ngAfterViewInit();
	clearTimeout(t.treeRenderTimer);
	t.treeRenderTimer = null;
	return t;
}
const host = (t) => t.treeHost.nativeElement;
const node = (t, id) => host(t).querySelector("[data-tree-id=\"" + id + "\"]");
const shown = (t) => Array.from(host(t).querySelectorAll("[role=treeitem]")).map((item) => item.getAttribute("data-tree-id"));
const titles = (t) => Array.from(host(t).querySelectorAll("[role=treeitem] .c8o-tree__title")).map((title) => title.textContent);
// the events built in the context of the code, compared as data
const plain = (value) => JSON.parse(JSON.stringify(value));
const wait = () => new Promise((resolve) => setTimeout(resolve, 5));
const key = (target, name) => target.dispatchEvent(new window.KeyboardEvent("keydown", { key: name, bubbles: true, cancelable: true }));
const type = (t, text) => {
	const input = host(t).querySelector(".c8o-tree__search-input");
	input.value = text;
	input.dispatchEvent(new window.Event("input", { bubbles: true }));
	return input;
};

// an organisation: Company > Sales (> Paris, Lyon), Support (> Desk); Board
const ORG = [
	{ id: 1, title: "Company", meta: "Head office" },
	{ id: 2, parentId: 1, title: "Sales", meta: "12 people" },
	{ id: 3, parentId: 2, title: "Paris" },
	{ id: 4, parentId: 2, title: "Lyon" },
	{ id: 5, parentId: 1, title: "Support" },
	{ id: 6, parentId: 5, title: "Desk" },
	{ id: 7, title: "Board" }
];

test("the YAML declares the inputs, the events and the host the code uses", () => {
	for (const input of ["nodes", "columns", "orientation", "openIds", "openLevels", "selectedId", "query", "search", "expandButtons", "clickToggles", "compactWidth", "nodeWidth", "maxHeight", "loading", "locale", "labels", "ariaLabel"]) {
		assert.match(YAML, new RegExp("\\n↓" + input + " \\[ngx\\.components\\.UICompVariable-\\d+\\]: \\n  comment: '<p>"), input);
	}
	for (const event of ["NodeClicked", "OpenChange", "QueryChange"]) {
		assert.match(YAML, new RegExp("\\n↓" + event + " \\[ngx\\.components\\.UICompEvent-\\d+\\]: \\n  attrName: " + event + "\\n"), event);
	}
	assert.match(YAML, /\n  identifier: treeHost\n  tagName: div\n/);
	assert.doesNotMatch(code, /innerHTML|insertAdjacentHTML|outerHTML/, "nodes are drawn as text, never as HTML");
	assert.ok(!YAML.trimEnd().split("\n").some((line) => line === ""), "no unindented empty line");
	assert.ok(YAML.split("\n").filter((line) => line.startsWith("↓")).every((line) => line.endsWith(": ")), "each header keeps its trailing space");
	const ids = YAML.match(/-\d{13}\]/g);
	assert.equal(new Set(ids).size, ids.length, "bean ids unique in the component");
	for (const variable of ["--c8o-tree-accent", "--c8o-tree-line", "--c8o-tree-node-background", "--c8o-tree-node-border", "--c8o-tree-node-color", "--c8o-tree-radius", "--c8o-tree-mark"]) {
		assert.ok(YAML.includes("var(" + variable + ","), variable);
	}
	assert.match(fs.readFileSync(path.join(__dirname, "..", "..", "_c8oProject", "mobileApplication.yaml"), "utf8"), /\n↓tree \[ngx\.components\.UISharedRegularComponent-\d+\]: 🗏 mobileSharedComponents\/tree\.yaml\n/);
});

test("roots and children come from parentId, in the order of the array, with their level and place", () => {
	const t = tree({ nodes: ORG, openLevels: 0 });
	assert.deepEqual(shown(t), ["1", "2", "3", "4", "5", "6", "7"]);
	assert.deepEqual(titles(t), ["Company", "Sales", "Paris", "Lyon", "Support", "Desk", "Board"]);
	const tree_ = host(t).querySelector("[role=tree]");
	assert.equal(tree_.getAttribute("aria-label"), "Arborescence");
	const aria = (id) => ["aria-level", "aria-setsize", "aria-posinset", "aria-expanded"].map((name) => node(t, id).getAttribute(name));
	assert.deepEqual(aria("1"), ["1", "2", "1", "true"]);
	assert.deepEqual(aria("7"), ["1", "2", "2", null], "a leaf has no aria-expanded");
	assert.deepEqual(aria("4"), ["3", "2", "2", null]);
	assert.deepEqual(aria("5"), ["2", "2", "2", "true"]);
	assert.equal(node(t, "4").style.getPropertyValue("--c8o-tree-level"), "2", "indented by its level");
	assert.equal(node(t, "1").querySelector(".c8o-tree__toggle").getAttribute("aria-label"), "Replier");
	assert.equal(node(t, "4").querySelector(".c8o-tree__toggle"), null);
	assert.ok(node(t, "4").querySelector(".c8o-tree__toggle-space") != null, "a leaf keeps the place of the toggle");
	assert.equal(host(t).querySelector(".c8o-tree__meta"), null, "the list shows meta only on a phone");
});

test("an unknown parent, a parent that is itself and a loop of parents make roots; the first node of an id wins", () => {
	const t = tree({ openLevels: 0, nodes: [
		{ id: "a", title: "A" },
		{ id: "b", parentId: "zz", title: "B (unknown parent)" },
		{ id: "c", parentId: "c", title: "C (itself)" },
		{ id: "d", parentId: "e", title: "D" },
		{ id: "e", parentId: "f", title: "E" },
		{ id: "f", parentId: "d", title: "F" },
		{ id: "g", parentId: "d", title: "G (child of a loop)" },
		{ id: "a", parentId: "b", title: "A again" },
		{ title: "No id" },
		null, "text", [1]
	] });
	const level = (id) => node(t, id).getAttribute("aria-level");
	assert.deepEqual(["a", "b", "c", "d", "e", "f"].map(level), ["1", "1", "1", "1", "1", "1"]);
	assert.equal(level("g"), "2", "a node under a loop stays under its parent");
	assert.deepEqual(shown(t), ["a", "b", "c", "d", "g", "e", "f", "8"]);
	assert.deepEqual(titles(t).slice(0, 2), ["A", "B (unknown parent)"]);
	assert.equal(node(t, "8").textContent, "No id", "a node without id takes its index");
});

test("openLevels: 1 the roots, 2 the roots and their children, 0 everything; openIds given win and null gives openLevels back", async () => {
	assert.deepEqual(shown(tree({ nodes: ORG, openLevels: 1 })), ["1", "7"]);
	assert.deepEqual(shown(tree({ nodes: ORG })), ["1", "2", "5", "7"], "2 by default");
	assert.deepEqual(shown(tree({ nodes: ORG, openLevels: 0 })), ["1", "2", "3", "4", "5", "6", "7"]);
	assert.deepEqual(shown(tree({ nodes: ORG, openLevels: "3" })), ["1", "2", "3", "4", "5", "6", "7"]);
	const t = tree({ nodes: ORG, openIds: ["1", 5] });
	assert.deepEqual(shown(t), ["1", "2", "5", "6", "7"]);
	assert.equal(node(t, "2").getAttribute("aria-expanded"), "false");
	t.openIds = "[2]";
	t.ngOnChanges({ openIds: {} });
	await wait();
	assert.deepEqual(shown(t), ["1", "7"], "a JSON string, the parent of 2 closed");
	t.openIds = "1, 2";
	t.ngOnChanges({ openIds: {} });
	await wait();
	assert.deepEqual(shown(t), ["1", "2", "3", "4", "5", "7"], "ids separated by commas");
	t.openIds = 1;
	t.ngOnChanges({ openIds: {} });
	await wait();
	assert.deepEqual(shown(t), ["1", "2", "5", "7"], "a single id");
	t.openIds = null;
	t.openLevels = 1;
	t.ngOnChanges({ openIds: {}, openLevels: {} });
	await wait();
	assert.deepEqual(shown(t), ["1", "7"]);
	assert.equal(t.OpenChange.events.length, 0, "ids given by the page are not told back");
});

test("nodes given later (read from a table) open by openLevels; new nodes are read again", async () => {
	const t = tree({ nodes: [] });
	assert.equal(host(t).querySelector(".c8o-tree__empty").textContent, "Aucun élément");
	t.nodes = ORG;
	t.ngOnChanges({ nodes: {} });
	await wait();
	assert.deepEqual(shown(t), ["1", "2", "5", "7"]);
	t.nodes = ORG.concat([{ id: 8, parentId: 7, title: "Chair" }]);
	t.ngOnChanges({ nodes: {} });
	await wait();
	assert.deepEqual(shown(t), ["1", "2", "5", "7", "8"]);
});

test("the toggle opens or closes only: OpenChange with every open id, no NodeClicked", () => {
	const t = listening({ nodes: ORG });
	node(t, "2").querySelector(".c8o-tree__toggle").click();
	assert.deepEqual(shown(t), ["1", "2", "3", "4", "5", "7"]);
	assert.deepEqual(plain(t.OpenChange.events), [{ openIds: ["1", "2"], id: "2", open: true }]);
	assert.equal(t.NodeClicked.events.length, 0);
	assert.equal(node(t, "2").getAttribute("aria-expanded"), "true");
	assert.equal(document.activeElement, node(t, "2"), "the keyboard goes to its node");
	assert.equal(node(t, "2").tabIndex, 0);
	node(t, "1").querySelector(".c8o-tree__toggle svg").dispatchEvent(new window.MouseEvent("click", { bubbles: true }));
	assert.deepEqual(shown(t), ["1", "7"]);
	assert.deepEqual(plain(t.OpenChange.events[1]), { openIds: ["2"], id: "1", open: false }, "a closed branch keeps the open ids under it");
	node(t, "1").querySelector(".c8o-tree__toggle").click();
	assert.deepEqual(shown(t), ["1", "2", "3", "4", "5", "7"], "its children come back as they were");
	const toggle = node(t, "1").querySelector(".c8o-tree__toggle");
	assert.equal(toggle.tagName, "BUTTON");
	assert.equal(toggle.type, "button");
	assert.equal(toggle.tabIndex, -1, "out of the Tab order: the node is the treeitem");
	assert.equal(toggle.getAttribute("title"), "Replier");
});

test("a click on a parent opens or closes it with clickToggles (true by default), always tells NodeClicked", () => {
	const data = { row: 2 };
	const nodes = ORG.map((item) => item.id == 2 ? Object.assign({ data: data }, item) : item);
	const t = listening({ nodes: nodes });
	node(t, "2").querySelector(".c8o-tree__title").click();
	assert.deepEqual(shown(t), ["1", "2", "3", "4", "5", "7"]);
	assert.equal(t.OpenChange.events.length, 1);
	assert.equal(t.NodeClicked.events.length, 1);
	assert.deepEqual(plain(t.NodeClicked.events[0]), { id: "2", title: "Sales", level: 2, hasChildren: true, open: true, data: { row: 2 } });
	assert.equal(t.NodeClicked.events[0].data, data, "data is given back as it is");
	node(t, "3").click();
	assert.deepEqual(plain(t.NodeClicked.events[1]), { id: "3", title: "Paris", level: 3, hasChildren: false, open: false, data: { id: 3, parentId: 2, title: "Paris" } }, "without data, the node given");
	assert.equal(t.OpenChange.events.length, 1, "a leaf opens nothing");
	const still = listening({ nodes: ORG, clickToggles: false });
	node(still, "2").click();
	assert.deepEqual(shown(still), ["1", "2", "5", "7"]);
	assert.equal(still.OpenChange.events.length, 0);
	assert.deepEqual(plain(still.NodeClicked.events[0]).open, false);
	assert.equal(node(still, "2").tabIndex, 0, "the node clicked holds the Tab stop");
	assert.equal(node(still, "1").tabIndex, -1);
});

test("selectedId: the chosen node marked; when it moves to a closed branch its parents open (OpenChange, id null) and it is scrolled into view in the tree", async () => {
	const t = tree({ nodes: ORG, openLevels: 1, selectedId: 7, maxHeight: 200 });
	assert.equal(node(t, "7").getAttribute("aria-selected"), "true");
	assert.ok(node(t, "7").classList.contains("is-selected"));
	assert.equal(node(t, "1").getAttribute("aria-selected"), "false");
	assert.equal(node(t, "7").tabIndex, 0, "the chosen node holds the Tab stop");
	assert.equal(host(t).querySelector(".c8o-tree__body").style.maxHeight, "200px");
	// the body scrolls by itself: the row is under its bottom
	const body = host(t).querySelector(".c8o-tree__body");
	Object.defineProperty(body, "clientHeight", { value: 200 });
	Object.defineProperty(body, "clientWidth", { value: 600 });
	body.getBoundingClientRect = () => ({ top: 100, bottom: 300, left: 0, right: 600 });
	const rect = window.HTMLElement.prototype.getBoundingClientRect;
	window.HTMLElement.prototype.getBoundingClientRect = function () {
		return this.getAttribute("data-tree-id") == "4" ? { top: 420, bottom: 460, left: 0, right: 600 } : { top: 0, bottom: 0, left: 0, right: 0 };
	};
	const outside = document.createElement("button");
	document.body.appendChild(outside);
	outside.focus();
	try {
		t.selectedId = "4";
		t.ngOnChanges({ selectedId: {} });
		await wait();
	}
	finally {
		window.HTMLElement.prototype.getBoundingClientRect = rect;
	}
	assert.deepEqual(shown(t), ["1", "2", "3", "4", "5", "7"]);
	assert.deepEqual(plain(t.OpenChange.events), [{ openIds: ["1", "2"], id: null, open: true }]);
	assert.equal(node(t, "4").getAttribute("aria-selected"), "true");
	assert.equal(node(t, "7").getAttribute("aria-selected"), "false");
	assert.equal(body.scrollTop, 160, "460 - (100 + 200): the least scroll, inside the tree");
	assert.equal(document.activeElement, outside, "the focus is not taken");
	assert.equal(node(t, "4").tabIndex, 0);
	// a chosen node already shown opens nothing
	t.selectedId = 1;
	t.ngOnChanges({ selectedId: {} });
	await wait();
	assert.equal(t.OpenChange.events.length, 1);
	// a chosen node given before its nodes is shown once they come
	const later = tree({ nodes: [], openLevels: 1 });
	later.selectedId = 6;
	later.ngOnChanges({ selectedId: {} });
	await wait();
	assert.equal(later.OpenChange.events.length, 0);
	later.nodes = ORG;
	later.ngOnChanges({ nodes: {} });
	await wait();
	assert.deepEqual(shown(later), ["1", "2", "5", "6", "7"]);
	assert.deepEqual(plain(later.OpenChange.events), [{ openIds: ["1", "5"], id: null, open: true }]);
	outside.remove();
});

test("search filter (default): the matches and their parents, accents and case ignored, marked, counted; the open ids unchanged", () => {
	const nodes = [
		{ id: 1, title: "Société Générale" },
		{ id: 2, parentId: 1, title: "Équipe Été" },
		{ id: 3, parentId: 2, title: "Pierre ETE" },
		{ id: 4, parentId: 1, title: "Comptabilité" },
		{ id: 5, title: "Autre" }
	];
	const t = listening({ nodes: nodes, openLevels: 1 });
	const input = type(t, "ete");
	assert.deepEqual(shown(t), ["1", "2", "3"], "the parents of the matches shown open, the others left out");
	assert.equal(node(t, "1").getAttribute("aria-expanded"), "true");
	assert.deepEqual(Array.from(host(t).querySelectorAll("mark")).map((mark) => mark.textContent), ["été", "Été", "ETE"], "Société, Équipe Été, Pierre ETE");
	assert.equal(node(t, "2").querySelector(".c8o-tree__title").textContent, "Équipe Été", "the title kept around its marks");
	assert.ok(node(t, "2").classList.contains("is-match"));
	assert.equal(host(t).querySelector(".c8o-tree__count").textContent, "3 résultats");
	assert.equal(host(t).querySelector(".c8o-tree__count").getAttribute("aria-live"), "polite");
	assert.deepEqual(plain(t.QueryChange.events), [{ query: "ete", count: 3 }]);
	assert.equal(t.OpenChange.events.length, 0, "the search opens no id");
	assert.equal(host(t).querySelector(".c8o-tree__search-input"), input, "the field is kept while typing");
	type(t, "COMPTA");
	assert.deepEqual(shown(t), ["1", "4"]);
	assert.equal(host(t).querySelector(".c8o-tree__count").textContent, "1 résultat");
	type(t, "zzz");
	assert.equal(host(t).querySelector(".c8o-tree__empty").textContent, "Aucun résultat");
	assert.equal(host(t).querySelector(".c8o-tree__count").textContent, "Aucun résultat");
	type(t, "");
	assert.deepEqual(shown(t), ["1", "5"], "back to the open ids");
	assert.equal(host(t).querySelector(".c8o-tree__count").textContent, "");
	assert.deepEqual(plain(t.QueryChange.events.at(-1)), { query: "", count: 0 });
});

test("search highlight: every node stays, the branches holding a match open, the matches marked; a branch closed during the search stays closed", () => {
	const t = listening({ nodes: ORG, openLevels: 1, search: "highlight" });
	type(t, "par");
	assert.deepEqual(shown(t), ["1", "2", "3", "4", "5", "7"]);
	assert.equal(host(t).querySelectorAll("mark").length, 1);
	assert.equal(node(t, "3").querySelector("mark").textContent, "Par");
	node(t, "2").querySelector(".c8o-tree__toggle").click();
	assert.deepEqual(shown(t), ["1", "2", "5", "7"], "closed during the search");
	assert.deepEqual(plain(t.OpenChange.events.at(-1)), { openIds: [], id: "2", open: false });
	type(t, "pa");
	assert.deepEqual(shown(t), ["1", "2", "3", "4", "5", "7"], "a new search opens it again");
});

test("the query input: the field follows it; search off hides the field and searches nothing", async () => {
	const t = tree({ nodes: ORG, query: "lyon" });
	assert.equal(host(t).querySelector(".c8o-tree__search-input").value, "lyon");
	assert.deepEqual(shown(t), ["1", "2", "4"]);
	t.query = "desk";
	t.ngOnChanges({ query: {} });
	await wait();
	assert.equal(host(t).querySelector(".c8o-tree__search-input").value, "desk");
	assert.deepEqual(shown(t), ["1", "5", "6"]);
	assert.equal(t.QueryChange.events.length, 0, "a query given by the page is not told back");
	const off = tree({ nodes: ORG, query: "lyon", search: "off" });
	assert.ok(host(off).querySelector(".c8o-tree__search").hidden);
	assert.deepEqual(shown(off), ["1", "2", "5", "7"]);
	const bare = tree({ nodes: ORG, search: "off", expandButtons: false });
	assert.ok(host(bare).querySelector(".c8o-tree__bar").hidden, "no bar at all");
	assert.equal(host(tree({ nodes: ORG, search: "off" })).querySelector(".c8o-tree__bar").hidden, false);
});

test("the search field keeps its focus and caret while the nodes are drawn again; Escape empties it, ↓ goes to the nodes", async () => {
	const t = listening({ nodes: ORG });
	const input = type(t, "s");
	input.focus();
	input.setSelectionRange(1, 1);
	t.nodes = ORG.slice();
	t.ngOnChanges({ nodes: {} });
	await wait();
	assert.equal(host(t).querySelector(".c8o-tree__search-input"), input);
	assert.equal(document.activeElement, input);
	assert.equal(input.selectionStart, 1);
	assert.equal(input.getAttribute("aria-label"), "Rechercher");
	assert.equal(input.placeholder, "Rechercher");
	key(input, "ArrowDown");
	assert.equal(document.activeElement, node(t, "1"));
	input.focus();
	key(input, "Escape");
	assert.equal(input.value, "");
	assert.deepEqual(plain(t.QueryChange.events.at(-1)), { query: "", count: 0 });
});

test("Expand all opens every parent, Collapse all closes them (OpenChange, id null)", () => {
	const t = listening({ nodes: ORG });
	const expand = host(t).querySelector("[data-tree-action=\"expand\"]");
	assert.equal(expand.textContent, "Tout déplier");
	assert.equal(expand.getAttribute("aria-label"), "Tout déplier");
	expand.click();
	assert.deepEqual(shown(t), ["1", "2", "3", "4", "5", "6", "7"]);
	assert.deepEqual(plain(t.OpenChange.events), [{ openIds: ["1", "2", "5"], id: null, open: true }]);
	host(t).querySelector("[data-tree-action=\"collapse\"] svg").dispatchEvent(new window.MouseEvent("click", { bubbles: true }));
	assert.deepEqual(shown(t), ["1", "7"]);
	assert.deepEqual(plain(t.OpenChange.events[1]), { openIds: [], id: null, open: false });
	assert.equal(t.NodeClicked.events.length, 0);
	// during a search, collapse all also closes what the search opened
	type(t, "paris");
	assert.deepEqual(shown(t), ["1", "2", "3"]);
	host(t).querySelector("[data-tree-action=\"collapse\"]").click();
	assert.deepEqual(shown(t), ["1"]);
	assert.ok(host(tree({ nodes: ORG, expandButtons: false })).querySelector(".c8o-tree__actions").hidden);
});

test("keyboard (tree pattern): one Tab stop, ↓ ↑ Home End move, → opens then goes in, ← closes then goes up, Enter and Space choose", () => {
	const t = listening({ nodes: ORG, openLevels: 1 });
	assert.deepEqual(Array.from(host(t).querySelectorAll("[role=treeitem]")).map((item) => item.tabIndex), [0, -1], "the first node when none is chosen");
	node(t, "1").focus();
	key(node(t, "1"), "ArrowRight");
	assert.deepEqual(shown(t), ["1", "2", "5", "7"]);
	assert.deepEqual(plain(t.OpenChange.events.at(-1)), { openIds: ["1"], id: "1", open: true });
	assert.equal(document.activeElement, node(t, "1"), "drawn again, the keyboard stays on its node");
	key(document.activeElement, "ArrowRight");
	assert.equal(document.activeElement, node(t, "2"), "→ on an open node: its first child");
	assert.equal(node(t, "2").tabIndex, 0);
	assert.equal(node(t, "1").tabIndex, -1);
	key(document.activeElement, "ArrowDown");
	assert.equal(document.activeElement, node(t, "5"));
	key(document.activeElement, "ArrowUp");
	assert.equal(document.activeElement, node(t, "2"));
	key(document.activeElement, "End");
	assert.equal(document.activeElement, node(t, "7"));
	key(document.activeElement, "ArrowDown");
	assert.equal(document.activeElement, node(t, "7"), "nothing after the last");
	key(document.activeElement, "Home");
	assert.equal(document.activeElement, node(t, "1"));
	key(document.activeElement, "ArrowDown");
	key(document.activeElement, "ArrowLeft");
	assert.equal(document.activeElement, node(t, "1"), "← on a closed node: its parent");
	key(document.activeElement, "ArrowLeft");
	assert.deepEqual(shown(t), ["1", "7"], "← on an open node closes it");
	assert.equal(document.activeElement, node(t, "1"));
	key(document.activeElement, "Enter");
	assert.deepEqual(shown(t), ["1", "2", "5", "7"], "Enter: as a click, a parent opens");
	assert.equal(t.NodeClicked.events.at(-1).id, "1");
	key(document.activeElement, "ArrowDown");
	assert.ok(!key(document.activeElement, " "), "Space is taken (no page scroll)");
	assert.equal(t.NodeClicked.events.at(-1).id, "2");
	assert.deepEqual(shown(t), ["1", "2", "3", "4", "5", "7"]);
	// the keyboard focus stays on its node when the page gives new nodes
	node(t, "4").focus();
	t.nodes = ORG.slice();
	t.ngOnChanges({ nodes: {} });
	t.treeRender();
	assert.equal(document.activeElement, node(t, "4"));
	// a node hidden while focused (Collapse all): the keyboard goes to its parent shown, the one Tab stop
	host(t).querySelector("[data-tree-action=\"collapse\"]").click();
	assert.deepEqual(shown(t), ["1", "7"]);
	assert.equal(document.activeElement, node(t, "1"));
	assert.deepEqual(Array.from(host(t).querySelectorAll("[role=treeitem]")).map((item) => item.tabIndex), [0, -1]);
});

test("the list columns: a header, the cells aligned under it, pill, dot, prefix and suffix; styles checked", () => {
	const t = tree({
		openLevels: 0,
		columns: [{ label: "Statut", width: 120 }, { label: "Score", align: "end" }, "Rang"],
		nodes: [
			{ id: 1, title: "Objectif", color: "#2b78e4", badge: { text: "3", color: "#e2442f" }, style: { background: "#fff7e6", color: "rgb(20, 30, 40)", borderColor: "var(--ion-color-warning)", fontWeight: "bold", fontStyle: "italic" },
				cells: [{ text: "En cours", pill: "#f2840d" }, { text: "82 %", color: "#2d9d4f", prefix: "▲", bold: true }, { text: "2", dot: true, suffix: "e", italic: true, background: "hsl(120 40% 90%)" }] },
			{ id: 2, parentId: 1, title: "Risque", badge: 5, style: { background: "red;background:url(x)", color: "expression(alert(1))", borderColor: "url(x)", fontWeight: "900;x:y", fontStyle: "oblique" },
				cells: ["Bloqué", 12] }
		]
	});
	const head = host(t).querySelector(".c8o-tree__head");
	assert.equal(head.getAttribute("aria-hidden"), "true");
	assert.deepEqual(Array.from(head.children).map((cell) => cell.textContent), ["", "Statut", "Score", "Rang"]);
	assert.ok(head.children[2].classList.contains("is-end"));
	assert.equal(host(t).querySelector(".c8o-tree__list-wrap").style.getPropertyValue("--c8o-tree-grid"), "minmax(12rem, 1fr) 120px minmax(6rem, 0.6fr) minmax(6rem, 0.6fr)");
	const cells = Array.from(node(t, "1").querySelectorAll(".c8o-tree__cell"));
	assert.equal(cells.length, 3);
	assert.equal(cells[0].querySelector(".c8o-tree__sr").textContent, "Statut: ", "each cell named by its column for screen readers");
	assert.equal(cells[0].querySelector(".c8o-tree__pill").textContent, "En cours");
	assert.equal(cells[0].querySelector(".c8o-tree__pill").style.getPropertyValue("--c8o-tree-pill"), "#f2840d");
	assert.equal(cells[1].querySelector(".c8o-tree__prefix").textContent, "▲");
	assert.equal(cells[1].style.getPropertyValue("--c8o-tree-cell-color"), "#2d9d4f");
	assert.ok(cells[1].classList.contains("is-bold") && cells[1].classList.contains("is-end"));
	assert.ok(cells[2].querySelector(".c8o-tree__cell-dot") != null);
	assert.equal(cells[2].querySelector(".c8o-tree__suffix").textContent, "e");
	assert.equal(cells[2].style.getPropertyValue("--c8o-tree-cell-background"), "hsl(120 40% 90%)");
	assert.ok(cells[2].classList.contains("is-italic"));
	assert.equal(node(t, "1").querySelector(".c8o-tree__dot").style.getPropertyValue("--c8o-tree-dot-color"), "#2b78e4");
	const badge = node(t, "1").querySelector(".c8o-tree__badge");
	assert.equal(badge.textContent, "3");
	assert.equal(badge.style.getPropertyValue("--c8o-tree-badge-color"), "#e2442f");
	const style = (id, name) => node(t, id).style.getPropertyValue(name);
	assert.deepEqual(["background", "color", "border", "weight", "style"].map((name) => style("1", "--c8o-tree-own-" + name)), ["#fff7e6", "rgb(20, 30, 40)", "var(--ion-color-warning)", "bold", "italic"]);
	assert.deepEqual(["background", "color", "border", "weight", "style"].map((name) => style("2", "--c8o-tree-own-" + name)), ["", "", "", "", ""], "red;background:url(x) and the others left out");
	assert.ok(node(t, "1").classList.contains("has-border") && !node(t, "2").classList.contains("has-border"));
	assert.deepEqual(Array.from(node(t, "2").querySelectorAll(".c8o-tree__cell")).map((cell) => cell.textContent), ["Statut: Bloqué", "Score: 12", "Rang: "]);
	assert.equal(node(t, "2").querySelector(".c8o-tree__badge").textContent, "5");
	for (const [given, kept] of [["#abc", "#abc"], ["#AABBCCDD", "#AABBCCDD"], ["#abcde", ""], ["rgba(1,2,3,0.5)", "rgba(1,2,3,0.5)"], ["rgb(1 2 3 / 50%)", "rgb(1 2 3 / 50%)"], ["rgb(url(x))", ""], ["var(--x)", "var(--x)"], ["var(--x);a:b", ""], ["teal", "teal"], ["red;background:url(x)", ""], ["#fff\"", ""], [{ color: "#123" }, "#123"], [12, ""]]) {
		assert.equal(t.treeColor(given), kept, JSON.stringify(given));
	}
	// a background without a color: a readable text color (light and dark themes), when the background is #hex or rgb()
	const contrast = tree({ openLevels: 0, columns: [{ label: "A" }, { label: "B" }], nodes: [
		{ id: "light", title: "Light", style: { background: "#fff7e6" }, cells: [{ text: "x", background: "#1e3a8a" }, { text: "y", background: "rgb(255 240 200)" }] },
		{ id: "dark", title: "Dark", style: { background: "#1e3a8a" }, cells: [{ text: "x", background: "var(--x)" }, { text: "y", background: "#fff", color: "#e2442f" }] },
		{ id: "faint", title: "Faint", style: { background: "rgba(0, 0, 0, 0.1)" } }
	] });
	const own = (id) => node(contrast, id).style.getPropertyValue("--c8o-tree-own-color");
	assert.deepEqual([own("light"), own("dark"), own("faint")], ["#1f2937", "#ffffff", ""]);
	const cellColors = (id) => Array.from(node(contrast, id).querySelectorAll(".c8o-tree__cell")).map((cell) => cell.style.getPropertyValue("--c8o-tree-cell-color"));
	assert.deepEqual(cellColors("light"), ["#ffffff", "#1f2937"]);
	assert.deepEqual(cellColors("dark"), ["", "#e2442f"], "a color given wins; var() is not read");
	assert.equal(tree({ nodes: ORG }).treeColumns().length, 0);
	assert.equal(host(tree({ nodes: ORG })).querySelector(".c8o-tree__head"), null, "no header without columns");
});

test("icon: a medal or a status beside the dot of a node and before the text of a cell, an image as a mask or a short text, its label said after the title", () => {
	const medal = { src: "assets/images/svg/lucide/medal.svg", color: "#c99a06", label: "Médaille" };
	const nodes = [
		{ id: 1, title: "Objectif", color: "#2d9d4f", icon: medal, cells: [{ text: "Vert", icon: [{ text: "★", color: "#15803d", label: "Étoile" }, { src: "https://cdn.example.com/icons/flag.svg" }] }] },
		{ id: 2, parentId: 1, title: "Risque", icon: [{ text: "🥇🥈🥉🏅🎖️" }, "!", { src: "javascript:alert(1)" }, { src: "data:image/svg+xml,<svg/>" }, { src: "a b.svg" }, { src: "x\").svg" }, { text: "" }, null] }
	];
	const t = tree({ openLevels: 0, columns: [{ label: "Statut" }], nodes: nodes });
	const icons = (id, selector) => Array.from(node(t, id).querySelectorAll(selector));
	const [nodeIcon] = icons("1", ".c8o-tree__main > .c8o-tree__icon");
	assert.ok(nodeIcon.classList.contains("is-image") && nodeIcon.getAttribute("aria-hidden") == "true");
	assert.equal(nodeIcon.style.getPropertyValue("--c8o-tree-icon-src"), "url(\"assets/images/svg/lucide/medal.svg\")");
	assert.equal(nodeIcon.style.getPropertyValue("--c8o-tree-icon-color"), "#c99a06");
	assert.equal(nodeIcon.title, "Médaille");
	assert.equal(nodeIcon.previousElementSibling.className, "c8o-tree__dot", "beside the dot, before the title");
	assert.equal(node(t, "1").querySelector(".c8o-tree__title").textContent, "Objectif", "the title alone (the search marks it)");
	assert.equal(node(t, "1").querySelector(".c8o-tree__label .c8o-tree__sr").textContent, ", Médaille", "said after the title");
	const cellIcons = icons("1", ".c8o-tree__cell .c8o-tree__cell-icon");
	assert.deepEqual(cellIcons.map((icon) => [icon.className, icon.textContent, icon.style.getPropertyValue("--c8o-tree-icon-color")]),
		[["c8o-tree__cell-icon is-text", "★", "#15803d"], ["c8o-tree__cell-icon is-image", "", ""]]);
	assert.equal(node(t, "1").querySelector(".c8o-tree__cell").textContent, "Statut: ★Étoile Vert", "the icons hidden from screen readers, their labels said");
	// a long text cut to 4 characters, a text alone; the images that could leave url() or run something left out; 4 icons at most
	assert.deepEqual(icons("2", ".c8o-tree__icon").map((icon) => icon.textContent), ["🥇🥈🥉🏅", "!"]);
	assert.equal(node(t, "2").querySelector(".c8o-tree__label .c8o-tree__sr"), null, "no label, nothing more said");
	assert.deepEqual(["assets/a.svg", "/icons/a.svg", "../a.svg", "http://x.org/a.svg", "HTTPS://x.org/a.svg", "mailto:a", "javascript:x", "data:x", "a\"b", "a'b", "a(b)", "a b", " ", 12].map((src) => t.treeIconSource(src)),
		["assets/a.svg", "/icons/a.svg", "../a.svg", "http://x.org/a.svg", "HTTPS://x.org/a.svg", "", "", "", "", "", "", "", "", ""]);
	assert.equal(t.treeIconList([1, 2, 3, 4, 5, 6]).length, 4);
	// a diagram: the icon in the head of the card, after the dot
	const d = tree({ openLevels: 0, orientation: "horizontal", nodes: nodes });
	const head = d.treeHost.nativeElement.querySelector("[data-tree-id=\"1\"] .c8o-tree__node-head");
	assert.deepEqual(Array.from(head.children).map((child) => child.className), ["c8o-tree__dot", "c8o-tree__icon is-image", "c8o-tree__title", "c8o-tree__sr"]);
	assert.match(YAML, /\.c8o-tree__icon\.is-image,\n\s+:host ::ng-deep \.c8o-tree__cell-icon\.is-image \{\n\s+background-color: var\(--c8o-tree-icon-color, currentColor\);\n\s+-webkit-mask: var\(--c8o-tree-icon-src\) center \/ contain no-repeat;/);
});

test("the wheel over the nodes scrolls them, then the page: the body never holds the scroll of the page (#2162)", () => {
	// overscroll-behavior contain on the body: in Chromium the wheel over a tree that does not scroll, or at the end of its nodes, scrolled nothing
	const body = /:host ::ng-deep \.c8o-tree__body \{([^}]*)\}/.exec(YAML);
	assert.ok(body != null, "the style of the body");
	assert.match(body[1], /overflow: auto;/);
	assert.doesNotMatch(YAML, /overscroll-behavior/);
});

test("loading and no node yet: a loading indicator, not « No items »; the nodes once given, dimmed while read again", () => {
	const t = tree({ nodes: [], loading: true });
	const loading = host(t).querySelector(".c8o-tree__loading");
	assert.ok(loading != null, "the indicator");
	assert.equal(loading.getAttribute("role"), "status");
	assert.equal(loading.textContent, "Chargement…");
	assert.ok(loading.querySelector(".c8o-tree__spinner[aria-hidden=\"true\"]") != null);
	assert.equal(host(t).querySelector(".c8o-tree__empty"), null);
	assert.ok(host(t).querySelector(".c8o-tree").classList.contains("is-waiting"));
	assert.equal(host(t).querySelector(".c8o-tree").getAttribute("aria-busy"), "true");
	// the nodes arrive
	t.nodes = ORG;
	t.loading = false;
	t.ngOnChanges({ nodes: {}, loading: {} });
	t.treeRender();
	assert.equal(host(t).querySelector(".c8o-tree__loading"), null);
	assert.ok(!host(t).querySelector(".c8o-tree").classList.contains("is-waiting"));
	assert.ok(shown(t).length > 0);
	// read again: the nodes stay, dimmed
	t.loading = true;
	t.treeRender();
	assert.ok(shown(t).length > 0 && host(t).querySelector(".c8o-tree").classList.contains("is-loading") && !host(t).querySelector(".c8o-tree").classList.contains("is-waiting"));
	// read, and no node: « No items »; the label of each language and labels.loading
	const empty = tree({ nodes: [], loading: false });
	assert.equal(host(empty).querySelector(".c8o-tree__empty").textContent, "Aucun élément");
	assert.deepEqual(["en", "es", "it", "zh"].map((locale) => host(tree({ nodes: [], loading: true, locale: locale })).querySelector(".c8o-tree__loading-text").textContent),
		["Loading…", "Cargando…", "Caricamento…", "加载中…"]);
	assert.equal(host(tree({ nodes: [], loading: "true", labels: { loading: "Lecture des indicateurs…" } })).querySelector(".c8o-tree__loading-text").textContent, "Lecture des indicateurs…");
});

/** The box of a card of a diagram: { x, y, w, h } read in its style. */
const box = (t, id) => {
	const style = node(t, id).style;
	return { x: parseFloat(style.left), y: parseFloat(style.top), w: parseFloat(style.width), h: parseFloat(style.height) };
};
const overlap = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
const noOverlap = (t) => {
	const ids = shown(t);
	for (let i = 0; i < ids.length; i++) {
		for (let j = i + 1; j < ids.length; j++) {
			assert.ok(!overlap(box(t, ids[i]), box(t, ids[j])), ids[i] + " and " + ids[j] + " overlap");
		}
	}
};

test("horizontal diagram: levels from left to right, each parent centred between its first and last child shown, no overlap, elbows", () => {
	const t = listening({ nodes: ORG, openLevels: 0, orientation: "horizontal" });
	assert.ok(host(t).querySelector(".c8o-tree").classList.contains("c8o-tree--horizontal"));
	const canvas = host(t).querySelector(".c8o-tree__canvas");
	assert.equal(canvas.getAttribute("role"), "tree");
	assert.deepEqual(shown(t), ["1", "2", "3", "4", "5", "6", "7"], "depth first, for the keyboard and screen readers");
	const b = (id) => box(t, id);
	assert.deepEqual([b("1").x, b("2").x, b("3").x, b("7").x], [16, 16 + 276, 16 + 2 * 276, 16], "220 wide, 56 between levels");
	assert.deepEqual(["3", "4", "6", "7"].map((id) => b(id).y), [16, 16 + 86, 16 + 2 * 86, 16 + 3 * 86], "the leaves stacked");
	assert.equal(b("2").y, (b("3").y + b("4").y) / 2);
	assert.equal(b("5").y, b("6").y, "one child: in line");
	assert.equal(b("1").y, (b("2").y + b("5").y) / 2, "centred on its first and last child");
	assert.equal(b("1").h, 72);
	noOverlap(t);
	assert.equal(canvas.style.width, (16 * 2 + 3 * 276 - 56) + "px");
	assert.equal(canvas.style.height, (16 * 2 + 4 * 86 - 14) + "px");
	const d = host(t).querySelector(".c8o-tree__links path").getAttribute("d");
	assert.equal((d.match(/M/g) || []).length, 5, "one elbow a child shown");
	assert.ok(d.startsWith("M236 " + (b("1").y + 36)), "from the right-middle of its parent: " + d.slice(0, 20));
	assert.equal(host(t).querySelector(".c8o-tree__links").getAttribute("aria-hidden"), "true");
	assert.equal(node(t, "2").querySelector(".c8o-tree__meta").textContent, "12 people", "a card shows its meta");
	// a closed branch: +N on its toggle, its children not drawn, the parent back on one slot
	node(t, "2").querySelector(".c8o-tree__toggle").click();
	assert.deepEqual(shown(t), ["1", "2", "5", "6", "7"]);
	const toggle = node(t, "2").querySelector(".c8o-tree__toggle");
	assert.equal(toggle.textContent, "+2");
	assert.equal(toggle.getAttribute("aria-label"), "Déplier (2 de plus)");
	assert.equal(node(t, "3"), null);
	assert.equal(t.NodeClicked.events.length, 0);
	assert.equal(box(t, "2").y, 16);
	assert.equal(box(t, "1").y, (box(t, "2").y + box(t, "5").y) / 2);
	noOverlap(t);
	assert.equal((host(t).querySelector(".c8o-tree__links path").getAttribute("d").match(/M/g) || []).length, 3);
	// a click on a card chooses it (and with clickToggles opens it)
	node(t, "2").querySelector(".c8o-tree__title").click();
	assert.equal(t.NodeClicked.events[0].id, "2");
	assert.deepEqual(shown(t), ["1", "2", "3", "4", "5", "6", "7"]);
});

test("vertical diagram: levels from top to bottom, parents centred over their children, nodeWidth, no overlap", () => {
	const wide = ORG.concat([{ id: 8, parentId: 4, title: "Lyon A" }, { id: 9, parentId: 4, title: "Lyon B" }, { id: 10, parentId: 4, title: "Lyon C" }]);
	const t = tree({ nodes: wide, openLevels: 0, orientation: "vertical", nodeWidth: 150 });
	const b = (id) => box(t, id);
	assert.equal(b("1").w, 150);
	assert.deepEqual([b("1").y, b("2").y, b("4").y, b("8").y], [16, 16 + 120, 16 + 2 * 120, 16 + 3 * 120], "72 high, 48 between levels");
	assert.deepEqual(["3", "8", "9", "10", "6", "7"].map((id) => b(id).x), [0, 1, 2, 3, 4, 5].map((slot) => 16 + slot * 168), "the leaves side by side");
	assert.equal(b("4").x, (b("8").x + b("10").x) / 2);
	assert.equal(b("2").x, (b("3").x + b("4").x) / 2);
	assert.equal(b("1").x, (b("2").x + b("5").x) / 2);
	noOverlap(t);
	const d = host(t).querySelector(".c8o-tree__links path").getAttribute("d");
	assert.ok(d.startsWith("M" + (b("1").x + 75) + " " + (16 + 72)), "from the bottom-centre of its parent: " + d.slice(0, 20));
	assert.ok(host(t).querySelector(".c8o-tree__canvas").classList.contains("is-vertical"));
	assert.equal(tree({ nodes: ORG, orientation: "vertical" }).treeState.elements.get("1").style.width, "180px", "180 by default");
});

test("under compactWidth a diagram is drawn as the list, and the list shows meta under the titles", () => {
	const t = tree({ nodes: ORG, orientation: "horizontal" }, 390);
	assert.ok(host(t).querySelector(".c8o-tree").classList.contains("is-compact"));
	assert.ok(host(t).querySelector(".c8o-tree").classList.contains("c8o-tree--list"));
	assert.equal(host(t).querySelector(".c8o-tree__canvas"), null);
	assert.ok(host(t).querySelector(".c8o-tree__list[role=tree]") != null);
	assert.equal(node(t, "2").querySelector(".c8o-tree__meta").textContent, "12 people");
	assert.ok(host(tree({ nodes: ORG, orientation: "horizontal", compactWidth: 300 }, 390)).querySelector(".c8o-tree__canvas") != null);
	assert.ok(host(tree({ nodes: ORG, orientation: "vertical" }, 0)).querySelector(".c8o-tree__canvas") != null, "a width not known yet (0) is not a phone");
});

test("nodes as a JSON string; titles with markup are shown as text, never as HTML", () => {
	const t = tree({ openLevels: 0, nodes: JSON.stringify([{ id: "x", title: "<b>Bold</b> & <img src=x onerror=alert(1)>", meta: "<i>m</i>", badge: "<u>1</u>", cells: [{ text: "<script>x</script>" }] }]), columns: "[{\"label\":\"<em>C</em>\"}]" }, 390);
	assert.equal(node(t, "x").querySelector(".c8o-tree__title").textContent, "<b>Bold</b> & <img src=x onerror=alert(1)>");
	assert.equal(host(t).querySelector("b, img, i, u, script, em"), null);
	assert.equal(node(t, "x").querySelector(".c8o-tree__meta").textContent, "<i>m</i>");
	assert.equal(host(t).querySelector(".c8o-tree__head").textContent, "<em>C</em>");
	type(t, "bold");
	assert.equal(host(t).querySelector("mark").textContent, "Bold");
	assert.equal(host(t).querySelector("b"), null);
	assert.equal(host(tree({ nodes: "not json" })).querySelector(".c8o-tree__empty").textContent, "Aucun élément");
});

test("texts in each language, labels over them, ariaLabel, loading", () => {
	const texts = (inputs) => {
		const t = tree(Object.assign({ nodes: ORG }, inputs));
		return [host(t).querySelector("[data-tree-action=\"expand\"]").textContent, host(t).querySelector(".c8o-tree__search-input").placeholder, host(t).querySelector("[role=tree]").getAttribute("aria-label")];
	};
	assert.deepEqual(texts({}), ["Tout déplier", "Rechercher", "Arborescence"], "the language of the page (fr)");
	assert.deepEqual(texts({ locale: "en-GB" }), ["Expand all", "Search", "Tree"]);
	assert.deepEqual(texts({ locale: "es" }), ["Expandir todo", "Buscar", "Árbol"]);
	assert.deepEqual(texts({ locale: "it" }), ["Espandi tutto", "Cerca", "Albero"]);
	assert.deepEqual(texts({ locale: "zh-CN" }), ["全部展开", "搜索", "树"]);
	assert.deepEqual(texts({ locale: "fr", labels: { expandAll: "Ouvrir tout", search: "Filtrer" }, ariaLabel: "Plan stratégique" }), ["Ouvrir tout", "Filtrer", "Plan stratégique"]);
	assert.deepEqual(texts({ locale: "en", labels: "{\"search\":\"Find\"}" }).slice(1, 2), ["Find"], "labels as a JSON string");
	const t = tree({ nodes: ORG, locale: "en", labels: { results: "{n} found" }, loading: true });
	type(t, "s");
	assert.equal(host(t).querySelector(".c8o-tree__count").textContent, "4 found", "Sales, Paris, Support, Desk");
	assert.ok(host(t).querySelector(".c8o-tree").classList.contains("is-loading"));
	assert.equal(host(t).querySelector("[role=tree]").getAttribute("aria-busy"), "true");
});

test("the host listens to its clicks and keys from ngAfterViewInit to ngOnDestroy", async () => {
	const t = tree({ nodes: ORG });
	node(t, "7").click();
	assert.equal(t.NodeClicked.events.length, 0, "not before ngAfterViewInit");
	t.ngAfterViewInit();
	await wait();
	node(t, "7").click();
	assert.equal(t.NodeClicked.events.length, 1);
	t.ngOnDestroy();
	node(t, "7").click();
	key(node(t, "1"), "Enter");
	assert.equal(t.NodeClicked.events.length, 1);
});

test("a few thousand nodes: read once (not again while searching), a deep chain without recursion, the search in time", () => {
	const nodes = [];
	for (let i = 0; i < 3000; i++) {
		nodes.push({ id: i, parentId: i < 30 ? null : Math.floor(i / 10), title: "Node " + i + (i % 97 == 0 ? " étoile" : ""), cells: [{ text: "" + i }] });
	}
	const t = listening({ nodes: nodes, openLevels: 0, columns: [{ label: "N" }] });
	assert.equal(shown(t).length, 3000);
	const model = t.treeModel;
	type(t, "ETOILE");
	assert.equal(t.treeModel, model, "the nodes are not read again for a search");
	assert.equal(host(t).querySelector(".c8o-tree__count").textContent, "31 résultats");
	assert.equal(host(t).querySelectorAll("mark").length, 31);
	const chain = [];
	for (let i = 0; i < 5000; i++) {
		chain.push({ id: i, parentId: i - 1, title: "Level " + i });
	}
	const deep = tree({ nodes: chain, openLevels: 0, orientation: "horizontal" }, 1000);
	assert.equal(shown(deep).length, 5000);
	assert.equal(node(deep, "4999").getAttribute("aria-level"), "5000");
});
