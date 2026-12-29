const defaultEndpoint = import.meta.env?.VITE_IMAGEKIT_URL_ENDPOINT;

// Resize only public images within the configured ImageKit account.
export function imageKitVariant(source, width, endpoint = defaultEndpoint) {
  if (!source || !endpoint) return source;
  try {
    const url = new URL(source), base = new URL(endpoint);
    if (url.protocol !== 'https:' || url.origin !== base.origin || url.username || url.password ||
        ['ik-s', 'ik-t'].some(key => url.searchParams.has(key))) return source;
    const simpleTransform = /^(?:w-\d+),q-(?:auto:eco|\d+),f-auto$/;
    const queryTransform=url.searchParams.get('tr');
    if (queryTransform && !simpleTransform.test(queryTransform)) return source;
    if (url.searchParams.has('tr') && !queryTransform) return source;
    const prefix = base.pathname.replace(/\/+$/, '') + '/';
    if (!url.pathname.startsWith(prefix)) return source;
    let path = url.pathname.slice(prefix.length);
    if (path.startsWith('tr:')) {
      if (!/^tr:w-\d+,q-(?:auto:eco|\d+),f-auto\//.test(path)) return source;
      path = path.slice(path.indexOf('/') + 1);
    }
    if (!path) return source;
    if(queryTransform)url.searchParams.delete('tr');
    url.pathname = width ? `${prefix}tr:w-${width},q-auto:eco,f-auto/${path}` : prefix + path;
    return url.href;
  } catch { return source; }
}

export function cardImageUrl(source, endpoint = defaultEndpoint) {
  return imageKitVariant(source, 500, endpoint);
}

export function responsiveArticleImage(source, widths, sizes, defaultWidth = widths[0], endpoint = defaultEndpoint) {
  const first = imageKitVariant(source, widths[0], endpoint);
  const last = imageKitVariant(source, widths.at(-1), endpoint);
  if (first === last) return { src: source };
  return {
    src: imageKitVariant(source, defaultWidth, endpoint),
    srcSet: widths.map(width => `${imageKitVariant(source, width, endpoint)} ${width}w`).join(', '),
    sizes,
  };
}

export function applyImageFallback(element, fallback) {
  if (element.dataset.fallbackApplied) return;
  element.dataset.fallbackApplied = '1';
  element.removeAttribute('srcset');
  element.removeAttribute('sizes');
  element.src = fallback;
}
