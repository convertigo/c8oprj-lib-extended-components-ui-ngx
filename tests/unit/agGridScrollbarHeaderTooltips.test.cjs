// Unit tests of the agGrid inputs visibleHorizontalScrollbar and headerTooltips, both off by default: the methods of the YAML
// (scriptContent) transpiled and run in Node on fake elements, and the template, the inputs and the style read in the YAML.
// Needs typescript, given by NODE_PATH: NODE_PATH=<node_modules> node --test tests/unit/*.test.cjs
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const ts = require("typescript");

const YAML = fs.readFileSync(path.join(__dirname, "..", "..", "_c8oProject", "mobileSharedComponents", "agGrid.yaml"), "utf8");
const code = (() => {
	const lines = YAML.split("\n");
	let i = lines.indexOf("      →: |") + 1;
	const body = [];
	while (i < lines.length && lines[i].startsWith("        ")) {
		body.push(lines[i].substring(8));
		i++;
	}
	const text = body.join("\n");
	return text.substring(1, text.length - 1).replace(/''/g, "'");
})();

function method(name) {
	const start = code.indexOf("\t" + name + "(");
	assert.notEqual(start, -1, name);
	let index = code.indexOf("{", start) + 1;
	for (let depth = 1; depth > 0; index++) {
		if (code[index] == "{") depth++;
		else if (code[index] == "}") depth--;
	}
	return code.substring(start, index);
}
const METHODS = ["isAgGridTruncateText", "isAgGridVisibleHorizontalScrollbar", "isAgGridHeaderTooltips", "isAgGridHeaderElement",
	"isAgGridPreviewOn", "getAgGridHeaderPreviewContent", "getAgGridHeaderOwnTooltip", "getAgGridCellPreviewContent",
	"showAgGridCellPreview", "hideAgGridCellPreview", "listenAgGridCellPreview"];
const Grid = eval("(" + ts.transpileModule("class Grid {\n" + METHODS.map(method).join("\n") + "\n}",
	{ compilerOptions: { target: ts.ScriptTarget.ES2020 } }).outputText.replace(/;\s*$/, "") + ")");

// A fake document: the tooltip is an element of its body
const appended = [];
global.window = { innerWidth: 1200, innerHeight: 800 };
global.document = {
	body: { appendChild: (e) => { e.parentNode = global.document.body; appended.push(e); } },
	createElement: () => {
		const attributes = {};
		return {
			style: {}, parentNode: null, textContent: "",
			setAttribute: (k, v) => { attributes[k] = v; }, getAttribute: (k) => attributes[k] ?? null,
			getBoundingClientRect: () => ({ left: 0, top: 0, right: 120, bottom: 30, width: 120, height: 30 }),
			remove() { this.parentNode = null; }
		};
	},
	addEventListener: () => {}, removeEventListener: () => {}
};

// A fake element: its classes, its children by selector, its attributes, its box
function element(classes, { children = {}, attributes = {}, scrollWidth = 0, clientWidth = 0, text = "" } = {}) {
	const el = {
		classList: { contains: (c) => classes.includes(c) },
		className: classes.join(" "),
		scrollWidth, clientWidth, textContent: text,
		querySelector: (selector) => children[selector] ?? null,
		getAttribute: (k) => (k in attributes ? attributes[k] : null),
		setAttribute: (k, v) => { attributes[k] = v; },
		removeAttribute: (k) => { delete attributes[k]; },
		matches: () => false,
		contains: (other) => other === el,
		closest: () => el,
		getBoundingClientRect: () => ({ left: 10, top: 10, right: 160, bottom: 50, width: 150, height: 40 }),
		attributes
	};
	return el;
}
function header(label, { cut = true, colId = "Name", group = false, line = false } = {}) {
	const text = element([line ? "aggrid-header-line" : group ? "ag-header-group-text" : "ag-header-cell-text"], { scrollWidth: cut ? 180 : 80, clientWidth: 80, text: label });
	const selector = line ? ".aggrid-header-line" : group ? ".ag-header-group-text" : ".ag-header-cell-text";
	return element([group ? "ag-header-group-cell" : "ag-header-cell"], { children: { [selector]: text }, attributes: { "col-id": colId } });
}
function grid(inputs = {}) {
	const g = new Grid();
	Object.assign(g, { agGridCellPreview: null, agGridCellPreviewCell: null, agGridCellPreviewSource: "", agGridCellPreviewTimer: null,
		agGridCellPreviewPointer: "", agGridCellPreviewId: "aggrid-cell-preview-test", api: null }, inputs);
	g.agGridCellPreviewOnScroll = () => g.hideAgGridCellPreview();
	return g;
}

