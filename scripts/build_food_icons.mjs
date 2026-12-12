// Original menu illustrations. Run node scripts/build_food_icons.mjs to rebuild the static icon sheets.
import {mkdirSync,writeFileSync} from 'node:fs';
import {dirname,resolve,join} from 'node:path';
import {fileURLToPath} from 'node:url';

const root=resolve(dirname(fileURLToPath(import.meta.url)),'..','dist');
const outline='#553948',cream='#ffe7b2',green='#82b86d',deep='#456967',tomato='#e87b59';
const path=(d,fill,stroke='',width=1.3)=>'<path d="'+d+'" fill="'+fill+'"'+(stroke?' stroke="'+stroke+'" stroke-width="'+width+'"':'')+'/>';
const line=(d,stroke,width=1.6)=>path(d,'none',stroke,width);
const circle=(x,y,r,fill,stroke='')=>'<circle cx="'+x+'" cy="'+y+'" r="'+r+'" fill="'+fill+'"'+(stroke?' stroke="'+stroke+'" stroke-width="1.2"':'')+'/>';
const oval=(x,y,rx,ry,fill,stroke='')=>'<ellipse cx="'+x+'" cy="'+y+'" rx="'+rx+'" ry="'+ry+'" fill="'+fill+'"'+(stroke?' stroke="'+stroke+'" stroke-width="1.2"':'')+'/>';
const rect=(x,y,w,h,rx,fill,stroke='')=>'<rect x="'+x+'" y="'+y+'" width="'+w+'" height="'+h+'" rx="'+rx+'" fill="'+fill+'"'+(stroke?' stroke="'+stroke+'" stroke-width="1.2"':'')+'/>';
const put=(art,x,y,scale=1,angle=0)=>'<g transform="translate('+x+' '+y+') rotate('+angle+') scale('+scale+')">'+art+'</g>';
const dots=(coordinates,fill,r=1)=>coordinates.map(([x,y])=>circle(x,y,r,fill)).join('');

