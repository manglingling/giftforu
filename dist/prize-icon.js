import {escapeHtml} from './api.js';

function libraryAsset(value) {
  const food=/^fd1:([a-z]{1,14})-(\d{1,2})$/.exec(value);
  if(food) {
    const [,family,index]=food;
    const sheet=index==='0'?'featured':family;
    return {symbol:'/food-icons/sheet-'+sheet+'.svg#dish-'+family+'-'+index};
  }
  const vector=/^ip1:([a-z0-9]{1,2})-(\d{1,4})$/.exec(value);
  if(vector) return {symbol:'/gift-icons/sheet-'+vector[1]+'.svg#ip-'+vector[2]};
  const artwork=/^gm:([cs])-([a-z][a-zA-Z0-9]{0,16})$/.exec(value);
  if(artwork) return {image:'/'+(artwork[1]==='c'?'candy':'scrap')+'-icons/'+artwork[2]+'.png'};
  return null;
}

export const isLibraryIcon=value=>Boolean(libraryAsset(value));

export function fallbackIcon(value) {
  const asset=libraryAsset(value);
  if(asset?.symbol) {
    return '<svg class="prize-library-icon" aria-hidden="true" focusable="false" viewBox="0 0 48 48"><use width="48" height="48" href="'+asset.symbol+'"></use></svg>';
  }
  if(asset?.image) return '<img class="prize-library-icon" alt="" src="'+asset.image+'" decoding="async">';
  return escapeHtml(value);
}

