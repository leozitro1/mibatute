const page = (() => {
 try { return JSON.parse(globalThis.document?.getElementById('public-seo-page')?.textContent ?? 'null'); }
 catch { return null; }
})();

export function readPublicPage(path) {
 return page?.path === (path.replace(/\/$/,'') || '/') ? page : null;
}
