/**
 * sanitizeHtml.js
 *
 * Wraps DOMPurify with a strict config appropriate for user-entered
 * annotation descriptions rendered inside the app.
 *
 * Allowed: paragraphs, bold, italic, lists, links (https/http only).
 * Rejected: scripts, event handlers, iframes, style attributes,
 *           data: and javascript: URLs.
 */

import DOMPurify from 'dompurify';

const CONFIG = {
  ALLOWED_TAGS: ['p', 'br', 'strong', 'em', 'b', 'i', 'ul', 'ol', 'li', 'a'],
  ALLOWED_ATTR: ['href', 'target', 'rel'],
  ALLOW_DATA_ATTR: false,
  FORCE_BODY: false,
};

// Restrict hrefs to safe schemes and force links to open safely.
DOMPurify.addHook('afterSanitizeAttributes', (node) => {
  if (node.tagName === 'A') {
    const href = node.getAttribute('href') ?? '';
    if (!/^https?:\/\//i.test(href)) {
      node.removeAttribute('href');
    }
    node.setAttribute('target', '_blank');
    node.setAttribute('rel', 'noopener noreferrer');
  }
});

/**
 * Returns a sanitized HTML string safe to set as innerHTML.
 * @param {string} dirty
 * @returns {string}
 */
export function sanitize_html(dirty) {
  if (!dirty || typeof dirty !== 'string') return '';
  return DOMPurify.sanitize(dirty, CONFIG);
}