test("visibleHorizontalScrollbar and headerTooltips: off unless true", () => {
	for (const off of [undefined, null, false, "false", 0, "yes"]) {
		const g = grid({ visibleHorizontalScrollbar: off, headerTooltips: off });
		assert.equal(g.isAgGridVisibleHorizontalScrollbar(), false, String(off));
		assert.equal(g.isAgGridHeaderTooltips(), false, String(off));
	}
	for (const on of [true, "true"]) {
		const g = grid({ visibleHorizontalScrollbar: on, headerTooltips: on });
		assert.equal(g.isAgGridVisibleHorizontalScrollbar(), true);
		assert.equal(g.isAgGridHeaderTooltips(), true);
	}
});

test("headerTooltips: the whole label of a cut header, nothing for a label shown whole", () => {
	const g = grid({ headerTooltips: true });
	assert.equal(g.getAgGridCellPreviewContent(header("  Amount of the last invoice  ")), "Amount of the last invoice");
	assert.equal(g.getAgGridCellPreviewContent(header("Amount", { cut: false })), null);
	assert.equal(g.getAgGridCellPreviewContent(header("Budget of the region", { group: true })), "Budget of the region", "a group of columns");
	assert.equal(g.getAgGridCellPreviewContent(header("Label of a header component", { line: true })), "Label of a header component");
	assert.equal(g.getAgGridCellPreviewContent(header("   ")), null);
	assert.equal(g.getAgGridHeaderPreviewContent(element(["ag-header-cell", "ag-floating-filter"])), null, "a floating filter has no label");
});

test("headerTooltips: a column or a group with a headerTooltip of its own keeps the tooltip of AG Grid", () => {
	const defs = { Name: { headerTooltip: "Own tooltip" }, Rate: { headerTooltip: " " }, Other: {} };
	const api = { getColumn: (id) => (defs[id] ? { getColDef: () => defs[id] } : null), getColumnGroup: (id) => (id == "g1" ? { getColGroupDef: () => ({ headerTooltip: "Group tooltip" }) } : null) };
	const g = grid({ headerTooltips: true, api });
	assert.equal(g.getAgGridHeaderPreviewContent(header("Name of the customer", { colId: "Name" })), null);
	assert.equal(g.getAgGridHeaderPreviewContent(header("Rate of the month", { colId: "Rate" })), "Rate of the month", "a blank headerTooltip is none");
	assert.equal(g.getAgGridHeaderPreviewContent(header("Other column label", { colId: "Other" })), "Other column label");
	assert.equal(g.getAgGridHeaderPreviewContent(header("Group label", { colId: "g1", group: true })), null);
	assert.equal(g.getAgGridHeaderPreviewContent(header("Group two label", { colId: "g2", group: true })), "Group two label");
	g.api = { getColumn: () => { throw new Error("destroyed"); } };
	assert.equal(g.getAgGridHeaderPreviewContent(header("Name of the customer")), "Name of the customer", "an api that throws: no own tooltip");
});

test("headerTooltips and truncateText are independent: a header follows headerTooltips, a cell truncateText", () => {
	const cell = element(["ag-cell"]);
	const head = header("x");
	assert.equal(grid({ headerTooltips: true }).isAgGridPreviewOn(head), true);
	assert.equal(grid({ headerTooltips: true }).isAgGridPreviewOn(cell), false);
	assert.equal(grid({ truncateText: true }).isAgGridPreviewOn(head), false);
	assert.equal(grid({ truncateText: true }).isAgGridPreviewOn(cell), true);
	// a cut header while headerTooltips is false shows nothing, even with truncateText
	const g = grid({ truncateText: true });
	g.showAgGridCellPreview(header("Amount of the last invoice"), "hover");
	assert.equal(g.agGridCellPreviewCell, null);
});

test("headerTooltips: the tooltip of a cut header, described by it, hidden again", () => {
	const g = grid({ headerTooltips: true });
	const head = header("Amount of the last invoice");
	g.showAgGridCellPreview(head, "hover");
	assert.equal(g.agGridCellPreview.textContent, "Amount of the last invoice");
	assert.equal(g.agGridCellPreview.getAttribute("role"), "tooltip");
	assert.equal(g.agGridCellPreview.style.display, "block");
	assert.equal(head.getAttribute("aria-describedby"), "aggrid-cell-preview-test");
	assert.equal(g.agGridCellPreviewCell, head);
	g.hideAgGridCellPreview();
	assert.equal(g.agGridCellPreview.style.display, "none");
	assert.equal(head.getAttribute("aria-describedby"), null);
});