const ingredients={
  beef:['肥牛','cut','#d96764',0], wagyu:['和牛','cut','#d88e92',3], shoulder:['牛肩肉','cut','#c96d74',2],
  steak:['牛里脊','slice','#a75c59',1], lamb:['羊肉','cut','#db8d71',1], pork:['五花肉','cut','#efa593',2],
  rib:['排骨','slice','#b46859',2], chicken:['鸡腿肉','slice','#df9b63',1], duck:['鸭肉','slice','#be7a69',3],
  ham:['火腿','cut','#d98a8e',3], bacon:['培根','cut','#d96770',2], sausage:['香肠','roll','#cc6c62',1],
  salmon:['三文鱼','fish','#f39a78',1], cod:['鳕鱼','fish','#f1d9a3',1], tuna:['金枪鱼','fish','#cd777e',3],
  fish:['鱼片','fish','#add5ca',0], shrimp:['虾仁','prawn','#ec8b65',1], crab:['蟹肉','prawn','#dd6657',2],
  scallop:['扇贝','shell','#f1d4a4',0], clam:['蛤蜊','shell','#c3a0a1',2], squid:['鱿鱼','ring','#ead1c1',1],
  eel:['鳗鱼','fish','#ae6d55',2], tempura:['天妇罗','prawn','#ecc16e',3], croquette:['可乐饼','slice','#c38654',2],
  friedChicken:['炸鸡','slice','#e7ac64',4], meatBall:['肉丸','balls','#be805f',0],
  fishBall:['鱼丸','balls','#f1d7b1',1], chikuwa:['竹轮','ring','#dcaa77',2],
  fishCake:['鱼板','swirl','#eca7b4',0], naruto:['鸣门卷','swirl','#d984a0',2],
  tofu:['豆腐','cube','#f5deb0',0], frozenTofu:['冻豆腐','cube','#deba89',1],
  friedTofu:['油豆腐','cube','#de9e58',2], tofuSkin:['腐竹','strips','#e8bc72',3],
  egg:['鸡蛋','egg','#f1ac52',0], quail:['鹌鹑蛋','egg','#e7bf78',2], boiledEgg:['溏心蛋','egg','#e98e4c',1],
  mushroom:['香菇','fungus','#ad735a',0], enoki:['金针菇','strips','#e2d3a2',1],
  kingMushroom:['杏鲍菇','fungus','#cc9364',2], woodEar:['木耳','leaf','#986b66',2],
  shiitake:['花菇','fungus','#8d6556',3],
  celery:['芹菜','strips','#87b86f',0], leek:['大葱','strips','#7fae72',3],
  scallion:['香葱','strips','#75b28b',1], beanSprout:['豆芽','strips','#e9cd89',2],
  shirataki:['魔芋丝','strips','#ded2b1',4], vermicelli:['粉丝','strips','#e1cfab',5],
  greens:['青菜','leaf','#71ad68',0], bokChoy:['小白菜','leaf','#a4cb81',2],
  spinach:['菠菜','leaf','#6f9f6b',3], napa:['白菜','leaf','#aad081',1],
  lettuce:['生菜','leaf','#95bf73',4], perilla:['紫苏','leaf','#a083b0',2],
  seaweed:['海苔','leaf','#6b8d6c',4], kelp:['海带结','leaf','#678c79',1], basil:['罗勒','leaf','#70a969',5],
  parsley:['欧芹','leaf','#91b76e',5], mint:['薄荷','leaf','#76b89c',3],
  broccoli:['西兰花','flower','#6aac71',13], cauliflower:['花椰菜','flower','#e4dcb9',7],
  corn:['甜玉米','corn','#f0bd59',0], carrot:['胡萝卜','coin','#e8885c',1],
  lotus:['莲藕','coin','#ead4a0',4], radish:['白萝卜','coin','#dfdcbc',2],
  daikon:['腌萝卜','coin','#e7c26c',3], pickle:['腌黄瓜','coin','#9fbf71',2], cucumber:['黄瓜','coin','#83be82',1],
  onion:['洋葱','ring','#bb94ba',4], garlic:['蒜香','shell','#e9d79d',2], chili:['辣椒','chili','#e97559',0],
  greenChili:['青椒','chili','#86ad65',1], blackPepper:['黑胡椒','balls','#8b7363',3],
  bellPepper:['彩椒','chili','#e9b45c',2], potato:['土豆','cube','#e9ba78',2],
  sweetPotato:['红薯','cube','#e9a76d',3], pumpkin:['南瓜','shell','#e8a65c',1],
  taro:['芋头','cube','#bca3c4',3], chestnut:['栗子','shell','#c78962',2],
  bean:['红豆','balls','#b36c78',4], edamame:['毛豆','balls','#91ba70',3],
  beans:['四季豆','strips','#6daa69',0], avocado:['牛油果','slice','#8fbd75',5],
  kimchi:['泡菜','leaf','#de835f',5], tomato:['番茄','fruit','#e47f62',1], olive:['黑橄榄','coin','#8a736b',4],
  pineapple:['菠萝','cube','#efd071',4], mango:['芒果','cube','#efb958',4], peach:['蜜桃','fruit','#f0a594',5],
  strawberry:['草莓','berry','#e97f89',1], blueberry:['蓝莓','berry','#8997c8',2],
  raspberry:['树莓','berry','#e4839f',3], cherry:['樱桃','fruit','#d96f86',0],
  grape:['葡萄','berry','#b18bbb',3], apple:['苹果','fruit','#e18479',4], banana:['香蕉','fruit','#edcd7a',6],
  lychee:['荔枝','shell','#ebcbd0',0], kiwi:['奇异果','coin','#9cbc77',2],
  lemon:['柠檬','citrus','#f4d072',0], lime:['青柠','citrus','#afd17b',1], orange:['香橙','citrus','#efab65',2],
  grapefruit:['西柚','citrus','#e89296',3], passionfruit:['百香果','coin','#e5ad74',5],
  watermelon:['西瓜','citrus','#e98b88',4], coconut:['椰果','cube','#e6dbbe',0],
  cheese:['芝士','cube','#edbd66',5], sesame:['芝麻','balls','#ae907c',5], almond:['杏仁','shell','#c7956d',3],
  nut:['坚果','shell','#cf9e6c',4], caramel:['焦糖','swirl','#c78a62',2],
  cocoa:['巧克力','cube','#a76c61',4], matcha:['抹茶','swirl','#91b27a',1],
  cream:['奶油','swirl','#f6dab9',3], yogurt:['酸奶','swirl','#daccf2',0],
  mocha:['摩卡','swirl','#b48274',2], vanilla:['香草','swirl','#f1d49e',4],
  honey:['蜂蜜','swirl','#e8a65c',1], wafer:['威化','strips','#d8ad76',4],
  biscuit:['曲奇','coin','#c88c62',5], marshmallow:['棉花糖','cube','#e8b7d0',0],
  pearl:['珍珠','balls','#987169',1], pudding:['布丁','cube','#dfaa65',2],
  jelly:['果冻','cube','#a5acd2',1], ice:['冰块','cube','#aed4de',4],
  tea:['乌龙茶','leaf','#a1a775',2], jasmine:['茉莉','flower','#e7daa4',5],
  rose:['玫瑰','flower','#e7a4ac',2], cocoaChip:['可可脆粒','balls','#ae746b',5],
  cinnamon:['肉桂','strips','#b58160',3], maple:['枫糖','swirl','#b77855',0],
  jam:['果酱','berry','#d587a1',4], cereal:['燕麦','balls','#d1a771',3],
  mochi:['麻薯','balls','#e8c3d2',2], glutinousRice:['糯米团','balls','#ead0a6',5],
  wonton:['馄饨','shell','#e4bb80',5], dumpling:['水饺','shell','#ead0a2',5],
  pickledGinger:['腌姜','strips','#eab1ad',1], miso:['味噌','balls','#c08d6d',6],
};

