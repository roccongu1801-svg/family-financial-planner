"use strict";

const STORAGE_KEY = "family-financial-planner-v1";
const budgetDefaults = [
  ["Mortgage", 1250], ["Student loans", 148], ["Utilities and natural gas", 225],
  ["Groceries", 300], ["Restaurants", 150], ["Personal gasoline", 300],
  ["Phone and internet", 50], ["Insurance", 0], ["Property taxes", 0], ["Other recurring expenses", 0]
];
const goalDefaults = [
  ["Emergency fund", 12000], ["Minivan fund", 10000],
  ["Home projects", 10000], ["Emelyn's 529", 2000]
];
const yearlyItems = [
  "Max out Roth IRA contributions", "Review 401(k) contribution percentage",
  "Check employer match", "Review insurance coverage", "Make 529 contributions",
  "Review investment allocations", "Review emergency-fund balance",
  "Review household budget", "Review retirement projections"
];
const accountDefaults = [
  { name: "Evergy Roth 401(k)", type: "Roth 401(k)", institution: "Evergy", balance: 0, contribution: 0, match: 0, returnRate: 7 },
  { name: "Roth IRA", type: "Roth IRA", institution: "", balance: 0, contribution: 0, match: 0, returnRate: 7 },
  { name: "Schwab taxable brokerage", type: "Taxable brokerage", institution: "Schwab", balance: 0, contribution: 15300, match: 0, returnRate: 7 },
  { name: "Pension", type: "Pension", institution: "Evergy", balance: 0, contribution: 0, match: 0, returnRate: 0 },
  { name: "Emelyn's 529 plan", type: "529 plan", institution: "", balance: 0, contribution: 2000, match: 0, returnRate: 7 }
];
const defaultState = {
  budgetItems: budgetDefaults.map(([name, amount], index) => ({ id: `budget-${index}`, name, amount })),
  goals: goalDefaults.map(([name, target], index) => ({ id: `goal-${index}`, name, target, saved: 0 })),
  accounts: accountDefaults.map((account, index) => ({ id: `account-${index}`, ...account })),
  assumptions: { currentAge: 35, retirementAge: 65, returnRate: 7, inflation: 2.5, annualSpend: 70000, pensionAnnual: 0 },
  paidByMonth: {},
  yearlyDone: {},
  scenarios: []
};

let state = loadState();
let activeMonth = monthKey(new Date());
let saveError = "";

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

function loadState() {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (!saved) return clone(defaultState);
    const parsed = JSON.parse(saved);
    return {
      ...clone(defaultState),
      ...parsed,
      assumptions: { ...defaultState.assumptions, ...(parsed.assumptions || {}) },
      budgetItems: Array.isArray(parsed.budgetItems) ? parsed.budgetItems : clone(defaultState.budgetItems),
      goals: Array.isArray(parsed.goals) ? parsed.goals : clone(defaultState.goals),
      accounts: Array.isArray(parsed.accounts) ? parsed.accounts : clone(defaultState.accounts),
      paidByMonth: parsed.paidByMonth || {},
      yearlyDone: parsed.yearlyDone || {},
      scenarios: Array.isArray(parsed.scenarios) ? parsed.scenarios : []
    };
  } catch (error) {
    saveError = `Saved data could not be read (${error.message}). Defaults are shown; exporting or editing may replace the unreadable data.`;
    return clone(defaultState);
  }
}

function persist() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    saveError = "";
  } catch (error) {
    saveError = `Your changes could not be saved in this browser (${error.message}). Export a backup before leaving this page.`;
  }
  showNotice();
}

function showNotice() {
  const notice = document.getElementById("notice");
  notice.textContent = saveError;
  notice.hidden = !saveError;
}

function monthKey(date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
}

function money(value) {
  const safeValue = Number.isFinite(Number(value)) ? Number(value) : 0;
  return new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 }).format(safeValue);
}

function numberValue(value) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (character) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[character]);
}

function totalInvestments(accounts = state.accounts) {
  return accounts.reduce((sum, account) => sum + (account.type === "Pension" ? 0 : numberValue(account.balance)), 0);
}

function annualContributions(accounts = state.accounts) {
  return accounts.reduce((sum, account) => sum + (account.type === "Pension" ? 0 : numberValue(account.contribution) + numberValue(account.match)), 0);
}

