class Highlighter {
  constructor() {
    this.rules = {
      weesk: {
        keywords: "includeC new",
        types: "int float double wee uwee long void arr dict",
        ops: "... .. ** * && ||",
        boolean: "true false",
        consts: "null notready",
        pairs: {
          strings: [["'", "'"], ['"', '"']],
          comments: [["//", "\n"]],
          manyline: {
            comments: ["/*", "*/"],
            strings: ['"""', '"""']
          }
        }
      },
      txt: null
    };
  }

  escapeHtml(s) {
    return String(s).replace(/[&<>"']/g, c => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    }[c]));
  }

  _splitList(str) {
    if (!str) return [];
    return String(str).trim().split(/\s+/).filter(Boolean);
  }

  _setOf(str) {
    return new Set(this._splitList(str));
  }

  _resolveRule(lang) {
    const key = String(lang || 'txt').trim().toLowerCase();
    const rule = this.rules[key];
    if (!rule) return null;

    const ops = this._splitList(rule.ops).sort((a, b) => b.length - a.length);

    return {
      keywords: this._setOf(rule.keywords),
      types: this._setOf(rule.types),
      boolean: this._setOf(rule.boolean),
      consts: this._setOf(rule.consts),
      ops,
      pairs: rule.pairs || {}
    };
  }

  /**
   * Лексический сканер. Возвращает массив {type, text} по одной строке.
   * Типы: text, comment, string, keyword, type, boolean, const, number, func, op
   */
  _tokenize(text, rule) {
    const tokens = [];
    let i = 0;
    const n = text.length;

    const mlComments = (rule.pairs.manyline && rule.pairs.manyline.comments) || [];
    const mlStrings = (rule.pairs.manyline && rule.pairs.manyline.strings) || [];
    const lineComments = rule.pairs.comments || [];
    const stringPairs = rule.pairs.strings || [];
    const ops = rule.ops || [];

    const push = (type, start, end) => {
      tokens.push({ type, text: text.slice(start, end) });
    };

    while (i < n) {
      // 1. Многострочные комментарии
      let matched = false;
      for (const [open, close] of mlComments) {
        if (text.startsWith(open, i)) {
          const endIdx = text.indexOf(close, i + open.length);
          const end = endIdx === -1 ? n : endIdx + close.length;
          push('comment', i, end);
          i = end;
          matched = true;
          break;
        }
      }
      if (matched) continue;

      // 2. Многострочные строки
      for (const [open, close] of mlStrings) {
        if (text.startsWith(open, i)) {
          const endIdx = text.indexOf(close, i + open.length);
          const end = endIdx === -1 ? n : endIdx + close.length;
          push('string', i, end);
          i = end;
          matched = true;
          break;
        }
      }
      if (matched) continue;

      // 3. Однострочные комментарии
      for (const [open] of lineComments) {
        if (text.startsWith(open, i)) {
          const nl = text.indexOf('\n', i);
          const end = nl === -1 ? n : nl;
          push('comment', i, end);
          i = end;
          matched = true;
          break;
        }
      }
      if (matched) continue;

      // 4. Обычные строки
      for (const [open, close] of stringPairs) {
        if (text.startsWith(open, i)) {
          let j = i + open.length;
          while (j < n) {
            if (text[j] === '\\') { j += 2; continue; }
            if (text.startsWith(close, j)) {
              j += close.length;
              break;
            }
            j++;
          }
          push('string', i, j);
          i = j;
          matched = true;
          break;
        }
      }
      if (matched) continue;

      // 5. Операторы (длинные раньше коротких — уже отсортированы)
      for (const op of ops) {
        if (text.startsWith(op, i)) {
          push('op', i, i + op.length);
          i += op.length;
          matched = true;
          break;
        }
      }
      if (matched) continue;

      // 6. Числа
      const rest = text.slice(i);
      const numMatch = rest.match(/^(?:0[xX][0-9a-fA-F_]+|0[bB][01_]+|0[oO][0-7_]+|\d[\d_]*(?:\.\d[\d_]*)?(?:[eE][+-]?\d+)?[fFlLuUwW]*)(?![A-Za-z0-9_])/);
      if (numMatch) {
        push('number', i, i + numMatch[0].length);
        i += numMatch[0].length;
        continue;
      }

      // 7. Идентификаторы
      const idMatch = rest.match(/^[A-Za-z_$][A-Za-z0-9_$]*/);
      if (idMatch) {
        const name = idMatch[0];
        const end = i + name.length;
        const after = text[end];

        let type = 'text';
        if (rule.keywords.has(name)) type = 'keyword';
        else if (rule.types.has(name)) type = 'type';
        else if (rule.boolean.has(name)) type = 'boolean';
        else if (rule.consts.has(name)) type = 'const';
        else {
          // проверяем, идёт ли за именем '('
          let k = end;
          while (k < n && /\s/.test(text[k])) k++;
          if (text[k] === '(') type = 'func';
        }

        if (type !== 'text') push(type, i, end);
        else push('text', i, end);
        i = end;
        continue;
      }

      // 8. Обычный символ
      push('text', i, i + 1);
      i++;
    }

    // Склеиваем подряд идущие text-токены
    const merged = [];
    for (const t of tokens) {
      const last = merged[merged.length - 1];
      if (t.type === 'text' && last && last.type === 'text') {
        last.text += t.text;
      } else {
        merged.push({ ...t });
      }
    }
    return merged;
  }

  /**
   * Подсветка. Возвращает массив HTML-строк (без <span class="line">).
   */
  highlight(raw, lang = 'txt') {
    const text = String(raw ?? '').replace(/\r\n?/g, '\n');
    const rule = this._resolveRule(lang);

    if (!rule) {
      return text.split('\n').map(l => this.escapeHtml(l));
    }

    const tokens = this._tokenize(text, rule);

    // Разбиваем токены по строкам
    const lines = [[]];
    for (const tok of tokens) {
      const parts = tok.text.split('\n');
      parts.forEach((part, idx) => {
        if (idx > 0) lines.push([]);
        if (part.length === 0) return;
        const html = tok.type === 'text'
          ? this.escapeHtml(part)
          : `<span class="hl-${tok.type}">${this.escapeHtml(part)}</span>`;
        lines[lines.length - 1].push(html);
      });
    }

    return lines.map(line => line.join(''));
  }
}

window.Highlighter = Highlighter;