(function() {
  const STORAGE_KEY = 'current_page';
  const DEFAULT_PAGE = null;

  // ---------- Парсинг data-link ----------
  function parseDataLink(str) {
    if (!str) return null;
    let file = null;
    let rest = str.trim();

    const fileMatch = rest.match(/^\{\s*([^}]*)\s*\}(.*)$/);
    if (fileMatch) {
      file = fileMatch[1].trim() || null;
      rest = fileMatch[2].trim();
    }

    let target = null;
    const hashIdx = rest.indexOf('#');
    if (hashIdx !== -1) {
      target = rest.slice(hashIdx + 1).trim() || null;
      rest = rest.slice(0, hashIdx).trim();
    }

    let pageId = null;
    if (rest.startsWith('%')) {
      pageId = rest.slice(1).trim() || null;
    } else if (rest.length > 0) {
      pageId = rest;
    }

    return { file, pageId, target };
  }

  // ---------- Подстановка реальных href для <a data-link> ----------
  function hydrateHrefs() {
    document.querySelectorAll('[data-link]').forEach(el => {
      if (el.tagName !== 'A') return;
      if (el.hasAttribute('href')) return; // не перезаписываем, если задан
      const parsed = parseDataLink(el.getAttribute('data-link'));
      if (!parsed) return;

      let href;
      if (parsed.file) {
        const u = new URL(parsed.file, location.href);
        if (parsed.pageId) u.searchParams.set('path', parsed.pageId);
        if (parsed.target) u.searchParams.set('target', parsed.target);
        href = u.toString();
      } else if (parsed.pageId) {
        const u = new URL(location.href);
        u.searchParams.set('path', parsed.pageId);
        if (parsed.target) u.searchParams.set('target', parsed.target);
        href = u.toString();
      }
      if (href) el.setAttribute('href', href);
    });
  }

  // ---------- Синхронизация URL ----------
  // mode: 'push' | 'replace' | 'none'
  function updateUrl(pageId, target, mode) {
    if (mode === 'none' || !pageId) return;
    const url = new URL(window.location.href);
    url.searchParams.set('path', pageId);
    if (target) {
      url.searchParams.set('target', target);
    } else {
      url.searchParams.delete('target');
    }
    const state = { pageId, target: target || null };
    if (mode === 'push') {
      history.pushState(state, '', url);
    } else {
      history.replaceState(state, '', url);
    }
  }

  // ---------- Работа со страницами ----------
  function showPage(pageId, target, mode = 'none') {
    if (!pageId) return false;

    const pageEl = document.getElementById(pageId);
    if (!pageEl) return false; // нет такой страницы — ничего не делаем

    document.querySelectorAll('.page').forEach(page => {
      page.style.display = (page.id === pageId) ? '' : 'none';
    });
    sessionStorage.setItem(STORAGE_KEY, pageId);

    // URL обновляем ТОЛЬКО если просили
    updateUrl(pageId, target, mode);

    // скролл
    if (target) {
      requestAnimationFrame(() => scrollToTarget(pageId, target));
    }
    return true;
  }

  function scrollToTarget(pageId, target) {
    if (!pageId || !target) return;
    const pageEl = document.getElementById(pageId);
    if (!pageEl) return;
    const targetEl = Array.from(pageEl.querySelectorAll('[id]'))
      .find(el => el.id === target);
    if (targetEl) {
      targetEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }

  // ---------- Переход ----------
  function navigate(dataLinkStr) {
    const parsed = parseDataLink(dataLinkStr);
    if (!parsed) return;
    const { file, pageId, target } = parsed;

    // --- Переход на другой файл ---
    if (file) {
      const url = new URL(file, window.location.href);
      if (pageId) url.searchParams.set('path', pageId);
      if (target) url.searchParams.set('target', target);
      window.location.href = url.toString();
      return;
    }

    // --- Переход внутри текущей страницы ---
    if (pageId) {
      showPage(pageId, target, 'push');
    }
  }

  // ---------- Инициализация ----------
  function initFromUrl() {
    hydrateHrefs();
    const params = new URLSearchParams(window.location.search);
    const urlPath = params.get('path');
    const urlTarget = params.get('target');

    // 1. Если в URL есть path — используем его
    if (urlPath) {
      showPage(urlPath, urlTarget, 'none'); // URL уже правильный
      return;
    }

    // 2. Иначе — из sessionStorage
    const saved = sessionStorage.getItem(STORAGE_KEY);
    if (saved) {
      showPage(saved, null, 'replace'); // добавим path в URL
      return;
    }

    // 3. Иначе — DEFAULT_PAGE
    if (DEFAULT_PAGE) {
      showPage(DEFAULT_PAGE, null, 'replace');
      return;
    }

    // 4. Иначе — первая .page в документе (чтобы URL хоть чем-то заполнился)
    const first = document.querySelector('.page');
    if (first && first.id) {
      showPage(first.id, null, 'replace');
    }
  }

  // ---------- Слушатели ----------
  document.addEventListener('click', (e) => {
    const link = e.target.closest('[data-link]');
    if (!link) return;
    e.preventDefault();
    navigate(link.getAttribute('data-link'));
  });

  window.addEventListener('popstate', (e) => {
    const params = new URLSearchParams(window.location.search);
    const pageId = params.get('path');
    const target = params.get('target');
    if (pageId) {
      showPage(pageId, target, 'none');
    }
  });

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initFromUrl);
  } else {
    initFromUrl();
  }
})();