function projection(assumptions = state.assumptions, accounts = state.accounts) {
  const years = Math.max(0, Math.min(80, Math.round(numberValue(assumptions.retirementAge) - numberValue(assumptions.currentAge))));
  const balances = accounts.map((account) => account.type === "Pension" ? 0 : numberValue(account.balance));
  const contribution = annualContributions(accounts);
  let balance = totalInvestments(accounts);
  const rows = [{ age: numberValue(assumptions.currentAge), start: balance, contribution: 0, end: balance }];
  for (let year = 1; year <= years; year += 1) {
    const start = balance;
    accounts.forEach((account, index) => {
      if (account.type === "Pension") return;
      const rate = numberValue(account.returnRate) / 100;
      balances[index] = Math.max(0, balances[index] * (1 + rate) + numberValue(account.contribution) + numberValue(account.match));
    });
    balance = balances.reduce((sum, amount) => sum + amount, 0);
    rows.push({ age: numberValue(assumptions.currentAge) + year, start, contribution, end: balance });
  }
  return { years, rows, finalBalance: balance, contribution };
}

function monthlyTotal() {
  return state.budgetItems.reduce((sum, item) => sum + numberValue(item.amount), 0);
}

function paidIds() {
  return Array.isArray(state.paidByMonth[activeMonth]) ? state.paidByMonth[activeMonth] : [];
}

function renderOverview() {
  const result = projection();
  const paid = paidIds();
  document.getElementById("metric-investments").textContent = money(totalInvestments());
  document.getElementById("metric-projection").textContent = money(result.finalBalance);
  document.getElementById("metric-retirement-age").textContent = `At age ${state.assumptions.retirementAge} · estimate`;
  document.getElementById("metric-budget").textContent = money(monthlyTotal());
  document.getElementById("metric-paid").textContent = `${paid.length} / ${state.budgetItems.length}`;
  document.getElementById("metric-paid-note").textContent = `${new Date(`${activeMonth}-02T12:00:00`).toLocaleDateString("en-US", { month: "long", year: "numeric" })}`;
  document.getElementById("today-label").textContent = new Date().toLocaleDateString("en-US", { month: "long", year: "numeric" });
  document.getElementById("chart-final-value").textContent = money(result.finalBalance);
  renderChart(result.rows, "overview-chart", 6);
  document.getElementById("overview-goals").innerHTML = state.goals.map(goalMarkup).join("") || '<p class="muted">Add a savings goal to start tracking progress.</p>';
}

function goalMarkup(goal) {
  const target = Math.max(0, numberValue(goal.target));
  const saved = Math.max(0, numberValue(goal.saved));
  const percent = target > 0 ? Math.min(100, Math.round(saved / target * 100)) : 0;
  return `<div class="goal-row">
    <div class="goal-row-head"><span>${escapeHtml(goal.name)}</span><strong>${percent}%</strong></div>
    <div class="goal-track"><div class="goal-fill" style="width:${percent}%"></div></div>
    <div class="small muted" style="margin-top:5px">${money(saved)} of ${money(target)}</div>
  </div>`;
}

function renderChart(rows, elementId, desiredBars) {
  const container = document.getElementById(elementId);
  if (!rows.length) {
    container.innerHTML = "";
    return;
  }
  const indices = [];
  for (let index = 0; index < desiredBars; index += 1) {
    indices.push(Math.round(index * (rows.length - 1) / Math.max(1, desiredBars - 1)));
  }
  const selected = [...new Set(indices)].map((index) => rows[index]);
  const maximum = Math.max(1, ...selected.map((row) => row.end));
  container.innerHTML = selected.map((row, index) => {
    const height = Math.max(3, row.end / maximum * 100);
    return `<div class="chart-bar-group"><div class="chart-bar${index === selected.length - 1 ? " current" : ""}" style="height:${height}%"></div><span>${row.age}</span></div>`;
  }).join("");
}

