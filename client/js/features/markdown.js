/**
 * markdown.js
 * Lightweight markdown parser + 16-button toolbar.
 * No external dependencies.
 */
export class MarkdownParser {
  static render(raw) {
    let html = this.#escape(raw);
    // Code blocks (``` ... ```)
    html = html.replace(/```(\w*)\n?([\s\S]*?)```/g, (_, lang, code) =>
      `<pre><code class="lang-${lang || 'text'}">${code.trim()}</code></pre>`);
    // Inline code
    html = html.replace(/`([^`]+)`/g, '<code>$1</code>');
    // Headings
    html = html.replace(/^### (.+)$/gm, '<h3>$1</h3>');
    html = html.replace(/^## (.+)$/gm,  '<h2>$1</h2>');
    html = html.replace(/^# (.+)$/gm,   '<h1>$1</h1>');
    // Bold, italic, strikethrough, underline
    html = html.replace(/\*\*\*(.+?)\*\*\*/g, '<strong><em>$1</em></strong>');
    html = html.replace(/\*\*(.+?)\*\*/g,     '<strong>$1</strong>');
    html = html.replace(/\*(.+?)\*/g,         '<em>$1</em>');
    html = html.replace(/~~(.+?)~~/g,          '<del>$1</del>');
    html = html.replace(/__(.+?)__/g,          '<u>$1</u>');
    // Spoiler ||text||
    html = html.replace(/\|\|(.+?)\|\|/g,
      '<span class="spoiler" onclick="this.classList.toggle(\'revealed\')">$1</span>');
    // Blockquote
    html = html.replace(/^&gt; (.+)$/gm, '<blockquote>$1</blockquote>');
    // Horizontal rule
    html = html.replace(/^---$/gm, '<hr>');
    // Links [text](url)
    html = html.replace(/\[([^\]]+)\]\(([^)]+)\)/g,
      '<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>');
    // Bullet lists
    html = html.replace(/^\* (.+)$/gm, '<li>$1</li>');
    html = html.replace(/(<li>[\s\S]+?<\/li>)/g, '<ul>$1</ul>');
    // Numbered lists
    html = html.replace(/^\d+\. (.+)$/gm, '<li>$1</li>');
    // Line breaks
    html = html.replace(/\n/g, '<br>');
    return html;
  }

  static #escape(s) {
    return s.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
  }
}

export class MarkdownToolbar {
  static BUTTONS = [
    { icon: 'B',   title: 'Bold',          wrap: ['**','**'],       hotkey: 'b' },
    { icon: 'I',   title: 'Italic',        wrap: ['*','*'],         hotkey: 'i' },
    { icon: 'U',   title: 'Underline',     wrap: ['__','__'],       hotkey: 'u' },
    { icon: 'S',   title: 'Strikethrough', wrap: ['~~','~~'],       hotkey: null },
    { icon: '`',   title: 'Inline code',   wrap: ['`','`'],         hotkey: null },
    { icon: '⌨',   title: 'Code block',    wrap: ['```\n','\n```'], hotkey: null },
    { icon: 'H1',  title: 'Heading 1',     wrap: ['# ',''],         hotkey: null },
    { icon: 'H2',  title: 'Heading 2',     wrap: ['## ',''],        hotkey: null },
    { icon: 'H3',  title: 'Heading 3',     wrap: ['### ',''],       hotkey: null },
    { icon: '•',   title: 'Bullet list',   wrap: ['* ',''],         hotkey: null },
    { icon: '1.',  title: 'Numbered list', wrap: ['1. ',''],        hotkey: null },
    { icon: '"',   title: 'Quote',         wrap: ['> ',''],         hotkey: null },
    { icon: '🔗',  title: 'Link',          wrap: ['[','](url)'],    hotkey: 'k' },
    { icon: '—',   title: 'Horizontal rule',wrap: ['\n---\n',''],   hotkey: null },
    { icon: '||',  title: 'Spoiler',       wrap: ['||','||'],       hotkey: null },
    { icon: '▦',   title: 'Table',
      insert: '| Col 1 | Col 2 |\n|---|---|\n| Cell | Cell |',      hotkey: null },
  ];

  /** Render toolbar buttons into a container element. */
  static mount(container, textarea) {
    container.innerHTML = '';
    MarkdownToolbar.BUTTONS.forEach(btn => {
      const el = document.createElement('button');
      el.type      = 'button';
      el.className = 'md-btn';
      el.title     = btn.title + (btn.hotkey ? ` (Ctrl+${btn.hotkey.toUpperCase()})` : '');
      el.textContent = btn.icon;
      el.addEventListener('click', () => MarkdownToolbar.#apply(textarea, btn));
      container.appendChild(el);
    });

    // Keyboard shortcuts
    textarea.addEventListener('keydown', (e) => {
      if (!e.ctrlKey) return;
      const btn = MarkdownToolbar.BUTTONS.find(b => b.hotkey === e.key.toLowerCase());
      if (btn) { e.preventDefault(); MarkdownToolbar.#apply(textarea, btn); }
    });
  }

  static #apply(ta, btn) {
    const start = ta.selectionStart, end = ta.selectionEnd;
    const sel   = ta.value.slice(start, end);
    let replacement;
    if (btn.insert) {
      replacement = btn.insert;
    } else {
      replacement = btn.wrap[0] + (sel || 'text') + btn.wrap[1];
    }
    ta.setRangeText(replacement, start, end, 'end');
    ta.focus();
  }
}
