import { describe, expect, it } from "vitest";
import type { Note } from "@app-types/index";
import { htmlToText, searchNotes, searchTerms } from "@lib/noteSearch";

const note = (id: string, title: string, content: string, tags: string[] = []): Note => ({
  id, title, content, tags, updatedAt: "2026-12-01",
});

describe("htmlToText", () => {
  it("strips tags and keeps words in separate blocks apart", () => {
    expect(htmlToText("<h2>HashMap</h2><p>put <strong>and</strong> get</p><ul><li>O(1)</li></ul>"))
      .toBe("HashMap put and get O(1)");
  });

  it("decodes entities so code reads correctly", () => {
    expect(htmlToText("<pre><code>Map&lt;String, Integer&gt; m; a &amp;&amp; b&#39;s</code></pre>"))
      .toBe("Map<String, Integer> m; a && b's");
  });

  it("separates table cells", () => {
    expect(htmlToText("<table><tr><td>RANK</td><td>DENSE_RANK</td></tr></table>")).toBe("RANK DENSE_RANK");
  });
});

describe("searchNotes", () => {
  const notes = [
    note("1", "Spring", "<p>@Transactional propagation REQUIRES_NEW</p>", ["spring"]),
    note("2", "SQL", "<p>DENSE_RANK with <em>PARTITION BY</em></p>", ["deloitte"]),
    note("3", "Streams", '<p class="lead">groupingBy</p>'),
  ];
  const text = new Map(notes.map(n => [n.id, htmlToText(n.content)]));
  const ids = (q: string) => searchNotes(notes, searchTerms(q), text).map(n => n.id);

  it("returns everything for an empty query", () => {
    expect(ids("  ")).toEqual(["1", "2", "3"]);
  });

  it("matches title, tags and body text, case-insensitively", () => {
    expect(ids("streams")).toEqual(["3"]);
    expect(ids("DELOITTE")).toEqual(["2"]);
    expect(ids("propagation")).toEqual(["1"]);
  });

  it("requires every word, in any order", () => {
    expect(ids("partition dense_rank")).toEqual(["2"]);
    expect(ids("partition spring")).toEqual([]);
  });

  it("never matches HTML markup", () => {
    expect(ids("lead")).toEqual([]);
    expect(ids("<p>")).toEqual([]);
  });
});
