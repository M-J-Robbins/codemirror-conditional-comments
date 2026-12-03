/**
 * Conditional comments for CodeMirror 6's HTML mode.
 *
 * HTML emails hide code for Outlook in conditional comments:
 *   <!--[if mso]> <table>…</table> <![endif]-->
 * The HTML parser reads all of that as one comment, so it shows in the comment colour.
 *
 * - withConditionalComments() makes the parser read the code inside as HTML (with the
 *   language's own nesting, such as CSS in <style> and style attributes).
 * - conditionalComments() colours the markers and, with { highlight: "muted" }, dulls the code
 *   inside hidden conditional comments and shades its lines, so it reads as "not for most clients"
 *   while staying legible.
 *
 * MIT licence. Copyright (c) 2026 Mark Robbins.
 */
import { parseMixed } from "@lezer/common";
import { LanguageSupport } from "@codemirror/language";
import { Decoration, EditorView, MatchDecorator, ViewPlugin } from "@codemirror/view";
import { RangeSetBuilder } from "@codemirror/state";

const OPEN = /^<!--\[if [^\]]*\]>/i;
const CLOSE = /<!\[endif\]-->$/i;

function wrapper(nested) {
  return parseMixed((node, input) => {
    if (node.name !== "Comment") return null;
    const text = input.read(node.from, node.to);
    const open = OPEN.exec(text);
    const close = CLOSE.exec(text);
    if (!open || !close) return null;
    const from = node.from + open[0].length;
    const to = node.to - close[0].length;
    return to > from ? { parser: nested(), overlay: [{ from, to }] } : null;
  });
}

/**
 * Parses the code inside conditional comments as HTML. Pass the HTML language in any of its
 * forms and get the same form back:
 * - a LanguageSupport, e.g. html() from @codemirror/lang-html,
 * - an LRLanguage, e.g. htmlLanguage,
 * - a Lezer parser, e.g. parser from @lezer/html (configure any other nesting first).
 */
export function withConditionalComments(html) {
  if (html instanceof LanguageSupport) return new LanguageSupport(withConditionalComments(html.language), html.support);
  if (html && html.parser && typeof html.configure === "function") {
    let language;
    language = html.configure({ wrap: wrapper(() => language.parser) });
    return language;
  }
  if (html && typeof html.configure === "function") {
    let parser;
    parser = html.configure({ wrap: wrapper(() => parser) });
    return parser;
  }
  throw new TypeError("withConditionalComments needs a LanguageSupport, an LRLanguage or a Lezer parser");
}

/** The markers: <!--[if mso]>, <!--[if !mso]><!-->, <![endif]-->, <!--<![endif]-->. */
const MARKER = /<!--\[if [^\]]*\]>(?:<!-->)?|(?:<!--)?<!\[endif\]-->/gi;

function markerPlugin(className) {
  const decorator = new MatchDecorator({ regexp: MARKER, decoration: Decoration.mark({ class: className }) });
  return ViewPlugin.define((view) => ({
    decorations: decorator.createDeco(view),
    update(update) {
      this.decorations = decorator.updateDeco(update, this.decorations);
    },
  }), { decorations: (plugin) => plugin.decorations });
}

/**
 * The hidden blocks: from the end of each <!--[if …]> to the start of its <![endif]-->.
 * (HTML comments can't nest: the first --> ends them.) Revealed blocks (<!--[if !mso]><!--> … <!--<![endif]-->) hold ordinary code, so
 * they aren't counted.
 */
export function hiddenBlocks(text) {
  const blocks = [];
  const stack = [];
  const re = /<!--\[if [^\]]*\]>(<!-->)?|(<!--)?<!\[endif\]-->/gi;
  for (let m; (m = re.exec(text)); ) {
    if (m[0].startsWith("<!--[if")) stack.push({ revealed: Boolean(m[1]), from: m.index + m[0].length, start: m.index });
    else if (stack.length) {
      const open = stack.pop();
      if (!open.revealed && !m[2]) blocks.push({ start: open.start, from: open.from, to: m.index, end: m.index + m[0].length });
    }
  }
  return blocks.sort((a, b) => a.from - b.from);
}

function mutedPlugin(innerClass, lineClass) {
  const inner = Decoration.mark({ class: innerClass });
  const line = Decoration.line({ class: lineClass });
  const build = (view) => {
    const doc = view.state.doc;
    const blocks = hiddenBlocks(doc.toString());
    const lines = new Set();
    const marks = [];
    for (const b of blocks) {
      if (b.to > b.from) marks.push([b.from, b.to]);
      for (let n = doc.lineAt(b.start).number, last = doc.lineAt(b.end).number; n <= last; n++) lines.add(n);
    }
    const builder = new RangeSetBuilder();
    const ranges = [];
    for (const n of lines) ranges.push([doc.line(n).from, doc.line(n).from, line]);
    // Overlapping ranges (from unbalanced markers) are merged before marking.
    marks.sort((a, b) => a[0] - b[0]);
    const merged = [];
    for (const [f, t] of marks) {
      const prev = merged[merged.length - 1];
      if (prev && f <= prev[1]) prev[1] = Math.max(prev[1], t);
      else merged.push([f, t]);
    }
    for (const [f, t] of merged) ranges.push([f, t, inner]);
    ranges.sort((a, b) => a[0] - b[0] || (a[2] === line ? -1 : 1));
    for (const [f, t, d] of ranges) builder.add(f, t, d);
    return builder.finish();
  };
  return ViewPlugin.define((view) => ({
    decorations: build(view),
    update(update) {
      if (update.docChanged) this.decorations = build(update.view);
    },
  }), { decorations: (plugin) => plugin.decorations });
}

/**
 * Colours the conditional comment markers and, optionally, mutes the code they hide.
 *
 * Options:
 * - highlight: "standard" (default) colours the code inside like any other code;
 *   "muted" dulls it (lower saturation, same lightness, so contrast barely changes) and shades
 *   its lines a little darker (light themes: a faint tint).
 * - filter: the CSS filter for muted code (default "saturate(0.45)").
 * - background: the line shading for muted blocks (default: rgb(0 0 0 / 0.22) on dark themes,
 *   rgb(0 0 0 / 0.035) on light ones).
 * - markerColor: the markers' colour (default: #ffa198 dark, #cf222e light).
 *
 * Classes, for your own theme: cm-conditional-comment (markers), cm-conditional-hidden (muted
 * code), cm-conditional-line (lines of a muted block).
 */
export function conditionalComments(options = {}) {
  const { highlight = "standard", filter, background, markerColor } = options;
  const theme = EditorView.baseTheme({
    "&dark .cm-conditional-comment, &dark .cm-conditional-comment *": { color: markerColor || "#ffa198", filter: "none" },
    "&light .cm-conditional-comment, &light .cm-conditional-comment *": { color: markerColor || "#cf222e", filter: "none" },
    ".cm-conditional-hidden": { filter: filter || "saturate(0.45)" },
    "&dark .cm-conditional-line": { backgroundColor: background || "rgb(0 0 0 / 0.22)" },
    "&light .cm-conditional-line": { backgroundColor: background || "rgb(0 0 0 / 0.035)" },
  });
  const extensions = [markerPlugin("cm-conditional-comment"), theme];
  if (highlight === "muted") extensions.push(mutedPlugin("cm-conditional-hidden", "cm-conditional-line"));
  else if (highlight !== "standard") throw new TypeError('highlight must be "standard" or "muted"');
  return extensions;
}
