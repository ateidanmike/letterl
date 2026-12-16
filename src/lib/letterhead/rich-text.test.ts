import { describe, expect, it } from "vitest";
import {
  bodyToHtml,
  bodyToPlainText,
  htmlToBlocks,
  isBodyEmpty,
  isHtmlBody,
  plainTextToHtml,
  sanitizeHtml,
  toHex,
} from "./rich-text";

describe("plain text bodies", () => {
  it("are not mistaken for HTML", () => {
    expect(isHtmlBody("Dear Jane,\n\nThanks <3")).toBe(false);
    expect(isHtmlBody("<p>Dear Jane</p>")).toBe(true);
  });

  it("become escaped paragraphs with line breaks", () => {
    expect(plainTextToHtml("Dear <Jane>,\n\nLine one\nLine two")).toBe(
      "<p>Dear &lt;Jane&gt;,</p><p>Line one<br>Line two</p>",
    );
    expect(bodyToHtml("a & b")).toBe("<p>a &amp; b</p>");
    expect(plainTextToHtml("   ")).toBe("");
  });
});

describe("sanitizeHtml", () => {
  it("keeps editor formatting", () => {
    const html =
      '<p style="text-align: center"><strong>Hi</strong> <em>there</em> <u>u</u> <s>s</s></p><ul><li><p>one</p></li></ul>';
    expect(sanitizeHtml(html)).toBe(html);
  });

  it("drops scripts, event handlers and unsafe links", () => {
    const out = sanitizeHtml(
      '<p onclick="x()">Hi<script>alert(1)</script><img src=x onerror=alert(1)><a href="javascript:alert(1)">bad</a><a href="https://ok.example">good</a></p>',
    );
    expect(out).not.toMatch(/script|onclick|onerror|javascript|<img/i);
    expect(out).toContain(
      '<a href="https://ok.example" target="_blank" rel="noopener noreferrer nofollow">good</a>',
    );
    expect(out).toContain("<a>bad</a>");
  });

  it("keeps only colour and alignment styles", () => {
    expect(
      sanitizeHtml(
        '<p style="text-align:right; position:fixed"><span style="color: #ff0000; background:url(x)">r</span></p>',
      ),
    ).toBe('<p style="text-align: right"><span style="color: #ff0000">r</span></p>');
    expect(sanitizeHtml('<p><span style="color: expression(alert(1))">x</span></p>')).toBe(
      "<p><span>x</span></p>",
    );
  });

  it("unwraps unknown tags but keeps their text", () => {
    expect(sanitizeHtml("<p><font>kept</font></p><div><p>inner</p></div>")).toBe(
      "<p>kept</p><p>inner</p>",
    );
  });
});

describe("htmlToBlocks", () => {
  it("reads paragraphs, runs, lists and alignment", () => {
    const blocks = htmlToBlocks(
      '<p style="text-align: center">Hello <strong>bold <em>both</em></strong><br>next</p>' +
        "<ol><li><p>first</p></li><li><p>second</p></li></ol>" +
        '<p><a href="https://x.test">link</a> <mark style="background-color: #fde047">hi</mark> <span style="color: rgb(255, 0, 0)">red</span></p>',
    );
    expect(blocks[0]).toEqual({
      type: "paragraph",
      align: "center",
      runs: [
        { text: "Hello " },
        { text: "bold ", bold: true },
        { text: "both", bold: true, italic: true },
        { text: "", break: true },
        { text: "next" },
      ],
    });
    expect(blocks[1]).toMatchObject({ type: "ordered", index: 1, runs: [{ text: "first" }] });
    expect(blocks[2]).toMatchObject({ type: "ordered", index: 2, runs: [{ text: "second" }] });
    expect(blocks[3].runs).toEqual([
      { text: "link", link: "https://x.test", underline: true },
      { text: " " },
      { text: "hi", highlight: "#fde047" },
      { text: " " },
      { text: "red", color: "#ff0000" },
    ]);
  });
});

describe("bodyToPlainText", () => {
  it("returns plain bodies unchanged", () => {
    expect(bodyToPlainText("Hi\nthere")).toBe("Hi\nthere");
  });

  it("flattens rich bodies for the AI tools", () => {
    expect(
      bodyToPlainText(
        "<p>Dear Jane,</p><p><strong>Thanks</strong> a lot.</p><ul><li><p>a</p></li><li><p>b</p></li></ul>",
      ),
    ).toBe("Dear Jane,\n\nThanks a lot.\n• a\n• b");
  });

  it("treats an empty editor as empty", () => {
    expect(isBodyEmpty("<p></p>")).toBe(true);
    expect(isBodyEmpty("")).toBe(true);
    expect(isBodyEmpty("<p>x</p>")).toBe(false);
  });
});

describe("toHex", () => {
  it("normalises colours", () => {
    expect(toHex("#abc")).toBe("#aabbcc");
    expect(toHex("rgb(1, 2, 255)")).toBe("#0102ff");
    expect(toHex("red")).toBeNull();
  });
});

describe("sanitizeHtml whitespace", () => {
  it("drops whitespace between blocks but keeps it inside text", () => {
    expect(sanitizeHtml("<p>a  b</p>\n  <ul>\n <li><p>x</p></li>\n</ul>")).toBe(
      "<p>a  b</p><ul><li><p>x</p></li></ul>",
    );
  });
});

describe("bodyEndsWithClosing", () => {
  it("spots a sign-off at the end of the body", async () => {
    const { bodyEndsWithClosing } = await import("./rich-text");
    expect(bodyEndsWithClosing("<p>Thanks.</p><p>Yours faithfully,</p>")).toBe(true);
    expect(bodyEndsWithClosing("Thanks.\n\nKind regards")).toBe(true);
    expect(bodyEndsWithClosing("<p>Yours faithfully, we will pay.</p>")).toBe(false);
    expect(bodyEndsWithClosing("")).toBe(false);
  });
});
