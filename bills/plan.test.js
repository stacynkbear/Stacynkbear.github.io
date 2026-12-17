const assert = require("assert");
const P = require("./plan.js");

let passed = 0;
function check(cond, message) {
  assert.ok(cond, message);
  passed += 1;
}
function eq(actual, expected, message) {
  assert.strictEqual(actual, expected, (message || "") + " expected " + expected + " got " + actual);
  passed += 1;
}

const data = P.defaultData();
const bills = data.bills;
const budgetsOff = data.budgets;

function week(iso, extra) {
  const rows = P.planWeeks(Object.assign({
    bills: bills,
    budgets: budgetsOff,
    anchorISO: "2026-11-25",
    startingCents: 0,
    paydayAnchorISO: "2026-09-11",
    paydayCents: 200112,
    weekStartISOs: [iso],
  }, extra || {}));
  return rows[0];
}

// Spreadsheet formula: Fri paycheck is added to the NEXT deposit day.
const sheet = P.chainDeposits(100000, [
  { spendingCents: 50000, paydayCents: 200000 },
  { spendingCents: 311900, paydayCents: 0 },
  { spendingCents: 972600, paydayCents: 0 },
]);
eq(sheet[0].deposit, 0, "sheet week 1 deposit");
eq(sheet[0].leftover, 50000, "sheet week 1 leftover");
eq(sheet[1].moneyIn, 250000, "sheet week 2 money in");
eq(sheet[1].deposit, 61900, "sheet week 2 deposit");
eq(sheet[1].leftover, 0, "sheet week 2 leftover");
eq(sheet[2].moneyIn, 0, "sheet week 3 money in");
eq(sheet[2].deposit, 972600, "sheet week 3 deposit");

eq(P.monthWeekStarts(2026, 11).join(","), [
  "2026-11-25", "2026-12-02", "2026-12-09", "2026-12-16", "2026-12-23", "2026-12-30",
].join(","), "December 2026 weeks");
eq(P.monthWeekStarts(2027, 0).join(","), [
  "2026-12-30", "2027-01-06", "2027-01-13", "2027-01-20", "2027-01-27",
].join(","), "January 2027 weeks");

["2026-09-11", "2026-09-25", "2026-10-09", "2026-10-23", "2026-11-06", "2026-11-20", "2026-12-04", "2026-12-18", "2027-01-01", "2027-01-15", "2027-01-29"].forEach(function (iso) {
  check(P.isPayday(P.utcFromISO(iso), "2026-09-11"), iso + " is a payday");
  eq(new Date(P.utcFromISO(iso)).getUTCDay(), 5, iso + " is Friday");
});
check(!P.isPayday(P.utcFromISO("2026-12-11"), "2026-09-11"), "Dec 11 is off cycle");
check(P.isPayday(P.utcFromISO("2026-12-11"), "2026-12-11"), "edited anchor");
check(!P.isPayday(P.utcFromISO("2026-12-18"), "2026-12-11"), "Dec 18 drops when anchor moves");

const state = bills.find((b) => b.id === "state-tax");
eq(state.amountCents, 150000, "state tax amount");
eq(state.varies, false, "state tax is fixed");
eq(state.dueDay, 1, "state tax day");
check(!bills.some((b) => /t-mobile|starlink|nfl|adobe|hulu/i.test(b.name)), "ended bills stay out");
eq(bills.find((b) => b.id === "prime-2").enabled, false, "second prime is off");
eq(bills.find((b) => b.id === "stacy-capone").needsAmount, true, "stacy amount missing");
eq(bills.find((b) => b.id === "stacy-capone").amountCents, 0, "stacy amount blank");
eq(bills.find((b) => b.id === "property-tax").dueMonth, 12, "property tax month");
eq(bills.find((b) => b.id === "discord").dueMonth, 9, "discord month");
eq(data.paydayCents, 200112, "payday default");

const dec1 = week("2026-11-25");
// Wed Nov 25–Tue Dec 1 also holds the end of November: day 31 becomes Nov 30.
eq(dec1.spendingCents, 906766, "Nov 25 week total");
eq(dec1.depositCents, 906766, "Nov 25 deposit from 0");
eq(dec1.paydayISO, null, "no payday on Nov 25 week");
eq(dec1.leftoverCents, 0, "Nov 25 leftover");
eq(dec1.items.map((i) => i.billId).join(","), "yt-apple,ford,tesla,papa,yt-google,state-tax,mortgage-1,mortgage-2,snackcrate,youtube-tv,apple-data-1", "Nov 25 week bills");
const stateOnWeek = dec1.items.find((i) => i.billId === "state-tax");
eq(stateOnWeek.amountCents, 150000, "state tax on the week");
eq(stateOnWeek.dateISO, "2026-12-01", "state tax date");
eq(dec1.items.find((i) => i.billId === "yt-google").dateISO, "2026-11-30", "Nov 31 becomes Nov 30");
eq(dec1.items.find((i) => i.billId === "yt-google").clamped, true, "youtube premium clamped");