function renderBudget() {
  const paid = paidIds();
  const paidItems = state.budgetItems.filter((item) => paid.includes(item.id));
  const total = monthlyTotal();
  const paidAmount = paidItems.reduce((sum, item) => sum + numberValue(item.amount), 0);
  const percent = state.budgetItems.length ? Math.round(paid.length / state.budgetItems.length * 100) : 0;
  document.getElementById("budget-total").textContent = money(total);
  document.getElementById("budget-paid-total").textContent = money(paidAmount);
  document.getElementById("budget-progress").textContent = `${percent}%`;
  document.getElementById("payment-count").textContent = `${paid.length} of ${state.budgetItems.length} paid`;
  document.getElementById("budget-rows").innerHTML = state.budgetItems.map((item) => `
    <tr>
      <td>${escapeHtml(item.name)}</td>
      <td><label class="sr-only" for="amount-${escapeHtml(item.id)}">${escapeHtml(item.name)} planned monthly amount</label><input id="amount-${escapeHtml(item.id)}" class="amount-input" type="number" min="0" step="1" value="${numberValue(item.amount)}" data-budget-amount="${escapeHtml(item.id)}" aria-label="${escapeHtml(item.name)} planned amount"></td>
      <td class="paid-cell"><label class="check-control"><input type="checkbox" data-paid="${escapeHtml(item.id)}" ${paid.includes(item.id) ? "checked" : ""}><span>${paid.includes(item.id) ? "Paid" : "Mark paid"}</span></label></td>
    </tr>`).join("");
  document.getElementById("savings-goals").innerHTML = state.goals.map((goal) => {
    const target = Math.max(0, numberValue(goal.target));
    const saved = Math.max(0, numberValue(goal.saved));
    const percentSaved = target > 0 ? Math.min(100, Math.round(saved / target * 100)) : 0;
    return `<article class="panel savings-card">
      <h3>${escapeHtml(goal.name)}</h3>
      <div class="goal-numbers">${money(saved)} saved · ${percentSaved}% of goal</div>
      <div class="goal-track"><div class="goal-fill" style="width:${percentSaved}%"></div></div>
      <div class="goal-inputs">
        <label class="field">Annual goal<input type="number" min="0" step="100" value="${target}" data-goal-target="${escapeHtml(goal.id)}"></label>
        <label class="field">Saved so far<input type="number" min="0" step="100" value="${saved}" data-goal-saved="${escapeHtml(goal.id)}"></label>
      </div>
    </article>`;
  }).join("");
  document.getElementById("yearly-checklist").innerHTML = yearlyItems.map((item, index) => `
    <label class="yearly-item"><input type="checkbox" data-yearly="${index}" ${state.yearlyDone[index] ? "checked" : ""}><span>${escapeHtml(item)}</span></label>
  `).join("");
}

function renderAccounts() {
  document.getElementById("accounts-total").textContent = money(totalInvestments());
  document.getElementById("accounts-list").innerHTML = state.accounts.map((account) => `
    <article class="panel account-card" data-account-card="${escapeHtml(account.id)}">
      <div class="account-card-top"><div class="account-title"><div class="account-icon" aria-hidden="true">${account.type === "Pension" ? "↗" : "◈"}</div><div><h3>${escapeHtml(account.name || "New account")}</h3><span>${escapeHtml(account.type || "Account type not set")}</span></div></div>
      <button class="delete-account" type="button" data-delete-account="${escapeHtml(account.id)}" aria-label="Delete ${escapeHtml(account.name || "account")}">Remove</button></div>
      <div class="account-fields">
        <label class="field">Account name<input type="text" value="${escapeHtml(account.name)}" data-account-field="name" data-account-id="${escapeHtml(account.id)}"></label>
        <label class="field">Account type<select data-account-field="type" data-account-id="${escapeHtml(account.id)}">${["Roth 401(k)", "Traditional 401(k)", "Roth IRA", "Traditional IRA", "Taxable brokerage", "Pension", "529 plan", "Other"].map((type) => `<option ${type === account.type ? "selected" : ""}>${type}</option>`).join("")}</select></label>
        <label class="field">Institution<input type="text" value="${escapeHtml(account.institution)}" data-account-field="institution" data-account-id="${escapeHtml(account.id)}"></label>
        <label class="field">Current balance<input type="number" min="0" step="100" value="${numberValue(account.balance)}" data-account-field="balance" data-account-id="${escapeHtml(account.id)}"></label>
        <label class="field">Annual contribution<input type="number" min="0" step="100" value="${numberValue(account.contribution)}" data-account-field="contribution" data-account-id="${escapeHtml(account.id)}"></label>
        <label class="field">Employer contribution / match<input type="number" min="0" step="100" value="${numberValue(account.match)}" data-account-field="match" data-account-id="${escapeHtml(account.id)}"></label>
        <label class="field">Expected return<input type="number" min="-50" max="100" step="0.1" value="${numberValue(account.returnRate)}" data-account-field="returnRate" data-account-id="${escapeHtml(account.id)}"></label>
        <label class="field">Tax treatment<input type="text" value="${escapeHtml(account.type === "Roth 401(k)" || account.type === "Roth IRA" ? "Roth" : account.type === "Taxable brokerage" ? "Taxable" : account.type === "Pension" ? "Pension income" : account.type === "529 plan" ? "Education savings" : "Traditional / other")}" readonly></label>
      </div>
    </article>`).join("") || '<div class="scenario-empty">No accounts yet. Add an account to begin tracking balances.</div>';
}

