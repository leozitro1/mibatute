let conditionColumnAvailable = true;
let coverColumnAvailable = true;
let stickerColumnAvailable = true;

// Keep older schemas readable until the condition migration is applied.
export async function queryArticlesWithCondition(columns, run) {
  const selection=()=> (conditionColumnAvailable ? `estado_producto,${columns}` : columns)
    .replace(!coverColumnAvailable ? /,cover_frame\b/ : /$^/, '')
    .replace(!stickerColumnAvailable ? /,cover_sticker\b/ : /$^/, '');
  let result;
  for(let attempt=0;attempt<4;attempt++){
    result=await run(selection());
    const message=result.error?.message||'';
    if(stickerColumnAvailable && /cover_sticker/.test(message)){stickerColumnAvailable=false;continue;}
    if(coverColumnAvailable && /cover_frame/.test(message)){coverColumnAvailable=false;continue;}
    if(conditionColumnAvailable && /estado_producto/.test(message)){conditionColumnAvailable=false;continue;}
    return result;
  }
  return result;
}
