import { isRtlProse, resolvePreviewDirections } from './previewDirection';

const latinOnly = /^(?=.*\p{Script=Latin})[\x20-\x7e\p{Script=Latin}\p{M}\p{P}←→⇒⇐⟶⟵↔⇔]+$/u;
const latinRun = /https?:\/\/[^\s<>\u0600-\u06ff]+|\$[a-z][a-z0-9_-]*|[a-z_]\w*\([\w, ]*\)|(?:\[\d+:\d+\])+|[\p{Script=Latin}0-9][\p{Script=Latin}\p{M}0-9_]*(?:(?:[./+-]+|[ \t]+(?:\/[ \t]+)?)[\p{Script=Latin}0-9][\p{Script=Latin}\p{M}0-9_]*)*/giu;
const arabicLetter = /(?=\p{L})\p{Script=Arabic}/u;
const fieldLabel = /^[\p{Script=Latin}][\p{Script=Latin}0-9_.\- \t]*:$/u;
const pairedPunctuation = new Map([['(', ')'], ['[', ']'], ['“', '”'], ['‘', '’'], ['"', '"'], ['«', '»']]);

/** Place the separator after the label in the direction of the surrounding field. */
function placeRtlFieldSeparator(label: HTMLElement): void {
  const doc = label.ownerDocument;
  const text = label.textContent ?? '';
  if (!fieldLabel.test(text)) return;
  const walker = doc.createTreeWalker(label, NodeFilter.SHOW_TEXT);
  let last: Text | undefined;
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    if ((node as Text).length > 0) last = node as Text;
  }
  if (!last?.data.endsWith(':')) return;
  last.deleteData(last.length - 1, 1);
  const group = doc.createElement('span');
  group.className = 'mdpersia-rtl-field-label';
  group.dir = 'rtl';
  const separator = doc.createElement('span');
  separator.className = 'mdpersia-field-separator';
  separator.textContent = ':';
  label.replaceWith(group);
  group.append(label, separator);
}

function isolateLatin(doc: Document, text: string): DocumentFragment {
  const content = doc.createDocumentFragment();
  let offset = 0;
  for (const match of text.matchAll(latinRun)) {
    if (!/\p{Script=Latin}/u.test(match[0]) && !match[0].startsWith('[')) continue;
    let start = match.index;
    let end = start + match[0].length;
    const closing = pairedPunctuation.get(text[start - 1]);
    if (start > offset && closing && closing === text[end]) {
      start--;
      end++;
    }
    content.append(text.slice(offset, start));
    const term = doc.createElement('bdi');
    term.dir = 'ltr';
    term.className = 'mdpersia-latin';
    term.textContent = text.slice(start, end);
    // Keep trailing sentence punctuation with the term at a soft line break.
    const punctuation = text.slice(end).match(/^[.،؛!?؟]+(?=\s|$)/u)?.[0];
    if (punctuation) {
      const ending = doc.createElement('span');
      ending.className = 'mdpersia-latin-tail';
      ending.dir = 'rtl';
      ending.append(term, punctuation);
      content.append(ending);
      end += punctuation.length;
    } else {
      content.append(term);
    }
    offset = end;
  }
  content.append(text.slice(offset));
  return content;
}

