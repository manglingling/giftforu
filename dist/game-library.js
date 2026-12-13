export const gameLibrary={
  maze:{name:'星砂迷宫',icon:'✧',rules:'穿过迷宫，找到金色出口。'},
  rails:{name:'星轨接驳',icon:'✦',rules:'从左侧进站，接到右侧出站口，沿途点亮所有星砂信标。'},
  kitchen:{name:'热锅接单',icon:'♨',rules:'看准火候。指针进入高亮区间时起锅，完成全部订单。'},
  echo:{name:'云岛回声',icon:'♫',rules:'记住风铃播放的顺序，再按相同顺序敲响它们。'},
  candy:{name:'棉糖装盒',icon:'✿',rules:'旋转棉糖块，按中心摆进盒子，填满所有空位。'},
  sort:{name:'爱心分拣',icon:'♥',rules:'将同类回收物归入同一桶。每次可以搬走桶顶一组相同物品。'},
  skies:{name:'星键飞跃',icon:'✦',rules:'左右换道收集金星，跳过断层和红色路障。'},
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
