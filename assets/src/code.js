(function() {
  const HLS = new window.Highlighter();
  const LANG_MAP = {
    weesk: 'Weesk',
    sk: 'Skorpion',
    skorpion: 'Skorpion',
    js: 'JavaScript',
    javascript: 'JavaScript',
    html: 'HTML',
    css: 'CSS',
    json: 'JSON',
    bash: 'Bash',
    sh: 'Shell',
    py: 'Python',
    python: 'Python',
    c: 'C',
    cpp: 'C++',
    rs: 'Rust',
    md: 'Markdown',
    txt: 'Text'
  };

  function prettifyLang(raw) {
    if (!raw) return '';
    const key = raw.trim().toLowerCase();
    return LANG_MAP[key] || raw.trim();
  }

  function buildCap(codeEl) {
    const langRaw = codeEl.getAttribute('data-lang');
    const file = codeEl.getAttribute('data-file');
    const lang = prettifyLang(langRaw);

    const contentEl = codeEl.querySelector('.content');
    if (!contentEl) return;

    const codeTag = contentEl.querySelector('code');
    const rawText = codeTag ? codeTag.textContent : contentEl.textContent;

    // Проверяем data-hl-enabled (по умолчанию true)
    const hlEnabled = codeEl.getAttribute('data-hl-enabled') !== 'false';

    const htmlLines = hlEnabled
    ? HLS.highlight(rawText, langRaw || 'txt')
    : rawText.replace(/^\n+|\n+$/g, '').split('\n').map(l => HLS.escapeHtml(l));

    if (codeTag) {
    codeTag.textContent = '';
    htmlLines.forEach((lineHtml, i) => {
        const row = document.createElement('span');
        row.className = 'line';

        const ln = document.createElement('span');
        ln.className = 'ln';
        ln.textContent = i + 1;

        const tx = document.createElement('span');
        tx.className = 'tx';
        tx.innerHTML = lineHtml; // тут уже готовый HTML от HLS

        row.append(ln, tx);
        codeTag.appendChild(row);
    });
    }

    let lineNumbers = true;
    if (codeEl.getAttribute('data-line-numbers') === 'false') lineNumbers = false;
    if (codeEl.getAttribute('data-dln') === 'false') lineNumbers = false;
    if (!lineNumbers) codeEl.classList.add('no-line-numbers');

    // ---- CAP ----
    const cap = document.createElement('div');
    cap.className = 'cap';

    const meta = document.createElement('div');
    meta.className = 'meta';

    const fold = document.createElement('span');
    fold.className = 'fold';
    fold.innerHTML = '<i class="nf nf-cod-fold_down"></i>';
    fold.title = 'Fold';

    const names = document.createElement('div');
    names.className = 'names';

    if (file) {
        const f = document.createElement('span');
        f.className = 'file';
        f.textContent = file;
        names.appendChild(f);
    }
    if (lang) {
        const l = document.createElement('span');
        l.className = 'lang';
        l.textContent = lang;
        names.appendChild(l);
    }

    meta.append(fold, names);

    const actions = document.createElement('div');
    actions.className = 'actions';

    const cpBtn = document.createElement('button');
    cpBtn.type = 'button';
    cpBtn.className = 'cpraw';
    cpBtn.innerHTML = '<i class="nf nf-cod-copy" style="padding-right: var(--pd-mini);"></i> Copy';
    cpBtn.title = 'Copy raw code';

    const viewBtn = document.createElement('button');
    viewBtn.type = 'button';
    viewBtn.className = 'viewraw';
    viewBtn.innerHTML = '<i class="nf nf-cod-eye" style="padding-right: var(--pd-mini);"></i> View';
    viewBtn.title = 'View raw';

    const dlBtn = document.createElement('button');
    dlBtn.type = 'button';
    dlBtn.className = 'downloadraw';
    dlBtn.innerHTML = '<i class="nf nf-cod-download" style="padding-right: var(--pd-mini);"></i> Download';
    dlBtn.title = 'Download file';

    actions.append(cpBtn, viewBtn, dlBtn);
    cap.append(meta, actions);

    // --- Оборачиваем .content в .content-wrap для плавного fold ---
    const wrap = document.createElement('div');
    wrap.className = 'content-wrap';
    codeEl.insertBefore(cap, contentEl);
    codeEl.insertBefore(wrap, contentEl);
    wrap.appendChild(contentEl);

    // ---- FOLD ----
    fold.addEventListener('click', () => {
        codeEl.classList.toggle('is-folded');
    });

    // ---- COPY / VIEW / DOWNLOAD ----
    cpBtn.addEventListener('click', async () => {
        try {
        await navigator.clipboard.writeText(rawText.replace(/^\n+|\n+$/g, ''));
        const old = cpBtn.innerHTML;
        cpBtn.innerHTML = '<i class="nf nf-cod-check" style="padding-right: var(--pd-mini);"></i> Copied';
        setTimeout(() => (cpBtn.innerHTML = old), 1200);
        } catch (e) { console.warn('Copy failed', e); }
    });

    viewBtn.addEventListener('click', () => {
        const cs = getComputedStyle(document.documentElement);
        const vars = [
            '--bg-base', '--fg-base', '--ff-code', '--pd-base', '--lh-base'
        ].map(v => `${v}: ${cs.getPropertyValue(v).trim()};`).join('\n');

        const raw = rawText.replace(/^\n+|\n+$/g, '');
        const escaped = raw.replace(/[&<>"']/g, c => ({
            '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
        }[c]));

        const html = `<!DOCTYPE html>
        <html>
        <head>
        <meta charset="utf-8">
        <title>${escapeHtml(file || 'code')} — raw</title>
        <style>
        :root { ${vars} }
        html, body { margin: 0; }
        body {
            padding: var(--pd-base, 1rem);
            background: var(--bg-base, #181d21);
            color: var(--fg-base, #afeeee);
            font-family: var(--ff-code, monospace);
            font-size: 0.9rem;
            line-height: var(--lh-base, 1.4);
            white-space: pre;
            tab-size: 4;
        }
        </style>
        </head>
        <body>${escaped}</body>
        </html>`;

        const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        window.open(url, '_blank');
        setTimeout(() => URL.revokeObjectURL(url), 10000);
    });

    function escapeHtml(s) {
        return s.replace(/[&<>"']/g, c => ({
            '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
        }[c]));
    }

    dlBtn.addEventListener('click', () => {
        const name = file || 'code.txt';
        const blob = new Blob([rawText.replace(/^\n+|\n+$/g, '')], {
        type: 'text/plain;charset=utf-8'
        });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = name;
        document.body.appendChild(a);
        a.click();
        a.remove();
        URL.revokeObjectURL(url);
    });
  }

  function initCodeBlocks() {
    document.querySelectorAll('div.code').forEach((el) => {
      // защита от повторной инициализации
      if (el.dataset.codeInit === '1') return;
      el.dataset.codeInit = '1';
      buildCap(el);
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initCodeBlocks);
  } else {
    initCodeBlocks();
  }

  // если SPA показывает/добавляет новые блоки позже — можно вызвать initCodeBlocks() вручную
  window.initCodeBlocks = initCodeBlocks;
})();