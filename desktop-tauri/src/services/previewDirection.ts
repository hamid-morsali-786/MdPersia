const arabicWords = /(?=\p{L})\p{Script=Arabic}+(?:[\u200c\u200d]\p{Script=Arabic}+)*/gu;
const latinWords = /\p{Script=Latin}[\p{Script=Latin}\p{M}0-9]*(?:[-_][\p{Script=Latin}\p{M}0-9]+)*/gu;
const technical = /https?:\/\/\S+|(?:[\w.-]+[\\/:+=]){1,}[\w./\\:+%=-]+/giu;
const nonProse = /(?:[<>{}=|\\]|\w:\/|^\s*(?:[$#>]\s|[-+─┌└]{2,}|(?:if|for|def|function|return|import|echo)\s))/imu;

/** Judge the words carrying the sentence, without counting path or URL components. */
export function proseDirection(text: string): 'rtl' | 'ltr' | undefined {
  const prose = text.replace(technical, ' ');
  const rtl = [...prose.matchAll(arabicWords)];
  const latin = [...prose.matchAll(latinWords)];
  if (!rtl.length) return latin.length ? 'ltr' : undefined;
  if (!latin.length) return 'rtl';
  const startsRtl = rtl[0].index < latin[0].index;
  return rtl.length >= latin.length || (startsRtl && rtl.length * 3 >= latin.length) ||
    (rtl.length >= 2 && rtl.length * 2 >= latin.length) ? 'rtl' : 'ltr';
}

export function isRtlProse(text: string): boolean {
  return !nonProse.test(text) && proseDirection(text) === 'rtl';
}

const structural = 'p,li,th,td,h1,h2,h3,h4,h5,h6,dt,dd,figcaption';
const ignored = 'pre,code,script,style,svg,.mermaid,math,.math';

function localProse(element: Element): string {
  const doc = element.ownerDocument;
  const walker = doc.createTreeWalker(element, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT, node => {
    if (node.nodeType === Node.TEXT_NODE) return NodeFilter.FILTER_ACCEPT;
    return (node as Element).matches(`${ignored},ul,ol,table`) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_SKIP;
  });
  const text: string[] = [];
  for (let node = walker.nextNode(); node; node = walker.nextNode()) text.push((node as Text).data);
  return text.join('');
}

export function resolvePreviewDirections(root: Element): void {
  for (const block of root.querySelectorAll<HTMLElement>(structural)) {
    if (block.closest(ignored)) continue;
    const prose = localProse(block);
    const direction = proseDirection(prose)
      ?? (isRtlProse(block.textContent ?? '') ? 'rtl' : undefined);
    if (direction) block.dir = direction;
  }
  for (const table of root.querySelectorAll<HTMLTableElement>('table')) {
    if (table.closest(ignored) || !table.tHead) continue;
    const direction = proseDirection([...table.tHead.rows].flatMap(row => [...row.cells]).map(localProse).join(' '));
    if (direction) table.dir = direction;
  }
  for (const list of root.querySelectorAll<HTMLElement>('ul,ol')) {
    if (list.closest(ignored)) continue;
    const directions = [...list.children].filter((child): child is HTMLElement => child.localName === 'li')
      .map(item => item.dir);
    const rtl = directions.filter(dir => dir === 'rtl').length;
    const ltr = directions.filter(dir => dir === 'ltr').length;
    if (rtl !== ltr) list.dir = rtl > ltr ? 'rtl' : 'ltr';
  }
}
