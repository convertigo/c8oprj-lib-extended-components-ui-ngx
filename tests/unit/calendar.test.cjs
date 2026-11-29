// Unit tests of the shared component calendar: the code of its YAML (scriptContent) transpiled and run in Node, drawn in a
// jsdom element (its ViewChild calHost), the Angular parts replaced by stubs, and its inputs, events and style read in the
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
global.window = dom.window;
global.document = dom.window.document;


const YAML = fs.readFileSync(path.join(__dirname, "..", "..", "_c8oProject", "mobileSharedComponents", "calendar.yaml"), "utf8");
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

const source = ts.transpileModule("class Calendar {\n" + section("CompDeclaration") + "\n" +
	"ngOnChanges(changes) {\n" + section("CompChanges") + "\n}\n" +
	"ngAfterViewInit() {\n" + section("CompAfterViewInit") + "\n}\n" +
	"ngOnDestroy() {\n" + section("CompFinalization") + "\n}\n" +
	section("CompFunction") + "\n}\nmodule.exports = Calendar;", { compilerOptions: { target: ts.ScriptTarget.ES2020, module: ts.ModuleKind.CommonJS } }).outputText;
const sandbox = { module: { exports: {} }, document, window, navigator: dom.window.navigator, ResizeObserver: undefined, Intl, Date, Math, JSON, setTimeout, clearTimeout, console };
require("node:vm").runInNewContext(source, sandbox);
const Calendar = sandbox.module.exports;

/** A calendar with its inputs (the defaults of the YAML otherwise), drawn in a host of the width given. */
function calendar(inputs = {}, width = 1000) {
	const calendar = new Calendar();
	Object.assign(calendar, { entries: [], view: "month", views: "month,week", showViewSwitch: true, date: null, locale: "fr", firstDay: 1, weekends: true, startHour: 8, endHour: 20, maxEntriesPerDay: 3, compactWidth: 600, selectedId: null, loading: false, labels: {}, ariaLabel: "" }, inputs);
	calendar.EntryClicked = new Emitter();
	calendar.RangeChanged = new Emitter();
	calendar.ViewChanged = new Emitter();
	const host = document.createElement("div");
	Object.defineProperty(host, "clientWidth", { value: width });
	document.body.appendChild(host);
	calendar.calHost = { nativeElement: host };
	calendar.calRender();
	return calendar;
}
const host = (calendar) => calendar.calHost.nativeElement;
// the events built in the context of the code, compared as data
const plain = (value) => JSON.parse(JSON.stringify(value));
const texts = (calendar, selector) => Array.from(host(calendar).querySelectorAll(selector)).map((element) => element.textContent);

test("the YAML declares the inputs, the events and the host the code uses", () => {
	for (const input of ["entries", "view", "views", "showViewSwitch", "date", "locale", "firstDay", "weekends", "startHour", "endHour", "maxEntriesPerDay", "compactWidth", "selectedId", "loading", "labels", "ariaLabel"]) {
		assert.match(YAML, new RegExp("\\n↓" + input + " \\[ngx\\.components\\.UICompVariable-\\d+\\]: \\n"), input);
	}
	for (const event of ["EntryClicked", "RangeChanged", "ViewChanged"]) {
		assert.match(YAML, new RegExp("\\n↓" + event + " \\[ngx\\.components\\.UICompEvent-\\d+\\]: \\n  attrName: " + event + "\\n"), event);
	}
	assert.match(YAML, /\n  identifier: calHost\n  tagName: div\n/);
	assert.doesNotMatch(code, /innerHTML|insertAdjacentHTML|outerHTML/, "entries are drawn as text, never as HTML");
	assert.ok(!YAML.trimEnd().split("\n").some((line) => line === ""), "no unindented empty line");
	assert.ok(YAML.split("\n").filter((line) => line.startsWith("↓")).every((line) => line.endsWith(": ")), "each header keeps its trailing space");
});