const drawings={
  cut:(c,k)=>path('M-10-4Q-5-10 4-7l7 5-1 6-8 4-10-3Z',c,outline)+line('M-8-2q4-3 8 0t8 0M-6 4q4-2 8 0',cream,1.25)+(k>1?line('M-3-6l2 3m3 0 3 6m-8 2 2 1',cream,1.25):''),
  slice:(c,k)=>path(k===5?'M-10 2Q-3-9 10-6l-2 12Q0 10-10 2Z':'M-10 1q2-9 11-8l10 3-1 7-6 5-11-1Z',c,outline)+line(k===5?'M-8 2Q0 8 8 2':'M-6-2l3-1m4-1 5 1m-8 5 4 1',k===5?'#c6d36f':cream,1.15),
  fish:(c,k)=>path('M-10 1Q-6-7 4-7L11-3 9 4 2 7-7 5Z',c,outline)+line('M-7 0q5-5 12-4m-9 8q5-4 10-4m-6 6 5-3',k===2?'#e7c38b':cream,1.35)+circle(-6.7,1.5,1,outline),
  prawn:(c,k)=>path('M7-9 10-6 7-3Q10 7 2 8-8 10-10 2c0-4 2-5 5-6l2 3-2 2 2 3q8 2 7-5L1-4Z',c,outline)+line('M3-4l3 2m-1 4 3 1M0 5l1 3m-6-3-1 2',cream,1.15)+(k===3?dots([[-3,1],[5,4],[5,-6]],'#ac744f',.8):''),
  shell:(c,k)=>path(k===5?'M-10 2-5-7 2-3 7-6 11 2Q8 7 1 8Q-6 7-10 2Z':'M-10 1Q-9-7 0-8 9-7 11 1Q9 6 0 8-8 6-10 1Z',c,outline)+line('M0 6-6-3M0 6-2-5M0 6 3-5M0 6 7-3',cream,.95),
  ring:(c,k)=>oval(0,1,9.8,6.6,c,outline)+oval(0,1,4.3,2.85,k===4?'#875c91':cream,outline)+line('M-7 0q1-3 4-4m6 1 3 2',cream,1),
  balls:(c,k)=>circle(-5,1,k===3?3.8:4.8,c,outline)+circle(4,1,k===5?3.8:5,c,outline)+circle(0,-4.4,4.6,c,outline)+dots([[-6,0],[3,0],[-1,-5.5]],cream,1),
  cube:(c,k)=>path('M-9-4 0-8 9-4v9L0 9l-9-4Z',c,outline)+line('m-9-4 9 4 9-4M0 0v9',cream,1.25)+(k?dots([[-4,-3],[3,-4],[5,2]],'#a27764',.75):''),
  strips:(c,k)=>line('M-8 5-5-7m0 13 4-13m0 13 3-14m1 14 3-12m0 12 3-9',outline,2.75)+line('M-8 5-5-7m0 13 4-13m0 13 3-14m1 14 3-12m0 12 3-9',c,1.75)+(k%2?dots([[-5,-7],[0,-8],[5,-6]],cream,1.25):''),
  fungus:(c,k)=>path('M-2 1v6q2 3 5 0V1',cream,outline)+path('M-11 0q0-7 8-8 9-2 13 5 1 3-5 5q-7 2-16-2Z',c,outline)+line(k>=2?'M-1-7v6m-5-4 9 3m-8 1 8-4':'M-7-2q3-3 9-3m-2 4h3',cream,1.15),
  egg:(c,k)=>oval(0,0,k===2?7.7:10,k===2?5.6:7.1,'#fff0c6',outline)+oval(1,k===1?0:-.5,k===2?2.8:4,k===1?4.1:3.4,c)+circle(0,-1.1,1,cream),
  leaf:(c,k)=>path(k%2?'M-10 5Q-15-5-7-4L-3-9 2-6Q12-8 11 1 7 9-3 8Z':'M-10 4q0-8 9-9L9-8Q13 1 5 6q-6 5-15-2Z',c,outline)+line('M-10 6 8-4M-3 2l-2-4m4 3 1-4m2 2 4 2',cream,1.05),
  flower:(c,k)=>path('M-3 7V0h7v7',green,outline)+circle(-5,-2,5,c,outline)+circle(5,-2,5,c,outline)+circle(0,-5,5,c,outline)+dots([[-6,-3],[1,-7],[5,-3]],cream,1),
  coin:(c,k)=>oval(0,0,9.8,7,c,outline)+(k>=4?dots([[-5,0],[-2,-3],[3,-2],[4,2],[-2,3]],cream,1.05):'<ellipse cx="0" cy="0" rx="6" ry="4" fill="none" stroke="'+cream+'" stroke-width="1.25"/>')+line('M-7-2q2-3 5-3',cream,1),
  corn:(c,k)=>oval(0,0,9.8,6.9,c,outline)+line('M-6-4v8m4-10v12m4-12v12m4-10v8M-8-2H8M-8 2H8',cream,1),
  chili:(c,k)=>path('M-5-6q10-4 15 2Q14 3 7 7L-9 8q8-5 4-14Z',c,outline)+line('M-6-5l-3-4m6 6q5-2 9 1',cream,1.25),
  roll:(c,k)=>path('m-9-2 12-5q6-2 8 4 2 4-2 6L-3 7q-7 2-8-3Z',c,outline)+line('m-5-2 2 3m3-6 2 3m3-6 2 3',cream,1.3),
  fruit:(c,k)=>k===6?path('M-12-5Q-7 9 8 7l4-4Q-3 4-8-7Z',c,outline)+line('M-7 0q4 5 13 5',cream,1):path('M-1-6Q7-10 10-2q2 7-6 10-4-2-7 0-8-3-7-9 1-8 9-5Z',c,outline)+path('M0-5Q1-12 8-9 7-5 0-5Z',green,outline)+circle(-5,-2,1.45,cream),
  berry:(c,k)=>k===1?path('M-9-3q2-5 9-3 8-2 10 3Q8 4 0 9q-8-4-9-12Z',c,outline)+path('M-6-6-2-9l4 2 5-1-2 4h-9Z',green,outline)+dots([[-5,-1],[1,1],[4,-2],[0,5]],cream,.8):circle(-5,1,4.8,c,outline)+circle(4,2,5.1,c,outline)+circle(0,-4,4.5,c,outline)+dots([[-6,0],[3,1],[-1,-5]],cream,.9),
  citrus:(c,k)=>path('M-11-3H11Q8 8 0 8T-11-3Z',c,outline)+line('M-9-2 0 5l8-7M0-2v7',k===4?'#80b574':cream,1.2)+dots([[4,1],[-4,1]],k===4?'#67454d':cream,.8),
  swirl:(c,k)=>path('M-9 3Q-8-1-4-2q-3-5 3-5 3-2 5 1l3 5q5 1 4 5-1 3-9 3-9 1-11-4Z',c,outline)+line('M-6 3q5-2 13 0m-9-5q4-2 7 0',cream,1.2)
};
function ingredient(key){
  const [,kind,color,variant]=ingredients[key];
  return drawings[kind](color,variant);
}
const colorOf=key=>ingredients[key][2];


