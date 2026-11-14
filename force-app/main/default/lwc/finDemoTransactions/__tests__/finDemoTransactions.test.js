import { createElement } from "lwc";
import FinDemoTransactions from "c/finDemoTransactions";
import getTransactions from "@salesforce/apex/FinDemoTransactionsController.getTransactions";
import saveNotes from "@salesforce/apex/FinDemoTransactionsController.saveNotes";

jest.mock(
  "@salesforce/apex/FinDemoTransactionsController.getTransactions",
  () => {
    const { createApexTestWireAdapter } = require("@salesforce/sfdx-lwc-jest");
    return { default: createApexTestWireAdapter(jest.fn()) };
  },
  { virtual: true }
);
jest.mock(
  "@salesforce/apex/FinDemoTransactionsController.saveNotes",
  () => ({ default: jest.fn() }),
  { virtual: true }
);

// eslint-disable-next-line @lwc/lwc/no-async-operation
const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

const ROWS = [
  {
    id: "a01000000000001",
    txnDate: "2026-11-01",
    description: "Coffee",
    amount: -4.5,
    status: "Posted"
  },
  {
    id: "a01000000000002",
    txnDate: "2026-11-05",
    description: "Payroll",
    amount: 2500,
    status: "Posted"
  }
];

function mount(props = {}) {
  const el = createElement("c-fin-demo-transactions", {
    is: FinDemoTransactions
  });
  el.recordId = "500000000000001";
  Object.assign(el, props);
  document.body.appendChild(el);
  return el;
}

const combo = (el, id) =>
  el.shadowRoot.querySelector(`lightning-combobox[data-id="${id}"]`);
const TYPES = ["Fee", "Purchase", "Refund"];

describe("c-fin-demo-transactions", () => {
  afterEach(() => {
    while (document.body.firstChild) {
      document.body.removeChild(document.body.firstChild);
    }
    jest.clearAllMocks();
  });

  it("sorts newest first and adds the Notes column only when editable", async () => {
    const el = mount();
    getTransactions.emit({
      rows: ROWS,
      notesEditable: true,
      hasMember: true,
      sources: ["Card"]
    });
    await flush();
    const table = el.shadowRoot.querySelector("lightning-datatable");
    expect(table.data[0].description).toBe("Payroll");
    expect(
      table.columns.some((c) => c.fieldName === "notes" && c.editable)
    ).toBe(true);
  });

  it("is read only with a note when the org has no safe field", async () => {
    const el = mount();
    getTransactions.emit({
      rows: ROWS,
      notesEditable: false,
      hasMember: true,
      sources: ["Card"]
    });
    await flush();
    const table = el.shadowRoot.querySelector("lightning-datatable");
    expect(table.columns.some((c) => c.editable)).toBe(false);
    expect(el.shadowRoot.textContent).toContain("Read only");
  });

  it("re-sorts on the sort event", async () => {
    const el = mount();
    getTransactions.emit({
      rows: ROWS,
      notesEditable: false,
      hasMember: true,
      sources: ["Card"]
    });
    await flush();
    const table = el.shadowRoot.querySelector("lightning-datatable");
    table.dispatchEvent(
      new CustomEvent("sort", {
        detail: { fieldName: "amount", sortDirection: "asc" }
      })
    );
    await flush();
    expect(
      el.shadowRoot.querySelector("lightning-datatable").data[0].description
    ).toBe("Coffee");
  });

  it("saves drafts through Apex", async () => {
    saveNotes.mockResolvedValue(1);
    const el = mount();
    getTransactions.emit({
      rows: ROWS,
      notesEditable: true,
      hasMember: true,
      sources: ["Card"]
    });
    await flush();
    const table = el.shadowRoot.querySelector("lightning-datatable");
    table.dispatchEvent(
      new CustomEvent("save", {
        detail: { draftValues: [{ id: "a01000000000001", notes: "Called" }] }
      })
    );
    await flush();
    expect(saveNotes).toHaveBeenCalledWith({
      draftsJson: JSON.stringify([{ id: "a01000000000001", notes: "Called" }])
    });
  });

  it("shows source, type and row pickers built from the member data", async () => {
    const el = mount({ maxRows: 30 });
    getTransactions.emit({
      rows: ROWS,
      notesEditable: false,
      hasMember: true,
      sources: ["Card"],
      availableTypes: TYPES
    });
    await flush();
    expect(combo(el, "source").value).toBe("Card");
    expect(combo(el, "type").options.map((o) => o.value)).toEqual([
      "",
      ...TYPES
    ]);
    expect(combo(el, "rows").options.map((o) => o.value)).toEqual([
      "10",
      "25",
      "30"
    ]);
    expect(getTransactions.getLastConfig()).toEqual(
      expect.objectContaining({ source: "Card", maxRows: 30, types: "" })
    );
  });

  it("sends the picked type and row count to Apex, and resets the type when the source changes", async () => {
    const el = mount();
    getTransactions.emit({
      rows: ROWS,
      notesEditable: false,
      hasMember: true,
      sources: ["Card"],
      availableTypes: TYPES
    });
    await flush();
    combo(el, "type").dispatchEvent(
      new CustomEvent("change", { detail: { value: "Refund" } })
    );
    combo(el, "rows").dispatchEvent(
      new CustomEvent("change", { detail: { value: "10" } })
    );
    await flush();
    expect(getTransactions.getLastConfig()).toEqual(
      expect.objectContaining({ types: "Refund", maxRows: 10 })
    );
    combo(el, "source").dispatchEvent(
      new CustomEvent("change", { detail: { value: "Bank" } })
    );
    await flush();
    expect(getTransactions.getLastConfig()).toEqual(
      expect.objectContaining({ source: "Bank", types: "" })
    );
  });

  it("limits types to the App Builder list", async () => {
    const el = mount({ transactionTypes: " Purchase , Refund " });
    getTransactions.emit({
      rows: ROWS,
      notesEditable: false,
      hasMember: true,
      sources: ["Card"],
      availableTypes: TYPES
    });
    await flush();
    expect(getTransactions.getLastConfig().types).toBe("Purchase,Refund");
    const options = combo(el, "type").options;
    expect(options.map((o) => o.value)).toEqual(["", "Purchase", "Refund"]);
    expect(options[0].label).toBe("All allowed types");
  });

  it("hides the pickers when hideFilters is set", async () => {
    const el = mount({ hideFilters: true });
    getTransactions.emit({
      rows: ROWS,
      notesEditable: false,
      hasMember: true,
      sources: ["Card"],
      availableTypes: TYPES
    });
    await flush();
    expect(el.shadowRoot.querySelector("lightning-combobox")).toBeNull();
  });

  it("shows the empty state with no rows", async () => {
    const el = mount();
    getTransactions.emit({
      rows: [],
      notesEditable: false,
      hasMember: false,
      sources: []
    });
    await flush();
    expect(el.shadowRoot.querySelector("lightning-empty-state")).not.toBeNull();
  });
});
