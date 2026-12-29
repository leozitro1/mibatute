export const DEFAULT_COVER_FRAME = Object.freeze({x:50,y:50,scale:1,mode:'cover'});
const clamp=(n,min,max)=>Math.max(min,Math.min(max,n));
export function normalizeCoverFrame(value) {
  const number=(key,min,max,fallback)=>typeof value?.[key]==='number' && Number.isFinite(value[key])
    ? clamp(value[key],min,max) : fallback;
  return {x:number('x',0,100,50),y:number('y',0,100,50),scale:number('scale',1,3,1),
    mode:value?.mode==='contain'?'contain':'cover'};
}
export function coverFrameStyle(value) {
  const f=normalizeCoverFrame(value),position=`${f.x}% ${f.y}%`;
  return {objectFit:f.mode,objectPosition:position,transform:`scale(${f.scale})`,transformOrigin:position};
}
// Position is a percentage of the unused space in the frame at the current scale.
export function moveCoverFrame(frame,dx,dy,box,source) {
  const f=normalizeCoverFrame(frame);
  if(!box?.width||!box?.height||!source?.width||!source?.height)return f;
  const ratio=(f.mode==='contain'?Math.min:Math.max)(box.width/source.width,box.height/source.height)*f.scale;
  const axis=(v,delta,space)=>Math.abs(space)<1?v:clamp(v+100*delta/space,0,100);
  return {...f,x:axis(f.x,dx,box.width-source.width*ratio),y:axis(f.y,dy,box.height-source.height*ratio)};
}
