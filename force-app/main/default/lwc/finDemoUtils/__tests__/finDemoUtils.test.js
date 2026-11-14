import {
  reduceError,
  riskFor,
  initialsFor,
  sortRows,
  formatCurrency,
  formatLocalDate,
  transactionOptionLabel,
  percentComplete,
  toTimestamp,
  parseTypeList
} from "c/finDemoUtils";

describe("c-fin-demo-utils", () => {
  it("reduces Apex and JS errors to a message", () => {
    expect(reduceError({ body: { message: "Apex says no" } })).toBe(
      "Apex says no"
    );
    expect(reduceError({ body: [{ message: "a" }, { message: "b" }] })).toBe(
      "a, b"
    );
    expect(reduceError(new Error("boom"))).toBe("boom");
    expect(reduceError([{ message: "x" }, null])).toBe("x");
    expect(reduceError(null)).toBe("");
    expect(reduceError({})).toBe("Unknown error");
  });

  it("bands risk by credit score, then churn, else null", () => {
    expect(riskFor(815, null).label).toBe("Low risk");
    expect(riskFor(700, null).className).toBe("slds-theme_warning");
    expect(riskFor(600, 10).label).toBe("Elevated risk");
    expect(riskFor(null, 80).label).toBe("High churn risk");
    expect(riskFor(undefined, 50).label).toBe("Churn watch");
    expect(riskFor(null, 5).label).toBe("Low churn risk");
    expect(riskFor(null, null)).toBeNull();
  });

  it("builds initials", () => {
    expect(initialsFor("Lauren Bailey")).toBe("LB");
    expect(initialsFor("Cher")).toBe("C");
    expect(initialsFor("")).toBe("?");
  });

  it("sorts numbers, strings and puts blanks last", () => {
    const rows = [
      { a: 2, s: "b" },
      { a: null, s: "" },
      { a: 10, s: "a" }
    ];
    expect(sortRows(rows, "a", "asc").map((r) => r.a)).toEqual([2, 10, null]);
    expect(sortRows(rows, "a", "desc").map((r) => r.a)).toEqual([10, 2, null]);
    expect(sortRows(rows, "s", "asc").map((r) => r.s)).toEqual(["a", "b", ""]);
    expect(sortRows(undefined, "a", "asc")).toEqual([]);
    expect(rows[0].a).toBe(2); // input not mutated
  });

  it("formats currency and local dates without a time zone shift", () => {
    expect(formatCurrency(45)).toContain("45.00");
    expect(formatCurrency(null)).toBe("");
    expect(formatLocalDate("2026-11-03")).toContain("3");
    expect(formatLocalDate("2026-11-03")).toContain("2026");
    expect(formatLocalDate("")).toBe("");
    expect(formatLocalDate("bad")).toBe("bad");
  });

  it("labels a transaction option", () => {
    const label = transactionOptionLabel({
      txnDate: "2026-11-03",
      description: "Coffee",
      amount: -4.5
    });
    expect(label).toContain("Coffee");
    expect(label).toContain("4.50");
    expect(transactionOptionLabel({ name: "TX-1" })).toBe("TX-1");
  });

  it("computes percent complete and timestamps", () => {
    expect(percentComplete(1, 3)).toBe(33);
    expect(percentComplete(0, 0)).toBe(0);
    expect(toTimestamp("2026-04-19")).toBe(Date.parse("2026-04-19"));
    expect(toTimestamp("nope")).toBeNull();
    expect(toTimestamp(null)).toBeNull();
  });

  it("parses a comma-separated type list", () => {
    expect(parseTypeList(" Purchase, ,Refund ")).toEqual([
      "Purchase",
      "Refund"
    ]);
    expect(parseTypeList(undefined)).toEqual([]);
  });
});
