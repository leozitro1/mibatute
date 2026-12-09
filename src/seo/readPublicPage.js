const page = (() => {
 try {
  const page = JSON.parse(globalThis.document?.getElementById('public-seo-page')?.textContent ?? 'null');
  if (page?.article) {
   const pairs = document.querySelectorAll('#root [data-seo-article-faq] > details');
   page.faq = Array.from(pairs, pair => ({
    question: pair.querySelector('summary')?.textContent ?? '',
    answer: pair.querySelector('p')?.textContent ?? '',
   }));
  }
  return page;
 }
 catch { return null; }
})();

export function readPublicPage(path) {
 return page?.path === (path.replace(/\/$/,'') || '/') ? page : null;
}

export function initialArticleFaq(page, articleId, revision) {
  if (!articleId || revision !== 0 || page?.article?.id !== articleId) return undefined;
  return page.faq;
}
