import { CATEGORIES, GROUPS } from "./config.js";
import { getCatalog } from "./api.js";
import { t, categoryName, countLabel } from "./i18n.js";
import { icon } from "./icons.js";
import { initLayout, productCard, skeletonCards, errorState, esc, $, updateNav, closeMenus } from "./ui.js";
import { fontsReady, shopIntro, animateGrid, openFilters, openDropdown, magnetic, lockScroll, scrollToTop } from "./motion.js";

initLayout("shop");

const main = document.getElementById("main");
const SORTS = ["featured", "priceAsc", "priceDesc", "newest", "discount", "rating"];

// ── State (kept in the URL so links like shop.html?category=skin-care work) ──

function readState() {
  const p = new URLSearchParams(location.search);
  let cats = (p.get("category") || "").split(",").filter((s) => CATEGORIES.some((c) => c.slug === s));
  const group = p.get("group");
  if (group && GROUPS.includes(group)) cats = CATEGORIES.filter((c) => c.group === group).map((c) => c.slug);
  const sort = SORTS.includes(p.get("sort")) ? p.get("sort") : "featured";
  return {
    q: p.get("q") || "",
    cats,
    sort,
    min: p.get("min") || "",
    max: p.get("max") || "",
  };
}

let state = readState();
let products = [];

function currentGroup() {
  return GROUPS.find((g) => {
    const slugs = CATEGORIES.filter((c) => c.group === g).map((c) => c.slug);
    return slugs.length === state.cats.length && slugs.every((s) => state.cats.includes(s));
  });
}

function writeState() {
  const p = new URLSearchParams();
  const group = currentGroup();
  if (state.q) p.set("q", state.q);
  if (group) p.set("group", group);
  else if (state.cats.length) p.set("category", state.cats.join(","));
  if (state.sort !== "featured") p.set("sort", state.sort);
  if (state.min) p.set("min", state.min);
  if (state.max) p.set("max", state.max);
  const qs = p.toString();
  history.replaceState(null, "", qs ? `?${qs}` : location.pathname);
}

function filtered() {
  const q = state.q.trim().toLowerCase();
  const min = Number(state.min) || 0;
  const max = Number(state.max) || Infinity;
  const list = products.filter((p) =>
    (!state.cats.length || state.cats.includes(p.category)) &&
    p.price >= min && p.price <= max &&
    (!q || [p.title, p.brand, p.category, categoryName(p.category), p.description].join(" ").toLowerCase().includes(q))
  );
  const by = {
    featured: (a, b) => b.rating * 10 + b.discount / 10 - (a.rating * 10 + a.discount / 10),
    priceAsc: (a, b) => a.price - b.price,
    priceDesc: (a, b) => b.price - a.price,
    newest: (a, b) => b.createdAt.localeCompare(a.createdAt),
    discount: (a, b) => b.discount - a.discount,
    rating: (a, b) => b.rating - a.rating,
  };
  return list.sort(by[state.sort]);
}

// ── Rendering ────────────────────────────────────────────────────────────────

function pageTitle() {
  if (state.cats.length === 1) return categoryName(state.cats[0]);
  const group = currentGroup();
  return group ? t(`group.${group}`) : t("shop.title");
}

function filtersPanel() {
  return `
    <aside class="filters" id="filters" aria-label="${t("shop.filters")}">
      <div class="filters-head">
        <h2 class="h4">${t("shop.filters")}</h2>
        <button class="icon-btn show-mobile" type="button" data-filters-close aria-label="${t("shop.show")}">${icon("close", 20)}</button>
      </div>
      <form class="filters-form" data-filters>
        <label class="field">
          <span class="field-label">${t("shop.search")}</span>
          <span class="input-icon">${icon("search", 18)}<input class="input" type="search" name="q" value="${esc(state.q)}" placeholder="${t("header.search")}"></span>
        </label>
        <fieldset class="field">
          <legend class="field-label">${t("shop.categories")}</legend>
          ${GROUPS.map((g) => `
            <p class="filter-group">${t(`group.${g}`)}</p>
            ${CATEGORIES.filter((c) => c.group === g).map((c) => `
              <label class="check">
                <input type="checkbox" name="cat" value="${c.slug}" ${state.cats.includes(c.slug) ? "checked" : ""}>
                <span>${categoryName(c.slug)}</span>
                <small>${products.filter((p) => p.category === c.slug).length}</small>
              </label>`).join("")}`).join("")}
        </fieldset>
        <fieldset class="field">
          <legend class="field-label">${t("shop.price")}</legend>
          <div class="price-range">
            <input class="input" type="number" inputmode="numeric" min="0" name="min" value="${esc(state.min)}" placeholder="${t("shop.min")}" aria-label="${t("shop.min")}">
            <span aria-hidden="true">–</span>
            <input class="input" type="number" inputmode="numeric" min="0" name="max" value="${esc(state.max)}" placeholder="${t("shop.max")}" aria-label="${t("shop.max")}">
          </div>
        </fieldset>
        <div class="filters-actions">
          <button class="btn btn-outline btn-sm" type="button" data-clear>${t("shop.clear")}</button>
          <button class="btn btn-primary btn-sm show-mobile" type="button" data-filters-close>${t("shop.show")}</button>
        </div>
      </form>
    </aside>`;
}

