import { describe, expect, it } from "vitest";
import { toCsv } from "./csv";

describe("toCsv", () => {
  it("quotes cells with commas, quotes and line breaks", () => {
    expect(toCsv([["a", 'say "hi"', "x,y", "two\nlines", null, 3]])).toBe('a,"say ""hi""","x,y","two\nlines",,3');
  });
  it("keeps formula-like text as text", () => {
    expect(toCsv([["=SUM(A1)", "@x", "-5", "+91 98"]])).toBe("'=SUM(A1),'@x,-5,+91 98");
  });
  it("joins rows with CRLF", () => expect(toCsv([["a"], ["b"]])).toBe("a\r\nb"));
});
