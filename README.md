# codemirror-conditional-comments

Syntax highlighting for the HTML inside conditional comments in [CodeMirror 6](https://codemirror.net/).

HTML emails hide code for Outlook inside conditional comments:

```html
<!--[if mso]>
<table role="presentation" width="600"><tr><td>
<![endif]-->
```

CodeMirror's HTML mode treats all of that as one comment, so it all shows in the comment colour. This package parses the code inside as HTML (tags, attributes, values, and CSS in `style` attributes and `<style>` blocks), colours the `<!--[if …]>` and `<![endif]-->` markers on their own, and can optionally mute the Outlook-only code so it stands apart from the rest.

## Install

```sh
npm install codemirror-conditional-comments
```

## Use

```js
import { EditorView, basicSetup } from "codemirror";
import { html } from "@codemirror/lang-html";
import { withConditionalComments, conditionalComments } from "codemirror-conditional-comments";

new EditorView({
  parent: document.body,
  extensions: [
    basicSetup,
    withConditionalComments(html()), // parse the code inside conditional comments
    conditionalComments(),           // colour the markers
  ],
});
```

`withConditionalComments` takes the HTML language in any form and gives back the same form:

- a `LanguageSupport`, such as `html()` from `@codemirror/lang-html`
- an `LRLanguage`, such as `htmlLanguage`
- a Lezer parser, such as `parser` from `@lezer/html` (configure any other nesting first)

## Muted highlighting

```js
conditionalComments({ highlight: "muted" })
```

This dulls the code inside hidden conditional comments and shades their lines. The dulling lowers the saturation but keeps the lightness, so contrast barely changes, and the shading is a little darker on dark themes, so text contrast goes up rather than down.

Revealed blocks (`<!--[if !mso]><!--> … <!--<![endif]-->`) hold ordinary code, so they stay at full colour.

### Options

| Option | Default | |
|---|---|---|
| `highlight` | `"standard"` | `"standard"` or `"muted"` |
| `filter` | `"saturate(0.45)"` | the CSS filter for muted code |
| `background` | `rgb(0 0 0 / 0.22)` dark, `rgb(0 0 0 / 0.035)` light | the shading for the lines of a muted block |
| `markerColor` | `#ffa198` dark, `#cf222e` light | the colour of the markers |

Or style the classes in your own theme: `cm-conditional-comment` (markers), `cm-conditional-hidden` (muted code), `cm-conditional-line` (lines of a muted block).

## Notes

- HTML comments can't be nested: the first `-->` ends a comment, so a conditional comment inside another one ends both.
- The code inside each block is parsed on its own, so an element opened in one block and closed in another still highlights correctly. It just isn't matched up across blocks.

## Licence

MIT. Made for [Emu Email](https://emuemail.com).
