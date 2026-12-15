// Read the content boxes after the actual catalog styles have loaded.
export function advertisingCopyLayout(root, placement, mobile) {
  const selectors = placement === 'listing'
    ? { title: '.product-card-body h3', description: '.product-card-description', brand: '.local-sponsored-brand strong' }
    : { title: '.sponsor-carousel-copy h4', description: '.sponsor-carousel-copy p' };
  return Object.fromEntries(Object.entries(selectors).map(([key, selector]) => {
    const node = root.querySelector(selector);
    const css = getComputedStyle(node);
    const width = node.getBoundingClientRect().width;
    const lines = advertisingLineLimit(css, placement, mobile);
    return [key, { lines, width, fontFamily: css.fontFamily, fontSize: css.fontSize, fontWeight: css.fontWeight,
      letterSpacing: css.letterSpacing, lineHeight: css.lineHeight, overflowWrap: css.overflowWrap, whiteSpace: css.whiteSpace }];
  }));
}

export function copyFits(measure, layout, text) {
  measure.textContent = text.trim();
  return measure.scrollHeight <= Math.ceil(parseFloat(layout.lineHeight) * layout.lines)
    && measure.scrollWidth <= Math.ceil(layout.width);
}

export function advertisingLineLimit(css, placement, mobile) {
  if (css.whiteSpace === 'nowrap') return 1;
  return Number(css.webkitLineClamp) || (placement === 'listing' && mobile ? 3 : 2);
}
