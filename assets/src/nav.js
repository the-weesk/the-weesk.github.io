(function() {
  const STORAGE_KEY = 'current_page';
  const HI_KEY = 'already-been-here';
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
      if (el.hasAttribute('href')) return;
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

  function clearTargetFromUrl() {
    const url = new URL(window.location.href);
    if (!url.searchParams.has('target')) return;
    url.searchParams.delete('target');
    history.replaceState(history.state, '', url);
  }

  // ---------- 404 (создаётся один раз) ----------
  let oopsEl = null;

  function getOops() {
    if (oopsEl && document.body.contains(oopsEl)) return oopsEl;

    oopsEl = document.querySelector('section.oops');
    if (oopsEl) return oopsEl;

    oopsEl = document.createElement('section');
    oopsEl.className = 'oops';
    oopsEl.style.display = 'none';
    oopsEl.innerHTML = `
      <h1><img src="../assets/icons/oops.svg" alt=""> 404</h1>
      <hr>
      <p>The requested page does not exist, or it has been moved to another address.</p>
      <p class="mut">ERROR::SAD_CHERRY::PAGE_NOT_FOUND</p>
    `;

    const footer = document.querySelector('footer');
    if (footer && footer.parentNode === document.body) {
      document.body.insertBefore(oopsEl, footer);
    } else {
      document.body.appendChild(oopsEl);
    }
    return oopsEl;
  }

  function showOops() {
    document.querySelectorAll('.page').forEach(page => {
      page.style.display = 'none';
    });
    const oops = getOops();
    oops.style.display = '';
    document.title = 'Weesk ▸ 404';
    document.body.classList.remove('is-welcome');
  }

  function hideOops() {
    const oops = getOops();
    oops.style.display = 'none';
  }

  // ---------- Работа со страницами ----------
  function showPage(pageId, target, mode = 'none') {
    if (!pageId) {
      showOops();
      return false;
    }

    const pageEl = document.getElementById(pageId);
    if (!pageEl) {
      showOops();
      return false;
    }

    hideOops();

    document.querySelectorAll('.page').forEach(page => {
      page.style.display = (page.id === pageId) ? '' : 'none';
    });
    sessionStorage.setItem(STORAGE_KEY, pageId);

    updateUrl(pageId, target, mode);

    document.title = `Weesk ▸ ${pageId.charAt(0).toUpperCase() + pageId.slice(1).replace(/\./g, ' ')}`;
    document.body.classList.toggle('is-welcome', pageId === 'home');

    if (target) {
      requestAnimationFrame(() => {
        scrollToTarget(pageId, target);
        clearTargetFromUrl();
      });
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

    if (file) {
      const url = new URL(file, window.location.href);
      if (pageId) url.searchParams.set('path', pageId);
      if (target) url.searchParams.set('target', target);
      window.location.href = url.toString();
      return;
    }

    if (pageId) {
      showPage(pageId, target, 'push');
    }
  }

  // ---------- Приветствие (hi-msg) + флаг захода ----------
  function initHiMessage() {
    const beenHere = localStorage.getItem(HI_KEY) === 'true';

    // Если пользователь ещё не был на сайте — ставим флаг (на любой странице)
    if (!beenHere) {
      localStorage.setItem(HI_KEY, 'true');
    }

    const el = document.getElementById('hi-msg');
    if (!el) return;

    if (beenHere) {
      el.textContent = 'Hello! What are your plans for today?';
    } else {
      el.innerHTML = 'Hi! Is this your first time here? Take a look here: <a data-link="%faq">FAQ</a>.';
    }
  }

  // ---------- Инициализация ----------
  function initFromUrl() {
    hydrateHrefs();
    initHiMessage();

    const params = new URLSearchParams(window.location.search);
    const urlPath = params.get('path');
    const urlTarget = params.get('target');

    if (urlPath) {
      showPage(urlPath, urlTarget, 'none');
      return;
    }

    const saved = sessionStorage.getItem(STORAGE_KEY);
    if (saved) {
      showPage(saved, null, 'replace');
      return;
    }

    if (DEFAULT_PAGE) {
      showPage(DEFAULT_PAGE, null, 'replace');
      return;
    }

    const first = document.querySelector('.page');
    if (first && first.id) {
      showPage(first.id, null, 'replace');
    } else {
      showOops();
    }
  }

  // ---------- Слушатели ----------
  document.addEventListener('click', (e) => {
    const link = e.target.closest('[data-link]');
    if (!link) return;
    e.preventDefault();
    navigate(link.getAttribute('data-link'));
  });

  window.addEventListener('popstate', () => {
    const params = new URLSearchParams(window.location.search);
    const pageId = params.get('path');
    const target = params.get('target');
    if (pageId) {
      showPage(pageId, target, 'none');
    } else {
      showOops();
    }
  });

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initFromUrl);
  } else {
    initFromUrl();
  }
})();