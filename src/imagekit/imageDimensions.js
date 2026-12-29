// Input dimensions are those of the decoded, oriented image.
export function storedImageDimensions(width,height,maxSide=1200) {
  if (![width,height,maxSide].every(n=>Number.isFinite(n)&&n>0)) throw new Error('Dimensiones de imagen inválidas.');
  const scale=Math.min(1,maxSide/Math.max(width,height));
  return {width:Math.max(1,Math.round(width*scale)),height:Math.max(1,Math.round(height*scale))};
}