function layout() {
  return `
    <section class="container page-head">
      <nav class="breadcrumb" aria-label="Breadcrumb"><a href="index.html">${t("nav.home")}</a> ${icon("chevron", 14)} <span aria-current="page" data-title>${pageTitle()}</span></nav>
      <h1 class="h1" data-title>${pageTitle()}</h1>
    </section>
    <section class="container shop">
      ${filtersPanel()}
      <div class="shop-results">
        <div class="toolbar">
          <p class="text-secondary" data-count aria-live="polite"></p>
          <div class="toolbar-actions">
            <button class="btn btn-outline btn-sm show-mobile" type="button" data-filters-open aria-controls="filters">${icon("filter", 16)} ${t("shop.filters")}</button>
            <div class="sort" data-sort>
              <span class="hide-mobile" id="sort-label">${t("shop.sort")}</span>
              <button class="sort-btn" type="button" aria-haspopup="listbox" aria-expanded="false" aria-controls="sort-list" aria-labelledby="sort-label sort-value">
                <span id="sort-value">${t(`sort.${state.sort}`)}</span>${icon("chevronDown", 16)}
              </button>
              <ul class="sort-menu" id="sort-list" role="listbox" tabindex="-1" aria-labelledby="sort-label" hidden>
                ${SORTS.map((s) => `<li role="option" id="sort-${s}" data-value="${s}" aria-selected="${s === state.sort}">${t(`sort.${s}`)}${icon("check", 16)}</li>`).join("")}
              </ul>
            </div>
          </div>
        </div>
        <div class="product-grid" data-grid></div>
      </div>
    </section>`;
}

function renderResults() {
  const list = filtered();
  updateNav("shop");
  $("[data-count]").textContent = countLabel(list.length, "shop.result", "shop.results");
  document.querySelectorAll("[data-title]").forEach((el) => (el.textContent = pageTitle()));
  document.title = `${pageTitle()} · Bloom`;
  $("[data-grid]").innerHTML = list.length
    ? list.map(productCard).join("")
    : `<div class="state">
         <span class="state-icon">${icon("search", 28)}</span>
         <p><strong>${t("shop.emptyTitle")}</strong><br>${t("shop.emptyBody")}</p>
         <button class="btn btn-outline btn-sm" type="button" data-clear>${t("shop.clear")}</button>
       </div>`;
  animateGrid($("[data-grid]"));
}

function syncFromForm() {
  const form = $("[data-filters]");
  state.q = form.elements.q.value;
  state.cats = [...form.querySelectorAll('input[name="cat"]:checked')].map((i) => i.value);
  state.min = form.elements.min.value;
  state.max = form.elements.max.value;
  writeState();
  renderResults();
}

// Put the current state back into the filter form and sort menu (after back/forward or a nav link)
function syncForm() {
  const form = $("[data-filters]");
  form.elements.q.value = state.q;
  form.elements.min.value = state.min;
  form.elements.max.value = state.max;
  form.querySelectorAll('input[name="cat"]').forEach((i) => (i.checked = state.cats.includes(i.value)));
  const search = $(".search-input");
  if (search) search.value = state.q;
  syncSort();
}

function syncSort() {
  $("#sort-value").textContent = t(`sort.${state.sort}`);
  document.querySelectorAll("#sort-list [role=option]").forEach((o) => o.setAttribute("aria-selected", String(o.dataset.value === state.sort)));
}

function applyUrl() {
  state = readState();
  syncForm();
  renderResults();
}

