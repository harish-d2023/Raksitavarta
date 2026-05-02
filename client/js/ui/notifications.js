/**
 * notifications.js
 * Web Notifications API wrapper for new message alerts.
 */
export class NotificationManager {
  #enabled = false;

  async requestPermission() {
    if (!('Notification' in window)) return false;
    const perm = await Notification.requestPermission();
    this.#enabled = perm === 'granted';
    return this.#enabled;
  }

  notify(title, body, icon = '/favicon.ico') {
    if (!this.#enabled || document.visibilityState === 'visible') return;
    try {
      const n = new Notification(title, { body, icon, silent: false });
      setTimeout(() => n.close(), 4000);
    } catch { /* ignore */ }
  }

  get isEnabled() { return this.#enabled; }
}