const plate=(top='#eed2a3',edge='#a57a83')=>oval(32,45,28.7,14.4,edge,outline)+oval(32,41,27,13.4,top,outline)+oval(32,42,19,8.6,'none','#c4a695');
const steam=(a='#f7dfaf')=>line('M25 11q-4-3 0-7m9 7q-4-3 0-7m8 7q-4-3 0-7',a,1.5);
const broth=(shell,fill)=>{
  return path('M7 32q4 25 25 25t25-25Z',shell,outline,1.7)+
   oval(32,32,25,12,fill,outline)+line('M12 38q19 11 40 0',cream,1.05);
};
const garnish=(x,y,tint=green)=>dots([[x,y],[x+3,y-2],[x+6,y+1]],tint,1.2);
const grain=()=>dots([[22,44],[29,39],[36,47],[42,42],[45,48],[17,41],[29,48],[37,39]],cream,2.2);
const noodles=()=>line('M11 32q6-7 14-2t14 0q11-5 15 1M11 36q6-5 14-1t14 0q11-6 15 0M15 40q7-5 14-2t13 0q6-5 10-2','#f0c47f',2.7);
const dip=()=>oval(50,46,7,4.9,'#e2b4ab',outline)+oval(50,45,5,3,'#b16e57');
const potHandles=()=>rect(2.5,30,13,7,3,'#bf725b',outline)+rect(48.5,30,13,7,3,'#bf725b',outline);
const pot=(main,side,menu)=>{
 const base=potHandles()+broth(menu.shell,menu.fill)+rect(22,54,20,4.5,2,'#b47460',outline);
 return base+steam()+put(ingredient(main),22,26,1.12,-13)+put(ingredient(side),43,29,1.0,13)+garnish(29,38);
};
const suki=(main,side,menu)=>{
 return rect(1,30,15,5,2.4,'#9a6c64',outline)+rect(51,30,11.5,5,2.4,'#9a6c64',outline)+
  path('M9 34q2 15 23 16 22-1 24-16Z','#624855',outline)+oval(32,33,24,11,menu.fill,outline)+
  line('M12 39q17 9 40 0','#dd9d72',1.45)+put(ingredient(main),22,25,1.14,12)+
  put(ingredient(side),42,28,1.04,-8)+put(ingredient('egg'),48,49,.61)+
  line('m23 11-3 3m12-4q-3-3 0-6m8 7q-3-3 1-6',cream,1.45);
};
const steaming=(main,side,menu)=>{
 return potHandles()+broth(menu.shell,menu.fill)+
  path('M26 30 28 10h8l3 20Z','#d49164',outline)+oval(32,10,4,2,'#9f6459',outline)+steam('#f2c6a0')+
  put(ingredient(main),18,32,1,-18)+put(ingredient(side),45,31,1.04,12)+garnish(26,40);
};
const oden=(main,side,menu)=>broth(menu.shell,menu.fill)+steam()+
 line('M13 11 41 45m7-31-16 31','#cc8e5e',2.2)+put(ingredient(main),20,26,1.12,25)+
 put(ingredient(side),44,31,1,-15)+put(ingredient('chikuwa'),34,35,.55)+garnish(19,37);
const noodle=(main,side,menu)=>{
 const base=broth(menu.shell,menu.fill)+steam()+noodles();
 return base+line('M37 19 58 5m-15 17L61 11','#d49677',2.35)+put(ingredient(main),22,25,1.08,-13)+
  put(ingredient(side),43,29,.97,13)+garnish(24,36);
};
const soup=(main,side,menu)=>broth(menu.shell,menu.fill)+steam()+line('M48 35l12-12','#ad7e86',3.6)+
 oval(47,36,6,3,'#ebc2bb',outline)+put(ingredient(main),22,29,1.12,-5)+put(ingredient(side),42,27,1.03,11)+garnish(27,39);
const rice=(main,side,menu)=>broth(menu.shell,menu.fill)+path('M9 31q5-9 12-9l11-6 11 6q8 1 12 9-4 10-23 10t-23-10Z','#f6ddaa',outline)+
 grain()+put(ingredient(main),24,25,1.08,-10)+put(ingredient(side),44,32,.93,20)+garnish(27,38);
const curry=(main,side,menu)=>plate('#f4daae',menu.shell)+
 path('M9 40q11-12 29-7l9 12-8 6q-21 6-30-11Z',menu.fill,outline)+
 path('M12 38q5-16 18-16t17 15q-13 3-17 9-14 3-18-8Z','#f5e0b4',outline)+
 grain()+put(ingredient(main),25,23,1.04,-12)+put(ingredient(side),45,39,.93,8)+garnish(23,42);
const stir=(main,side,menu)=>plate('#e7c694',menu.shell)+
 path('M8 41q6-14 23-14 14 0 24 14-4 6-23 10-16-2-24-10Z',menu.fill,outline)+grain()+
 put(ingredient(main),23,31,1.10,-13)+put(ingredient(side),43,39,1.02,18)+garnish(23,45);
const bento=(main,side,menu)=>{
 return rect(3,16,58,41,7,'#926572',outline)+rect(5,12,54,40,5,menu.shell,outline)+
  path('M10 17h23v30H10Z',menu.fill,outline)+rect(37,17,17,12,3,'#e4a46c',outline)+rect(37,32,17,15,3,'#e7c89f',outline)+
  put(ingredient(main),21,29,1.04,-8)+put(ingredient(side),45.5,39,.77,9)+put(ingredient('egg'),45,23,.65)+garnish(16,42);
};
const sushi=(main,side,menu)=>{
 return path('M4 42 44 29l16 14v7L19 61 4 49Z',menu.shell,outline)+
  path('M4 42 44 29l16 14-41 12Z',menu.fill,outline)+
  path('M11 37Q15 29 25 29q9 0 12 8v6q-9 6-26 1Z',cream,outline)+
  path('M29 32Q33 24 43 24q8 0 12 8v7q-10 6-26 0Z',cream,outline)+
  put(ingredient(main),23,32,1.00,-18)+put(ingredient(side),43,28,.93,-15)+garnish(23,47);
};
const gunkan=(main,side,menu)=>plate('#f1ceab',menu.shell)+
 path('M13 24q11-5 18 0v19q-9 9-18 0Zm20-1q12-5 19 0v18q-9 9-19 0Z','#507267',outline)+
 oval(22,24,9,5,cream,outline)+oval(43,23,9,5,cream,outline)+
 put(ingredient(main),22,21,.76,-9)+put(ingredient(side),43,21,.76,8)+line('M15 29v11m21-11v9','#88a16d',1.5);
