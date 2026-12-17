// Wednesday bill plan.
//
// A week runs Wednesday through the next Tuesday. She deposits on Wednesday
// enough to cover that whole week, using the balance already in the bank
// (or leftover from the previous Wednesday). A Friday paycheck is not used
// for that Wednesday. It is added to the following Wednesday, the same way
// the December sheet adds Fri Dec 18 to the next deposit day:
//   deposit = max(0, spending - money in before)
//   leftover = money in before + deposit - spending
//   next money in = leftover + paycheck that landed this week
// A bill checked paid is left out of that week's spending, so the deposit
// drops right away and the leftover carries forward. The typed balance
// is not changed.
(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  if (root) root.BillsPlan = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  const MONTHS = [
    "January", "February", "March", "April", "May", "June",
    "July", "August", "September", "October", "November", "December",
  ];
  const MONTHS_SHORT = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const WEEKDAYS_SHORT = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

  function utcFromISO(iso) {
    const [y, m, d] = iso.split("-").map(Number);
    return Date.UTC(y, m - 1, d);
  }

  function isoFromUTC(utc) {
    const d = new Date(utc);
    const y = d.getUTCFullYear();
    const m = String(d.getUTCMonth() + 1).padStart(2, "0");
    const day = String(d.getUTCDate()).padStart(2, "0");
    return y + "-" + m + "-" + day;
  }

  function addDays(utc, n) {
    return utc + n * 86400000;
  }

  function parts(utc) {
    const d = new Date(utc);
    return {
      y: d.getUTCFullYear(),
      m: d.getUTCMonth(),
      d: d.getUTCDate(),
      w: d.getUTCDay(),
    };
  }

  function weekStartUTC(utc) {
    const back = (new Date(utc).getUTCDay() + 4) % 7;
    return addDays(utc, -back);
  }

  function daysInMonth(year, monthIndex) {
    return new Date(Date.UTC(year, monthIndex + 1, 0)).getUTCDate();
  }

  function dueUTC(year, monthIndex, dueDay) {
    const last = daysInMonth(year, monthIndex);
    const day = Math.min(Math.max(1, dueDay), last);
    return { utc: Date.UTC(year, monthIndex, day), day: day, clamped: day !== dueDay, last: last };
  }

  function isPayday(utc, anchorISO) {
    const diff = Math.round((utc - utcFromISO(anchorISO)) / 86400000);
    return diff % 14 === 0;
  }

  function fridayOfWeek(utc) {
    return addDays(weekStartUTC(utc), 2);
  }

  function nextDepositISO(todayISO) {
    const start = weekStartUTC(utcFromISO(todayISO));
    if (isoFromUTC(start) === todayISO) return todayISO;
    return isoFromUTC(addDays(start, 7));
  }

  function monthWeekStarts(year, monthIndex) {
    const last = daysInMonth(year, monthIndex);
    const starts = [];
    const seen = new Set();
    for (let day = 1; day <= last; day++) {
      const iso = isoFromUTC(weekStartUTC(Date.UTC(year, monthIndex, day)));
      if (!seen.has(iso)) {
        seen.add(iso);
        starts.push(iso);
      }
    }
    return starts;
  }

  function defaultBills() {
    return [
      bill("state-tax", "State tax (MO Revenue)", 150000, 1, { sort: 10 }),
      bill("mortgage-1", "Mortgage 1 (Members)", 309900, 1, { sort: 20 }),
      bill("mortgage-2", "Mortgage 2 (Members)", 161148, 1, { sort: 30 }),
      bill("snackcrate", "SnackCrate", 5899, 1, { sort: 40 }),
      bill("youtube-tv", "YouTube TV", 8299, 1, { sort: 50 }),
      bill("apple-data-1", "Apple extra data", 99, 1, { sort: 60 }),
      bill("country-life", "Country Life insurance", 12957, 2, { sort: 70 }),
      bill("stacy-capone", "Stacy Capital One", 0, 5, { sort: 80, needsAmount: true, note: "Amount unknown. Fill it in when it posts." }),
      bill("spotify", "Spotify", 2199, 7, { sort: 90 }),
      bill("apple-data-2", "Apple extra data", 99, 9, { sort: 100, note: "Second monthly charge" }),
      bill("jay-capone", "Jay Capital One", 30600, 11, { sort: 110, note: "Sometimes $315" }),
      bill("mysubaru", "MySubaru subscription", 495, 13, { sort: 120 }),
      bill("evergy", "Evergy electric", 13166, 14, { sort: 130, varies: true }),
      bill("water", "Water (PWSD)", 6488, 14, { sort: 140, varies: true }),
      bill("grok", "Grok Bot", 3000, 15, { sort: 150 }),
      bill("irs", "IRS payment", 250000, 16, { sort: 160 }),
      bill("microsoft", "Microsoft (PayPal)", 2299, 20, { sort: 170 }),
      bill("fiber", "United Fiber internet", 10290, 21, { sort: 180 }),
      bill("prime-1", "Amazon Prime", 1600, 21, { sort: 190 }),
      bill("subaru", "Subaru car payment", 77351, 23, { sort: 200 }),
      bill("disney", "Disney Plus", 1299, 24, { sort: 210 }),
      bill("yt-apple", "YouTube Premium via Apple", 1499, 26, { sort: 220 }),
      bill("ford", "Ford Explorer", 107419, 27, { sort: 230 }),
      bill("tesla", "Tesla Full Self-Driving", 10615, 27, { sort: 240 }),
      bill("papa", "Papa truck", 149189, 30, { sort: 250 }),
      bill("prime-2", "Amazon Prime second charge", 1600, 30, { sort: 260, enabled: false, note: "Off. It did not show up in November." }),
      bill("yt-google", "Google YouTube Premium", 2699, 31, { sort: 270 }),
      bill("property-tax", "Property tax", 623500, 31, { sort: 280, cadence: "yearly", dueMonth: 12, note: "Once a year." }),
      bill("discord", "Discord", 66920, 7, { sort: 290, cadence: "yearly", dueMonth: 9, note: "Once a year." }),
    ];
  }

  function bill(id, name, amountCents, dueDay, extra) {
    return Object.assign({
      id: id,
      name: name,
      amountCents: amountCents,
      dueDay: dueDay,
      dueMonth: 1,
      enabled: true,
      varies: false,
      needsAmount: false,
      note: "",
      cadence: "monthly",
      sort: 0,
    }, extra || {});
  }

  function defaultBudgets() {
    return [
      { id: "groceries", name: "Groceries", amountCents: 20000, enabled: false },
      { id: "dispensary", name: "Dispensary", amountCents: 30000, enabled: false },
      { id: "other", name: "Other spending", amountCents: 0, enabled: false },
    ];
  }

  function defaultData() {
    return {
      version: 1,
      startingCents: null,
      anchorISO: null,
      paydayCents: 200112,
      paydayAnchorISO: "2026-09-11",
      budgets: defaultBudgets(),
      bills: defaultBills(),
      paid: {},
    };
  }

  function itemsForWeek(bills, budgets, weekStart) {
    const weekEnd = addDays(weekStart, 6);
    const months = [];
    const seen = new Set();
    for (let i = 0; i < 7; i++) {
      const p = parts(addDays(weekStart, i));
      const key = p.y + "-" + p.m;
      if (!seen.has(key)) {
        seen.add(key);
        months.push(p);
      }
    }
    const items = [];
    bills.forEach(function (b) {
      if (!b.enabled) return;
      months.forEach(function (p) {
        if (b.cadence === "yearly" && Number(b.dueMonth) !== p.m + 1) return;
        const due = dueUTC(p.y, p.m, Number(b.dueDay));
        if (due.utc < weekStart || due.utc > weekEnd) return;
        items.push({
          key: b.id + ":" + isoFromUTC(due.utc),
          billId: b.id,
          name: b.name,
          amountCents: Math.round(Number(b.amountCents) || 0),
          dateISO: isoFromUTC(due.utc),
          varies: !!b.varies,
          needsAmount: !!b.needsAmount,
          note: b.note || "",
          clamped: due.clamped,
          dueDay: Number(b.dueDay),
          kind: b.cadence === "yearly" ? "yearly" : "monthly",
          sort: Number(b.sort) || 0,
        });
      });
    });
    (budgets || []).forEach(function (b, index) {
      if (!b.enabled) return;
      items.push({
        key: "budget:" + b.id + ":" + isoFromUTC(weekStart),
        billId: b.id,
        name: b.name,
        amountCents: Math.round(Number(b.amountCents) || 0),
        dateISO: isoFromUTC(weekStart),
        varies: false,
        needsAmount: false,
        note: "Every week",
        clamped: false,
        dueDay: null,
        kind: "budget",
        sort: 1000 + index,
      });
    });
    items.sort(function (a, b) {
      if ((a.kind === "budget") !== (b.kind === "budget")) return a.kind === "budget" ? 1 : -1;
      if (a.dateISO !== b.dateISO) return a.dateISO < b.dateISO ? -1 : 1;
      return a.sort - b.sort;
    });
    return items;
  }

  function planWeeks(opts) {
    const anchor = weekStartUTC(utcFromISO(opts.anchorISO));
    const wanted = opts.weekStartISOs.map(function (iso) {
      return weekStartUTC(utcFromISO(iso));
    });
    const first = Math.min.apply(null, wanted);
    const last = Math.max.apply(null, wanted);
    const byStart = new Map();
    let walk = Math.min(anchor, first);
    let carryLeftover = 0;
    let carryPay = 0;
    let started = false;
    const known = opts.startingCents != null && opts.startingCents !== "";
    const paid = opts.paid || {};
    while (walk <= last) {
      const items = itemsForWeek(opts.bills, opts.budgets, walk);
      let spending = 0;
      let unknown = false;
      items.forEach(function (item) {
        if (paid[item.key]) return;
        spending += item.amountCents;
        if (item.needsAmount && item.amountCents === 0) unknown = true;
      });
      const friday = addDays(walk, 2);
      const payday = isPayday(friday, opts.paydayAnchorISO);
      const row = {
        startISO: isoFromUTC(walk),
        endISO: isoFromUTC(addDays(walk, 6)),
        items: items,
        spendingCents: spending,
        unknownAmount: unknown,
        paydayISO: payday ? isoFromUTC(friday) : null,
        paydayCents: payday ? Math.round(Number(opts.paydayCents) || 0) : 0,
        moneyInCents: null,
        depositCents: null,
        leftoverCents: null,
        fromLeftoverCents: null,
        fromPaycheckCents: null,
        isAnchor: walk === anchor,
      };
      if (known && walk >= anchor) {
        const moneyIn = started ? carryLeftover + carryPay : Math.round(Number(opts.startingCents) || 0);
        const deposit = Math.max(0, spending - moneyIn);
        const leftover = moneyIn + deposit - spending;
        row.moneyInCents = moneyIn;
        row.depositCents = deposit;
        row.leftoverCents = leftover;
        row.fromLeftoverCents = started ? carryLeftover : 0;
        row.fromPaycheckCents = started ? carryPay : 0;
        carryLeftover = leftover;
        carryPay = payday ? row.paydayCents : 0;
        started = true;
      }
      byStart.set(walk, row);
      walk = addDays(walk, 7);
    }
    return opts.weekStartISOs.map(function (iso) {
      return byStart.get(weekStartUTC(utcFromISO(iso)));
    });
  }

  // Same formula as the Monday deposit columns on the December sheet.
  function chainDeposits(startingCents, weeks) {
    let moneyIn = startingCents;
    return weeks.map(function (week) {
      const deposit = Math.max(0, week.spendingCents - moneyIn);
      const leftover = moneyIn + deposit - week.spendingCents;
      const row = { moneyIn: moneyIn, deposit: deposit, leftover: leftover };
      moneyIn = leftover + (week.paydayCents || 0);
      return row;
    });
  }

  function formatCents(cents) {
    const neg = cents < 0;
    const n = Math.abs(Math.round(cents));
    const dollars = String(Math.floor(n / 100)).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
    return (neg ? "-$" : "$") + dollars + "." + String(n % 100).padStart(2, "0");
  }

  function dollarsInput(cents) {
    const n = Math.abs(Math.round(Number(cents) || 0));
    return Math.floor(n / 100) + "." + String(n % 100).padStart(2, "0");
  }

  function parseDollars(str) {
    const cleaned = String(str == null ? "" : str).trim().replace(/[$,]/g, "");
    if (cleaned === "") return null;
    if (!/^\d+(\.\d+)?$/.test(cleaned)) return undefined;
    const bits = cleaned.split(".");
    const whole = parseInt(bits[0], 10);
    const frac = bits[1] || "";
    if (frac.length <= 2) {
      return whole * 100 + parseInt((frac + "00").slice(0, 2), 10);
    }
    return Math.round(Number(cleaned) * 100);
  }

  function prettyDate(iso) {
    const p = parts(utcFromISO(iso));
    return WEEKDAYS_SHORT[p.w] + " " + MONTHS_SHORT[p.m] + " " + p.d;
  }

  function prettyRange(startISO, endISO) {
    const a = parts(utcFromISO(startISO));
    const b = parts(utcFromISO(endISO));
    const left = WEEKDAYS_SHORT[a.w] + " " + MONTHS_SHORT[a.m] + " " + a.d;
    const right = WEEKDAYS_SHORT[b.w] + " " + MONTHS_SHORT[b.m] + " " + b.d;
    if (a.y !== b.y) return left + ", " + a.y + " – " + right + ", " + b.y;
    if (a.m !== b.m) return left + " – " + right;
    return left + " – " + right;
  }

  function monthTitle(year, monthIndex) {
    return MONTHS[monthIndex] + " " + year;
  }

  function shiftMonth(year, monthIndex, delta) {
    const utc = Date.UTC(year, monthIndex + delta, 1);
    const d = new Date(utc);
    return { year: d.getUTCFullYear(), monthIndex: d.getUTCMonth() };
  }

  return {
    MONTHS: MONTHS,
    MONTHS_SHORT: MONTHS_SHORT,
    utcFromISO: utcFromISO,
    isoFromUTC: isoFromUTC,
    addDays: addDays,
    parts: parts,
    weekStartUTC: weekStartUTC,
    daysInMonth: daysInMonth,
    dueUTC: dueUTC,
    isPayday: isPayday,
    fridayOfWeek: fridayOfWeek,
    nextDepositISO: nextDepositISO,
    monthWeekStarts: monthWeekStarts,
    defaultBills: defaultBills,
    defaultBudgets: defaultBudgets,
    defaultData: defaultData,
    itemsForWeek: itemsForWeek,
    planWeeks: planWeeks,
    chainDeposits: chainDeposits,
    formatCents: formatCents,
    dollarsInput: dollarsInput,
    parseDollars: parseDollars,
    prettyDate: prettyDate,
    prettyRange: prettyRange,
    monthTitle: monthTitle,
    shiftMonth: shiftMonth,
  };
});
