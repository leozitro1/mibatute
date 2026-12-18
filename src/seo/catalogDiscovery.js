export const SEO_PAGE_SIZE = 12;

export function catalogPageRoute(path) {
 const match=path.match(/^(\/(?:ciudad\/[a-z0-9]+(?:-[a-z0-9]+)*|categoria\/[a-z0-9]+(?:-[a-z0-9]+)*(?:\/[a-z0-9]+(?:-[a-z0-9]+)*)?))(?:\/pagina\/([1-9][0-9]{0,6}))?$/);
 if(!match)return null;
 const page=Number(match[2]||1);
 if(page>1000000)return null;
 return {base:match[1],page,explicitFirst:match[2]==='1'};
}

export const catalogPagePath = (base,page) => page===1?base:base+'/pagina/'+page;

export function catalogPageInfo(route,items) {
 return {page:route.page,first:route.base,previous:route.page>1?catalogPagePath(route.base,route.page-1):null,
  next:items.length>SEO_PAGE_SIZE?catalogPagePath(route.base,route.page+1):null};
}
