// Build the static gift icon catalog from @icon-park/svg 1.4.2 plus the bazaar's own artwork.
// npm pack @icon-park/svg@1.4.2; extract the archive; node scripts/build_gift_icons.mjs /path/to/package
import {readdirSync,readFileSync,writeFileSync,copyFileSync,mkdirSync} from 'node:fs';
import {createRequire} from 'node:module';
import {dirname,join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';

if(!process.argv[2]) throw new Error('Pass the extracted @icon-park/svg package directory.');
const pkg=resolve(process.argv[2]);
const manifest=JSON.parse(readFileSync(join(pkg,'package.json'),'utf8'));
if(manifest.name!=='@icon-park/svg'||manifest.version!=='1.4.2') throw new Error('Expected @icon-park/svg 1.4.2.');
const root=resolve(dirname(fileURLToPath(import.meta.url)),'..','dist');
const output=join(root,'gift-icons');
const files=join(pkg,'lib','icons');
const icons=JSON.parse(readFileSync(join(pkg,'icons.json'),'utf8')).sort((a,b)=>a.id-b.id);
const require=createRequire(import.meta.url);
const sources=new Map();
for(const file of readdirSync(files).filter(file=>file.endsWith('.js'))) {
  const filename=join(files,file);
  const slug=readFileSync(filename,'utf8').match(/IconWrapper\)\('([^']+)'/)?.[1];
  if(slug) sources.set(slug,filename);
}
const palettes=[
  ['#ffe7b6','#c17a66','#604454','#f1b58d'],
  ['#caeed7','#438f84','#ffe2a5','#a1cfaa'],
  ['#f4d9ff','#9372ab','#442e62','#dda7bd'],
  ['#ffe6c2','#b98055','#62434a','#f2c996'],
  ['#d0e8ff','#5f8daa','#243e61','#9cd1da'],
];
const allowedTags=new Set(['path','rect','circle','ellipse','line','polygon','polyline','g','defs','clipPath','mask','pattern','linearGradient','radialGradient','stop','use']);
function svgSymbol(icon,fill) {
  const source=sources.get(icon.name);
  if(!source) throw new Error('Missing icon source: '+icon.name);
  const render=require(source).default;
  const svg=render({theme:'multi-color',size:48,strokeWidth:3.2,fill});
  const body=svg.match(/<svg [^>]*>([\s\S]+)<\/svg>$/)?.[1]?.replace(/style="mask-type:\s*alpha;?"/g,'mask-type="alpha"');
  const view=svg.match(/\bviewBox="([\d.\s-]+)"/)?.[1];
  if(!body||!view) throw new Error('Unexpected SVG: '+icon.name);
  if(/<!|<\?|(?:^|\s)on[a-z]+\s*=|\b(?:style|src)\s*=/i.test(body)) throw new Error('Unsafe SVG: '+icon.name);
  const ids=new Map([...body.matchAll(/\bid="([^"]+)"/g)].map(([_,id],index)=>[id,'p'+icon.id+'-'+index]));
  const tags=Array.from(body.matchAll(/<\/?([A-Za-z][A-Za-z0-9:-]*)/g),match=>match[1]);
  if(tags.some(tag=>!allowedTags.has(tag))) throw new Error('Unrecognized SVG element: '+icon.name+' '+tags.join(','));
  const idFor=id=>{
    if(!ids.has(id)) throw new Error('Non-local SVG reference: '+icon.name);
    return ids.get(id);
  };
  const cleaned=body
    .replace(/url\(([^)]+)\)/g,(_,value)=>value.startsWith('#')?'url(#'+idFor(value.slice(1))+')':idFor(value))
    .replace(/\b((?:xlink:)?href)="([^"]+)"/g,(_,attr,value)=>attr+'="#'+idFor(value.startsWith('#')?value.slice(1):value)+'"')
    .replace(/\bid="([^"]+)"/g,(_,id)=>'id="'+idFor(id)+'"');
  return '<symbol id="ip-'+icon.id+'" viewBox="'+view+'" fill="none">'+cleaned+'</symbol>';
}
const themes=[
  ['c','棉糖集市',[
    ['fluff','云朵棉花糖','棉花糖 甜食 草莓 糖果 零食'],
    ['candy','草莓糖果','硬糖 夹心糖 糖果 零食'],
    ['mint','薄荷奶糖','硬糖 奶糖 糖果 零食'],
    ['pillows','夹心棉花糖','彩虹 棉花糖 软糖 零食'],
    ['pop','旋纹棒棒糖','棒棒糖 波板糖 糖果 零食'],
    ['cookie','巧克力豆曲奇','饼干 曲奇 烘焙 零食'],
    ['wafer','榛子夹心威化','饼干 威化 榛子 零食'],
    ['jelly','葡萄果汁软糖','果冻 软糖 糖果 零食'],
    ['donut','薄荷糖霜甜甜圈','甜甜圈 多拿滋 甜品 零食'],
    ['popcorn','焦糖爆米花','玉米 焦糖 零食'],
    ['pretzel','海盐蝴蝶饼','饼干 椒盐 零食'],
    ['chocolate','可可脆心巧克力','巧克力 朱古力 零食'],
    ['jar','什锦果味糖罐','糖果 糖罐 玻璃罐 零食'],
    ['box','棉糖礼盒','礼物 礼盒 奖品 糖果'],
    ['biscuitBox','曲奇礼盒','礼盒 饼干 零食'],
    ['sugarBox','彩虹软糖礼盒','礼物 礼盒 糖果 零食'],
  ]],
  ['s','爱心回收场',[
    ['heartbox','爱心再生礼盒','礼物 礼盒 捐款 爱心 回收'],
    ['homebox','再生家居礼盒','礼物 礼盒 回收 日用品'],
    ['paper','再生纸便签','便利贴 文具 再生纸 回收'],
    ['bottle','再生玻璃瓶','瓶子 玻璃 日用品 回收'],
    ['can','铝罐钥匙扣','钥匙扣 铝罐 易拉罐 回收'],
    ['sticker','拼色爱心贴纸','贴纸 徽章 爱心 回收'],
    ['recycle','环保回收徽章','分类 回收 循环 环保'],
    ['tote','再生棉帆布袋','袋子 帆布袋 手提包 回收'],
    ['wood','拼接木杯垫','木头 杯垫 日用品 回收'],
    ['vase','再生玻璃花瓶','摆件 花瓶 花器 回收'],
    ['gear','齿轮挂饰','齿轮 挂饰 金属 回收'],
    ['pouch','废布拼接笔袋','笔袋 布包 文具 回收'],
    ['planter','铁罐多肉盆栽','花盆 多肉 植物 回收'],
    ['lamp','磁吸工作灯','手电筒 吊灯 灯具 回收'],
    ['music','发条音乐盒','音乐盒 齿轮 玩具 回收'],
    ['journal','再生纸手账','笔记本 手账 文具 回收'],
    ['toolbox','旧物改造工具箱','工具箱 工具 维修 回收'],
    ['car','手作废车模型','汽车 玩具车 手作 回收'],
    ['crane','金属吊车摆件','吊车 起重机 玩具 回收'],
  ]],
];

