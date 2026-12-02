export function articleImage(value, width) {
  try {
    const url = new URL(value);
    if (!['http:','https:'].includes(url.protocol) || url.username || url.password) return '';
    if (url.hostname === 'ik.imagekit.io' && !url.searchParams.has('tr')) url.searchParams.set('tr',`w-${width},q-80,f-auto`);
    return url.href;
  } catch { return ''; }
}
