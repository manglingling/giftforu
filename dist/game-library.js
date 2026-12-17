export const gameLibrary={
  maze:{name:'星砂迷宫',icon:'✧',rules:'穿过迷宫，找到金色出口。'},
  rails:{name:'星轨接驳',icon:'✦',rules:'从左侧进站，接到右侧出站口，沿途点亮所有星砂信标。'},
  kitchen:{name:'热锅接单',icon:'♨',rules:'看准火候。指针进入高亮区间时起锅，完成全部订单。'},
  echo:{name:'云岛回声',icon:'♫',rules:'听精灵唱出旋律，再按亮起的顺序敲响浮岛。'},
  candy:{name:'棉糖装盒',icon:'✿',rules:'旋转棉糖块，按中心摆进盒子，填满所有空位。'},
  sort:{name:'爱心分拣',icon:'♥',rules:'将同类回收物归入同一桶。每次可以搬走桶顶一组相同物品。'},
  skies:{name:'Keyboard Skies',icon:'🐇',rules:'带兔子穿越 15 座浮空键盘，收集光翼，跃过断层，穿过金色拱门。'},
};

export const hasGame=kind=>Object.hasOwn(gameLibrary,kind);

export function gamePreviewUrl(alias,kind,difficulty) {
  const params=new URLSearchParams();
  if(alias) params.set('js',alias);
  params.set('preview','1');
  if(kind!=='maze') params.set('game',kind);
  if(difficulty) params.set('difficulty',JSON.stringify(difficulty));
  return './games.html?'+params;
}

export function matchesPreviewDifficulty(round,difficulty) {
  return !difficulty||Object.entries(difficulty).every(([field,value])=>round.preview_difficulty?.[field]===value);
}
