import { describe, expect, it } from "vitest";
import { normalizeUrl, trackerUrlFor, trackerUrlFromNotes } from "./tracker";

describe("normalizeUrl", () => {
  it("keeps http(s) links", () => {
    expect(normalizeUrl("https://wd3.myworkdaysite.com/x?y=1")).toBe("https://wd3.myworkdaysite.com/x?y=1");
  });
  it("adds https when the scheme is missing", () => {
    expect(normalizeUrl("www.example.com/status")).toBe("https://www.example.com/status");
  });
  it("rejects other schemes and plain words", () => {
    expect(normalizeUrl("javascript:alert(1)")).toBe("");
    expect(normalizeUrl("pending")).toBe("");
    expect(normalizeUrl("")).toBe("");
  });
});

describe("trackerUrlFromNotes", () => {
  it("finds the Status Page link in older notes", () => {
    expect(trackerUrlFromNotes("Applied via Naukri.\nStatus Page - https://jobs.example.com/track/abc).")).toBe("https://jobs.example.com/track/abc");
  });
  it("returns empty when there is no link", () => {
    expect(trackerUrlFromNotes("Applied by email")).toBe("");
  });
});

describe("trackerUrlFor", () => {
  it("prefers the saved tracker link over notes", () => {
    expect(trackerUrlFor({ trackerUrl: "https://a.example.com", notes: "Status Page - https://b.example.com" })).toBe("https://a.example.com/");
  });
  it("falls back to the link in notes", () => {
    expect(trackerUrlFor({ trackerUrl: "", notes: "Status Page - https://b.example.com/x" })).toBe("https://b.example.com/x");
  });
});
