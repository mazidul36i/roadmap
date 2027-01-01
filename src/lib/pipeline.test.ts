import { describe, expect, it } from "vitest";
import type { Application } from "@app-types/index";
import { companyKey, filterApps, groupByCompany, isQuiet, matchesQuery, nextInterview, pipelineStats, relativeDay, sortApps } from "./pipeline";

const NOW = Date.parse("2027-01-10T12:00:00");
const app = (p: Partial<Application>): Application => ({
  id: p.id ?? Math.random().toString(36).slice(2),
  company: "", role: "", location: "", comp: "", status: "applied", notes: "", referral: "", dates: [],
  createdAt: "2027-01-01T10:00:00", ...p,
});

describe("companyKey", () => {
  it("joins small spelling differences", () => {
    expect(companyKey("PhonePe Pvt. Ltd.")).toBe(companyKey("phonepe"));
    expect(companyKey("Acme, Inc")).toBe("acme");
  });
});

describe("matchesQuery", () => {
  const a = app({ company: "PhonePe", role: "Backend Engineer", location: "Bengaluru", notes: "Status Page - https://x.example.com" });
  it("matches every word across fields", () => {
    expect(matchesQuery(a, "phonepe backend")).toBe(true);
    expect(matchesQuery(a, "bengaluru engineer")).toBe(true);
    expect(matchesQuery(a, "phonepe frontend")).toBe(false);
    expect(matchesQuery(a, "  ")).toBe(true);
  });
});

describe("filterApps", () => {
  const list = [
    app({ id: "a", status: "applied", createdAt: "2027-01-09T09:00:00" }),
    app({ id: "r", status: "rejected", createdAt: "2027-01-08T09:00:00" }),
    app({ id: "o", status: "applied", createdAt: "2026-11-01T09:00:00" }),
  ];
  const base = { query: "", statuses: [], addedWithin: "any" as const, hideClosed: false };
  it("hides closed ones when asked", () => {
    expect(filterApps(list, { ...base, hideClosed: true }, NOW).map(a => a.id)).toEqual(["a", "o"]);
  });
  it("keeps a closed status the person picked", () => {
    expect(filterApps(list, { ...base, hideClosed: true, statuses: ["rejected"] }, NOW).map(a => a.id)).toEqual(["r"]);
  });
  it("filters by when it was added", () => {
    expect(filterApps(list, { ...base, addedWithin: "7d" }, NOW).map(a => a.id)).toEqual(["a", "r"]);
  });
});

describe("sortApps", () => {
  const list = [
    app({ id: "1", company: "beta", createdAt: "2027-01-02T00:00:00", status: "applied" }),
    app({ id: "2", company: "Alpha", createdAt: "2027-01-05T00:00:00", status: "technical-round", dates: [{ id: "d", date: "2027-01-12", type: "Tech", notes: "" }] }),
    app({ id: "3", company: "gamma", createdAt: "2027-01-03T00:00:00", status: "wishlist" }),
  ];
  it("sorts newest first", () => expect(sortApps(list, "newest", NOW).map(a => a.id)).toEqual(["2", "3", "1"]));
  it("sorts by latest status change", () =>
    expect(sortApps([...list, app({ id: "4", createdAt: "2027-01-01T00:00:00", statusChangedAt: "2027-01-06T00:00:00" })], "updated", NOW).map(a => a.id)).toEqual(["4", "2", "3", "1"]));
  it("sorts by company, ignoring case", () => expect(sortApps(list, "company", NOW).map(a => a.id)).toEqual(["2", "1", "3"]));
  it("puts upcoming interviews first", () => expect(sortApps(list, "next-interview", NOW)[0].id).toBe("2"));
  it("sorts furthest stage first", () => expect(sortApps(list, "stage", NOW).map(a => a.id)).toEqual(["2", "1", "3"]));
});

describe("nextInterview", () => {
  it("ignores past dates", () => {
    const a = app({ dates: [{ id: "1", date: "2027-01-02", type: "", notes: "" }, { id: "2", date: "2027-01-15", type: "", notes: "" }] });
    expect(nextInterview(a, NOW)).toBe(Date.parse("2027-01-15"));
  });
});

describe("groupByCompany", () => {
  it("groups by company and counts active ones", () => {
    const g = groupByCompany([
      app({ company: "PhonePe", status: "applied", createdAt: "2027-01-02T00:00:00" }),
      app({ company: "phonepe pvt ltd", status: "rejected", createdAt: "2027-01-03T00:00:00" }),
      app({ company: "Meesho", createdAt: "2027-01-01T00:00:00" }),
    ]);
    expect(g).toHaveLength(2);
    expect(g[0].apps).toHaveLength(2);
    expect(g[0].active).toBe(1);
    expect(g[0].name).toBe("phonepe pvt ltd");
  });
});

describe("relativeDay", () => {
  it("reads like a person would say it", () => {
    expect(relativeDay("2027-01-10T08:00:00", NOW)).toBe("today");
    expect(relativeDay("2027-01-09T08:00:00", NOW)).toBe("yesterday");
    expect(relativeDay("2027-01-06T08:00:00", NOW)).toBe("4d ago");
    expect(relativeDay("2026-12-27T08:00:00", NOW)).toBe("2w ago");
    expect(relativeDay("", NOW)).toBe("");
  });
});

describe("pipelineStats", () => {
  it("counts the headline numbers", () => {
    const s = pipelineStats([
      app({ status: "applied", createdAt: "2027-01-09T00:00:00" }),
      app({ status: "technical-round", createdAt: "2026-12-01T00:00:00" }),
      app({ status: "offer", createdAt: "2026-12-01T00:00:00" }),
      app({ status: "wishlist", createdAt: "2026-12-01T00:00:00" }),
    ], NOW);
    expect(s).toEqual({ total: 4, active: 2, addedThisWeek: 1, interviewing: 1, offers: 1, responseRate: 67 });
  });
});

describe("isQuiet", () => {
  const later = Date.parse("2027-02-01T12:00:00");
  it("flags applied or referred entries with no change for three weeks", () => {
    expect(isQuiet(app({ status: "applied" }), later)).toBe(true);
    expect(isQuiet(app({ status: "referred" }), later)).toBe(true);
    expect(isQuiet(app({ status: "applied" }), NOW)).toBe(false);
  });
  it("uses the last status change when there is one", () => {
    expect(isQuiet(app({ status: "applied", statusChangedAt: "2027-01-25T10:00:00" }), later)).toBe(false);
  });
  it("filters the board to quiet entries", () => {
    const list = [app({ id: "q", status: "applied" }), app({ id: "n", status: "applied", statusChangedAt: "2027-01-30T10:00:00" })];
    expect(filterApps(list, { query: "", statuses: [], addedWithin: "any", hideClosed: false, quietOnly: true }, later).map(a => a.id)).toEqual(["q"]);
  });
  it("ignores other stages", () => {
    expect(isQuiet(app({ status: "technical-round" }), later)).toBe(false);
    expect(isQuiet(app({ status: "rejected" }), later)).toBe(false);
  });
});