test("a month shows the weeks that hold its days, Monday first, and the days of the other months apart", () => {
	const cal = calendar({ date: "2026-11-18" });
	assert.equal(host(cal).querySelector(".c8o-cal__title").textContent, "Novembre 2026");
	assert.deepEqual(texts(cal, ".c8o-cal__weekday"), ["Lundi", "Mardi", "Mercredi", "Jeudi", "Vendredi", "Samedi", "Dimanche"]);
	const days = Array.from(host(cal).querySelectorAll(".c8o-cal__day"));
	assert.equal(days.length, 42, "26 October to 6 December");
	assert.equal(days[0].getAttribute("data-cal-day"), "2026-10-26");
	assert.equal(days[41].getAttribute("data-cal-day"), "2026-12-06");
	assert.ok(days[0].classList.contains("is-other-month") && !days[6].classList.contains("is-other-month"));
	assert.deepEqual(plain(cal.RangeChanged.events), [{ view: "month", start: "2026-10-26", end: "2026-12-07", date: "2026-11-18", title: "Novembre 2026" }]);
});

test("weekends false shows Monday to Friday, as the mockup of the request, and Sunday first moves the weeks", () => {
	const cal = calendar({ date: "2026-11-18", weekends: false });
	assert.deepEqual(texts(cal, ".c8o-cal__weekday"), ["Lundi", "Mardi", "Mercredi", "Jeudi", "Vendredi"]);
	assert.equal(host(cal).querySelectorAll(".c8o-cal__day").length, 30);
	assert.equal(cal.RangeChanged.events[0].end, "2026-12-07", "the range read keeps the whole weeks");
	const sunday = calendar({ date: "2026-11-18", firstDay: 0, locale: "en" });
	assert.equal(texts(sunday, ".c8o-cal__weekday")[0], "Sunday");
	assert.equal(sunday.RangeChanged.events[0].start, "2026-11-01");
	assert.equal(host(sunday).querySelector(".c8o-cal__title").textContent, "November 2026");
});

test("the entries of a day: whole days first, then by time, 11h00 in French, +N past maxEntriesPerDay", () => {
	const cal = calendar({ date: "2026-11-18", entries: [
		{ id: 1, title: "Pitch ton min'IA #3", start: "2026-11-24T11:00:00" },
		{ id: 2, title: "Excel - tableaux croisés", start: "2026-11-05T10:45:00", end: "2026-11-05T12:00:00", color: "light-green" },
		{ id: 3, title: "Séminaire", start: "2026-11-05", end: "2026-11-06" },
		{ id: 4, title: "Café", start: "2026-11-05T08:30:00" },
		{ id: 5, title: "Revue", start: "2026-11-05T16:00:00" },
		{ id: 6, title: "Sans date", start: "demain" },
		{ id: 7, title: "Fin avant le début", start: "2026-11-24T15:00:00", end: "2026-11-24T14:00:00" }
	] });
	const day = (key) => host(cal).querySelector("[data-cal-day=\"" + key + "\"]");
	assert.deepEqual(Array.from(day("2026-11-05").querySelectorAll(".c8o-cal__entry")).map((entry) => entry.textContent), ["Séminaire", "08h30Café"]);
	assert.equal(day("2026-11-05").querySelector(".c8o-cal__more").textContent, "+2 autres");
	assert.deepEqual(Array.from(day("2026-11-06").querySelectorAll(".c8o-cal__entry")).map((entry) => entry.textContent), ["Séminaire"], "a whole-day end covers its day");
	assert.deepEqual(Array.from(day("2026-11-24").querySelectorAll(".c8o-cal__entry")).map((entry) => entry.textContent), ["11h00Pitch ton min'IA #3", "15h00Fin avant le début"]);
	assert.equal(host(cal).querySelectorAll("[data-cal-entry=\"5\"]").length, 0, "an entry that is no date is left out");
	assert.equal(cal.calColor("light-green"), "#2d9d4f");
	assert.equal(cal.calColor({ id: 3, value: "Formation", color: "dark-blue" }), "#2b78e4");
	assert.equal(cal.calColor("#123abc"), "#123abc");
	assert.equal(cal.calColor("red;background:url(x)"), "", "no CSS slipped in");
});

