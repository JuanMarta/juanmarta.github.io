import {
  depot,
  stops,
  optimizeRoute,
  routeMetrics,
  initialExpenses,
  expenseTransitions,
  transitionExpense,
  expenseMetrics,
  amountToCents,
  events,
  initialSyncState,
  processEvents,
} from "./demo-models.js";

const byId = (id) => document.getElementById(id);
const money = (cents) =>
  new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(
    cents / 100,
  );

function element(tag, text, className) {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  if (className) node.className = className;
  return node;
}

function cell(text) {
  return element("td", text);
}

// Route planner
let selected = new Set(stops.map((stop) => stop.id));
let optimized = false;
const canvas = byId("route-canvas");
const context = canvas.getContext("2d");

function mapPoint(stop) {
  return [36 + (stop.x / 10) * 488, 280 - (stop.y / 7) * 252];
}

function drawRoute(route) {
  if (!context) return;
  const styles = getComputedStyle(document.documentElement);
  const color = (name) => styles.getPropertyValue(name).trim();
  const background = color("--background");
  const ink = color("--text");
  const accent = color("--accent");
  const muted = color("--subtle");
  context.clearRect(0, 0, canvas.width, canvas.height);
  context.fillStyle = background;
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.strokeStyle = color("--line");
  context.lineWidth = 1;
  for (let x = 36; x <= 524; x += 49) {
    context.beginPath();
    context.moveTo(x, 28);
    context.lineTo(x, 280);
    context.stroke();
  }
  for (let y = 28; y <= 280; y += 36) {
    context.beginPath();
    context.moveTo(36, y);
    context.lineTo(524, y);
    context.stroke();
  }
  if (route.length) {
    context.strokeStyle = accent;
    context.lineWidth = 3;
    context.lineJoin = "round";
    context.setLineDash([7, 5]);
    context.beginPath();
    context.moveTo(...mapPoint(depot));
    for (const stop of [...route, depot]) context.lineTo(...mapPoint(stop));
    context.stroke();
    context.setLineDash([]);
  }
  const [dx, dy] = mapPoint(depot);
  context.fillStyle = ink;
  context.fillRect(dx - 7, dy - 7, 14, 14);
  context.font = "600 13px system-ui";
  context.textAlign = "center";
  context.fillText("Depot", dx, dy + 25);
  for (const stop of stops) {
    const [x, y] = mapPoint(stop);
    const index = route.findIndex((item) => item.id === stop.id);
    context.beginPath();
    context.arc(x, y, 10, 0, Math.PI * 2);
    context.fillStyle = index >= 0 ? accent : background;
    context.strokeStyle = index >= 0 ? accent : muted;
    context.lineWidth = 2;
    context.fill();
    context.stroke();
    context.fillStyle = index >= 0 ? background : muted;
    context.font = "600 11px system-ui";
    context.fillText(index >= 0 ? String(index + 1) : stop.id, x, y + 4);
    context.fillStyle = ink;
    context.font = "12px system-ui";
    context.fillText(stop.name, x, y - 17);
  }
}

function renderRoute() {
  const baseline = stops.filter((stop) => selected.has(stop.id));
  const route = optimized ? optimizeRoute(baseline) : baseline;
  const result = routeMetrics(route, baseline);
  byId("route-distance").textContent = `${result.kilometers.toFixed(1)} km`;
  byId("route-time").textContent =
    `${Math.floor(result.minutes / 60)}h ${result.minutes % 60}m`;
  byId("route-saving").textContent = `${result.saving.toFixed(1)} km`;
  byId("route-optimize").disabled = route.length < 2 || optimized;
  byId("route-original").disabled = !optimized;
  byId("route-status").textContent = !route.length
    ? "Select at least one stop to plan a route."
    : `${optimized ? "Optimized" : "Original"} order · ${route.length} selected stops · returns to depot.`;
  byId("route-order").replaceChildren(
    ...route.map((stop) => element("li", stop.name)),
  );
  drawRoute(route);
}

function renderStops() {
  byId("route-stops").replaceChildren(
    ...stops.map((stop) => {
      const label = element("label", undefined, "stop-option");
      const input = document.createElement("input");
      input.type = "checkbox";
      input.checked = selected.has(stop.id);
      const description = element("span", stop.name);
      description.append(element("small", `${stop.minutes} min service`));
      label.append(input, description);
      input.addEventListener("change", () => {
        if (input.checked) selected.add(stop.id);
        else selected.delete(stop.id);
        optimized = false;
        renderRoute();
      });
      return label;
    }),
  );
}
byId("route-optimize").addEventListener("click", () => {
  optimized = true;
  renderRoute();
});
byId("route-original").addEventListener("click", () => {
  optimized = false;
  renderRoute();
});
byId("route-reset").addEventListener("click", () => {
  selected = new Set(stops.map((stop) => stop.id));
  optimized = false;
  renderStops();
  renderRoute();
});
new MutationObserver(renderRoute).observe(document.documentElement, {
  attributes: true,
  attributeFilter: ["data-theme"],
});
renderStops();
renderRoute();