const dec2 = week("2026-12-02");
eq(dec2.spendingCents, 15156, "Dec 2 week total");
eq(dec2.depositCents, 15156, "Dec 2 deposit");
eq(dec2.paydayISO, "2026-12-04", "Dec 4 payday");
eq(dec2.leftoverCents, 0, "Dec 2 leftover");

const dec9 = week("2026-12-09");
eq(dec9.moneyInCents, 200112, "Dec 9 gets Dec 4 paycheck");
eq(dec9.fromPaycheckCents, 200112, "paycheck source");
eq(dec9.spendingCents, 53848, "Dec 9 total");
eq(dec9.depositCents, 0, "Dec 9 covered");
eq(dec9.leftoverCents, 146264, "Dec 9 leftover");
eq(dec9.paydayISO, null, "no payday Dec 9");

const dec16 = week("2026-12-16");
eq(dec16.moneyInCents, 146264, "Dec 16 money in");
eq(dec16.spendingCents, 264189, "Dec 16 total");
eq(dec16.depositCents, 117925, "Dec 16 deposit");
eq(dec16.paydayISO, "2026-12-18", "Dec 18 payday");
eq(dec16.leftoverCents, 0, "Dec 16 leftover");

const dec23 = week("2026-12-23");
eq(dec23.moneyInCents, 200112, "Dec 23 gets Dec 18 paycheck");
eq(dec23.spendingCents, 198183, "Dec 23 total");
eq(dec23.depositCents, 0, "Dec 23 covered");
eq(dec23.leftoverCents, 1929, "Dec 23 leftover");

const dec30 = week("2026-12-30");
eq(dec30.moneyInCents, 1929, "Dec 30 money in");
eq(dec30.spendingCents, 1423690, "Dec 30 total includes Jan 1-5 and property tax");
eq(dec30.depositCents, 1421761, "Dec 30 deposit");
eq(dec30.paydayISO, "2027-01-01", "Jan 1 payday");
check(dec30.items.some((i) => i.billId === "property-tax" && i.dateISO === "2026-12-31"), "property tax Dec 31");
check(dec30.items.some((i) => i.billId === "papa" && i.dateISO === "2026-12-30"), "papa truck");
check(dec30.items.some((i) => i.billId === "state-tax" && i.dateISO === "2027-01-01"), "Jan 1 state tax in this week");
check(!dec30.items.some((i) => i.billId === "prime-2"), "second prime stays off");
check(!dec30.items.some((i) => i.billId === "discord"), "discord is not in December");

const jan = P.planWeeks({
  bills: bills,
  budgets: budgetsOff,
  anchorISO: "2026-11-25",
  startingCents: 0,
  paydayAnchorISO: "2026-09-11",
  paydayCents: 200112,
  weekStartISOs: P.monthWeekStarts(2027, 0),
});
eq(jan[0].startISO, "2026-12-30", "January opens with the Dec 30 week");
eq(jan[0].depositCents, 1421761, "same Dec 30 deposit");
eq(jan[1].startISO, "2027-01-06", "Jan 6");
eq(jan[1].moneyInCents, 200112, "Jan 6 gets Jan 1 paycheck");
eq(jan[1].spendingCents, 32898, "Jan 6 total");
eq(jan[1].depositCents, 0, "Jan 6 covered");
eq(jan[1].leftoverCents, 167214, "Jan 6 leftover");
eq(jan[2].startISO, "2027-01-13", "Jan 13");
eq(jan[2].depositCents, 105935, "Jan 13 deposit");
eq(jan[2].paydayISO, "2027-01-15", "Jan 15 payday");
eq(jan[2].spendingCents, 273149, "Jan 13 total");
eq(jan[3].startISO, "2027-01-20", "Jan 20");
eq(jan[3].depositCents, 0, "Jan 20 covered");
eq(jan[3].moneyInCents, 200112, "Jan 20 paycheck");
eq(jan[3].leftoverCents, 105774, "Jan 20 leftover");
eq(jan[3].spendingCents, 94338, "Jan 20 total");
eq(jan[4].startISO, "2027-01-27", "Jan 27");
eq(jan[4].depositCents, 812450, "Jan 27 deposit");
eq(jan[4].spendingCents, 918224, "Jan 27 total");
eq(jan[4].paydayISO, "2027-01-29", "Jan 29 payday");
check(!jan[4].items.some((i) => i.billId === "property-tax"), "property tax is not a January bill");
check(jan[1].items.some((i) => i.billId === "state-tax" && i.amountCents === 150000) === false, "state tax is not due Jan 6");
check(jan[4].items.some((i) => i.billId === "state-tax" && i.dateISO === "2027-02-01" && i.amountCents === 150000), "Feb 1 state tax");