test("a click on an entry tells it with its data; +N opens its week; previous, today and next move by a month", () => {
	const row = { id: { value: 42 }, Titre: { value: "Construire une présentation" } };
	const cal = calendar({ date: "2026-11-18", entries: [{ id: 42, title: "Construire une présentation", start: "2026-11-19T10:45:00Z", data: row },
		{ id: 1, title: "a", start: "2026-11-20" }, { id: 2, title: "b", start: "2026-11-20" }, { id: 3, title: "c", start: "2026-11-20" }, { id: 4, title: "d", start: "2026-11-20" }] });
	host(cal).querySelector("[data-cal-entry=\"0\"]").dispatchEvent(new window.MouseEvent("click", { bubbles: true }));
	cal.calOnClick({ target: host(cal).querySelector("[data-cal-entry=\"0\"] .c8o-cal__entry-title") });
	assert.equal(cal.EntryClicked.events.length, 1, "the host listens only once ngAfterViewInit ran");
	assert.equal(cal.EntryClicked.events[0].id, "42");
	assert.equal(cal.EntryClicked.events[0].data, row);
	cal.calOnClick({ target: host(cal).querySelector("[data-cal-more]") });
	assert.equal(cal.calCurrentView(), "week");
	assert.deepEqual(plain(cal.ViewChanged.events), [{ view: "week" }]);
	assert.equal(cal.RangeChanged.events.at(-1).start, "2026-11-16");
	cal.calOnClick({ target: host(cal).querySelector("[data-cal-view=\"month\"]") });
	cal.calOnClick({ target: host(cal).querySelector("[data-cal-action=\"next\"] svg") });
	assert.equal(host(cal).querySelector(".c8o-cal__title").textContent, "Décembre 2026");
	cal.calOnClick({ target: host(cal).querySelector("[data-cal-action=\"previous\"]") });
	cal.calOnClick({ target: host(cal).querySelector("[data-cal-action=\"previous\"]") });
	assert.equal(host(cal).querySelector(".c8o-cal__title").textContent, "Octobre 2026");
	cal.calOnClick({ target: host(cal).querySelector("[data-cal-action=\"today\"]") });
	assert.equal(cal.calDayKey(cal.calCurrentDate()), cal.calDayKey(new Date()));
	assert.equal(document.activeElement, host(cal).querySelector("[data-cal-action=\"today\"]"), "the keyboard stays on its button");
});

test("the host listens to its clicks from ngAfterViewInit to ngOnDestroy", async () => {
	const cal = calendar({ date: "2026-11-18", entries: [{ id: 1, title: "x", start: "2026-11-18T09:00:00" }] });
	cal.ngAfterViewInit();
	await new Promise((resolve) => setTimeout(resolve, 5));
	host(cal).querySelector("[data-cal-entry]").click();
	assert.equal(cal.EntryClicked.events.length, 1);
	cal.ngOnDestroy();
	host(cal).querySelector("[data-cal-entry]").click();
	assert.equal(cal.EntryClicked.events.length, 1);
});

test("a week: its days, the whole-day line, the grid of the hours widened to its entries, overlapping entries side by side", () => {
	const cal = calendar({ view: "week", date: "2026-11-18", locale: "fr", entries: [
		{ id: "a", title: "A", start: "2026-11-18T09:00:00", end: "2026-11-18T10:00:00" },
		{ id: "b", title: "B", start: "2026-11-18T09:30:00", end: "2026-11-18T11:00:00" },
		{ id: "c", title: "C", start: "2026-11-18T10:15:00", end: "2026-11-18T10:45:00" },
		{ id: "d", title: "D", start: "2026-11-18T21:00:00" },
		{ id: "e", title: "Salon", start: "2026-11-17", end: "2026-11-19" },
		{ id: "f", title: "Nuit", start: "2026-11-19T22:00:00", end: "2026-11-20T02:00:00" }
	] });
	assert.equal(host(cal).querySelector(".c8o-cal__title").textContent.replace(/\s/g, " "), "16–22 nov. 2026");
	assert.deepEqual(texts(cal, ".c8o-cal__week-day-name"), ["Lundi", "Mardi", "Mercredi", "Jeudi", "Vendredi", "Samedi", "Dimanche"]);
	assert.deepEqual(plain(cal.RangeChanged.events[0]), { view: "week", start: "2026-11-16", end: "2026-11-23", date: "2026-11-18", title: host(cal).querySelector(".c8o-cal__title").textContent });
	const hours = texts(cal, ".c8o-cal__hour-label");
	assert.equal(hours[0], "08h00");
	assert.equal(hours.at(-1), "21h00", "the grid widens to 21h00, a single slot");
	const allDay = host(cal).querySelector(".c8o-cal__all-day");
	assert.equal(allDay.querySelectorAll(".c8o-cal__all-day-cell")[1].textContent, "Salon");
	assert.equal(allDay.querySelectorAll(".c8o-cal__all-day-cell")[3].textContent, "Salon22h00Nuit", "an entry over two days goes on the whole-day line, its time on its first day (after the whole days of Salon)");
	assert.equal(allDay.querySelectorAll(".c8o-cal__all-day-cell")[4].textContent, "Nuit", "and its title alone on the next one");
	const block = (id) => host(cal).querySelector(".c8o-cal__hour-column [data-cal-entry=\"" + ["a", "b", "c", "d"].indexOf(id) + "\"]");
	assert.equal(block("a").style.width, "50%");
	assert.equal(block("b").style.left, "50%");
	assert.equal(block("c").style.left, "0%", "C takes the column A left free");
	assert.equal(block("a").style.top, "7.142857142857143%", "09h00 in 08h00-22h00");
	assert.ok(block("d").classList.contains("is-short"));
	assert.equal(block("a").querySelector(".c8o-cal__entry-time").textContent, "09h00 – 10h00");
});