test("headerTooltips: hover (300 ms) and keyboard focus show it, a button down or a press does not keep it", (t) => {
	t.mock.timers.enable({ apis: ["setTimeout"] });
	const handlers = {};
	const host = { addEventListener: (type, fn) => { handlers[type] = fn; } };
	const g = grid({ headerTooltips: true });
	g.listenAgGridCellPreview(host);
	const head = header("Amount of the last invoice");
	head.closest = () => head;
	const target = { closest: () => head };
	handlers.mouseover({ target, buttons: 1 });
	t.mock.timers.tick(400);
	assert.equal(g.agGridCellPreviewCell, null, "a column dragged or resized shows no tooltip");
	handlers.mouseover({ target, buttons: 0 });
	t.mock.timers.tick(299);
	assert.equal(g.agGridCellPreviewCell, null);
	t.mock.timers.tick(1);
	assert.equal(g.agGridCellPreviewCell, head);
	assert.equal(g.agGridCellPreviewSource, "hover");
	handlers.pointerdown({ pointerType: "mouse" });
	assert.equal(g.agGridCellPreviewCell, null, "a press on the header (sort, drag) hides it");
	head.matches = (selector) => selector == ":focus-visible";
	handlers.focusin({ target });
	assert.equal(g.agGridCellPreviewCell, head);
	assert.equal(g.agGridCellPreviewSource, "focus");
	handlers.focusout({ target, relatedTarget: null });
	assert.equal(g.agGridCellPreviewCell, null);
	// headerTooltips false: nothing on a header
	g.headerTooltips = false;
	handlers.mouseover({ target, buttons: 0 });
	t.mock.timers.tick(400);
	assert.equal(g.agGridCellPreviewCell, null);
});

test("visibleHorizontalScrollbar: its class on the wrapper of the grid, the style of a classic bar", () => {
	assert.match(YAML, /↓AttrVisibleHorizontalScrollbar \[ngx\.components\.UIAttribute-\d+\]: \n\s+attrName: '\[class\.aggrid-visible-hscroll\]'\n(?:.*\n){3}.*MobileSmartSourceType: script:this\.isAgGridVisibleHorizontalScrollbar\(\)\n/);
	const start = YAML.indexOf("&.aggrid-visible-hscroll ::ng-deep {");
	assert.notEqual(start, -1);
	const block = YAML.substring(start, YAML.indexOf("\n              '\n", start));
	assert.match(block, /\.ag-body-horizontal-scroll\.ag-scrollbar-invisible \{\n\s+position: relative;\n\s+bottom: auto;/, "under the rows, not over the last one");
	assert.match(block, /\.ag-body-horizontal-scroll\.ag-scrollbar-invisible\.ag-apple-scrollbar \{\n\s+opacity: 1;\n\s+visibility: visible;/, "macOS: shown without hover");
	assert.match(block, /scrollbar-color: var\(--aggrid-scrollbar-thumb-color, [^)]+\)\) var\(--aggrid-scrollbar-track-color, [^)]+\)\);/, "colors of its own over a style of the page");
	const webkit = block.substring(block.indexOf("@supports selector(::-webkit-scrollbar) {"));
	assert.match(webkit, /scrollbar-color: auto;/, "Chromium draws ::-webkit-scrollbar only while scrollbar-color is auto");
	assert.match(webkit, /&::-webkit-scrollbar \{\n\s+height: var\(--aggrid-scrollbar-size, 12px\);/);
	assert.match(webkit, /\.ag-body-horizontal-scroll-viewport::-webkit-scrollbar-thumb \{\n\s+background-color: var\(--aggrid-scrollbar-thumb-color,/);
	assert.match(webkit, /max-height: var\(--aggrid-scrollbar-size, 12px\) !important;/, "the bar as high as its scrollbar");
});

test("the two inputs are declared off by default and documented", () => {
	assert.match(YAML, /↓visibleHorizontalScrollbar \[ngx\.components\.UICompVariable-\d+\]: \n  comment: '<p>boolean: false \(default\) or true\.[^\n]*\n  value: false\n/);
	assert.match(YAML, /↓headerTooltips \[ngx\.components\.UICompVariable-\d+\]: \n  comment: '<p>boolean: false \(default\) or true\.[^\n]*\n  value: false\n/);
	assert.match(YAML, /visibleHorizontalScrollbar keeps a classic horizontal scrollbar/, "described with the display options");
	assert.doesNotMatch(YAML, /\n\n/);
});