const onigiri=(main,side,menu)=>plate('#ecce98',menu.shell)+
 path('M12 42 29 16q4-7 9 0l17 25q4 9-8 10H19q-11 0-7-9Z','#f6e4b6',outline)+
 path('M25 36h17v15H25Z','#507063',outline)+put(ingredient(main),33,27,.84,-7)+put(ingredient(side),48,42,.72,16);
const basket=(main,side,menu)=>line('M11 24 3 13m45 10 9-11',menu.shell,3.4)+
 path('M6 30l7 22q15 11 36 0l9-22Z',menu.shell,outline)+
 oval(32,30,26,10,menu.fill,outline)+line('M10 38q21 12 44 0M12 44q22 11 39 0M17 48l-3-11m14 16-1-12m12 12 2-11m8 7 3-13',cream,1.15)+
 put(ingredient(main),22,25,1.17,-13)+put(ingredient(side),43,28,1.01,15);
const dumpling=(main,side,menu)=>plate('#f1ce9f',menu.shell)+
 put(ingredient('dumpling'),22,38,1.04,18)+put(ingredient('dumpling'),42,33,1.03,-14)+
 put(ingredient(main),21,25,.90,-10)+put(ingredient(side),43,23,.82,12)+dip();
const bun=(main,side,menu)=>plate('#e6c498',menu.shell)+
 path('M10 41q0-17 13-19 12 1 16 16l1 6q-16 8-30 2ZM34 36q0-13 11-14 11 1 13 12v7q-11 6-23 1Z','#eac28e',outline)+
 line('M19 27l3 8m6-7-2 6m17-7 1 7m6-6-2 6',cream,1.5)+put(ingredient(main),19,21,.90,-12)+put(ingredient(side),46,19,.83,10);
const skewers=(main,side,menu)=>{
 const board=path('M4 43 46 24l14 13v12L19 61 4 52Z',menu.shell,outline)+path('M4 43 46 24l14 13-41 16Z',menu.fill,outline);
 return board+line('M8 44 53 15m-37 36 42-27','#f0ba82',2.6)+
 put(ingredient(main),22,34,.92,-23)+put(ingredient(side),35,26,.86,-18)+
 put(ingredient(main),34,41,.87,-20)+put(ingredient(side),47,34,.74,-10)+garnish(20,45);
};
const grill=(main,side,menu)=>path('M5 40 20 23l33-1 8 18-4 10-46 1Z',menu.shell,outline)+
 path('M5 40 20 23l33-1 8 18Z',menu.fill,outline)+
 line('M13 43q20 8 42 1m-38-9 31 0m-34 3 38 0','#a87c76',1.3)+steam()+
 put(ingredient(main),24,29,1.22,-15)+put(ingredient(side),44,33,1.02,17)+garnish(23,39);
const pizza=(main,side,menu)=>plate('#f2cc9c',menu.shell)+
 oval(32,38,23,14,'#d3925a',outline)+oval(32,34,22,13,'#f3bf74',outline)+
 oval(32,34,18,10,menu.fill)+line('M15 34h34m-27-9 20 18m0-18L22 43','#d08662',1.25)+
 put(ingredient(main),23,30,.81,-10)+put(ingredient(side),40,34,.77,18)+garnish(26,39);
const burger=(main,side,menu)=>oval(32,51,24,6,menu.shell,outline)+
 path('M8 42h48l-6 10H15Z','#d8975e',outline)+
 path('M8 36q4-5 9-3l8 2 8-3 8 2 8-3 7 6-5 7H13Z','#92b96b',outline)+
 put(ingredient(main),23,34,.98,-13)+put(ingredient(side),42,33,.86,12)+
 path('M7 30q2-17 25-18 21 0 25 18l-4 5H11Z',menu.fill,outline)+
 dots([[20,24],[25,17],[31,22],[35,16],[40,24],[46,22]],cream,1.2);
const sandwich=(main,side,menu)=>plate('#e9cda8',menu.shell)+
 path('M7 41 36 21l22 16v8L26 56Z','#c48a5e',outline)+
 path('M7 37 36 17l22 17-31 17Z','#87b87a',outline)+
 put(ingredient(main),24,36,.95,-14)+put(ingredient(side),41,35,.91,12)+
 path('M8 27 34 14l23 15L27 44Z',menu.fill,outline)+line('M14 28 34 18l17 11L27 39Z','#f5d298',1.3);
const taco=(main,side,menu)=>plate('#f0cf9e',menu.shell)+
 path('M8 40q0-22 24-22 20 0 24 22Z','#d3925b',outline)+
 put(ingredient(main),23,28,1.0,-15)+put(ingredient(side),43,28,.89,13)+
 path('M10 42q3-17 23-18 16 0 23 17-10 9-25 9-15 0-21-8Z',menu.fill,outline)+
 dots([[18,40],[24,32],[31,38],[40,32],[47,39],[35,42]],'#d98d63',1.2);
const burrito=(main,side,menu)=>plate('#efd1a7',menu.shell)+
 path('M10 40 29 18q10-8 21-2t5 17L36 53Z',menu.fill,outline)+
 oval(40,28,15,10,'#e4ad72',outline)+put(ingredient(main),35,25,.82,-18)+put(ingredient(side),46,29,.72,9)+
 line('M14 40q11 8 23 8m-11-7 7 3m-14-12 5 4',cream,1.5);
const waffle=(main,side,menu)=>plate('#eecca0',menu.shell)+
 path('M10 36 30 17l24 15v9L32 55 10 43Z','#bd8159',outline)+
 path('M10 35 30 17l24 15-22 16Z',menu.fill,outline)+
 line('m15 32 21 13m-16-18 21 14m-17-16 21 13m-9-18L17 40m24-18L22 43m24-18L26 46','#a96e5d',1.5)+
 put(ingredient(main),24,27,.91,-10)+put(ingredient(side),44,34,.84,15);
