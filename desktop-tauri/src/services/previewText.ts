const latinOnly = /^(?=.*\p{Script=Latin})[\x20-\x7e\p{Script=Latin}\p{M}\p{P}←→⇒⇐⟶⟵↔⇔]+$/u;
const technicalTerm = /https?:\/\/[^\s<>\u0600-\u06ff]+|\$[a-z][a-z0-9_-]*/gi;

/** Give technical text an isolated direction without adding characters to the document. */
export function preparePreviewText(doc: Document): void {
  for (const element of doc.querySelectorAll('.markdown-body :is(code,strong,em,a):not(pre *, .mermaid *, svg *, [dir])')) {
    if (latinOnly.test(element.textContent?.trim() ?? '')) element.classList.add('mdpersia-latin');
  }
  for (const code of doc.querySelectorAll('pre > code.language-text')) {
    const pre = code.parentElement;
    if (!pre?.matches('.markdown-body pre') || pre.parentElement?.classList.contains('mdpersia-text-block')) continue;
    const text = code.textContent ?? '';
    const content = doc.createDocumentFragment();
    let offset = 0;
    for (const match of text.matchAll(technicalTerm)) {
      content.append(text.slice(offset, match.index));
      const term = doc.createElement('bdi');
      term.dir = 'ltr';
      term.textContent = match[0];
      content.append(term);
      offset = match.index + match[0].length;
    }
    content.append(text.slice(offset));
    code.replaceChildren(content);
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
