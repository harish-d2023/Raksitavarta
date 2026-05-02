/**
 * sensitive-blur.js
 * Auto-detects and blurs sensitive patterns (passwords, SSNs, credit cards)
 * in rendered message text. Click-to-reveal with auto-re-blur after 5 seconds.
 */
export class SensitiveBlur {
  static #PATTERNS = [
    // Password-like: "password: value", "pwd=value", "secret: value"
    { re: /(password|pwd|pass|secret|token|key)\s*[:=]\s*\S+/gi, label: '🔑 Password' },
    // US SSN: 123-45-6789
    { re: /\b\d{3}-\d{2}-\d{4}\b/g, label: '🪪 SSN' },
    // Credit card: 4 groups of 4 digits (with spaces or dashes)
    { re: /\b(?:\d{4}[\s\-]){3}\d{4}\b/g, label: '💳 Card Number' },
    // CVV: cvv 123 / cvc: 123
    { re: /\b(cvv|cvc|cvv2)\s*[:=]?\s*\d{3,4}\b/gi, label: '💳 CVV' },
    // Private keys / hex hashes (40+ hex chars)
    { re: /\b[0-9a-fA-F]{40,}\b/g, label: '🔐 Key/Hash' },
  ];

  /**
   * Process an HTML element's textContent and wrap sensitive matches in
   * blurred <span> elements.
   * @param {HTMLElement} el - message text container
   */
  static process(el) {
    let html = el.innerHTML;
    let matched = false;

    SensitiveBlur.#PATTERNS.forEach(({ re, label }) => {
      html = html.replace(re, (match) => {
        matched = true;
        const id = `sb-${crypto.randomUUID()}`;
        return `<span class="sensitive-blur" id="${id}" title="${label}" data-reveal="false" onclick="window.__sbReveal('${id}')">${match}</span>`;
      });
    });

    if (matched) el.innerHTML = html;
  }

  /** Install global reveal handler. Call once on page load. */
  static installRevealHandler() {
    window.__sbReveal = (id) => {
      const el = document.getElementById(id);
      if (!el) return;
      if (el.dataset.reveal === 'true') return;
      el.dataset.reveal = 'true';
      el.classList.add('revealed');
      // Auto re-blur after 5 seconds
      setTimeout(() => {
        el.dataset.reveal = 'false';
        el.classList.remove('revealed');
      }, 5000);
    };
  }
}