// Sort menu: a listbox popup (WAI-ARIA select-only pattern) so it can be styled
function bindSort() {
  const root = $("[data-sort]");
  const btn = root.querySelector(".sort-btn");
  const list = root.querySelector("[role=listbox]");
  const options = [...list.children];
  let active = 0;

  const highlight = (i) => {
    active = (i + options.length) % options.length;
    options.forEach((o, n) => o.classList.toggle("is-active", n === active));
    list.setAttribute("aria-activedescendant", options[active].id);
  };
  const open = () => {
    list.hidden = false;
    btn.setAttribute("aria-expanded", "true");
    highlight(SORTS.indexOf(state.sort));
    list.focus();
    openDropdown(list);
  };
  const close = (refocus = true) => {
    if (list.hidden) return;
    list.hidden = true;
    btn.setAttribute("aria-expanded", "false");
    if (refocus) btn.focus();
  };
  const choose = (i) => {
    close();
    if (state.sort === SORTS[i]) return;
    state.sort = SORTS[i];
    syncSort();
    writeState();
    renderResults();
  };

  btn.addEventListener("click", () => (list.hidden ? open() : close()));
  btn.addEventListener("keydown", (e) => {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); open(); }
  });
  list.addEventListener("click", (e) => {
    const o = e.target.closest("[role=option]");
    if (o) choose(options.indexOf(o));
  });
  list.addEventListener("pointermove", (e) => {
    const o = e.target.closest("[role=option]");
    if (o) highlight(options.indexOf(o));
  });
  list.addEventListener("keydown", (e) => {
    const moves = { ArrowDown: active + 1, ArrowUp: active - 1, Home: 0, End: options.length - 1 };
    if (e.key in moves) { e.preventDefault(); highlight(moves[e.key]); }
    else if (e.key === "Enter" || e.key === " ") { e.preventDefault(); choose(active); }
    else if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); close(); }
    else if (e.key === "Tab") close(false);
  });
  list.addEventListener("focusout", (e) => { if (!root.contains(e.relatedTarget)) close(false); });
  document.addEventListener("click", (e) => { if (!root.contains(e.target)) close(false); });
}

function bind() {
  const form = $("[data-filters]");
  let timer;
  form.addEventListener("input", (e) => {
    clearTimeout(timer);
    timer = setTimeout(syncFromForm, e.target.type === "checkbox" ? 0 : 250);
  });
  form.addEventListener("submit", (e) => e.preventDefault());

  bindSort();

  main.addEventListener("click", (e) => {
    if (e.target.closest("[data-clear]")) {
      state = { q: "", cats: [], sort: state.sort, min: "", max: "" };
      form.reset();
      form.querySelectorAll("input").forEach((i) => (i.type === "checkbox" ? (i.checked = false) : (i.value = "")));
      writeState();
      renderResults();
    }
    if (e.target.closest("[data-filters-open]")) {
      document.body.classList.add("filters-open");
      if (!window.matchMedia("(min-width: 1024px)").matches) lockScroll(true);
      openFilters($("#filters"));
    }
    if (e.target.closest("[data-filters-close]")) {
      document.body.classList.remove("filters-open");
      lockScroll(false);
    }
  });

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && document.body.classList.contains("filters-open")) {
      document.body.classList.remove("filters-open");
      lockScroll(false);
    }
  });
}

async function render() {
  main.innerHTML = `<section class="container page-head"><div class="skeleton skeleton-line" style="width:200px;height:40px"></div></section>
    <section class="container"><div class="product-grid">${skeletonCards(8)}</div></section>`;
  try {
    [products] = await Promise.all([getCatalog(), fontsReady]);
    main.innerHTML = layout();
    const filters = $("#filters");
    new ResizeObserver(() => filters.style.setProperty("--filters-h", `${filters.offsetHeight}px`)).observe(filters);
    shopIntro();
    renderResults();
    bind();
    magnetic(main);
  } catch (err) {
    console.error(err);
    main.innerHTML = `<section class="section container">${errorState(render)}</section>`;
  }
}

// Links to other shop views (nav bar, categories menu) filter in place instead of
// reloading the page behind the curtain. Capture phase, so the page-transition
// handler sees `defaultPrevented` and stays out of it.
document.addEventListener("click", (e) => {
  const a = e.target.closest("a[href]");
  if (!a || !products.length || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || a.target) return;
  const url = new URL(a.href, location.href);
  if (url.origin !== location.origin || url.pathname !== location.pathname || url.hash) return;
  e.preventDefault();
  if (url.search !== location.search) history.pushState(null, "", url.search || location.pathname);
  applyUrl();
  closeMenus();
  scrollToTop();
}, true);
window.addEventListener("popstate", () => { if (products.length) applyUrl(); });

render();
