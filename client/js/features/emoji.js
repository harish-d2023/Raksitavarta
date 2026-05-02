/**
 * emoji.js
 * 15 one-click quick-emoji buttons rendered into a toolbar container.
 */
export class EmojiBar {
  static EMOJIS = ['😂','❤️','😍','🔥','👍','😭','🙏','😊','🤔','💀','🤣','✨','😅','👏','🎉'];

  /** @param {HTMLElement} container, @param {HTMLTextAreaElement} textarea */
  static mount(container, textarea) {
    container.innerHTML = '';
    EmojiBar.EMOJIS.forEach(emoji => {
      const btn = document.createElement('button');
      btn.type        = 'button';
      btn.className   = 'emoji-btn';
      btn.textContent = emoji;
      btn.title       = emoji;
      btn.addEventListener('click', () => {
        const pos = textarea.selectionStart;
        textarea.setRangeText(emoji, pos, pos, 'end');
        textarea.focus();
      });
      container.appendChild(btn);
    });
  }
}
