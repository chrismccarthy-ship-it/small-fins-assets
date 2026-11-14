import { LightningElement, api, wire } from "lwc";
import { NavigationMixin } from "lightning/navigation";
import { ShowToastEvent } from "lightning/platformShowToastEvent";
import { notifyRecordUpdateAvailable } from "lightning/uiRecordApi";
import {
  registerRefreshHandler,
  unregisterRefreshHandler
} from "lightning/refresh";
import { refreshApex } from "@salesforce/apex";
import getTransactions from "@salesforce/apex/FinDemoTransactionsController.getTransactions";
import saveNotes from "@salesforce/apex/FinDemoTransactionsController.saveNotes";
import {
  reduceError,
  sortRows,
  parseTypeList,
  DEFAULT_CURRENCY
} from "c/finDemoUtils";

const ROW_ACTIONS = [{ label: "Open record", name: "open" }];
const SOURCE_OPTIONS = [
  { label: "Card", value: "Card" },
  { label: "Bank", value: "Bank" },
  { label: "All", value: "All" }
];
const ROW_CHOICES = [10, 25, 50, 100, 200];
const ALL_TYPES = "";

export default class FinDemoTransactions extends NavigationMixin(
  LightningElement
) {
  @api recordId;
  @api cardTitle = "Recent transactions";
  /** App Builder: comma-separated types to allow, for example "Purchase, Refund". Blank = all. */
  @api transactionTypes;
  /** App Builder: hide the source / type / rows pickers in the card. */
  @api hideFilters = false;

  /** App Builder default source; the rep can change it in the card. */
  @api
  get source() {
    return this.selectedSource;
  }
  set source(value) {
    this.selectedSource = value || "Card";
  }

  /** App Builder cap on rows; the rep can pick fewer in the card. */
  @api
  get maxRows() {
    return this.rowCap;
  }
  set maxRows(value) {
    const n = parseInt(value, 10);
    this.rowCap = Number.isFinite(n) && n > 0 ? Math.min(n, 200) : 50;
    this.selectedRows = this.rowCap;
  }

  selectedSource = "Card";
  rowCap = 50;
  selectedRows = 50;
  selectedType = ALL_TYPES;
  availableTypes = [];

  rows = [];
  notesEditable = false;
  hasMember = true;
  loaded = false;
  errorMessage = "";
  draftValues = [];
  sortedBy = "txnDate";
  sortedDirection = "desc";
  saving = false;
  wiredResult;
  refreshHandlerId;

  connectedCallback() {
    // Lets a RefreshEvent (for example from the dispute launcher) reload this table.
    this.refreshHandlerId = registerRefreshHandler(
      this,
      this.refreshHandler.bind(this)
    );
  }

  disconnectedCallback() {
    if (this.refreshHandlerId) {
      unregisterRefreshHandler(this.refreshHandlerId);
    }
  }

  refreshHandler() {
    return this.wiredResult
      ? refreshApex(this.wiredResult).then(() => true)
      : Promise.resolve(true);
  }

  @wire(getTransactions, {
    recordId: "$recordId",
    source: "$selectedSource",
    maxRows: "$selectedRows",
    types: "$typesParam"
  })
  wiredTransactions(result) {
    this.wiredResult = result;
    const { data, error } = result;
    if (data) {
      this.rows = sortRows(data.rows, this.sortedBy, this.sortedDirection);
      this.notesEditable = data.notesEditable;
      this.hasMember = data.hasMember;
      this.availableTypes = data.availableTypes || [];
      this.errorMessage = "";
      this.loaded = true;
    } else if (error) {
      this.rows = [];
      this.errorMessage = reduceError(error);
      this.loaded = true;
    }
  }

  get columns() {
    const cols = [
      {
        label: "Date",
        fieldName: "txnDate",
        type: "date-local",
        sortable: true,
        initialWidth: 120,
        typeAttributes: { month: "short", day: "numeric", year: "numeric" }
      },
      {
        label: "Description",
        fieldName: "description",
        sortable: true,
        wrapText: true
      },
      { label: "Category", fieldName: "category", sortable: true },
      { label: "Type", fieldName: "txnType", sortable: true },
      { label: "Status", fieldName: "status", sortable: true },
      {
        label: "Amount",
        fieldName: "amount",
        type: "currency",
        sortable: true,
        typeAttributes: { currencyCode: DEFAULT_CURRENCY }
      },
      { label: "Account", fieldName: "accountName", sortable: true }
    ];
    if (this.notesEditable) {
      cols.push({
        label: "Notes",
        fieldName: "notes",
        editable: true,
        wrapText: true
      });
    }
    cols.push({
      type: "action",
      typeAttributes: {
        rowActions: ROW_ACTIONS,
        alternativeText: "Transaction actions"
      }
    });
    return cols;
  }

  /** Types sent to Apex: the rep's pick, else the App Builder list, else none (all types). */
  get typesParam() {
    return this.selectedType !== ALL_TYPES
      ? this.selectedType
      : parseTypeList(this.transactionTypes).join(",");
  }

  get allowedTypes() {
    const allowed = parseTypeList(this.transactionTypes);
    if (!allowed.length) {
      return this.availableTypes;
    }
    // Keep the admin's spelling and order; the member may not have every allowed type yet.
    return allowed;
  }

  get showFilterBar() {
    return !this.hideFilters && this.loaded && this.hasMember;
  }

  get sourceOptions() {
    return SOURCE_OPTIONS;
  }

  get typeOptions() {
    const types = this.allowedTypes;
    const allLabel = parseTypeList(this.transactionTypes).length
      ? "All allowed types"
      : "All types";
    return [
      { label: allLabel, value: ALL_TYPES },
      ...types.map((t) => ({ label: t, value: t }))
    ];
  }

  /** One type (or none) leaves nothing to choose between. */
  get hasNoTypeChoices() {
    return this.allowedTypes.length < 2;
  }

  get rowOptions() {
    const values = ROW_CHOICES.filter((n) => n < this.rowCap);
    values.push(this.rowCap);
    return values.map((n) => ({ label: String(n), value: String(n) }));
  }

  get selectedRowsValue() {
    return String(this.selectedRows);
  }

  get isLoading() {
    return !this.loaded || this.saving;
  }

  get showEmpty() {
    return this.loaded && !this.errorMessage && this.rows.length === 0;
  }

  get showTable() {
    return this.loaded && !this.errorMessage && this.rows.length > 0;
  }

  get emptyMessage() {
    return this.hasMember
      ? this.selectedType !== ALL_TYPES ||
        parseTypeList(this.transactionTypes).length
        ? "No transactions of this type for this member."
        : "No transactions found for this member."
      : "Link a contact to this record to see transactions.";
  }

  get readOnlyNote() {
    return this.showTable &&
      !this.notesEditable &&
      this.selectedSource === "Card"
      ? "Read only: this org has no safe editable field on card transactions."
      : "";
  }

  handleSourceChange(event) {
    this.selectedSource = event.detail.value;
    // Types differ by source (card vs bank), so start the type pick over.
    this.selectedType = ALL_TYPES;
  }

  handleTypeChange(event) {
    this.selectedType = event.detail.value;
  }

  handleRowsChange(event) {
    this.selectedRows = parseInt(event.detail.value, 10);
  }

  handleSort(event) {
    const { fieldName, sortDirection } = event.detail;
    this.sortedBy = fieldName;
    this.sortedDirection = sortDirection;
    this.rows = sortRows(this.rows, fieldName, sortDirection);
  }

  handleRowAction(event) {
    const { action, row } = event.detail;
    if (action.name === "open") {
      this[NavigationMixin.Navigate]({
        type: "standard__recordPage",
        attributes: {
          recordId: row.id,
          objectApiName: row.objectApiName,
          actionName: "view"
        }
      });
    }
  }

  async handleRefresh() {
    this.saving = true;
    try {
      await refreshApex(this.wiredResult);
    } finally {
      this.saving = false;
    }
  }

  async handleSave(event) {
    const drafts = event.detail.draftValues.map((d) => ({
      id: d.id,
      notes: d.notes
    }));
    this.saving = true;
    try {
      const count = await saveNotes({ draftsJson: JSON.stringify(drafts) });
      this.dispatchEvent(
        new ShowToastEvent({
          title: "Notes saved",
          message: `${count} transaction note(s) updated.`,
          variant: "success"
        })
      );
      this.draftValues = [];
      await refreshApex(this.wiredResult);
      await notifyRecordUpdateAvailable(
        drafts.map((d) => ({ recordId: d.id }))
      );
    } catch (error) {
      this.dispatchEvent(
        new ShowToastEvent({
          title: "Notes not saved",
          message: reduceError(error),
          variant: "error"
        })
      );
    } finally {
      this.saving = false;
    }
  }

  handleCancel() {
    this.draftValues = [];
  }
}
