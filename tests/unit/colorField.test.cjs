// Unit tests of the shared component colorField: the code of its YAML (scriptContent) transpiled and run in Node, drawn in a
// jsdom element (its ViewChild cfHost), the Angular parts replaced by stubs, and its inputs, events and style read in the
// YAML. Needs typescript and jsdom, given by NODE_PATH (the node_modules of a built NGX application that has them):
// NODE_PATH=<node_modules> node --test tests/unit/*.test.cjs
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const ts = require("typescript");
const { JSDOM } = require("jsdom");

const dom = new JSDOM("<!doctype html><html lang=\"fr\"><body></body></html>");
const { document } = dom.window;

const YAML = fs.readFileSync(path.join(__dirname, "..", "..", "_c8oProject", "mobileSharedComponents", "colorField.yaml"), "utf8");
const code = (() => {
	const lines = YAML.split("\n");
	let i = lines.indexOf("      →: |") + 1;
	const body = [];
	while (i < lines.length && lines[i].startsWith("        ")) {
		body.push(lines[i].substring(8));
		i++;
	}
	const text = body.join("\n");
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

const source = ts.transpileModule("class ColorField {\n" + section("CompDeclaration") + "\n" +
	"ngOnChanges(changes) {\n" + section("CompChanges") + "\n}\n" +
	"ngAfterViewInit() {\n" + section("CompAfterViewInit") + "\n}\n" +
	"ngOnDestroy() {\n" + section("CompFinalization") + "\n}\n" +
	section("CompFunction") + "\n}\nmodule.exports = ColorField;", { compilerOptions: { target: ts.ScriptTarget.ES2020, module: ts.ModuleKind.CommonJS } }).outputText;
const sandbox = { module: { exports: {} }, document, window: dom.window, navigator: dom.window.navigator, Math, JSON, Array, Object, console };
require("node:vm").runInNewContext(source, sandbox);
const ColorField = sandbox.module.exports;

const THEME = { label: "Couleurs du thème", colors: [{ value: "#2563eb", label: "Principale" }, { value: "#15803D", label: "Succès" }] };
const PROPOSED = { label: "Couleurs proposées", colors: ["#F97316", "#facc15", "f97316", "#zzz", ""] };

/** A field with its inputs (the defaults of the YAML otherwise), drawn in a host of the page. */
function field(inputs = {}) {
	const field = new ColorField();
	Object.assign(field, { value: undefined, swatches: [], allowCustom: true, readonly: false, disabled: false, invalid: false, placeholder: undefined, ariaLabel: undefined, locale: undefined, labels: {} }, inputs);
	field.ValueChange = new Emitter();
	const host = document.createElement("div");
	document.body.appendChild(host);
	field.cfHost = { nativeElement: host };
	field.ngAfterViewInit();
	return field;
}
const host = (field) => field.cfHost.nativeElement;
const $ = (field, selector) => host(field).querySelector(selector);
const $$ = (field, selector) => Array.from(host(field).querySelectorAll(selector));
// the events built in the context of the code, compared as data
const plain = (value) => JSON.parse(JSON.stringify(value));
const key = (target, name) => target.dispatchEvent(new dom.window.KeyboardEvent("keydown", { key: name, bubbles: true, cancelable: true }));
const type = (field, text) => {
	const input = $(field, ".c8o-cf__code");
	input.focus();
	input.value = text;
	input.dispatchEvent(new dom.window.Event("input", { bubbles: true }));
	return input;
};
const enter = (input) => input.dispatchEvent(new dom.window.Event("change", { bubbles: true }));

test("the YAML declares the inputs, the event and the host the code uses", () => {
	for (const input of ["value", "swatches", "allowCustom", "readonly", "disabled", "invalid", "placeholder", "ariaLabel", "locale", "labels"]) {
		assert.match(YAML, new RegExp("\\n↓" + input + " \\[ngx\\.components\\.UICompVariable-\\d+\\]: \\n"), input);
	}
	assert.match(YAML, /\n↓ValueChange \[ngx\.components\.UICompEvent-\d+\]: \n  attrName: ValueChange\n/);
	assert.match(YAML, /\n  identifier: cfHost\n  tagName: div\n/);
	assert.doesNotMatch(code, /innerHTML|insertAdjacentHTML|outerHTML/, "drawn as text, never as HTML");
	assert.ok(!YAML.trimEnd().split("\n").some((line) => line === ""), "no unindented empty line");
	assert.ok(YAML.split("\n").filter((line) => line.startsWith("↓")).every((line) => line.endsWith(": ")), "each header keeps its trailing space");
	const registry = fs.readFileSync(path.join(__dirname, "..", "..", "_c8oProject", "mobileApplication.yaml"), "utf8");
	assert.match(registry, /\n↓colorField \[ngx\.components\.UISharedRegularComponent-\d+\]: 🗏 mobileSharedComponents\/colorField\.yaml\n/);
});

test("a code is read as #RRGGBB: short or long, with or without #, in any case; anything else is not a color", () => {
	const cf = field();
	assert.equal(cf.cfNormalize("#2563eb"), "#2563EB");
	assert.equal(cf.cfNormalize(" 2563EB "), "#2563EB");
	assert.equal(cf.cfNormalize("#abc"), "#AABBCC");
	assert.equal(cf.cfNormalize("F0a"), "#FF00AA");
	assert.equal(cf.cfNormalize(""), "");
	assert.equal(cf.cfNormalize(null), "");
	for (const other of ["#12G", "red", "rgb(1,2,3)", "#2563EB80", "#2563E", "##2563EB"]) {
		assert.equal(cf.cfNormalize(other), null, other);
	}
});

test("an empty field shows its checkered color and its placeholder in the language of the page", () => {
	const cf = field();
	assert.ok($(cf, ".c8o-cf__chip").classList.contains("is-empty"));
	assert.equal($(cf, ".c8o-cf__code").value, "");
	assert.equal($(cf, ".c8o-cf__code").placeholder, "Choisir une couleur");
	assert.equal($(cf, ".c8o-cf__swatch").getAttribute("aria-label"), "Afficher les couleurs");
	assert.equal($(cf, ".c8o-cf__swatch").getAttribute("aria-expanded"), "false");
	assert.ok($(cf, ".c8o-cf__pop").hidden, "the colors are not shown");
	const en = field({ locale: "en-GB", placeholder: "Pick the color of the activity" });
	assert.equal($(en, ".c8o-cf__code").placeholder, "Pick the color of the activity");
	assert.equal($(en, ".c8o-cf__swatch").getAttribute("aria-label"), "Show the colors");
	const labelled = field({ labels: { open: "Ouvrir la palette" } });
	assert.equal($(labelled, ".c8o-cf__swatch").getAttribute("aria-label"), "Ouvrir la palette");
});

test("a value shows its color and its code #RRGGBB", () => {
	const cf = field({ value: "#0e7490" });
	assert.equal($(cf, ".c8o-cf__code").value, "#0E7490");
	assert.ok(!$(cf, ".c8o-cf__chip").classList.contains("is-empty"));
	assert.equal($(cf, ".c8o-cf__chip").style.background, "rgb(14, 116, 144)");
	cf.value = "not a color";
	cf.ngOnChanges({ value: {} });
	assert.equal($(cf, ".c8o-cf__code").value, "", "a value that is not a color shows as empty");
});

test("the colors offered: groups with their titles, a color once, codes only, the chosen one pressed", () => {
	const cf = field({ value: "#F97316", swatches: [THEME, PROPOSED] });
	$(cf, ".c8o-cf__swatch").click();
	assert.equal($(cf, ".c8o-cf__swatch").getAttribute("aria-expanded"), "true");
	assert.ok(!$(cf, ".c8o-cf__pop").hidden);
	assert.deepEqual($$(cf, ".c8o-cf__group-label").map((e) => e.textContent), ["Couleurs du thème", "Couleurs proposées"]);
	assert.deepEqual($$(cf, ".c8o-cf__option").map((e) => e.getAttribute("data-color")), ["#2563EB", "#15803D", "#F97316", "#FACC15"]);
	assert.deepEqual($$(cf, ".c8o-cf__option").map((e) => e.getAttribute("aria-label")), ["Principale #2563EB", "Succès #15803D", "#F97316", "#FACC15"]);
	assert.deepEqual($$(cf, ".c8o-cf__option").map((e) => e.getAttribute("aria-pressed")), ["false", "false", "true", "false"]);
	assert.equal(document.activeElement, $$(cf, ".c8o-cf__option")[2], "the keyboard goes to the color chosen");
	const list = field({ swatches: "[\"#111827\", {\"color\": \"#64748B\", \"name\": \"Ardoise\"}]" });
	assert.deepEqual(plain(list.cfGroups()), [{ label: "", colors: [{ value: "#111827", label: "" }, { value: "#64748B", label: "Ardoise" }] }], "a plain list in a JSON text is one group");
});

test("a color offered chosen: the value, ValueChange, the colors closed and the keyboard back on the button", () => {
	const cf = field({ swatches: [THEME, PROPOSED] });
	$(cf, ".c8o-cf__swatch").click();
	$$(cf, ".c8o-cf__option")[1].click();
	assert.deepEqual(plain(cf.ValueChange.events), [{ value: "#15803D", source: "swatch" }]);
	assert.equal(cf.value, "#15803D");
	assert.equal($(cf, ".c8o-cf__code").value, "#15803D");
	assert.ok($(cf, ".c8o-cf__pop").hidden);
	assert.equal(document.activeElement, $(cf, ".c8o-cf__swatch"));
	$(cf, ".c8o-cf__swatch").click();
	$$(cf, ".c8o-cf__option")[1].click();
	assert.equal(cf.ValueChange.events.length, 1, "the same color again changes nothing");
});

test("a code typed becomes the value when it is entered, as #RRGGBB; a wrong code shows the error and keeps the value", () => {
	const cf = field({ value: "#2563EB" });
	const input = type(cf, "#12G");
	assert.equal(cf.ValueChange.events.length, 0, "nothing while typing");
	enter(input);
	assert.equal(cf.ValueChange.events.length, 0);
	assert.equal(cf.value, "#2563EB", "the value is kept");
	assert.equal(input.value, "#12G", "the text typed is kept to be corrected");
	assert.ok(host(cf).querySelector(".c8o-cf").classList.contains("is-typed-invalid"));
	assert.ok(!$(cf, ".c8o-cf__error").hidden);
	assert.equal($(cf, ".c8o-cf__error").textContent, "Code couleur attendu : #RRGGBB (ex. #2563EB)");
	assert.equal(input.getAttribute("aria-invalid"), "true");
	assert.equal(input.getAttribute("aria-describedby"), $(cf, ".c8o-cf__error").id);
	type(cf, "0e7");
	assert.ok($(cf, ".c8o-cf__error").hidden, "the error goes as soon as the code is a color");
	key(input, "Enter");
	assert.deepEqual(plain(cf.ValueChange.events), [{ value: "#00EE77", source: "typed" }]);
	assert.equal(input.value, "#00EE77");
	type(cf, "");
	enter(input);
	assert.deepEqual(plain(cf.ValueChange.events[1]), { value: "", source: "typed" }, "an empty code empties the field");
});

test("the page giving a value again wins over a wrong code typed", () => {
	const cf = field({ value: "#2563EB" });
	enter(type(cf, "bleu"));
	assert.ok(!$(cf, ".c8o-cf__error").hidden);
	cf.value = "#B91C1C";
	cf.ngOnChanges({ value: {} });
	assert.ok($(cf, ".c8o-cf__error").hidden);
	assert.equal($(cf, ".c8o-cf__code").value, "#B91C1C");
});

test("the picker of the device: its color shown while it moves, the value when it is chosen; one step away when empty", () => {
	const cf = field({ swatches: [THEME] });
	const native = $(cf, ".c8o-cf__native");
	assert.equal(native.getAttribute("type"), "color");
	assert.equal(native.value, "#000001", "a black chosen in an empty field is sent by the browser");
	assert.equal($(cf, ".c8o-cf__other-label").textContent, "Autre couleur");
	native.value = "#8b5cf6";
	native.dispatchEvent(new dom.window.Event("input", { bubbles: true }));
	assert.equal(cf.ValueChange.events.length, 0);
	assert.equal($(cf, ".c8o-cf__chip").style.background, "rgb(139, 92, 246)");
	native.dispatchEvent(new dom.window.Event("change", { bubbles: true }));
	assert.deepEqual(plain(cf.ValueChange.events), [{ value: "#8B5CF6", source: "custom" }]);
	assert.equal(native.value, "#8b5cf6");
});

test("the picker of the device left by a click outside (no change event): the color it showed is chosen", () => {
	const cf = field({ value: "#2563EB", swatches: [THEME] });
	$(cf, ".c8o-cf__swatch").click();
	const native = $(cf, ".c8o-cf__native");
	native.value = "#8b5cf6";
	native.dispatchEvent(new dom.window.Event("input", { bubbles: true }));
	assert.equal(cf.cfNativePending, "#8B5CF6");
	cf.ngOnChanges({ swatches: {} });
	assert.equal(native.value, "#8b5cf6", "drawn again for another input, the picker keeps the color it shows");
	assert.equal($(cf, ".c8o-cf__chip").style.background, "rgb(139, 92, 246)", "and the field shows it");
	document.body.dispatchEvent(new dom.window.MouseEvent("mousedown", { bubbles: true }));
	assert.ok($(cf, ".c8o-cf__pop").hidden);
	assert.deepEqual(plain(cf.ValueChange.events), [{ value: "#8B5CF6", source: "custom" }]);
	assert.equal(cf.value, "#8B5CF6");
	assert.equal($(cf, ".c8o-cf__code").value, "#8B5CF6");
	assert.equal(cf.cfNativePending, null);
	native.dispatchEvent(new dom.window.Event("change", { bubbles: true }));
	assert.equal(cf.ValueChange.events.length, 1, "a change event coming after changes nothing more");
});

test("the picker of the device: its color chosen when it loses the focus, by Escape, not after a color offered or once destroyed", () => {
	const cf = field({ swatches: [THEME] });
	const native = $(cf, ".c8o-cf__native");
	$(cf, ".c8o-cf__swatch").click();
	native.value = "#123456";
	native.dispatchEvent(new dom.window.Event("input", { bubbles: true }));
	native.dispatchEvent(new dom.window.FocusEvent("blur"));
	assert.deepEqual(plain(cf.ValueChange.events), [{ value: "#123456", source: "custom" }]);
	assert.ok(!$(cf, ".c8o-cf__pop").hidden, "the colors stay shown");
	native.value = "#654321";
	native.dispatchEvent(new dom.window.Event("input", { bubbles: true }));
	key($(cf, ".c8o-cf__option"), "Escape");
	assert.deepEqual(plain(cf.ValueChange.events[1]), { value: "#654321", source: "custom" });
	$(cf, ".c8o-cf__swatch").click();
	native.value = "#abcdef";
	native.dispatchEvent(new dom.window.Event("input", { bubbles: true }));
	$$(cf, ".c8o-cf__option")[0].click();
	assert.deepEqual(plain(cf.ValueChange.events.slice(2)), [{ value: "#2563EB", source: "swatch" }], "a color offered chosen after wins");
	assert.equal(native.value, "#2563eb");
	$(cf, ".c8o-cf__swatch").click();
	native.value = "#fedcba";
	native.dispatchEvent(new dom.window.Event("input", { bubbles: true }));
	cf.ngOnDestroy();
	assert.equal(cf.ValueChange.events.length, 3, "destroyed: nothing is sent");
});

test("the colors are shown over the page: fixed under their field, above it when there is no room below, inside the window", () => {
	const cf = field({ swatches: [THEME, PROPOSED] });
	const built = cf.cfBuilt;
	const rect = (left, top, width, height) => () => ({ left, top, width, height, right: left + width, bottom: top + height, x: left, y: top });
	const view = { left: 0, top: 0, width: 400, height: 800 };
	cf.cfViewport = () => view;
	let popRect = null;
	built.pop.getBoundingClientRect = () => popRect || { left: parseFloat(built.pop.style.left), top: parseFloat(built.pop.style.top) };
	let height = 300;
	Object.defineProperty(built.pop, "offsetHeight", { configurable: true, get: () => height });
	// a field at the top of a phone: under it, as wide as the field, inside the window
	built.field.getBoundingClientRect = rect(20, 100, 360, 40);
	$(cf, ".c8o-cf__swatch").click();
	assert.equal(built.pop.style.position, "fixed");
	assert.equal(built.pop.style.top, "146px");
	assert.equal(built.pop.style.left, "20px");
	assert.equal(built.pop.style.width, "360px");
	assert.equal(built.pop.style.maxHeight, "");
	assert.ok(!built.root.classList.contains("is-above"));
	// a narrow field near the right edge: 260 px wide, moved back into the window
	built.field.getBoundingClientRect = rect(300, 100, 90, 40);
	cf.cfPlace();
	assert.equal(built.pop.style.width, "260px");
	assert.equal(built.pop.style.left, "132px");
	// a field at the bottom: above it
	built.field.getBoundingClientRect = rect(20, 700, 360, 40);
	cf.cfPlace();
	assert.ok(built.root.classList.contains("is-above"));
	assert.equal(built.pop.style.top, (700 - 6 - 300) + "px");
	// too tall for both sides: on the larger one, scrolling
	height = 900;
	built.field.getBoundingClientRect = rect(20, 300, 360, 40);
	cf.cfPlace();
	assert.ok(!built.root.classList.contains("is-above"));
	assert.equal(built.pop.style.maxHeight, (800 - 8 - 6 - 340) + "px");
	// an ancestor with a transform moves fixed elements: made up for
	height = 300;
	built.field.getBoundingClientRect = rect(20, 100, 360, 40);
	popRect = { left: 70, top: 196 };
	cf.cfPlace();
	assert.equal(built.pop.style.left, "-30px");
	assert.equal(built.pop.style.top, "96px");
	assert.match(YAML, /\.c8o-cf__pop \{\n {12}position: fixed;\n {12}z-index: 1000;/, "out of the flow of the page");
});

test("while shown, the colors follow their field frame by frame, out of the zone of Angular, and stop when closed", () => {
	const cf = field({ swatches: [THEME] });
	const frames = [];
	const ran = [];
	const saved = { raf: dom.window.requestAnimationFrame, caf: dom.window.cancelAnimationFrame, zone: dom.window.Zone };
	dom.window.requestAnimationFrame = (callback) => frames.push(callback);
	dom.window.cancelAnimationFrame = (id) => { frames[id - 1] = null; };
	dom.window.Zone = { root: { run: (fn) => { ran.push(true); return fn(); } } };
	try {
		let top = 100;
		cf.cfBuilt.field.getBoundingClientRect = () => ({ left: 0, top, width: 300, height: 40, right: 300, bottom: top + 40 });
		cf.cfBuilt.pop.getBoundingClientRect = () => ({ left: parseFloat(cf.cfBuilt.pop.style.left), top: parseFloat(cf.cfBuilt.pop.style.top) });
		$(cf, ".c8o-cf__swatch").click();
		assert.equal(frames.length, 1);
		assert.equal(ran.length, 1, "scheduled in the root zone");
		const placed = cf.cfBuilt.placed;
		frames[0]();
		assert.equal(cf.cfBuilt.placed, placed, "nothing moved: not placed again");
		top = 40;
		frames[1]();
		assert.notEqual(cf.cfBuilt.placed, placed, "the field moved: placed again");
		assert.equal(cf.cfBuilt.pop.style.top, "86px");
		document.body.dispatchEvent(new dom.window.MouseEvent("mousedown", { bubbles: true }));
		assert.equal(cf.cfFrame, null);
		assert.equal(frames[2], null, "its frame is cancelled");
	}
	finally {
		dom.window.requestAnimationFrame = saved.raf;
		dom.window.cancelAnimationFrame = saved.caf;
		dom.window.Zone = saved.zone;
	}
});

test("Clear empties the field, shown only when it has a color", () => {
	const cf = field({ value: "#2563EB", swatches: [THEME] });
	$(cf, ".c8o-cf__swatch").click();
	assert.ok(!$(cf, ".c8o-cf__clear").hidden);
	assert.equal($(cf, ".c8o-cf__clear").textContent, "Effacer");
	$(cf, ".c8o-cf__clear").click();
	assert.deepEqual(plain(cf.ValueChange.events), [{ value: "", source: "clear" }]);
	assert.ok($(cf, ".c8o-cf__pop").hidden);
	assert.equal(document.activeElement, $(cf, ".c8o-cf__code"));
	$(cf, ".c8o-cf__swatch").click();
	assert.ok($(cf, ".c8o-cf__clear").hidden);
});

test("allowCustom false: no picker of the device, the code cannot be typed and a click on it shows the colors", () => {
	const cf = field({ allowCustom: false, swatches: [PROPOSED] });
	const input = $(cf, ".c8o-cf__code");
	assert.ok(input.readOnly);
	assert.ok($(cf, ".c8o-cf__other").hidden);
	input.click();
	assert.ok(!$(cf, ".c8o-cf__pop").hidden);
	enter(type(cf, "#000000"));
	assert.equal(cf.ValueChange.events.length, 0, "a code is not taken from a read-only text");
	assert.equal(field({ allowCustom: "false" }).cfBuilt.input.readOnly, true, "false given as a text");
});

test("the keyboard: Down opens the colors, the arrows, Home and End move, Escape closes them back on the button", () => {
	const cf = field({ swatches: [THEME, PROPOSED] });
	const input = $(cf, ".c8o-cf__code");
	input.focus();
	key(input, "ArrowDown");
	const options = $$(cf, ".c8o-cf__option");
	assert.equal(document.activeElement, options[0]);
	key(options[0], "ArrowRight");
	assert.equal(document.activeElement, options[1]);
	key(options[1], "End");
	assert.equal(document.activeElement, options[3]);
	key(options[3], "ArrowDown");
	assert.equal(document.activeElement, options[3], "the last one stays");
	key(options[3], "Home");
	assert.equal(document.activeElement, options[0]);
	key(options[0], "ArrowLeft");
	assert.equal(document.activeElement, options[0]);
	key(options[0], "Escape");
	assert.ok($(cf, ".c8o-cf__pop").hidden);
	assert.equal(document.activeElement, $(cf, ".c8o-cf__swatch"));
});

test("a click outside or the keyboard leaving the field closes the colors", () => {
	const cf = field({ swatches: [THEME] });
	$(cf, ".c8o-cf__swatch").click();
	$(cf, ".c8o-cf__option").dispatchEvent(new dom.window.MouseEvent("mousedown", { bubbles: true }));
	assert.ok(!$(cf, ".c8o-cf__pop").hidden, "a click inside keeps them");
	document.body.dispatchEvent(new dom.window.MouseEvent("mousedown", { bubbles: true }));
	assert.ok($(cf, ".c8o-cf__pop").hidden);
	assert.equal(cf.cfOutsideListener, null, "the listener of the page is removed");
	$(cf, ".c8o-cf__swatch").click();
	const outside = document.createElement("button");
	document.body.appendChild(outside);
	$(cf, ".c8o-cf__option").dispatchEvent(new dom.window.FocusEvent("focusout", { bubbles: true, relatedTarget: outside }));
	assert.ok($(cf, ".c8o-cf__pop").hidden);
	$(cf, ".c8o-cf__swatch").click();
	cf.ngOnDestroy();
	assert.equal(cf.cfOutsideListener, null, "destroyed open: its listener goes");
});

test("read-only and disabled show the color and its code, without button; empty: no color", () => {
	const ro = field({ value: "#0E7490", readonly: true, ariaLabel: "Couleur de l'activité" });
	assert.equal($$(ro, "button").length, 0);
	assert.equal($$(ro, "input").length, 0);
	assert.equal($(ro, ".c8o-cf__value").textContent, "#0E7490");
	assert.equal($(ro, ".c8o-cf").getAttribute("aria-label"), "Couleur de l'activité: #0E7490");
	assert.equal($(ro, ".c8o-cf__chip").style.background, "rgb(14, 116, 144)");
	const off = field({ disabled: "true" });
	assert.ok($(off, ".c8o-cf").classList.contains("is-disabled"));
	assert.equal($(off, ".c8o-cf__value").textContent, "Aucune couleur");
	assert.ok($(off, ".c8o-cf__chip").classList.contains("is-empty"));
	const back = field({ value: "#0E7490", readonly: true });
	back.readonly = false;
	back.ngOnChanges({ readonly: {} });
	assert.equal($(back, ".c8o-cf__code").value, "#0E7490", "read-only lifted: the field is answered again");
});

test("invalid (a mandatory field left empty) marks the field for the eye and for screen readers", () => {
	const cf = field({ invalid: true, ariaLabel: "Couleur" });
	assert.ok($(cf, ".c8o-cf").classList.contains("is-invalid"));
	assert.equal($(cf, ".c8o-cf__code").getAttribute("aria-invalid"), "true");
	assert.equal($(cf, ".c8o-cf__code").getAttribute("aria-label"), "Couleur");
	assert.equal($(cf, ".c8o-cf__pop").getAttribute("aria-label"), "Couleur");
});

test("the code typed is kept while the field is drawn again for another input", () => {
	const cf = field({ value: "#2563EB", swatches: [THEME] });
	const input = type(cf, "#2563");
	cf.swatches = [PROPOSED];
	cf.ngOnChanges({ swatches: {} });
	assert.equal(input.value, "#2563", "the code being typed is not replaced");
	assert.equal(document.activeElement, input);
});

test("the style reads the CSS variables of the field", () => {
	for (const variable of ["--c8o-cf-border", "--c8o-cf-accent", "--c8o-cf-invalid", "--c8o-cf-background", "--c8o-cf-text", "--c8o-cf-radius", "--c8o-cf-height", "--c8o-cf-pop-background"]) {
		assert.ok(YAML.includes("var(" + variable), variable);
	}
});
