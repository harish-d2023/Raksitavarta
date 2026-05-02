/**
 * exif-strip.js
 * Strips EXIF metadata from JPEG images before P2P transfer.
 * Uses piexifjs loaded from CDN (window.piexif).
 */
export class ExifStrip {
  /**
   * Strip EXIF from a File/Blob if it's a JPEG.
   * Returns a new Blob with EXIF removed, or the original if not applicable.
   */
  static async strip(file) {
    if (!file.type.includes('jpeg') && !file.type.includes('jpg')) {
      return file; // Only JPEG has EXIF
    }
    if (!window.piexif) {
      console.warn('[ExifStrip] piexifjs not loaded — skipping EXIF removal');
      return file;
    }
    return new Promise((resolve) => {
      const reader = new FileReader();
      reader.onload = (e) => {
        try {
          const stripped = window.piexif.remove(e.target.result);
          // Convert base64 data URL back to Blob
          const byteStr = atob(stripped.split(',')[1]);
          const arr     = new Uint8Array(byteStr.length);
          for (let i = 0; i < byteStr.length; i++) arr[i] = byteStr.charCodeAt(i);
          resolve(new Blob([arr], { type: 'image/jpeg' }));
        } catch {
          resolve(file); // fallback: return original
        }
      };
      reader.readAsDataURL(file);
    });
  }
}
