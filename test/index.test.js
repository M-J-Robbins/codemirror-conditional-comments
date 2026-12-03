import { test } from "node:test";
import assert from "node:assert/strict";
import { html, htmlLanguage } from "@codemirror/lang-html";
import { parser as lezerHtml } from "@lezer/html";
import { LanguageSupport } from "@codemirror/language";
import { withConditionalComments, conditionalComments, hiddenBlocks } from "../src/index.js";

const src = `<!--[if mso]><table role="x"><tr><td style="color:red"><![endif]--><!--[if gte mso 12]><v:rect fill="true"><![endif]--><!-- a <b>plain</b> comment --><!--[if !mso]><!--><div>b</div><!--<![endif]--><style>.a{color:blue}</style>`;
const at = (tree, text) => tree.resolveInner(src.indexOf(text) + 1, 1).name;

for (const [name, make] of [
  ["LanguageSupport (html())", () => withConditionalComments(html()).language.parser],
  ["LRLanguage (htmlLanguage)", () => withConditionalComments(htmlLanguage).parser],
  ["Lezer parser", () => withConditionalComments(lezerHtml)],
]) {
  test(`${name}: the code inside conditional comments is parsed as HTML`, () => {
    const tree = make().parse(src);
    assert.equal(at(tree, "table"), "TagName");
    assert.equal(at(tree, "role"), "AttributeName");
    assert.equal(at(tree, "v:rect"), "TagName"); // a second conditional comment
    assert.equal(at(tree, "plain"), "Comment");
    assert.equal(at(tree, "div"), "TagName");
  });
}

test("CSS nesting is kept, inside and outside conditional comments", () => {
  const tree = withConditionalComments(html()).language.parser.parse(src);
  assert.equal(at(tree, "color:red"), "PropertyName");
  assert.equal(at(tree, "color:blue"), "PropertyName");
});

test("a LanguageSupport comes back as a LanguageSupport", () => {
  assert.ok(withConditionalComments(html()) instanceof LanguageSupport);
});

test("hidden blocks: each hidden one, revealed ones not", () => {
  const blocks = hiddenBlocks(src);
  assert.equal(blocks.length, 2);
  assert.ok(src.slice(blocks[0].from, blocks[0].to).startsWith("<table"));
  assert.equal(src.slice(blocks[1].from, blocks[1].to), '<v:rect fill="true">');
});

test("options", () => {
  assert.equal(conditionalComments().length, 2);
  assert.equal(conditionalComments({ highlight: "muted" }).length, 3);
  assert.throws(() => conditionalComments({ highlight: "loud" }));
});
