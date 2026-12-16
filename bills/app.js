(function () {
  const P = window.BillsPlan;
  const KEY = "stacy-bills-v1";
  const app = document.getElementById("app");
  let data = load();
  let planMonth = todayISO().slice(0, 7);
  const ui = { expandedFor: "", expanded: new Set(), notice: "", keepScroll: true, focusBill: "" };

  function todayISO() {
    const n = new Date();
    return n.getFullYear() + "-" + pad(n.getMonth() + 1) + "-" + pad(n.getDate());
  }

  function pad(n) { return String(n).padStart(2, "0"); }

  function esc(s) {
    return String(s == null ? "" : s)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function fresh() {
    const next = P.defaultData();
    next.anchorISO = P.nextDepositISO(todayISO());
    return next;
  }

  function load() {
    try {
      const raw = localStorage.getItem(KEY);
      if (!raw) return fresh();
      const next = normalize(JSON.parse(raw));
      if (!next) return fresh();
      if (!next.anchorISO) next.anchorISO = P.nextDepositISO(todayISO());
      return next;
    } catch (err) {
      return fresh();
    }
  }

  function save() {
    try {
      localStorage.setItem(KEY, JSON.stringify(data));
      return true;
    } catch (err) {
      ui.notice = "This phone blocked saving. Export a backup.";
      return false;
    }
  }

  function normalize(obj) {
    if (!obj || typeof obj !== "object" || !Array.isArray(obj.bills) || !obj.bills.length) return null;
    const bills = [];
    const ids = new Set();
    for (let i = 0; i < obj.bills.length; i++) {
      const b = obj.bills[i];
      if (!b || typeof b.name !== "string" || !b.name.trim()) return null;
      const amount = Number(b.amountCents);
      const dueDay = Number(b.dueDay);
      if (!Number.isFinite(amount) || amount < 0 || amount > 10000000000) return null;
      if (!Number.isInteger(dueDay) || dueDay < 1 || dueDay > 31) return null;
      let id = String(b.id || ("bill-" + i));
      if (ids.has(id)) id = id + "-" + i;
      ids.add(id);
      let dueMonth = Number(b.dueMonth) || 1;
      if (!Number.isInteger(dueMonth) || dueMonth < 1 || dueMonth > 12) dueMonth = 1;
      bills.push({
        id: id,
        name: b.name.trim(),
        amountCents: Math.round(amount),
        dueDay: dueDay,
        dueMonth: dueMonth,
        enabled: b.enabled !== false,
        varies: !!b.varies,
        needsAmount: !!b.needsAmount,
        note: typeof b.note === "string" ? b.note : "",
        cadence: b.cadence === "yearly" ? "yearly" : "monthly",
        sort: Number.isFinite(Number(b.sort)) ? Number(b.sort) : (i + 1) * 10,
      });
    }
    const budgets = Array.isArray(obj.budgets) && obj.budgets.length
      ? obj.budgets.map(function (b, i) {
        return {
          id: String((b && b.id) || ("budget-" + i)),
          name: String((b && b.name) || "Weekly").trim() || "Weekly",
          amountCents: Math.max(0, Math.round(Number(b && b.amountCents) || 0)),
          enabled: !!(b && b.enabled),
        };
      })
      : P.defaultBudgets();
    const paid = {};
    if (obj.paid && typeof obj.paid === "object") {
      Object.keys(obj.paid).forEach(function (key) {
        if (obj.paid[key]) paid[key] = true;
      });
    }
    let starting = null;
    if (obj.startingCents != null && obj.startingCents !== "") {
      const n = Number(obj.startingCents);
      if (Number.isFinite(n) && n >= 0) starting = Math.round(n);
    }
    let payday = 200112;
    if (obj.paydayCents != null && Number.isFinite(Number(obj.paydayCents)) && Number(obj.paydayCents) >= 0) {
      payday = Math.round(Number(obj.paydayCents));
    }
    let paydayAnchor = "2026-09-11";
    if (typeof obj.paydayAnchorISO === "string" && /^\d{4}-\d{2}-\d{2}$/.test(obj.paydayAnchorISO)) {
      paydayAnchor = P.isoFromUTC(P.fridayOfWeek(P.utcFromISO(obj.paydayAnchorISO)));
    }
    let anchor = null;
    if (typeof obj.anchorISO === "string" && /^\d{4}-\d{2}-\d{2}$/.test(obj.anchorISO)) {
      anchor = P.isoFromUTC(P.weekStartUTC(P.utcFromISO(obj.anchorISO)));
    }
    return {
      version: 1,
      startingCents: starting,
      anchorISO: anchor,
      paydayCents: payday,
      paydayAnchorISO: paydayAnchor,
      budgets: budgets,
      bills: bills,
      paid: paid,
    };
  }

  function view() {
    const h = location.hash.replace(/^#/, "");
    if (h === "setup") return { name: "setup" };
    if (h === "bills") return { name: "list" };
    const m = /^(\d{4})-(\d{2})$/.exec(h);
    if (m) {
      const monthIndex = Number(m[2]) - 1;
      if (monthIndex >= 0 && monthIndex < 12) return { name: "plan", year: Number(m[1]), monthIndex: monthIndex };
    }
    const t = todayISO();
    return { name: "plan", year: Number(t.slice(0, 4)), monthIndex: Number(t.slice(5, 7)) - 1 };
  }

  function monthKey(year, monthIndex) { return year + "-" + pad(monthIndex + 1); }

  function go(hash) {
    if (location.hash === "#" + hash) render();
    else location.hash = hash;
  }

  function logo() {
    return '<svg class="logo" viewBox="0 0 32 32" aria-hidden="true"><rect width="32" height="32" rx="8" fill="#17324f"/><rect x="7" y="6" width="16" height="15" rx="2" fill="#f6f1e6"/><rect x="10" y="9" width="8" height="2" rx="1" fill="#c9852a"/><rect x="10" y="13" width="6" height="2" rx="1" fill="#17324f"/><circle cx="22" cy="21" r="5" fill="#c9852a"/><path d="M19.6 21.1 21.3 22.8 24.6 18.6" fill="none" stroke="#17324f" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  }

  function checkSvg() {
    return '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5 10 17.5 19 7" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  }

  function showHint() {
    const ua = navigator.userAgent || "";
    const ios = /iPad|iPhone|iPod/.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
    const standalone = window.navigator.standalone === true || window.matchMedia("(display-mode: standalone)").matches;
    return ios && !standalone && localStorage.getItem(KEY + "-hint") !== "1";
  }

  function paydaysAround(today) {
    const anchor = P.utcFromISO(data.paydayAnchorISO);
    const diff = Math.round((P.utcFromISO(today) - anchor) / 86400000);
    const steps = Math.floor(diff / 14);
    let cursor = P.addDays(anchor, (steps - 1) * 14);
    const list = [];
    for (let i = 0; i < 6; i++) {
      list.push(P.isoFromUTC(cursor));
      cursor = P.addDays(cursor, 14);
    }
    return list;
  }

  function render() {
    const y = ui.keepScroll ? window.scrollY : 0;
    const v = view();
    var html;
    if (v.name === "setup") html = setupHtml();
    else if (v.name === "list") html = listHtml();
    else html = planHtml(v.year, v.monthIndex);
    app.innerHTML = html;
    if (ui.keepScroll) window.scrollTo(0, y);
    ui.keepScroll = true;
    if (ui.focusBill) {
      const el = app.querySelector('[data-bill-card="' + ui.focusBill + '"] [data-field="amount"]');
      ui.focusBill = "";
      if (el) {
        el.scrollIntoView({ block: "center" });
        el.focus();
      }
    }
  }

  function planHtml(year, monthIndex) {
    planMonth = monthKey(year, monthIndex);
    const today = todayISO();
    const starts = P.monthWeekStarts(year, monthIndex);
    const weeks = P.planWeeks({
      bills: data.bills,
      budgets: data.budgets,
      anchorISO: data.anchorISO,
      startingCents: data.startingCents,
      paydayAnchorISO: data.paydayAnchorISO,
      paydayCents: data.paydayCents,
      paid: data.paid,
      weekStartISOs: starts,
    });
    ensureExpanded(weeks, planMonth, today);
    const next = P.nextDepositISO(today);
    return ''
      + '<header class="topbar">'
      + '<div class="brandrow"><div class="brand">' + logo() + '<span>Bills</span></div></div>'
      + '<div class="header-actions">'
      + '<button type="button" class="widebtn secondary" data-action="all-bills">All bills</button>'
      + '<button type="button" class="widebtn" data-action="setup">Setup</button>'
      + '</div>'
      + '<div class="monthbar">'
      + '<button type="button" class="iconbtn" data-action="prev-month" aria-label="Previous month">‹</button>'
      + '<h1>' + esc(P.monthTitle(year, monthIndex)) + '</h1>'
      + '<button type="button" class="iconbtn" data-action="next-month" aria-label="Next month">›</button>'
      + '</div></header>'
      + '<div class="page">'
      + banners(today)
      + heroHtml(weeks, year, monthIndex, today, next)
      + balanceHtml(today)
      + sumHtml(weeks, year, monthIndex, today)
      + weeks.map(function (week) { return weekHtml(week, today, next, year, monthIndex); }).join("")
      + '</div>';
  }

  function banners(today) {
    let html = "";
    if (showHint()) {
      html += '<p class="hint">To keep Bills on your home screen, tap Share, then Add to Home Screen. <button type="button" class="textbtn" data-action="dismiss-hint">OK</button></p>';
    }
    if (ui.notice) html += '<p class="notice" role="status">' + esc(ui.notice) + '</p>';
    if (data.startingCents != null) {
      const age = P.utcFromISO(today) - P.utcFromISO(data.anchorISO);
      if (age > 6 * 86400000) {
        html += '<p class="stale">This balance is from ' + esc(P.prettyDate(data.anchorISO)) + '. Change it if the account is different now.</p>';
      }
    }
    return html;
  }

  function heroHtml(weeks, year, monthIndex, today, next) {
    const key = monthKey(year, monthIndex);
    let week = null;
    let outside = null;
    if (key === today.slice(0, 7)) {
      week = weeks.find(function (w) { return w.startISO === next; }) || null;
      if (!week) outside = next;
    } else {
      const inMonth = weeks.filter(function (w) {
        const p = P.parts(P.utcFromISO(w.startISO));
        return p.y === year && p.m === monthIndex;
      });
      week = inMonth.find(function (w) { return w.startISO >= today; }) || inMonth[0] || null;
    }
    if (outside) {
      return '<section class="hero"><p class="hero-kicker">Next deposit</p><p class="hero-amount" style="font-size:32px">' + esc(P.prettyDate(outside)) + '</p><p class="hero-sub">That Wednesday is in the next month.</p><button type="button" class="widebtn" data-action="open-month" data-month="' + esc(outside.slice(0, 7)) + '">Show that month</button></section>';
    }
    if (!week || week.depositCents == null) {
      return '<section class="hero" data-hero-deposit=""><p class="hero-kicker">Wednesday deposit</p><p class="hero-amount" style="font-size:34px">Enter your balance</p><p class="hero-sub">The amount to put in shows up once the bank balance is filled in.</p></section>';
    }
    const covered = week.depositCents === 0;
    const unknown = week.unknownAmount ? '<p class="hero-sub">A bill this week still needs an amount.</p>' : "";
    return '<section class="hero' + (covered ? " covered" : "") + '" data-hero-deposit="' + week.depositCents + '">'
      + '<p class="hero-kicker">' + (week.startISO === today ? "Deposit today" : "Put in on Wednesday") + '</p>'
      + '<p class="hero-amount">' + esc(P.formatCents(week.depositCents)) + '</p>'
      + '<p class="hero-sub">' + esc(P.prettyRange(week.startISO, week.endISO)) + (covered ? ". Nothing to put in. The bills are covered." : "") + '</p>'
      + unknown
      + '</section>';
  }

  function balanceHtml(today) {
    const value = data.startingCents == null ? "" : P.dollarsInput(data.startingCents);
    return '<section class="card balance">'
      + '<label class="stack" for="starting-balance">In the bank before you deposit</label>'
      + '<input id="starting-balance" data-field="starting" inputmode="decimal" autocomplete="off" placeholder="Amount" value="' + esc(value) + '">'
      + '<div class="stepper">'
      + '<button type="button" class="iconbtn" data-action="anchor-prev" aria-label="Earlier Wednesday">‹</button>'
      + '<p>' + esc(P.prettyDate(data.anchorISO)) + '</p>'
      + '<button type="button" class="iconbtn" data-action="anchor-next" aria-label="Later Wednesday">›</button>'
      + '</div>'
      + '<label class="stack" for="anchor-date" style="margin-top:12px">Or pick a date</label>'
      + '<input id="anchor-date" type="date" data-field="anchor-date" value="' + esc(data.anchorISO) + '">'
      + '<button type="button" class="textbtn" data-action="anchor-this" style="min-height:44px;padding:0;font-weight:760">Use ' + esc(P.prettyDate(P.nextDepositISO(today))) + '</button>'
      + '<p class="help">This is the balance before you move money in that Wednesday morning. Leftover carries to the next Wednesday. A Friday paycheck is counted the Wednesday after it lands, not on the day you deposit. Checking a bill paid takes it off that week and the deposit right away. The balance you typed stays the same.</p>'
      + '</section>';
  }

  function sumHtml(weeks, year, monthIndex, today) {
    if (data.startingCents == null) {
      return '<p class="sumrow"><span>Still to put in</span><strong>Need balance</strong></p>';
    }
    let sum = 0;
    let any = false;
    let unknown = false;
    weeks.forEach(function (week) {
      const p = P.parts(P.utcFromISO(week.startISO));
      if (p.y !== year || p.m !== monthIndex) return;
      if (week.startISO < today) return;
      if (week.depositCents == null) return;
      sum += week.depositCents;
      any = true;
      if (week.unknownAmount) unknown = true;
    });
    if (!any) return '<p class="sumrow"><span>Still to put in</span><strong>' + esc(P.monthTitle(year, monthIndex).split(" ")[0]) + ' is done</strong></p>';
    return '<p class="sumrow"><span>Still to put in</span><strong data-month-deposit="' + sum + '">' + esc(P.formatCents(sum)) + '</strong></p>'
      + (unknown ? '<p class="help">A week below is missing an amount, so this can come out short.</p>' : "");
  }

  function ensureExpanded(weeks, key, today) {
    if (ui.expandedFor === key) return;
    ui.expandedFor = key;
    ui.expanded = new Set();
    weeks.forEach(function (week) {
      if (week.endISO >= today) ui.expanded.add(week.startISO);
    });
    if (!ui.expanded.size && weeks.length) ui.expanded.add(weeks[weeks.length - 1].startISO);
  }

  function weekHtml(week, today, next, year, monthIndex) {
    const open = ui.expanded.has(week.startISO);
    const p = P.parts(P.utcFromISO(week.startISO));
    const inMonth = p.y === year && p.m === monthIndex;
    let flag = "";
    let cls = "week";
    if (week.startISO === today) { flag = "Deposit today"; cls += " today"; }
    else if (week.startISO === next) { flag = "Next deposit"; cls += " next"; }
    else if (today >= week.startISO && today <= week.endISO) { flag = "This week"; cls += " today"; }
    if (!inMonth) flag = (flag ? flag + " · " : "") + "Wednesday is in " + P.MONTHS[p.m];
    if (open) cls += " open";
    const paid = week.items.filter(function (item) { return data.paid[item.key]; }).length;
    const deposit = week.depositCents == null ? "" : P.formatCents(week.depositCents);
    return '<section class="' + cls + '" data-week="' + week.startISO + '" data-deposit-cents="' + (week.depositCents == null ? "" : week.depositCents) + '" data-spend-cents="' + week.spendingCents + '" data-payday="' + esc(week.paydayISO || "") + '">'
      + '<button type="button" class="week-toggle" data-action="toggle-week" data-start="' + week.startISO + '" aria-expanded="' + (open ? "true" : "false") + '">'
      + '<span><span class="flag">' + esc(flag) + '</span><span class="range">' + esc(P.prettyRange(week.startISO, week.endISO)) + '</span>'
      + '<span class="paidcount">' + paid + ' of ' + week.items.length + ' paid' + (deposit ? " · " + esc(deposit) : "") + '</span></span>'
      + '<span class="chevron"></span></button>'
      + (open ? '<div class="week-body">' + weekBody(week) + '</div>' : '')
      + '</section>';
  }

  function weekBody(week) {
    let html = "";
    if (week.paydayISO) {
      html += '<p class="pill"><span>Payday ' + esc(P.prettyDate(week.paydayISO)) + '</span><span>' + esc(P.formatCents(week.paydayCents)) + '</span></p>';
      html += '<p class="deposit-note">This paycheck is added next Wednesday, not to this deposit.</p>';
    }
    if (week.depositCents == null) {
      if (week.startISO < data.anchorISO) {
        html += '<p class="need-balance">This Wednesday is before ' + esc(P.prettyDate(data.anchorISO)) + '. Move the starting Wednesday back to see a deposit.</p>';
      } else {
        html += '<p class="need-balance">Enter the bank balance above to see the deposit.</p>';
      }
    } else {
      const covered = week.depositCents === 0;
      html += '<p class="deposit-label">Deposit Wednesday</p>';
      html += '<p class="deposit-amt' + (covered ? " zero" : "") + '">' + (covered ? "Covered" : esc(P.formatCents(week.depositCents))) + '</p>';
      html += '<div class="math">';
      html += '<div><span>In the bank before</span><b>' + esc(P.formatCents(week.moneyInCents)) + '</b></div>';
      html += '<div><span>This week</span><b>' + esc(P.formatCents(week.spendingCents)) + '</b></div>';
      html += '<div><span>Left for next Wednesday</span><b>' + esc(P.formatCents(week.leftoverCents)) + '</b></div>';
      html += '</div>';
      html += '<p class="deposit-note">' + esc(moneyDetail(week)) + '</p>';
    }
    if (week.unknownAmount) {
      const names = week.items.filter(function (item) { return item.needsAmount && item.amountCents === 0; }).map(function (item) { return item.name; });
      html += '<p class="warn">' + esc(names.join(", ")) + ' still needs an amount, so this deposit may be short.</p>';
    }
    html += week.items.map(itemHtml).join("");
    return html;
  }

  function moneyDetail(week) {
    if (week.isAnchor) return "This is the balance you entered for this Wednesday.";
    const bits = [];
    if (week.fromLeftoverCents) bits.push(P.formatCents(week.fromLeftoverCents) + " left over");
    if (week.fromPaycheckCents) bits.push(P.formatCents(week.fromPaycheckCents) + " paycheck");
    if (!bits.length) return "Nothing carried in from last week.";
    return bits.join(" and ") + " from last week.";
  }

  function itemHtml(item) {
    const paid = !!data.paid[item.key];
    let meta = item.kind === "budget" ? "Every week" : P.prettyDate(item.dateISO);
    if (item.kind === "yearly") meta += " · Yearly";
    if (item.clamped) meta += " · due day " + item.dueDay + " uses the last day of the month";
    const chips = item.varies ? '<span class="chip">Varies</span>' : "";
    const amount = item.needsAmount && item.amountCents === 0
      ? '<span class="missing">Needs amount</span>'
      : esc(P.formatCents(item.amountCents));
    const edit = item.needsAmount && item.amountCents === 0
      ? '<button type="button" class="linkish" data-action="edit-bill" data-id="' + esc(item.billId) + '">Add amount</button>'
      : "";
    const note = item.note && item.kind !== "budget" ? '<span class="meta">' + esc(item.note) + '</span>' : "";
    return '<div class="bill-row">'
      + '<label class="bill' + (paid ? " paid" : "") + '">'
      + '<input type="checkbox" data-paid="' + esc(item.key) + '"' + (paid ? " checked" : "") + ' aria-label="' + esc(item.name) + ' paid">'
      + '<span class="tick">' + checkSvg() + '</span>'
      + '<span class="bill-main"><span class="bill-name">' + esc(item.name) + chips + '</span><span class="meta">' + esc(meta) + '</span>' + note + '</span>'
      + '<span class="bill-amt">' + amount + '</span></label>'
      + edit
      + '</div>';
  }

  function ordinal(day) {
    var n = day % 100;
    if (n >= 11 && n <= 13) return day + "th";
    var last = day % 10;
    if (last === 1) return day + "st";
    if (last === 2) return day + "nd";
    if (last === 3) return day + "rd";
    return day + "th";
  }

  function dueLabel(bill) {
    if (bill.cadence === "yearly") {
      var month = P.MONTHS[(Number(bill.dueMonth) || 1) - 1] || "";
      return month + " " + bill.dueDay;
    }
    return ordinal(Number(bill.dueDay) || 1);
  }

  function listAmount(bill) {
    if (bill.needsAmount && !bill.amountCents) return "Needs amount";
    return P.formatCents(bill.amountCents || 0);
  }

  function listRow(bill) {
    var off = bill.enabled === false;
    return '<div class="list-row' + (off ? " off" : "") + '">'
      + '<div class="bill-main"><span class="bill-name">' + esc(bill.name) + (off ? ' <span class="offmark">Off</span>' : "") + '</span>'
      + '<span class="due">' + esc(dueLabel(bill)) + '</span></div>'
      + '<span class="bill-amt">' + esc(listAmount(bill)) + '</span></div>';
  }

  function listHtml() {
    var monthly = data.bills.filter(function (b) { return b.cadence !== "yearly"; }).slice().sort(byDay);
    var yearly = data.bills.filter(function (b) { return b.cadence === "yearly"; }).slice().sort(function (a, b) {
      return (a.dueMonth || 1) - (b.dueMonth || 1) || a.dueDay - b.dueDay || a.sort - b.sort;
    });
    return ''
      + '<header class="topbar list-head"><div class="brandrow">'
      + '<button type="button" class="textbtn" data-action="back" style="min-height:48px;font-weight:760;font-size:18px">‹ Back</button>'
      + '</div><h1>All bills</h1></header>'
      + '<div class="page">'
      + '<section class="section"><h2>Every month</h2><div class="bill-list">' + monthly.map(listRow).join("") + '</div></section>'
      + (yearly.length ? '<section class="section"><h2>Once a year</h2><div class="bill-list">' + yearly.map(listRow).join("") + '</div></section>' : "")
      + sportsNote()
      + '</div>';
  }

  function sportsNote() {
    return '<section class="section" data-note="youtube-tv-nfl">'
      + '<h2>Sports package</h2>'
      + '<div class="note-card">'
      + '<div class="list-row"><div class="bill-main"><span class="bill-name">YouTube TV NFL</span>'
      + '<span class="due">3-month package, not yearly</span></div>'
      + '<span class="bill-amt">$94.50</span></div>'
      + '<p class="help">Paid in September, October, and November 2026. November was the last payment. This is a reminder, not a bill in your Wednesday deposits. Decide later if you want it again.</p>'
      + '</div></section>';
  }

  function setupHtml() {
    const today = todayISO();
    const pays = paydaysAround(today);
    const monthly = data.bills.filter(function (b) { return b.cadence !== "yearly"; }).slice().sort(byDay);
    const yearly = data.bills.filter(function (b) { return b.cadence === "yearly"; }).slice().sort(function (a, b) {
      return a.dueMonth - b.dueMonth || a.dueDay - b.dueDay || a.sort - b.sort;
    });
    return ''
      + '<header class="topbar setup-head"><div class="brandrow">'
      + '<button type="button" class="textbtn" data-action="back" style="min-height:48px;font-weight:760;font-size:18px">‹ Back</button>'
      + '</div><h1>Bills setup</h1></header>'
      + '<div class="page">'
      + (ui.notice ? '<p class="notice" role="status">' + esc(ui.notice) + '</p>' : "")
      + '<section class="card"><h2>Payday</h2>'
      + '<label class="stack">Amount<input data-field="payday-amount" inputmode="decimal" autocomplete="off" value="' + esc(P.dollarsInput(data.paydayCents)) + '"></label>'
      + '<label class="stack" style="margin-top:12px">A Friday it lands on<input type="date" data-field="payday-date" value="' + esc(data.paydayAnchorISO) + '"></label>'
      + '<p class="help">Every other Friday from this date. The two deposits together are usually about $2,001.12.</p>'
      + '<ul class="paylist">' + pays.map(function (iso) {
        const soon = iso >= today ? " soon" : "";
        return '<li class="' + soon.trim() + '">' + esc(P.prettyDate(iso)) + '</li>';
      }).join("") + '</ul></section>'
      + '<section class="section"><h2>Weekly money</h2><p class="help">Turn these on to add them to every Wednesday week.</p>'
      + data.budgets.map(budgetEditor).join("")
      + '</section>'
      + '<section class="section"><h2>Every month</h2>' + monthly.map(billEditor).join("") + '</section>'
      + '<section class="section"><h2>Once a year</h2>' + yearly.map(billEditor).join("") + '</section>'
      + addForm()
      + '<section class="section"><h2>Backup</h2>'
      + '<p class="help">Bills stay on this phone. Export a backup before you clear Safari or get a new phone.</p>'
      + '<button type="button" class="widebtn" data-action="export">Export backup</button>'
      + '<button type="button" class="widebtn secondary" data-action="import">Import backup</button>'
      + '<input id="import-file" type="file" accept="application/json,.json" hidden data-field="import-file">'
      + '<button type="button" class="widebtn quiet" data-action="restore">Restore original bills</button>'
      + '</section></div>';
  }

  function byDay(a, b) { return a.dueDay - b.dueDay || a.sort - b.sort; }

  function budgetEditor(b) {
    return '<article class="edit"><div class="edit-top">'
      + '<button type="button" class="switch" data-action="budget-toggle" data-id="' + esc(b.id) + '" aria-pressed="' + (b.enabled ? "true" : "false") + '" aria-label="' + esc(b.name) + (b.enabled ? " on" : " off") + '"></button>'
      + '<strong>' + esc(b.name) + '</strong></div>'
      + '<label class="stack" style="margin-top:10px">Amount each week<input data-field="budget-amount" data-id="' + esc(b.id) + '" inputmode="decimal" value="' + esc(P.dollarsInput(b.amountCents)) + '"></label>'
      + '</article>';
  }

  function billEditor(b) {
    const month = b.cadence === "yearly"
      ? '<label>Month<select data-field="month" data-id="' + esc(b.id) + '">' + P.MONTHS.map(function (name, i) {
        return '<option value="' + (i + 1) + '"' + (b.dueMonth === i + 1 ? " selected" : "") + '>' + name + '</option>';
      }).join("") + '</select></label>'
      : "";
    return '<article class="edit" data-bill-card="' + esc(b.id) + '"><div class="edit-top">'
      + '<button type="button" class="switch" data-action="bill-toggle" data-id="' + esc(b.id) + '" aria-pressed="' + (b.enabled ? "true" : "false") + '" aria-label="' + esc(b.name) + (b.enabled ? " on" : " off") + '"></button>'
      + '<input data-field="name" data-id="' + esc(b.id) + '" aria-label="Name" value="' + esc(b.name) + '">'
      + '</div><div class="pair">'
      + '<label>Amount<input data-field="amount" data-id="' + esc(b.id) + '" inputmode="decimal" autocomplete="off" placeholder="0.00" value="' + (b.needsAmount && b.amountCents === 0 ? "" : esc(P.dollarsInput(b.amountCents))) + '"></label>'
      + '<label>Due day<input data-field="day" data-id="' + esc(b.id) + '" inputmode="numeric" value="' + b.dueDay + '"></label>'
      + '</div>' + (month ? '<div class="pair">' + month + '</div>' : "")
      + '<label class="checkline"><input type="checkbox" data-field="varies" data-id="' + esc(b.id) + '"' + (b.varies ? " checked" : "") + '> Amount changes</label>'
      + '<label class="checkline"><input type="checkbox" data-field="needs" data-id="' + esc(b.id) + '"' + (b.needsAmount ? " checked" : "") + '> Needs an amount</label>'
      + (b.note ? '<p class="fine">' + esc(b.note) + '</p>' : "")
      + '<button type="button" class="textbtn" data-action="remove-bill" data-id="' + esc(b.id) + '" style="min-height:44px;padding:0;color:#8a3b12;font-weight:700">Remove</button>'
      + '</article>';
  }

  function addForm() {
    const months = P.MONTHS.map(function (name, i) {
      return '<option value="' + (i + 1) + '">' + name + '</option>';
    }).join("");
    return '<section class="section"><h2>Add a bill</h2><form data-action="add-bill" class="card">'
      + '<label class="stack">Name<input name="name" autocomplete="off"></label>'
      + '<div class="pair"><label>Amount<input name="amount" inputmode="decimal" autocomplete="off" placeholder="0.00"></label>'
      + '<label>Due day<input name="day" inputmode="numeric" placeholder="1"></label></div>'
      + '<div class="pair"><label>How often<select name="cadence"><option value="monthly">Every month</option><option value="yearly">Once a year</option></select></label>'
      + '<label>Month, if yearly<select name="month">' + months + '</select></label></div>'
      + '<button type="submit" class="widebtn">Add bill</button></form></section>';
  }

  app.addEventListener("click", function (e) {
    const t = e.target.closest("[data-action]");
    if (!t) return;
    const action = t.getAttribute("data-action");
    if (action === "setup") return go("setup");
    if (action === "all-bills") {
      ui.keepScroll = false;
      return go("bills");
    }
    if (action === "back") return go(planMonth);
    if (action === "prev-month" || action === "next-month") {
      ui.notice = "";
      const v = view();
      const shifted = P.shiftMonth(v.year, v.monthIndex, action === "next-month" ? 1 : -1);
      ui.keepScroll = false;
      return go(monthKey(shifted.year, shifted.monthIndex));
    }
    if (action === "open-month") {
      ui.keepScroll = false;
      return go(t.getAttribute("data-month"));
    }
    if (action === "anchor-prev" || action === "anchor-next") {
      const delta = action === "next" || action === "anchor-next" ? 7 : -7;
      data.anchorISO = P.isoFromUTC(P.addDays(P.utcFromISO(data.anchorISO), delta));
      save();
      return render();
    }
    if (action === "anchor-this") {
      data.anchorISO = P.nextDepositISO(todayISO());
      save();
      return render();
    }
    if (action === "toggle-week") {
      const start = t.getAttribute("data-start");
      if (ui.expanded.has(start)) ui.expanded.delete(start);
      else ui.expanded.add(start);
      return render();
    }
    if (action === "dismiss-hint") {
      localStorage.setItem(KEY + "-hint", "1");
      return render();
    }
    if (action === "edit-bill") {
      ui.focusBill = t.getAttribute("data-id");
      return go("setup");
    }
    if (action === "bill-toggle") {
      const bill = findBill(t.getAttribute("data-id"));
      if (!bill) return;
      bill.enabled = !bill.enabled;
      save();
      return render();
    }
    if (action === "budget-toggle") {
      const budget = findBudget(t.getAttribute("data-id"));
      if (!budget) return;
      budget.enabled = !budget.enabled;
      save();
      return render();
    }
    if (action === "remove-bill") {
      const bill = findBill(t.getAttribute("data-id"));
      if (!bill) return;
      if (!window.confirm("Remove " + bill.name + "?")) return;
      data.bills = data.bills.filter(function (b) { return b.id !== bill.id; });
      save();
      return render();
    }
    if (action === "export") return exportBackup();
    if (action === "import") {
      const input = document.getElementById("import-file");
      if (input) input.click();
      return;
    }
    if (action === "restore") {
      if (!window.confirm("Put the original bills back? This clears paid checkmarks and edits on this phone.")) return;
      data = fresh();
      save();
      ui.expandedFor = "";
      ui.notice = "Original bills are back.";
      ui.keepScroll = false;
      return go(todayISO().slice(0, 7));
    }
  });

  app.addEventListener("change", function (e) {
    const t = e.target;
    if (t.hasAttribute("data-paid")) {
      const key = t.getAttribute("data-paid");
      if (t.checked) data.paid[key] = true;
      else delete data.paid[key];
      save();
      return render();
    }
    const field = t.getAttribute("data-field");
    if (!field) return;
    if (field === "starting") return setStarting(t.value);
    if (field === "anchor-date") return setAnchor(t.value);
    if (field === "payday-amount") return setPaydayAmount(t.value);
    if (field === "payday-date") return setPaydayDate(t.value);
    if (field === "budget-amount") return setBudgetAmount(t.getAttribute("data-id"), t.value);
    if (field === "import-file") return importBackup(t.files && t.files[0]);
    const bill = findBill(t.getAttribute("data-id"));
    if (!bill) return;
    if (field === "name") {
      const name = t.value.trim();
      if (!name) { ui.notice = "A bill needs a name."; return render(); }
      bill.name = name;
    } else if (field === "amount") {
      let amount = P.parseDollars(t.value);
      if (amount === undefined) { ui.notice = "Enter an amount like 25 or 25.50."; return render(); }
      if (amount == null) amount = 0;
      bill.amountCents = amount;
      if (amount > 0) bill.needsAmount = false;
    } else if (field === "day") {
      const day = parseInt(t.value, 10);
      if (!Number.isInteger(day) || day < 1 || day > 31) { ui.notice = "Due day should be from 1 to 31."; return render(); }
      bill.dueDay = day;
    } else if (field === "month") {
      bill.dueMonth = Number(t.value);
    } else if (field === "varies") {
      bill.varies = t.checked;
    } else if (field === "needs") {
      bill.needsAmount = t.checked;
    }
    ui.notice = "";
    save();
    render();
  });

  app.addEventListener("submit", function (e) {
    const form = e.target.closest("form[data-action='add-bill']");
    if (!form) return;
    e.preventDefault();
    const name = form.name.value.trim();
    let amount = P.parseDollars(form.amount.value);
    const day = parseInt(form.day.value, 10);
    const cadence = form.cadence.value === "yearly" ? "yearly" : "monthly";
    const dueMonth = parseInt(form.month.value, 10);
    if (!name) { ui.notice = "Give the bill a name."; return render(); }
    if (amount === undefined) { ui.notice = "Enter an amount like 25 or 25.50."; return render(); }
    if (amount == null) amount = 0;
    if (!Number.isInteger(day) || day < 1 || day > 31) { ui.notice = "Due day should be from 1 to 31."; return render(); }
    const sort = data.bills.reduce(function (m, b) { return Math.max(m, b.sort || 0); }, 0) + 10;
    data.bills.push({
      id: "custom-" + Date.now(),
      name: name,
      amountCents: amount,
      dueDay: day,
      dueMonth: cadence === "yearly" ? dueMonth : 1,
      enabled: true,
      varies: false,
      needsAmount: amount === 0,
      note: "",
      cadence: cadence,
      sort: sort,
    });
    ui.notice = name + " added.";
    save();
    render();
  });

  function setStarting(value) {
    const amount = P.parseDollars(value);
    if (amount === undefined) { ui.notice = "Use a dollar amount like 1000 or 1000.50."; return render(); }
    data.startingCents = amount;
    ui.notice = "";
    save();
    render();
  }

  function setAnchor(value) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return;
    const wed = P.isoFromUTC(P.weekStartUTC(P.utcFromISO(value)));
    ui.notice = wed === value ? "" : "Weeks start on Wednesday, so that moved to " + P.prettyDate(wed) + ".";
    data.anchorISO = wed;
    save();
    render();
  }

  function setPaydayAmount(value) {
    const amount = P.parseDollars(value);
    if (amount == null || amount === undefined) { ui.notice = "Enter the paycheck amount."; return render(); }
    data.paydayCents = amount;
    ui.notice = "";
    save();
    render();
  }

  function setPaydayDate(value) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return;
    const friday = P.isoFromUTC(P.fridayOfWeek(P.utcFromISO(value)));
    ui.notice = friday === value ? "" : "Payday is a Friday, so that moved to " + P.prettyDate(friday) + ".";
    data.paydayAnchorISO = friday;
    save();
    render();
  }

  function setBudgetAmount(id, value) {
    const budget = findBudget(id);
    if (!budget) return;
    const amount = P.parseDollars(value);
    if (amount == null || amount === undefined) { ui.notice = "Enter a weekly amount."; return render(); }
    budget.amountCents = amount;
    ui.notice = "";
    save();
    render();
  }

  function findBill(id) {
    return data.bills.find(function (b) { return b.id === id; });
  }

  function findBudget(id) {
    return data.budgets.find(function (b) { return b.id === id; });
  }

  function exportBackup() {
    const payload = {
      version: 1,
      exportedAt: new Date().toISOString(),
      startingCents: data.startingCents,
      anchorISO: data.anchorISO,
      paydayCents: data.paydayCents,
      paydayAnchorISO: data.paydayAnchorISO,
      budgets: data.budgets,
      bills: data.bills,
      paid: data.paid,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "bills-backup-" + todayISO() + ".json";
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 1500);
  }

  function importBackup(file) {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = function () {
      let parsed;
      try { parsed = JSON.parse(String(reader.result)); }
      catch (err) { ui.notice = "That file isn't a bills backup."; return render(); }
      const next = normalize(parsed);
      if (!next) { ui.notice = "That file isn't a bills backup."; return render(); }
      if (!window.confirm("Replace the bills on this phone with this backup?")) return;
      data = next;
      if (!data.anchorISO) data.anchorISO = P.nextDepositISO(todayISO());
      save();
      ui.expandedFor = "";
      ui.notice = "Backup loaded on this phone.";
      render();
    };
    reader.readAsText(file);
  }

  save();
  if (!location.hash || location.hash === "#") {
    history.replaceState(null, "", "#" + todayISO().slice(0, 7));
  }
  window.addEventListener("hashchange", function () {
    ui.keepScroll = false;
    render();
  });
  render();
  if ("serviceWorker" in navigator) {
    navigator.serviceWorker.register("sw.js").catch(function () {});
  }
})();
