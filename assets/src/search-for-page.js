(function() {
  // arr страниц: url — ваш формат data-link, targets — ключи для поиска
  const pages = [
    { url: "{/en/index.html}%faq", targets: ["faq", "frequently asked questions"] },
    { url: "%home", targets: ["home", "main", "welcome"] },
    { url: "%download", targets: ["download", "install", "setup"] },
    { url: "%links", targets: ["links", "resources", "community"] },
    { url: "%docs", targets: ["docs", "documentation", "manual"] }
  ];

  // ---------- Поиск ----------
  function normalize(s) {
    return String(s || "").trim().toLowerCase();
  }

  // Оценка похожести: чем больше — тем лучше.
  function score(query, page) {
    const q = normalize(query);
    if (!q) return 1; // пустой запрос — все подходят

    let best = 0;
    for (const raw of page.targets) {
      const t = normalize(raw);

      // 1. точное совпадение — максимальный приоритет
      if (t === q) return 1000;

      // 2. начинается с запроса (префикс) — очень хорошо
      if (t.startsWith(q)) {
        best = Math.max(best, 500 - (t.length - q.length));
        continue;
      }

      // 3. содержит подстроку — хорошо
      const idx = t.indexOf(q);
      if (idx !== -1) {
        best = Math.max(best, 300 - idx * 2 - (t.length - q.length));
        continue;
      }

      // 4. подпоследовательность (fa -> f.a.q. / faq)
      let qi = 0;
      let gaps = 0;
      let last = -1;
      for (let i = 0; i < t.length && qi < q.length; i++) {
        if (t[i] === q[qi]) {
          if (last !== -1) gaps += i - last - 1;
          last = i;
          qi++;
        }
      }
      if (qi === q.length) {
        best = Math.max(best, 150 - gaps - (t.length - q.length));
      }
    }
    return best;
  }

  function searchPages(query) {
    const q = normalize(query);
    if (!q) return pages.slice();

    return pages
      .map(p => ({ page: p, s: score(q, p) }))
      .filter(x => x.s > 0)
      .sort((a, b) => b.s - a.s)
      .map(x => x.page);
  }

  function bestMatch(query) {
    const list = searchPages(query);
    if (!list.length) return null;
    // если запрос непустой и оценка слишком низкая — считаем, что нет совпадения
    return list[0];
  }

  // ---------- DOM ----------
  function createDropdown() {
    const dd = document.createElement("div");
    dd.className = "search-page-dropdown";
    return dd;
  }

  function renderDropdown(dd, list, onPick) {
    dd.innerHTML = "";

    if (!list.length) {
      const empty = document.createElement("div");
      empty.className = "search-page-empty";
      empty.textContent = "Nothing found";
      dd.appendChild(empty);
      return;
    }

    for (const page of list) {
      const a = document.createElement("a");
      a.className = "search-page-item";
      // data-link обрабатывает общий click-обработчик nav.js;
      // если его нет — сработает href, который подставит hydrateHrefs
      a.setAttribute("data-link", page.url);
      a.href = "#";

      const title = page.targets[0];
      const sub = page.targets.slice(1).join(", ");

      const t = document.createElement("span");
      t.className = "sp-title";
      t.textContent = title;

      a.appendChild(t);
      if (sub) {
        const s = document.createElement("span");
        s.className = "sp-sub";
        s.textContent = sub;
        a.appendChild(s);
      }

      a.addEventListener("click", (e) => {
        e.preventDefault();
        dd.classList.remove("is-open");
        onPick(page);
      });

      dd.appendChild(a);
    }
  }

  function initSearch(input) {
    if (input.dataset.searchInit === "1") return;
    input.dataset.searchInit = "1";

    // --- обёртка + кнопки ---
    const wrap = document.createElement("div");
    wrap.className = "search-page-wrap";
    input.parentNode.insertBefore(wrap, input);
    wrap.appendChild(input);

    const actions = document.createElement("div");
    actions.className = "search-page-actions";

    const btnClose = document.createElement("button");
    btnClose.type = "button";
    btnClose.title = "Clear";
    btnClose.innerHTML = '<i class="nf nf-cod-close"></i>';

    const btnSearch = document.createElement("button");
    btnSearch.type = "button";
    btnSearch.title = "Search";
    btnSearch.innerHTML = '<i class="nf nf-cod-search"></i>';

    actions.append(btnClose, btnSearch);
    wrap.appendChild(actions);

    const dd = createDropdown();
    wrap.appendChild(dd);

    // --- хелпер перехода ---
    function goTo(page) {
      dd.classList.remove("is-open");
      // используем data-link, чтобы сработала ваша логика роутера;
      // если nav.js не подключён — просто переходим по вычисленному href
      const fake = document.createElement("a");
      fake.setAttribute("data-link", page.url);
      fake.style.display = "none";
      document.body.appendChild(fake);

      const clickEvt = new MouseEvent("click", { bubbles: true, cancelable: true });
      fake.dispatchEvent(clickEvt);
      fake.remove();

      // если роутер не перехватил (нет nav.js) — fallback
      // (в этом случае просто ничего не делаем: ждём, что пользователь нажмёт в меню)
    }

    // --- показать/скрыть список ---
    function update() {
      const list = searchPages(input.value);
      renderDropdown(dd, list, goTo);
      dd.classList.add("is-open");
    }

    // --- события ---
    input.addEventListener("focus", update);
    input.addEventListener("input", update);

    input.addEventListener("keydown", (e) => {
      if (e.key === "Escape") {
        dd.classList.remove("is-open");
        input.blur();
      } else if (e.key === "Enter") {
        e.preventDefault();
        const m = bestMatch(input.value);
        if (m) goTo(m);
      }
    });

    btnClose.addEventListener("click", () => {
      input.value = "";
      update();
      input.focus();
    });

    btnSearch.addEventListener("click", () => {
      if (!input.value.trim()) return; // пустое поле — ничего не делаем
      const m = bestMatch(input.value);
      if (m) goTo(m);
    });

    // --- закрытие по клику вне ---
    document.addEventListener("click", (e) => {
      if (!wrap.contains(e.target)) {
        dd.classList.remove("is-open");
      }
    });
  }

  function initAll() {
    document.querySelectorAll("input#search-page").forEach(initSearch);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initAll);
  } else {
    initAll();
  }

  // экспорт для ручного вызова (SPA-подгрузка)
  window.initSearchPages = initAll;
})();