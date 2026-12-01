// Unit test of the input disabled of the shared component materialSlider: false by default, bound to the disabled of
// mat-slider (no mouse, touch or key moves the thumb, the value stays shown), for a read-only answer of C8Oforms.
// node --test tests/unit/materialSliderDisabled.test.cjs
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const YAML = fs.readFileSync(path.join(__dirname, "..", "..", "_c8oProject", "mobileSharedComponents", "materialSlider.yaml"), "utf8");

test("the input disabled is false by default and disables mat-slider", () => {
	assert.match(YAML, /\n↓disabled \[ngx\.components\.UICompVariable-\d+\]: \n  comment: '<p>boolean: false \(default\) or true\.[^\n]*\n  value: false(\n|$)/);
	const slider = YAML.slice(YAML.indexOf("  tagName: mat-slider\n"), YAML.indexOf("  ↓Attr3 [ngx.components.UIAttribute-1662984476980]: "));
	assert.match(slider, /attrName: '\[disabled\]'\n(?:.*\n){3}\s+- MobileSmartSourceType: 'script:this\.disabled === true \|\| this\.disabled === ''true'''/);
	// the other inputs keep their defaults
	assert.match(YAML, /↓showValue \[ngx\.components\.UICompVariable-\d+\]: \n(?:.*\n)\s+value: true/);
});
