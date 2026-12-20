export const depot = { id: "depot", name: "Depot", x: 1, y: 1 };

export const stops = [
  { id: "A", name: "Oak Court", x: 7, y: 4.6, minutes: 35 },
  { id: "B", name: "Harbor Place", x: 2.4, y: 5.5, minutes: 40 },
  { id: "C", name: "Willow House", x: 8.5, y: 1.8, minutes: 25 },
  { id: "D", name: "Maple Tower", x: 4, y: 2.8, minutes: 30 },
  { id: "E", name: "Cedar Square", x: 5.4, y: 5.8, minutes: 45 },
  { id: "F", name: "Riverside", x: 2, y: 2.2, minutes: 20 },
];

function distance(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

export function routeDistance(route) {
  const roundTrip = [depot, ...route, depot];
  return roundTrip
    .slice(1)
    .reduce((sum, stop, index) => sum + distance(roundTrip[index], stop), 0);
}

export function optimizeRoute(selected) {
  const remaining = [...selected];
  const nearest = [];
  let current = depot;
  while (remaining.length) {
    const bestIndex = remaining.reduce(
      (best, stop, index) =>
        distance(current, stop) < distance(current, remaining[best])
          ? index
          : best,
      0,
    );
    current = remaining.splice(bestIndex, 1)[0];
    nearest.push(current);
  }
  let route =
    routeDistance(nearest) < routeDistance(selected) ? nearest : [...selected];
  // Improve the initial ordering by reversing subsequences with lower travel cost.
  // The demo has six stops; bounding passes keeps execution predictable.
  for (let pass = 0; pass < selected.length; pass++) {
    let improved = false;
    for (let start = 0; start < route.length - 1; start++) {
      for (let end = start + 1; end < route.length; end++) {
        const candidate = [
          ...route.slice(0, start),
          ...route.slice(start, end + 1).reverse(),
          ...route.slice(end + 1),
        ];
        if (routeDistance(candidate) < routeDistance(route) - 0.000001) {
          route = candidate;
          improved = true;
        }
      }
    }
    if (!improved) break;
  }
  return route;
}

export function routeMetrics(route, baseline) {
  const kilometers = routeDistance(route);
  const minutes = Math.round(
    (kilometers / 25) * 60 + route.reduce((sum, stop) => sum + stop.minutes, 0),
  );
  const saving = Math.max(0, routeDistance(baseline) - kilometers);
  return { kilometers, minutes, saving };
}

export const expenseTransitions = {
  draft: ["pending"],
  pending: ["approved", "rejected"],
  approved: [],
  rejected: [],
};

export function initialExpenses() {
  return [
    {
      id: 1,
      employee: "Avery Morgan",
      category: "Travel",
      cents: 1850,
      status: "pending",
    },
    {
      id: 2,
      employee: "Taylor Reed",
      category: "Supplies",
      cents: 3200,
      status: "approved",
    },
    {
      id: 3,
      employee: "Jordan Ellis",
      category: "Meals",
      cents: 1475,
      status: "draft",
    },
  ];
}

export function transitionExpense(record, next) {
  return expenseTransitions[record.status].includes(next)
    ? { ...record, status: next }
    : record;
}

export function expenseMetrics(records) {
  return {
    pending: records.filter((record) => record.status === "pending").length,
    approvedCents: records
      .filter((record) => record.status === "approved")
      .reduce((sum, record) => sum + record.cents, 0),
    count: records.length,
  };
}

export function amountToCents(amount) {
  const cents = Math.round(Number(amount) * 100);
  if (
    !Number.isFinite(cents) ||
    cents < 1 ||
    cents > 1_000_000 ||
    Math.abs(Number(amount) * 100 - cents) > 0.000001
  )
    return null;
  return cents;
}

export const events = [
  { id: "EV-101", site: "Oak Court", status: "Scheduled", version: 1 },
  {
    id: "EV-102",
    site: "Maple Tower",
    status: "Completed",
    version: 1,
    transientFailure: true,
  },
  { id: "EV-101", site: "Oak Court", status: "Scheduled", version: 1 },
  { id: "EV-103", site: "Oak Court", status: "Completed", version: 2 },
];

export function initialSyncState() {
  return {
    handled: new Set(),
    failed: new Map(),
    records: new Map(),
    applied: 0,
    duplicates: 0,
    log: [],
  };
}

export function processEvents(state, batch) {
  for (const event of batch) {
    if (state.handled.has(event.id)) {
      state.duplicates++;
      state.log.push(`${event.id} · Duplicate ignored`);
      continue;
    }
    if (event.transientFailure && !state.failed.has(event.id)) {
      state.failed.set(event.id, event);
      state.log.push(`${event.id} · Simulated timeout; awaiting retry`);
      continue;
    }
    const current = state.records.get(event.site);
    if (!current || event.version > current.version) {
      state.records.set(event.site, {
        status: event.status,
        version: event.version,
      });
      state.applied++;
      state.log.push(`${event.id} · Applied ${event.site} v${event.version}`);
    } else {
      state.log.push(`${event.id} · Older version ignored`);
    }
    state.handled.add(event.id);
    state.failed.delete(event.id);
  }
}