const iceCream=(main,side,menu)=>{
 return path('M18 31h28L34 62h-5Z','#c98c61',outline)+line('m22 36 17 15m-13-6 8 9m7-17-14 13m8-17-13 12',cream,1.15)+
 circle(32,26,12,menu.fill,outline)+circle(39,19,8.4,'#edd0b3',outline)+
 put(ingredient(main),23,23,.75,-11)+put(ingredient(side),45,18,.69,13)+circle(38,8,2.3,tomato,outline);
};
const donut=(main,side,menu)=>plate('#eccaac',menu.shell)+
 oval(32,35,22,15,'#bd805d',outline)+oval(32,32,22,14,menu.fill,outline)+oval(32,33,8,5.4,'#bd805d',outline)+
 oval(32,34,5.6,3.7,'#e7bc99')+put(ingredient(main),20,28,.73,-9)+put(ingredient(side),43,27,.73,12)+
 dots([[19,35],[23,38],[41,38],[48,33],[33,22]],cream,1.2);
const cupcake=(main,side,menu)=>path('M13 34h38l-6 23H20Z',menu.shell,outline)+
 line('m20 39 5 13m2-15 3 18m5-17-1 16m8-16-3 16',cream,1.6)+
 path('M10 35q1-7 8-8 2-6 10-7 2-8 10-9l4 8q7 3 8 9 6 1 6 6-4 8-23 7-17 0-23-6Z',menu.fill,outline)+
 put(ingredient(main),23,23,.75,-16)+put(ingredient(side),43,21,.71,11);
const cake=(main,side,menu)=>plate('#eccfaa',menu.shell)+
 path('M12 27 36 14l17 13v18L32 53 12 44Z','#dda57d',outline)+
 path('M12 28 36 14l17 13-21 11Z',menu.fill,outline)+path('M12 37l20 11 21-10v4L32 52 12 42Z','#eed2ac')+
 put(ingredient(main),25,25,.83,-12)+put(ingredient(side),43,23,.76,16)+line('M32 38v14','#b58177',1.25);
const crepe=(main,side,menu)=>plate('#f0d2a2',menu.shell)+
 path('M11 28Q32 11 51 27L36 55 23 55Z',menu.fill,outline)+line('M14 29 34 50m15-22L31 51','#dca576',1.6)+
 put(ingredient(main),25,25,.86,-17)+put(ingredient(side),40,23,.78,13)+garnish(27,39,'#f3d398');
const cup=(main,side,menu)=>rect(41,6,4,30,2,'#d68e91',outline)+
 path('M15 23h34l-5 32-5 4H25l-5-4Z',menu.fill,outline)+oval(32,23,17,6,'#f4d6b3',outline)+
 line('M17 30h30m-23 21q7 4 17 0',cream,1.4)+
 put(ingredient(main),26,33,.72,-11)+put(ingredient(side),39,42,.73,11)+
 dots([[24,50],[30,52],[35,51],[42,50]],'#936777',1.3);
const parfait=(main,side,menu)=>path('M17 24h30l-7 27h-3v6h8v4H19v-4h8v-6h-3Z',menu.shell,outline)+
 path('m20 30 4 12h16l4-12Z',menu.fill,outline)+oval(32,24,15,5,'#ebc9b5',outline)+
 put(ingredient(main),25,20,.88,-11)+put(ingredient(side),43,19,.82,11)+line('M46 18l8-11','#d7b199',1.7);
const sizzle=(main,side,menu)=>rect(2,39,59,11,4,'#946b5d',outline)+oval(32,36,28,16,menu.shell,outline)+
 oval(32,34,22,11,menu.fill,outline)+line('M15 38q14 7 34 0',cream,1.1)+steam()+
 put(ingredient(main),22,27,1.13,-15)+put(ingredient(side),43,32,1.02,13)+garnish(23,43);


const split=value=>value.split(' ');
const proteins=split('beef lamb pork chicken shrimp fish meatBall tofu rib');
const brothSides=split('mushroom enoki napa bokChoy lotus corn quail tofuSkin');
const noodleMain=split('beef pork chicken shrimp salmon tofu egg duck steak');
const noodleSides=split('boiledEgg leek scallion bokChoy seaweed enoki fishCake beanSprout');
const riceMain=split('steak chicken pork shrimp salmon tofu duck eel cod');
const riceSides=split('corn broccoli carrot onion beans egg edamame bellPepper');
const cooked=split('steak chicken friedChicken pork sausage shrimp eel friedTofu meatBall');
const vegetables=split('broccoli onion beans bellPepper mushroom corn leek pumpkin');
const snacks=split('steak pork chicken shrimp squid lamb sausage tofu friedTofu');
const savory=split('cheese lettuce tomato cucumber avocado pickle onion sesame');
const fishToppings=split('salmon tuna eel shrimp crab cod scallop squid fish');
const sushiSides=split('cucumber avocado egg perilla seaweed sesame pickledGinger daikon');
const fruit=split('strawberry mango blueberry raspberry pineapple cherry banana peach kiwi');
const syrup=split('vanilla cocoa matcha honey caramel maple yogurt almond');
const bakes=split('cocoa matcha vanilla mocha cream caramel coconut cinnamon chestnut');
const toppings=split('strawberry blueberry raspberry almond nut biscuit cereal cocoaChip');
const groups=[
  '火锅与寿喜烧',
  '日式料理与便当',
  '家常米饭与面食',
  '蒸点与烧烤',
  '披萨与西式快餐',
  '甜点与烘焙',
  '奶茶与饮品'
];
const menus=[];
function menu(group,id,title,renderer,shell,fill,main,side,tags){
  menus.push({group,id,title,renderer,shell,fill,main,side,tags});
}