/** Give technical text an isolated direction without adding characters to the document. */
export function preparePreviewText(doc: Document): void {
  for (const element of doc.querySelectorAll<HTMLElement>('.markdown-body :is(code,strong,em,a):not(pre *, .mermaid *, svg *, [dir])')) {
    const text = element.textContent ?? '';
    if (latinOnly.test(text.trim())) element.classList.add('mdpersia-latin');
    else if (element.localName === 'code' && isRtlProse(text)) {
      element.dir = 'rtl';
      element.classList.add('mdpersia-inline-prose');
      element.replaceChildren(isolateLatin(doc, text));
    } else if (element.localName === 'code' && /\p{Script=Latin}/u.test(text)) {
      element.classList.add('mdpersia-latin');
    }
  }
  const root = doc.querySelector('.markdown-body');
  if (root && doc.defaultView) {
    resolvePreviewDirections(root);
    for (const value of root.querySelectorAll<HTMLElement>('bdi[dir="ltr"] + bdi[dir="auto"]')) {
      if (arabicLetter.test(value.textContent ?? '')) value.dir = 'rtl';
      const label = value.previousElementSibling as HTMLElement;
      const field = label.parentElement;
      const list = field?.closest('ul,ol');
      if (field && (doc.defaultView.getComputedStyle(field).direction === 'rtl' || list?.getAttribute('dir') === 'rtl')) {
        field.dir = 'rtl';
        const row = field.closest('li');
        if (row && list?.getAttribute('dir') === 'rtl') row.dir = 'rtl';
        placeRtlFieldSeparator(label);
      }
    }
    for (const block of root.querySelectorAll('p,li,td,th,dd')) {
      const label = block.firstElementChild;
      if (!(label?.matches('code.mdpersia-latin,strong.mdpersia-latin,em.mdpersia-latin')) ||
          (block.firstChild !== label && block.firstChild?.textContent?.trim()) ||
          doc.defaultView.getComputedStyle(block).direction !== 'rtl') continue;
      if ((block.textContent ?? '').trim() !== (label.textContent ?? '').trim()) {
        placeRtlFieldSeparator(label as HTMLElement);
      }
    }
    if (doc.defaultView.getComputedStyle(root).direction === 'rtl') {
      for (const title of root.querySelectorAll<HTMLElement>('h1,h2,h3,h4,h5,h6')) {
        if (arabicLetter.test(title.textContent ?? '')) title.dir = 'rtl';
      }
    }
    const walker = doc.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    const mixed: Text[] = [];
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const parent = node.parentElement;
      if (!parent || parent.closest('pre,code,bdi[dir="ltr"],svg,math,.math,.mermaid,script,style,textarea,.mdpersia-latin')) continue;
      if (/[\p{Script=Latin}\[]/u.test((node as Text).data) &&
          doc.defaultView.getComputedStyle(parent).direction === 'rtl') mixed.push(node as Text);
    }
    for (const node of mixed) node.replaceWith(isolateLatin(doc, node.data));
  }
  for (const code of doc.querySelectorAll('pre > code')) {
    const pre = code.parentElement;
    if (!pre?.matches('.markdown-body pre') || pre.parentElement?.classList.contains('mdpersia-text-block')) continue;
    const text = code.textContent ?? '';
    const nonempty = text.split('\n').filter(line => line.trim());
    const explicit = code.matches('.language-text,.language-plaintext,.language-txt');
    const inferred = !code.className && nonempty.length > 0 && nonempty.every(isRtlProse);
    if (!explicit && !inferred) continue;
    code.classList.add('mdpersia-plain-text');
    const lines = doc.createDocumentFragment();
    for (const value of text.match(/[^\n]*\n|[^\n]+$/g) ?? []) {
      const line = doc.createElement('span');
      line.className = 'mdpersia-text-line';
      line.dir = arabicLetter.test(value) ? 'rtl' : 'ltr';
      line.append(line.dir === 'rtl' ? isolateLatin(doc, value) : value);
      lines.append(line);
    }
    code.replaceChildren(lines);
    const block = doc.createElement('div');
    block.className = 'mdpersia-text-block';
    const copy = doc.createElement('button');
    copy.type = 'button';
    copy.className = 'mdpersia-copy-text';
    copy.setAttribute('aria-label', 'کپی متن بلوک');
    copy.title = 'کپی متن بلوک';
    copy.innerHTML = '<svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/></svg>';
    const status = doc.createElement('span');
    status.className = 'mdpersia-copy-status';
    status.setAttribute('role', 'status');
    status.dir = 'rtl';
    let reset: number | undefined;
    let copying = false;
    copy.addEventListener('click', async () => {
      if (copying) return;
      window.clearTimeout(reset);
      copying = true;
      try {
        await navigator.clipboard.writeText(text);
        status.textContent = 'کپی شد';
      } catch {
        status.textContent = 'کپی انجام نشد';
      } finally {
        copying = false;
        reset = window.setTimeout(() => { status.textContent = ''; }, 2000);
      }
    });
    pre.replaceWith(block);
    block.append(pre, copy, status);
  }
}