const categories=[...new Set(icons.map(icon=>icon.category))];
// IDs include the original category number and icon ID. The catalog ordering does not affect saved icons.
const categoryParts=new Map(categories.map((category,index)=>[category,index.toString(36)]));
const prominent=['Foods','Life','Animals','Baby','Sports','Clothes','Game','Money','Weather'];
const rank=category=>prominent.includes(category)?prominent.indexOf(category):prominent.length;
const names=new Map(icons.map(icon=>[icon.category,icon.categoryCN]));
const ordered=[...categories].sort((a,b)=>rank(a)-rank(b)||names.get(a).localeCompare(names.get(b),'zh-CN'));
const groups=[...themes.map(([,name])=>name),...ordered.map(category=>names.get(category))];
const sheets=new Map();
const entries=themes.flatMap(([id,_,items],index)=>items.map(([slug,name,tags])=>{
  const directory=id==='c'?'candy-icons':'scrap-icons';
  readFileSync(join(root,directory,slug+'.png'));
  return [index,'gm:'+id+'-'+slug,name,tags];
}));
for(const category of ordered){
  const part=categoryParts.get(category);
  const group=themes.length+ordered.indexOf(category);
  const fill=palettes[group%palettes.length];
  const symbols=[];
  for(const icon of icons.filter(entry=>entry.category===category)){
    symbols.push(svgSymbol(icon,fill));
    entries.push([group,'ip1:'+part+'-'+icon.id,icon.title,[...new Set([icon.name,...icon.name.split('-'),...icon.tag])].join(' ')]);
  }
  sheets.set(part,symbols);
}
mkdirSync(output,{recursive:true});
for(const [part,symbols] of sheets){
  writeFileSync(join(output,'sheet-'+part+'.svg'),'<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink">'+symbols.join('\n')+'</svg>\n');
}
writeFileSync(join(root,'gift-icon-catalog.json'),JSON.stringify({groups,entries})+'\n');
copyFileSync(join(pkg,'LICENSE'),join(output,'LICENSE.txt'));
writeFileSync(join(output,'NOTICE.txt'),'IconPark, @icon-park/svg 1.4.2\nSource: https://github.com/bytedance/IconPark\nApache License 2.0, see LICENSE.txt.\nIcons were recolored and combined into SVG sprite files for this project.\n');
console.log(entries.length+' icons in '+groups.length+' categories');