// Each vessel pairs nine main ingredients with eight compatible sides or flavor additions.
menu(0,'hotpot','火锅',pot,'#cf7663','#bb614f',proteins,brothSides,'火鍋 涮锅 麻辣锅 火锅店 hot pot');
menu(0,'sukiyaki','寿喜烧',suki,'#74545a','#aa735e',
  split('wagyu beef shoulder steak pork chicken tofu frozenTofu chikuwa'),
  split('mushroom leek enoki shirataki bokChoy napa egg onion'),'壽喜燒 寿喜锅 日式牛肉锅 Sukiyaki 日式料理');
menu(0,'tomatopot','番茄火锅',pot,'#dc886c','#d8795a',proteins,
  split('mushroom onion napa bokChoy lotus corn quail cauliflower'),'番茄锅 西红柿 锅底 火鍋 tomato hot pot');
menu(0,'copperpot','铜锅涮肉',steaming,'#ba8361','#e0ae82',proteins,brothSides,'火锅 火鍋 老北京涮锅 涮羊肉 铜火锅');
menu(0,'malatang','麻辣烫',noodle,'#d3976b','#a75049',proteins,
  split('vermicelli lotus napa tofuSkin frozenTofu mushroom corn woodEar'),'麻辣燙 冒菜 串串 火锅 小吃 Malatang');
menu(0,'oden','关东煮',oden,'#7eaba1','#d2a577',
  split('fishBall fishCake chikuwa radish boiledEgg friedTofu tofu wonton dumpling'),
  split('kelp carrot lotus greens mushroom corn quail tofuSkin'),'關東煮 日式小吃 关东煮 串煮 oden');
menu(0,'armystew','韩式部队锅',pot,'#af7a88','#bf6f56',
  split('sausage ham pork beef tofu fishCake chicken shrimp meatBall'),
  split('kimchi cheese leek enoki onion bokChoy corn egg'),'部隊鍋 韩式 韩国 泡菜锅 budae jjigae');
menu(0,'claypot','砂锅煲',soup,'#9e6d63','#cb9e70',proteins,vegetables,'砂鍋煲 炖菜 汤煲 claypot stew');

menu(1,'ramen','日式拉面',noodle,'#8b817e','#b78361',noodleMain,noodleSides,'拉麵 日式 日本 ramen 豚骨');
menu(1,'udon','乌冬面',noodle,'#7d9d90','#c5a478',
  split('steak chicken shrimp tofu tempura duck fish cod pork'),
  split('scallion seaweed fishCake beanSprout leek napa quail mushroom'),'烏冬麵 日式 麺 udon');
menu(1,'sushi','握寿司',sushi,'#aa7c67','#d1a679',fishToppings,sushiSides,'握壽司 刺身 日式 nigiri sushi');
menu(1,'gunkan','军舰寿司',gunkan,'#a77a75','#d7ac85',fishToppings,
  split('cucumber avocado egg perilla seaweed sesame pickledGinger daikon'),'軍艦壽司 日式寿司 gunkan sushi');
menu(1,'onigiri','海苔饭团',onigiri,'#9e8286','#e7c99b',riceMain,sushiSides,'飯糰 日式 便当 海苔 onigiri');
menu(1,'bento','日式便当',bento,'#b07a84','#efcf9e',cooked,riceSides,'便當 日式 饭盒 工作餐 bento');
menu(1,'tempura','天妇罗',basket,'#ddaa75','#edc790',
  split('shrimp squid crab cod fish scallop tempura chicken tofu'),
  split('pumpkin onion lotus sweetPotato mushroom egg broccoli bellPepper'),'天婦羅 日式 炸物 tempura');

menu(2,'ricebowl','盖浇饭',rice,'#78a08e','#cf9c72',riceMain,riceSides,'蓋澆飯 盖饭 料理饭 米饭 rice bowl');
menu(2,'curryrice','咖喱饭',curry,'#a1858e','#c08a5c',riceMain,
  split('potato onion carrot broccoli beans pumpkin bellPepper egg'),'咖喱飯 咖哩饭 咖哩飯 curry rice');
menu(2,'friedrice','炒饭',stir,'#9e827a','#d7a66d',riceMain,
  split('egg corn carrot onion scallion edamame beans bellPepper'),'炒飯 蛋炒饭 扬州炒饭 fried rice');
menu(2,'ricenoodles','米线',noodle,'#809987','#c5916d',proteins,
  split('scallion beanSprout greens chili mushroom egg woodEar kelp'),'米線 过桥米线 米粉 rice noodles');
menu(2,'wontons','馄饨汤',soup,'#749994','#c99f78',
  split('shrimp pork beef crab chicken fish tofu wonton meatBall'),
  split('seaweed scallion greens kelp corn egg chili mushroom'),'餛飩湯 云吞汤 抄手 小吃 wonton soup');
menu(2,'stewsoup','炖汤',soup,'#a690a0','#d8ad83',
  split('chicken rib duck cod fish tofu shrimp clam scallop'),
  split('lotus corn radish carrot beanSprout mushroom napa potato'),'燉湯 鸡汤 排骨汤 煲汤 stew soup');
menu(2,'lunchbox','中式便当',bento,'#687f84','#ebcda2',cooked,vegetables,'中式餐盒 工作餐 盒饭 饭盒 lunchbox');

menu(3,'dumplings','水饺',dumpling,'#829780','#e2b889',
  split('beef pork chicken shrimp lamb cod eel tofu meatBall'),
  split('leek napa mushroom scallion carrot corn onion woodEar'),'水餃 饺子 餃子 面食 dumpling');
menu(3,'bao','蒸包',bun,'#a28683','#eac593',
  split('beef pork lamb chicken shrimp tofu friedTofu duck meatBall'),
  split('scallion napa mushroom leek carrot corn onion sesame'),'包子 包点 小笼包 蒸点 steamed bun bao');
menu(3,'roast','烧烤串',skewers,'#a66e68','#c59067',snacks,vegetables,'燒烤 烤串 串烧 烧烤 夜市 barbecue skewer');
menu(3,'teppan','铁板烧',sizzle,'#5c6d6a','#ac7560',snacks,
  split('onion corn beans bellPepper mushroom carrot garlic blackPepper'),'鐵板燒 铁板料理 铁板 teppanyaki grill');
