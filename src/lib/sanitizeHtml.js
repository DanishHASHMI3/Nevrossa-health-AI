/**
 * Minimal allow-list HTML sanitizer for chat message bodies.
 *
 * Chat content is partly user-authored, so it must never reach the DOM as raw
 * HTML. Everything except a small formatting subset is stripped: dangerous
 * elements are removed outright, unknown elements are unwrapped (their text is
 * kept), and every attribute except a validated `class` is dropped.
 */

const ALLOWED_TAGS = new Set(['STRONG', 'B', 'EM', 'I', 'BR', 'UL', 'OL', 'LI', 'P', 'SPAN', 'DIV']);

// Removed with all of their contents.
const DROPPED_TAGS = new Set([
  'SCRIPT',
  'STYLE',
  'IFRAME',
  'OBJECT',
  'EMBED',
  'LINK',
  'META',
  'BASE',
  'FORM',
  'INPUT',
  'BUTTON',
  'TEXTAREA',
  'SELECT',
  'SVG',
  'MATH',
  'TEMPLATE',
  'NOSCRIPT',
]);

const SAFE_CLASS = /^[A-Za-z0-9\s_-]+$/;

function isElement(node) {
  return node && node.nodeType === 1;
}

function sanitizeNode(node) {
  // Snapshot first: the live list mutates as we unwrap nodes.
  const children = Array.from(node.childNodes);

  for (const child of children) {
    if (child.nodeType === 3) continue; // plain text is always safe

    if (!isElement(child)) {
      // Comments, CDATA, processing instructions, etc.
      child.remove();
      continue;
    }

    const tag = child.tagName.toUpperCase();

    if (DROPPED_TAGS.has(tag)) {
      child.remove();
      continue;
    }

    // Sanitize descendants before deciding what to do with this element.
    sanitizeNode(child);

    if (!ALLOWED_TAGS.has(tag)) {
      // Unwrap unknown-but-harmless elements, keeping their text.
      const fragment = node.ownerDocument.createDocumentFragment();
      while (child.firstChild) fragment.appendChild(child.firstChild);
      child.replaceWith(fragment);
      continue;
    }

    for (const attr of Array.from(child.attributes)) {
      if (attr.name.toLowerCase() !== 'class' || !SAFE_CLASS.test(attr.value)) {
        child.removeAttribute(attr.name);
      }
    }
  }
}

/** Return an HTML string that is safe to inject, preserving basic formatting. */
export function sanitizeHtml(value) {
  if (typeof value !== 'string' || value.length === 0) return '';
  if (typeof DOMParser === 'undefined') return '';

  const doc = new DOMParser().parseFromString(value, 'text/html');
  sanitizeNode(doc.body);
  return doc.body.innerHTML;
}