test("on a phone the week is the list of its days with entries; the month hides the times", () => {
	const entries = [{ id: 1, title: "Atelier", start: "2026-11-18T09:00:00", end: "2026-11-18T10:00:00" }];
	const week = calendar({ view: "week", date: "2026-11-18", entries: entries }, 390);
	assert.ok(host(week).querySelector(".c8o-cal").classList.contains("is-compact"));
	assert.deepEqual(texts(week, ".c8o-cal__list-date"), ["Mercredi 18 novembre"]);
	assert.equal(host(week).querySelector(".c8o-cal__list .c8o-cal__entry").textContent, "09h00 – 10h00Atelier");
	const empty = calendar({ view: "week", date: "2026-12-18", entries: entries }, 390);
	assert.equal(host(empty).querySelector(".c8o-cal__empty").textContent, "Aucune entrée");
	assert.match(YAML, /\.c8o-cal\.is-compact \.c8o-cal__month \.c8o-cal__entry-time \{\n\s+display: none;/);
	assert.deepEqual(texts(calendar({ date: "2026-11-18" }, 390), ".c8o-cal__weekday").slice(0, 2), ["Lun.", "Mar."]);
});

test("the chosen entry, the loading state, the texts of each language and labels over them", () => {
	const cal = calendar({ date: "2026-11-18", selectedId: 7, loading: true, entries: [{ id: 7, title: "x", start: "2026-11-18" }, { id: 8, title: "y", start: "2026-11-18" }] });
	assert.ok(host(cal).querySelector("[data-cal-entry=\"0\"]").classList.contains("is-selected"));
	assert.equal(host(cal).querySelector("[data-cal-entry=\"0\"]").getAttribute("aria-pressed"), "true");
	assert.ok(!host(cal).querySelector("[data-cal-entry=\"1\"]").classList.contains("is-selected"));
	assert.equal(host(cal).querySelector(".c8o-cal").getAttribute("aria-busy"), "true");
	assert.deepEqual(texts(calendar({ locale: "es" }), ".c8o-cal__view"), ["Mes", "Semana"]);
	assert.deepEqual(texts(calendar({ locale: "it" }), ".c8o-cal__button--today"), ["Oggi"]);
	assert.deepEqual(texts(calendar({ locale: "zh-CN" }), ".c8o-cal__button--today"), ["今天"]);
	assert.deepEqual(texts(calendar({ locale: "fr", labels: { today: "Ce jour" } }), ".c8o-cal__button--today"), ["Ce jour"]);
	assert.equal(calendar({ views: "week" }).calCurrentView(), "week");
	assert.equal(host(calendar({ views: "week" })).querySelector(".c8o-cal__views"), null, "no switch for one view");
});

test("a view or a date given again by the page wins over the ones chosen in the calendar", () => {
	const cal = calendar({ date: "2026-11-18" });
	cal.calMove("next");
	cal.calSetView("week");
	cal.ngOnChanges({ view: {}, date: {} });
	assert.equal(cal.calCurrentView(), "month");
	assert.equal(cal.calDayKey(cal.calCurrentDate()), "2026-11-18");
});

test("the dates read: ISO with or without time or zone, day/month/year, cells, milliseconds", () => {
	const cal = calendar();
	const key = (value) => {
		const parsed = cal.calParseDate(value);
		return parsed == null ? null : [cal.calDayKey(parsed.date), parsed.date.getHours(), parsed.allDay];
	};
	assert.deepEqual(key("2026-11-04"), ["2026-11-04", 0, true]);
	assert.deepEqual(key("2026-11-04 14:30"), ["2026-11-04", 14, false]);
	assert.deepEqual(key("04/11/2026 9h15"), ["2026-11-04", 9, false]);
	assert.deepEqual(key("04/11/2026"), ["2026-11-04", 0, true]);
	assert.deepEqual(key({ value: "2026-11-04T08:00:00" }), ["2026-11-04", 8, false]);
	assert.equal(cal.calParseDate("2026-11-04T08:00:00Z").date.getTime(), Date.UTC(2026, 10, 4, 8));
	assert.equal(cal.calParseDate(Date.UTC(2026, 10, 4)).date.getTime(), Date.UTC(2026, 10, 4));
	assert.equal(key("soon"), null);
	assert.equal(key(""), null);
	assert.equal(key({}), null);
});

test("over a change of time (Paris: 25 October and 29 March 2026, New York: 1 November and 8 March): every day once, in order, the hours in place", () => {
	const previous = process.env.TZ;
	const keyTime = (key) => Date.UTC(+key.substring(0, 4), +key.substring(5, 7) - 1, +key.substring(8, 10));
	try {
		for (const [tz, days] of [["Europe/Paris", ["2026-10-25", "2026-03-29"]], ["America/New_York", ["2026-11-01", "2026-03-08"]]]) {
			process.env.TZ = tz;
			for (const day of days) {
				const month = calendar({ date: day, entries: [{ id: 1, title: "Change", start: day + "T10:00:00" }] });
				const keys = Array.from(host(month).querySelectorAll(".c8o-cal__day")).map((cell) => cell.getAttribute("data-cal-day"));
				assert.ok(keys.length == 35 || keys.length == 42, tz + " " + day + ": whole weeks");
				for (let i = 1; i < keys.length; i++) {
					assert.equal(keyTime(keys[i]) - keyTime(keys[i - 1]), 86400000, tz + " " + day + ": " + keys[i - 1] + " then " + keys[i]);
				}
				assert.equal(keys.filter((key) => key == day).length, 1);
				// the days shown cross the change: the offsets of their first and last days differ (the time zone is in force)
				assert.notEqual(new Date(keys[0] + "T12:00:00").getTimezoneOffset(), new Date(keys[keys.length - 1] + "T12:00:00").getTimezoneOffset(), tz + " " + day);
				assert.equal(host(month).querySelector("[data-cal-day=\"" + day + "\"] .c8o-cal__entry").textContent, "10h00Change");
				const range = plain(month.RangeChanged.events[0]);
				assert.equal(keyTime(range.end) - keyTime(range.start), keys.length * 86400000, tz + " " + day + ": the range read holds the days shown");
				// the week of the change: the entry at its hour, the night entry over the change on the whole-day line
				const week = calendar({ view: "week", date: day, entries: [{ id: 1, title: "Matin", start: day + "T10:00:00", end: day + "T11:00:00" },
					{ id: 2, title: "Nuit", start: keys[keys.indexOf(day) - 1] + "T23:00:00", end: day + "T04:00:00" }] });
				const block = host(week).querySelector(".c8o-cal__hour-column [data-cal-entry=\"0\"]");
				assert.equal(block.style.top, (100 * 120 / (12 * 60)) + "%", tz + " " + day + ": 10h in 8h-20h");
				assert.equal(block.style.height, (100 * 60 / (12 * 60)) + "%");
				assert.equal(host(week).querySelectorAll(".c8o-cal__week-day").length, 7);
				assert.ok(host(week).querySelector(".c8o-cal__all-day").textContent.includes("Nuit"));
				month.calMove("next");
				month.calMove("previous");
				assert.equal(month.calDayKey(month.calCurrentDate()).substring(0, 7), day.substring(0, 7), "next then previous: the same month");
			}
		}
	}
	finally {
		if (previous == null) {
			delete process.env.TZ;
		}
		else {
			process.env.TZ = previous;
		}
	}
});

test("accessibility: entries are buttons named by their time and title, the bar and the views are buttons with a name, none drawn as HTML", () => {
	const cal = calendar({ date: "2026-11-18", entries: [{ id: 1, title: "Atelier <b>A</b>", start: "2026-11-18T10:00:00", end: "2026-11-18T11:30:00" }, { id: 2, title: "Séminaire", start: "2026-11-19" }] });
	const entries = Array.from(host(cal).querySelectorAll(".c8o-cal__entry"));
	assert.ok(entries.length == 2 && entries.every((entry) => entry.tagName == "BUTTON" && entry.type == "button" && entry.tabIndex == 0 && !entry.disabled));
	assert.equal(entries[0].getAttribute("aria-label"), "10h00 – 11h30 Atelier <b>A</b>");
	assert.equal(entries[0].querySelector("b"), null, "a title is text, never HTML");
	assert.equal(entries[1].getAttribute("aria-label"), "Toute la journée Séminaire");
	for (const action of ["previous", "today", "next"]) {
		const button = host(cal).querySelector("[data-cal-action=\"" + action + "\"]");
		assert.ok(button.tagName == "BUTTON" && button.type == "button" && (button.getAttribute("aria-label") || button.textContent).trim() != "", action);
	}
	assert.equal(host(cal).querySelector("[data-cal-action=\"next\"]").getAttribute("aria-label"), "Suivant");
	assert.deepEqual(Array.from(host(cal).querySelectorAll(".c8o-cal__view")).map((view) => [view.textContent, view.getAttribute("aria-pressed")]), [["Mois", "true"], ["Semaine", "false"]]);
	assert.equal(host(cal).querySelector(".c8o-cal__views").getAttribute("role"), "group");
	assert.equal(host(cal).querySelector(".c8o-cal").getAttribute("role"), "region");
	assert.equal(host(cal).querySelector(".c8o-cal__title").getAttribute("aria-live"), "polite");
	assert.match(YAML, /\.c8o-cal__entry:focus-visible/, "the keyboard focus is drawn");
});

test("the keyboard focus stays on its button when the calendar is drawn again (a date given back by the page, new entries)", async () => {
	const cal = calendar({ date: "2026-11-18", entries: [{ id: 1, title: "A", start: "2026-11-18T10:00:00" }] });
	host(cal).querySelector("[data-cal-action=\"previous\"]").focus();
	cal.calOnClick({ target: host(cal).querySelector("[data-cal-action=\"previous\"]") });
	assert.equal(document.activeElement, host(cal).querySelector("[data-cal-action=\"previous\"]"));
	// the page gives the date shown back: drawn again, the focus stays on Previous, and a second press moves again
	cal.date = cal.RangeChanged.events.at(-1).date;
	cal.ngOnChanges({ date: {} });
	await new Promise((resolve) => setTimeout(resolve, 5));
	assert.equal(document.activeElement, host(cal).querySelector("[data-cal-action=\"previous\"]"), "Previous keeps the focus");
	cal.calOnClick({ target: document.activeElement });
	assert.equal(host(cal).querySelector(".c8o-cal__title").textContent, "Septembre 2026");
	// an entry focused keeps it when the entries come again
	cal.calOnClick({ target: host(cal).querySelector("[data-cal-action=\"today\"]") });
	host(cal).querySelector("[data-cal-entry=\"0\"]").focus();
	cal.entries = [{ id: 1, title: "A", start: "2026-11-18T10:00:00" }];
	cal.ngOnChanges({ entries: {} });
	await new Promise((resolve) => setTimeout(resolve, 5));
	assert.equal(document.activeElement, host(cal).querySelector("[data-cal-entry=\"0\"]"));
	// nothing focused in the calendar: nothing is focused by drawing it
	document.activeElement.blur();
	cal.ngOnChanges({ entries: {} });
	await new Promise((resolve) => setTimeout(resolve, 5));
	assert.equal(document.activeElement, document.body);
});