const withBudget = week("2026-12-02", {
  budgets: [
    { id: "groceries", name: "Groceries", amountCents: 20000, enabled: true },
    { id: "dispensary", name: "Dispensary", amountCents: 30000, enabled: true },
  ],
});
eq(withBudget.spendingCents, 65156, "weekly budgets add 500");
eq(withBudget.items.filter((i) => i.kind === "budget").length, 2, "both budgets");
eq(data.budgets.find((b) => b.id === "other").enabled, false, "other spending starts off");
eq(data.budgets.find((b) => b.id === "other").amountCents, 0, "other spending starts at 0");
const otherOn = week("2026-12-16", {
  startingCents: 103606,
  anchorISO: "2026-12-16",
  budgets: data.budgets.map((b) => b.id === "other" ? { id: "other", name: "Other spending", amountCents: 5000, enabled: true } : b),
});
eq(otherOn.spendingCents, 269189, "other spending adds 50 to the week");
eq(otherOn.depositCents, 165583, "other spending is in the deposit");
eq(otherOn.items.some((i) => i.billId === "other" && i.amountCents === 5000), true, "other spending line");
const otherZero = week("2026-12-16", {
  startingCents: 103606,
  anchorISO: "2026-12-16",
  budgets: data.budgets,
});
eq(otherZero.spendingCents, 264189, "off other spending does not change the week");
eq(otherZero.depositCents, 160583, "off other spending does not change the deposit");
eq(bills.find((b) => b.id === "state-tax").amountCents, 150000, "state tax stays 1500");

const bigStart = week("2026-11-25", { startingCents: 1000000 });
eq(bigStart.depositCents, 0, "10000 covers the Nov 25 week");
eq(bigStart.leftoverCents, 93234, "leftover after 10000");
const later = week("2026-12-16", { startingCents: 1000000 });
eq(later.moneyInCents, 224342, "carry reaches Dec 16");
eq(later.depositCents, 39847, "Dec 16 deposit after a 10000 start");

const feb = P.itemsForWeek(bills, budgetsOff, P.weekStartUTC(P.utcFromISO("2027-02-28")));
const papa = feb.find((i) => i.billId === "papa");
const yt = feb.find((i) => i.billId === "yt-google");
eq(papa.dateISO, "2027-02-28", "Feb uses the 28th for day 30");
eq(papa.clamped, true, "papa clamped");
eq(yt.dateISO, "2027-02-28", "Feb uses the 28th for day 31");
const leap = P.dueUTC(2028, 1, 31);
eq(P.isoFromUTC(leap.utc), "2028-02-29", "leap year last day");
const april = P.dueUTC(2027, 3, 31);
eq(P.isoFromUTC(april.utc), "2027-04-30", "April 31 becomes April 30");

const sep = P.itemsForWeek(bills, budgetsOff, P.weekStartUTC(P.utcFromISO("2026-09-07")));
check(sep.some((i) => i.billId === "discord" && i.dateISO === "2026-09-07" && i.amountCents === 66920), "discord in September");

eq(P.nextDepositISO("2026-12-15"), "2026-12-16", "Tuesday's next deposit");
eq(P.nextDepositISO("2026-12-16"), "2026-12-16", "Wednesday is deposit day");
eq(P.formatCents(150000), "$1,500.00", "format state tax");
eq(P.formatCents(117925), "$1,179.25", "format deposit");
const dec16Plan = {
  bills: bills,
  budgets: budgetsOff,
  anchorISO: "2026-12-16",
  startingCents: 103606,
  paydayAnchorISO: "2026-09-11",
  paydayCents: 200112,
  weekStartISOs: ["2026-12-16", "2026-12-23"],
};
const beforeIrs = P.planWeeks(dec16Plan);
eq(beforeIrs[0].spendingCents, 264189, "Dec 16 total before paid");
eq(beforeIrs[0].depositCents, 160583, "Dec 16 deposit before paid");
eq(beforeIrs[0].moneyInCents, 103606, "typed balance");
eq(beforeIrs[0].leftoverCents, 0, "no leftover before IRS is paid");
const afterIrs = P.planWeeks(Object.assign({}, dec16Plan, { paid: { "irs:2026-12-16": true } }));
eq(afterIrs[0].spendingCents, 14189, "IRS comes off the week total");
eq(afterIrs[0].depositCents, 0, "deposit is covered after IRS");
eq(afterIrs[0].moneyInCents, 103606, "typed balance stays");
eq(afterIrs[0].leftoverCents, 89417, "leftover after paying IRS early");
eq(afterIrs[1].fromLeftoverCents, 89417, "leftover carries to Dec 23");
eq(afterIrs[1].fromPaycheckCents, 200112, "Dec 18 paycheck still counts next week");
eq(afterIrs[1].moneyInCents, 289529, "Dec 23 money in");
eq(afterIrs[1].depositCents, 0, "Dec 23 stays covered");
eq(afterIrs[1].leftoverCents, 91346, "Dec 23 leftover grows");
const unchecked = P.planWeeks(Object.assign({}, dec16Plan, { paid: {} }));
eq(unchecked[0].spendingCents, 264189, "unchecking puts the IRS amount back");
eq(unchecked[0].depositCents, 160583, "deposit returns");
eq(unchecked[1].leftoverCents, 1929, "later leftover returns");

eq(P.parseDollars("1,500.00"), 150000, "parse");
eq(P.parseDollars(""), null, "empty parse");
eq(P.parseDollars("0"), 0, "zero parse");

console.log("plan.test.js: " + passed + " checks passed");