menu(3,'fried','炸物拼盘',basket,'#ad825a','#dbad73',
  split('friedChicken shrimp squid crab tempura cod croquette chicken tofu'),
  split('potato cheese corn chili bellPepper cauliflower carrot pumpkin'),'炸物 炸鸡 小吃 炸物拼盤 fried basket');

menu(4,'pizza','披萨',pizza,'#ad7a6f','#d6865a',
  split('sausage ham chicken beef shrimp tuna bacon pineapple friedTofu'),
  split('cheese mushroom bellPepper tomato olive onion basil corn'),'披薩 比萨 意式 烤饼 pizza');
menu(4,'burger','汉堡',burger,'#aa7e69','#e5ac66',cooked,savory,'漢堡 汉堡包 西式 burger');
menu(4,'sandwich','三明治',sandwich,'#977a77','#e3ad6c',
  split('ham bacon chicken egg salmon tuna shrimp beef friedChicken'),
  split('cheese lettuce tomato cucumber avocado pickle onion sesame'),'三文治 吐司 西式 sandwich');
menu(4,'taco','塔可',taco,'#a78169','#edb76c',snacks,savory,'墨西哥塔可 玉米脆饼 墨西哥夹饼 taco');
menu(4,'wrap','墨西哥卷饼',burrito,'#a47a80','#e8bb83',cooked,savory,'墨西哥捲餅 卷饼 料理卷 burrito');
menu(4,'grill','烤肉拼盘',grill,'#75666f','#b2816a',snacks,
  split('mushroom onion corn bellPepper tomato broccoli beans pumpkin'),'烤肉拼盤 烤肉 煎烤 barbecue platter');

menu(5,'waffle','华夫饼',waffle,'#b58d88','#ecc17b',fruit,syrup,'華夫餅 格子饼 甜点 waffle');
menu(5,'icecream','冰淇淋',iceCream,'#a68692','#e7beb5',fruit,syrup,'冰激凌 咖啡雪糕 甜筒 ice cream');
menu(5,'donut','甜甜圈',donut,'#b98996','#e4a5ae',bakes,toppings,'多拿滋 甜点 甜品 甜甜圈 donut');
menu(5,'cupcake','纸杯蛋糕',cupcake,'#c88ba0','#eed1ad',bakes,toppings,'紙杯蛋糕 杯子蛋糕 甜点 cupcake muffin');
menu(5,'layercake','夹层蛋糕',cake,'#b68491','#edbda8',fruit,syrup,'夾層蛋糕 切片蛋糕 奶油蛋糕 layer cake');
menu(5,'crepe','可丽饼',crepe,'#b68d96','#e8b475',fruit,syrup,'可麗餅 法式薄饼 crepe');
menu(5,'parfait','水果芭菲',parfait,'#c79ea9','#e5bac3',fruit,syrup,'圣代 甜点 杯装甜品 parfait sundae');

menu(6,'boba','珍珠奶茶',cup,'#b88e82','#cf9d7f',
  split('tea jasmine matcha cocoa vanilla caramel mocha yogurt rose'),
  split('pearl pudding jelly coconut marshmallow cocoaChip taro almond'),'珍珠奶茶 波霸 奶茶 boba milk tea');
menu(6,'fruittea','水果茶',cup,'#bc8c94','#ebb187',fruit,
  split('tea jasmine lemon lime orange passionfruit honey mint'),'水果茶 果茶 清茶 fruit tea');
menu(6,'smoothie','水果冰沙',cup,'#bc96a5','#e4aebb',fruit,
  split('yogurt vanilla coconut ice honey mint passionfruit lime'),'水果冰沙 果昔 沙冰 smoothie');

const output=join(root,'food-icons');
mkdirSync(output,{recursive:true});
const entries=[];
const compositions=new Set();
const featuredSymbols=[];
for(const item of menus){
  const {group,id,title,renderer,main,side,tags}=item;
  if(main.length!==9||side.length!==8||new Set(main).size!==main.length||new Set(side).size!==side.length
      ||main.some(key=>side.includes(key))) {
    throw new Error('Ingredient choices need nine distinct mains and eight separate sides: '+id);
  }
  const symbols=[];
  function add(mainKey,sideKey,index,featured=false){
    const name=featured?title:ingredients[mainKey][0]+ingredients[sideKey][0]+title;
    const body=renderer(mainKey,sideKey,item)+(featured?garnish(53,14,'#f8c978'):'');
    if(compositions.has(body)) throw new Error('Duplicate icon composition: '+name);
    compositions.add(body);
    entries.push([group,'fd1:'+id+'-'+index,name,[title,ingredients[mainKey][0],ingredients[sideKey][0],tags].join(' ')]);
    (featured?featuredSymbols:symbols).push('<symbol id="dish-'+id+'-'+index+'" viewBox="0 0 64 64"><g stroke-linecap="round" stroke-linejoin="round">'+body+'</g></symbol>');
  }
  add(main[0],side[0],0,true);
  main.forEach((key,i)=>side.forEach((other,j)=>add(key,other,1+i*side.length+j)));
  writeFileSync(join(output,'sheet-'+id+'.svg'),'<svg xmlns="http://www.w3.org/2000/svg">'+symbols.join('\n')+'</svg>\n');
}
writeFileSync(join(output,'sheet-featured.svg'),'<svg xmlns="http://www.w3.org/2000/svg">'+featuredSymbols.join('\n')+'</svg>\n');
const featuredFirst=[...entries.filter((_,i)=>i%73===0),...entries.filter((_,i)=>i%73!==0)];
writeFileSync(join(root,'food-icon-catalog.json'),JSON.stringify({groups,entries:featuredFirst})+'\n');
console.log(entries.length+' original food and drink icons in '+menus.length+' menu families ('+
  entries.filter(entry=>entry[0]!==6).length+' food icons before drinks)');

