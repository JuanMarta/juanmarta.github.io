import assert from "node:assert/strict";
import test from "node:test";
import {
  stops,
  routeDistance,
  optimizeRoute,
  routeMetrics,
  initialExpenses,
  transitionExpense,
  expenseMetrics,
  amountToCents,
  initialSyncState,
  processEvents,
  events,
} from "../demo-models.js";

test("route optimization retains each selected stop and never increases distance", () => {
  for (let mask = 0; mask < 2 ** stops.length; mask++) {
    const selected = stops.filter((_, index) => mask & (1 << index));
    const baseline = selected.map((stop) => stop.id);
    const result = optimizeRoute(selected);
    assert.deepEqual(
      result.map((stop) => stop.id).sort(),
      [...baseline].sort(),
    );
    assert.deepEqual(
      selected.map((stop) => stop.id),
      baseline,
    );
    assert.ok(routeDistance(result) <= routeDistance(selected) + 1e-8);
    assert.ok(routeMetrics(result, selected).saving >= 0);
  }
  assert.ok(routeDistance(optimizeRoute(stops)) < routeDistance(stops));
  assert.deepEqual(routeMetrics([], []), {
    kilometers: 0,
    minutes: 0,
    saving: 0,
  });
});

test("expense approvals require submission and totals reflect approved cents only", () => {
  const records = initialExpenses();
  const draft = records[2];
  assert.equal(transitionExpense(draft, "approved"), draft);
  const pending = transitionExpense(draft, "pending");
  const approved = transitionExpense(pending, "approved");
  assert.equal(approved.status, "approved");
  assert.equal(transitionExpense(approved, "rejected"), approved);
  assert.equal(transitionExpense(pending, "rejected").status, "rejected");
  assert.equal(
    expenseMetrics([...records.slice(0, 2), approved]).approvedCents,
    4675,
  );
  assert.equal(amountToCents("24.50"), 2450);
  for (const amount of ["", "-1", "0", "1.001", "10001", "NaN"]) {
    assert.equal(amountToCents(amount), null);
  }
});

test("retry applies an event once and a stale version cannot overwrite current state", () => {
  const state = initialSyncState();
  processEvents(state, events);
  assert.equal(state.applied, 2);
  assert.equal(state.duplicates, 1);
  assert.equal(state.failed.size, 1);
  assert.equal(state.records.get("Oak Court").version, 2);
  processEvents(state, [...state.failed.values()]);
  assert.equal(state.applied, 3);
  assert.equal(state.failed.size, 0);
  processEvents(state, events);
  assert.equal(state.applied, 3);
  assert.equal(state.duplicates, 5);
  processEvents(state, [
    { id: "STALE", site: "Oak Court", status: "Scheduled", version: 1 },
  ]);
  assert.deepEqual(state.records.get("Oak Court"), {
    status: "Completed",
    version: 2,
  });
  assert.equal(state.applied, 3);
});