// Expense approvals
let expenses = initialExpenses();
let nextExpenseId = expenses.length + 1;
const expenseForm = byId("expense-form");
const statusNames = {
  draft: "Draft",
  pending: "Pending review",
  approved: "Approved",
  rejected: "Rejected",
};
const actionNames = {
  pending: "Submit",
  approved: "Approve",
  rejected: "Reject",
};

function renderExpenses() {
  const metrics = expenseMetrics(expenses);
  byId("expense-pending").textContent = metrics.pending;
  byId("expense-approved").textContent = money(metrics.approvedCents);
  byId("expense-total").textContent = metrics.count;
  byId("expense-rows").replaceChildren(
    ...expenses.map((record) => {
      const row = document.createElement("tr");
      const employee = cell(record.employee);
      employee.append(element("small", `#${record.id} · ${record.category}`));
      const status = element("span", statusNames[record.status], "state-label");
      status.dataset.status = record.status;
      const statusCell = cell();
      statusCell.append(status);
      const actions = cell();
      for (const next of expenseTransitions[record.status]) {
        const button = element("button", actionNames[next], "demo-button");
        button.type = "button";
        button.setAttribute(
          "aria-label",
          `${actionNames[next]} expense ${record.id} for ${record.employee}`,
        );
        button.addEventListener("click", () => {
          const index = expenses.findIndex((item) => item.id === record.id);
          expenses[index] = transitionExpense(expenses[index], next);
          renderExpenses();
          // Restore focus to the row when the action that had focus has been removed.
          const updatedRow = byId("expense-rows").children[index];
          updatedRow.tabIndex = -1;
          updatedRow.focus();
          byId("expense-status").textContent =
            `Expense #${record.id}: ${statusNames[expenses[index].status]}.`;
        });
        actions.append(button);
      }
      if (!actions.hasChildNodes()) actions.textContent = "—";
      row.append(employee, cell(money(record.cents)), statusCell, actions);
      return row;
    }),
  );
}
expenseForm.addEventListener("submit", (event) => {
  event.preventDefault();
  const fields = new FormData(expenseForm);
  const cents = amountToCents(fields.get("amount"));
  if (cents === null) {
    byId("expense-status").textContent =
      "Enter an amount between $0.01 and $10,000 with up to two decimal places.";
    return;
  }
  const record = {
    id: nextExpenseId++,
    employee: fields.get("employee"),
    category: fields.get("category"),
    cents,
    status: "draft",
  };
  expenses.push(record);
  renderExpenses();
  byId("expense-status").textContent =
    `Draft expense #${record.id} created for ${record.employee}.`;
});
byId("expense-reset").addEventListener("click", () => {
  expenses = initialExpenses();
  nextExpenseId = expenses.length + 1;
  expenseForm.reset();
  renderExpenses();
  byId("expense-status").textContent =
    "Expense register reset to the sample records.";
});
renderExpenses();

// Data synchronization
let syncState = initialSyncState();
byId("sync-events").replaceChildren(
  ...events.map((event, index) => {
    const row = element("li");
    const title = element("span");
    title.append(
      element("code", event.id),
      document.createTextNode(` · ${event.site}`),
    );
    const note = event.transientFailure
      ? "Transient failure"
      : events.slice(0, index).some((old) => old.id === event.id)
        ? "Duplicate"
        : `Version ${event.version}`;
    row.append(title, element("small", note));
    return row;
  }),
);
function renderSync() {
  byId("sync-applied").textContent = syncState.applied;
  byId("sync-duplicates").textContent = syncState.duplicates;
  byId("sync-failed").textContent = syncState.failed.size;
  byId("sync-retry").disabled = syncState.failed.size === 0;
  const rows = [...syncState.records].map(([site, record]) => {
    const row = document.createElement("tr");
    row.append(cell(site), cell(record.status), cell(record.version));
    return row;
  });
  if (!rows.length) {
    const row = document.createElement("tr");
    const empty = cell("No events applied yet.");
    empty.colSpan = 3;
    row.append(empty);
    rows.push(row);
  }
  byId("sync-records").replaceChildren(...rows);
  byId("sync-log").replaceChildren(
    ...(syncState.log.length
      ? syncState.log.slice(-30)
      : ["Ready to process the sample batch."]
    ).map((message) => element("p", message)),
  );
  byId("sync-log").scrollTop = byId("sync-log").scrollHeight;
}
byId("sync-process").addEventListener("click", () => {
  processEvents(syncState, events);
  renderSync();
});
byId("sync-retry").addEventListener("click", () => {
  processEvents(syncState, [...syncState.failed.values()]);
  renderSync();
});
byId("sync-reset").addEventListener("click", () => {
  syncState = initialSyncState();
  renderSync();
});
renderSync();