function renderSimulator() {
  document.querySelectorAll("[data-assumption]").forEach((input) => {
    input.value = state.assumptions[input.dataset.assumption];
  });
  const result = projection();
  document.getElementById("projection-result").textContent = money(result.finalBalance);
  document.getElementById("projection-summary").textContent = `Estimated portfolio in ${result.years} years, at age ${state.assumptions.retirementAge}`;
  document.getElementById("sim-contributions").textContent = money(result.contribution);
  document.getElementById("sim-draw").textContent = money(result.finalBalance * 0.04);
  document.getElementById("sim-pension").textContent = money(state.assumptions.pensionAnnual);
  const rows = result.rows.filter((row, index) => index === 0 || index === result.rows.length - 1 || index % 5 === 0);
  document.getElementById("projection-rows").innerHTML = rows.map((row) => `
    <tr><td>${row.age}</td><td>${money(row.start)}</td><td>${money(row.contribution)}</td><td>${money(row.end)}</td></tr>
  `).join("");
}

function scenarioFor(assumptions, name) {
  const accounts = clone(state.accounts);
  const result = projection(assumptions, accounts);
  return {
    id: `scenario-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    name,
    savedAt: new Date().toISOString(),
    assumptions: { ...assumptions },
    accounts,
    contribution: result.contribution,
    projectedBalance: result.finalBalance
  };
}

function renderScenarios() {
  const result = projection();
  document.getElementById("current-plan-label").textContent = `Retire at age ${state.assumptions.retirementAge}`;
  document.getElementById("current-plan-detail").textContent = `${state.assumptions.returnRate}% return · ${money(result.contribution)} annual contributions · ${money(state.assumptions.annualSpend)} planned annual spending`;
  document.getElementById("current-plan-value").textContent = money(result.finalBalance);
  document.getElementById("scenario-list").innerHTML = state.scenarios.length ? state.scenarios.map((scenario) => `
    <article class="panel scenario-card">
      <div class="scenario-card-top"><h3>${escapeHtml(scenario.name)}</h3><button class="delete-account" type="button" data-delete-scenario="${escapeHtml(scenario.id)}" aria-label="Delete scenario ${escapeHtml(scenario.name)}">Remove</button></div>
      <strong class="scenario-amount">${money(numberValue(scenario.projectedBalance))}</strong>
      <div class="scenario-meta">At age ${escapeHtml(scenario.assumptions.retirementAge)} · ${escapeHtml(scenario.assumptions.returnRate)}% return · ${money(numberValue(scenario.contribution))} annual contributions</div>
      <div class="scenario-actions"><button class="text-button" type="button" data-load-scenario="${escapeHtml(scenario.id)}">Load assumptions</button></div>
    </article>`).join("") : '<div class="scenario-empty">No saved scenarios yet. Save the current plan to compare it with another set of assumptions.</div>';
}

function renderAll() {
  renderOverview();
  renderBudget();
  renderAccounts();
  renderSimulator();
  renderScenarios();
  showNotice();
}

function navigate(page) {
  const titles = { overview: "Overview", budget: "Budget tracker", accounts: "Investment accounts", retirement: "Retirement simulator", tax: "Tax planner", scenarios: "What-if scenarios" };
  document.querySelectorAll(".page").forEach((section) => {
    const active = section.id === `page-${page}`;
    section.classList.toggle("active", active);
    section.hidden = !active;
  });
  document.querySelectorAll(".nav-link").forEach((button) => button.classList.toggle("active", button.dataset.page === page));
  document.getElementById("page-title").textContent = titles[page] || titles.overview;
  window.scrollTo({ top: 0, behavior: "smooth" });
}

function saveScenario() {
  const name = window.prompt("Name this scenario", `Retire at ${state.assumptions.retirementAge}`);
  if (name === null) return;
  const trimmed = name.trim();
  if (!trimmed) {
    window.alert("Enter a name for the scenario.");
    return;
  }
  state.scenarios.unshift(scenarioFor(state.assumptions, trimmed));
  persist();
  renderAll();
}

function exportData() {
  const contents = JSON.stringify({ exportedAt: new Date().toISOString(), data: state }, null, 2);
  const blob = new Blob([contents], { type: "application/json" });
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = `family-financial-planner-${monthKey(new Date())}.json`;
  link.click();
  URL.revokeObjectURL(link.href);
}

function addAccount() {
  state.accounts.push({
    id: `account-${Date.now()}`, name: "New account", type: "Other", institution: "",
    balance: 0, contribution: 0, match: 0, returnRate: state.assumptions.returnRate
  });
  persist();
  renderAll();
  document.querySelector(`[data-account-card="${CSS.escape(state.accounts[state.accounts.length - 1].id)}"] input`)?.focus();
}

document.querySelectorAll(".navigation").forEach((nav) => nav.addEventListener("click", (event) => {
  const button = event.target.closest("[data-page]");
  if (button) navigate(button.dataset.page);
}));

const mobileNav = document.querySelector(".mobile-nav");
mobileNav.innerHTML = ["overview", "budget", "accounts", "retirement", "tax", "scenarios"].map((page) => {
  const labels = { overview: ["◫", "Home"], budget: ["▤", "Budget"], accounts: ["◈", "Accounts"], retirement: ["↗", "Retire"], tax: ["▧", "Tax"], scenarios: ["⇄", "Scenarios"] };
  return `<button class="nav-link${page === "overview" ? " active" : ""}" data-page="${page}"><span aria-hidden="true">${labels[page][0]}</span>${labels[page][1]}</button>`;
}).join("");
mobileNav.addEventListener("click", (event) => {
  const button = event.target.closest("[data-page]");
  if (button) navigate(button.dataset.page);
});

document.querySelectorAll("[data-go]").forEach((button) => button.addEventListener("click", () => navigate(button.dataset.go)));
document.getElementById("budget-month").value = activeMonth;
document.getElementById("budget-month").addEventListener("change", (event) => {
  activeMonth = event.target.value || monthKey(new Date());
  renderAll();
});

document.addEventListener("change", (event) => {
  const { target } = event;
  if (target.matches("[data-assumption]")) {
    state.assumptions[target.dataset.assumption] = numberValue(target.value);
    if (target.dataset.assumption === "returnRate") {
      state.accounts.forEach((account) => {
        if (account.type !== "Pension") account.returnRate = numberValue(target.value);
      });
    }
    persist();
    renderAll();
  } else if (target.matches("[data-budget-amount]")) {
    const item = state.budgetItems.find((entry) => entry.id === target.dataset.budgetAmount);
    if (item) item.amount = numberValue(target.value);
    persist();
    renderAll();
  } else if (target.matches("[data-paid]")) {
    const paid = new Set(paidIds());
    if (target.checked) paid.add(target.dataset.paid);
    else paid.delete(target.dataset.paid);
    state.paidByMonth[activeMonth] = [...paid];
    persist();
    renderAll();
  } else if (target.matches("[data-goal-target], [data-goal-saved]")) {
    const id = target.dataset.goalTarget || target.dataset.goalSaved;
    const goal = state.goals.find((entry) => entry.id === id);
    if (goal) {
      if (target.matches("[data-goal-target]")) goal.target = numberValue(target.value);
      else goal.saved = numberValue(target.value);
    }
    persist();
    renderAll();
  } else if (target.matches("[data-yearly]")) {
    state.yearlyDone[target.dataset.yearly] = target.checked;
    persist();
    renderAll();
  } else if (target.matches("[data-account-field]")) {
    const account = state.accounts.find((entry) => entry.id === target.dataset.accountId);
    if (account) {
      const field = target.dataset.accountField;
      account[field] = ["balance", "contribution", "match", "returnRate"].includes(field) ? numberValue(target.value) : target.value;
    }
    persist();
    renderAll();
  }
});

document.addEventListener("click", (event) => {
  const removeAccount = event.target.closest("[data-delete-account]");
  if (removeAccount) {
    const account = state.accounts.find((entry) => entry.id === removeAccount.dataset.deleteAccount);
    if (account && window.confirm(`Remove ${account.name || "this account"} from the planner?`)) {
      state.accounts = state.accounts.filter((entry) => entry.id !== account.id);
      persist();
      renderAll();
    }
  }
  const removeScenario = event.target.closest("[data-delete-scenario]");
  if (removeScenario) {
    state.scenarios = state.scenarios.filter((scenario) => scenario.id !== removeScenario.dataset.deleteScenario);
    persist();
    renderAll();
  }
  const loadScenario = event.target.closest("[data-load-scenario]");
  if (loadScenario) {
    const scenario = state.scenarios.find((entry) => entry.id === loadScenario.dataset.loadScenario);
    if (scenario) {
      state.assumptions = { ...state.assumptions, ...scenario.assumptions };
      if (Array.isArray(scenario.accounts)) state.accounts = clone(scenario.accounts);
      persist();
      renderAll();
      navigate("retirement");
    }
  }
});

document.getElementById("add-account").addEventListener("click", addAccount);
document.getElementById("save-scenario").addEventListener("click", saveScenario);
document.getElementById("save-current-scenario").addEventListener("click", saveScenario);
document.getElementById("export-data").addEventListener("click", exportData);
renderAll();
