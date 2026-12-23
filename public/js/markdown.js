import { Marked } from '/vendor/marked/marked.esm.js';
import DOMPurify from '/vendor/dompurify/purify.es.mjs';
import { escapeHtml } from './dom.js';

const parser = new Marked({
  gfm: true,
  breaks: true,
  renderer: {
    html(token) {
      return escapeHtml(token.text);
    }
  }
});

const ALLOWED_TAGS = [
  'h1',
  'h2',
  'h3',
  'h4',
  'h5',
  'h6',
  'p',
  'br',
  'strong',
  'em',
  'del',
  'ul',
  'ol',
  'li',
  'blockquote',
  'pre',
  'code',
  'hr',
  'a',
  'table',
  'thead',
  'tbody',
  'tr',
  'th',
  'td'
];

function markdownFragment(value) {
  const fragment = DOMPurify.sanitize(parser.parse(String(value ?? '')), {
    ALLOWED_TAGS,
    ALLOWED_ATTR: ['href', 'title', 'start', 'align'],
    ALLOW_DATA_ATTR: false,
    ALLOW_ARIA_ATTR: false,
    RETURN_DOM_FRAGMENT: true
  });

  for (const link of fragment.querySelectorAll('a')) {
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
  }
  for (const table of fragment.querySelectorAll('table')) {
    const scroll = document.createElement('div');
    scroll.className = 'markdown-table';
    table.replaceWith(scroll);
    scroll.append(table);
  }
  return fragment;
}

export function markdownElement(value) {
  const body = document.createElement('div');
  body.className = 'markdown-body';
  body.append(markdownFragment(value));
  return body;
}

export function renderMarkdown(value) {
  return markdownElement(value).outerHTML;
}

export function markdownPreview(value, maxLength = 160) {
  const text = markdownFragment(value).textContent.replace(/\s+/g, ' ').trim();
  return text.length > maxLength ? text.slice(0, maxLength - 1) + '…' : text;
}
