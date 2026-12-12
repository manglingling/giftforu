const MAX_EDGE=640;
const MAX_BYTES=256*1024;

async function loadImage(file) {
  const url=URL.createObjectURL(file);
  const image=new Image();
  image.src=url;
  try {
    await image.decode();
    if(!image.naturalWidth||!image.naturalHeight) throw new Error();
    return {image, url};
  } catch {
    URL.revokeObjectURL(url);
    throw new Error('浏览器无法读取这张图片，请试用 PNG、JPEG 或 WebP。');
  }
}

async function compress(image, region) {
  const output=document.createElement('canvas'), context=output.getContext('2d');
  const encode=quality=>new Promise(resolve=>output.toBlob(resolve,'image/webp',quality));
  const scale=Math.min(1,MAX_EDGE/Math.max(region.width,region.height));
  for(const size of [1,.8,.64,.48,.32]) {
    output.width=Math.max(1,Math.round(region.width*scale*size));
    output.height=Math.max(1,Math.round(region.height*scale*size));
    context.drawImage(image,region.x,region.y,region.width,region.height,0,0,output.width,output.height);
    for(const quality of [.9,.74,.54]) {
      const blob=await encode(quality);
      if(blob&&blob.size<=MAX_BYTES) return {blob,width:output.width,height:output.height};
      if(blob?.type==='image/png') break;
    }
  }
  throw new Error('图片压缩失败，请重新选择图片。');
}

export async function cropPrize(file) {
  const {image,url}=await loadImage(file);
  const dialog=document.createElement('dialog');
  dialog.className='crop-dialog';
  dialog.setAttribute('aria-labelledby','crop-title');
  dialog.innerHTML='<form method="dialog" class="gift-form crop-form">'+
    '<h2 id="crop-title">裁切奖品图片</h2>'+
    '<p>拖动图片调整构图，也可用方向键移动。保存时自动压缩至最长边 640 像素、256 KB 以内。</p>'+
    '<canvas aria-label="裁切预览，可用方向键移动" tabindex="0"></canvas>'+
    '<div class="crop-controls"><label>裁切比例<select name="ratio"><option value="1">方形 1∶1</option><option value="1.3333333333333333">横图 4∶3</option><option value=".75">竖图 3∶4</option></select></label>'+
    '<label>缩放<input name="magnify" type="range" min="1" max="6" step=".02" value="1"></label></div>'+
    '<p class="form-note" role="status"></p><div class="form-actions">'+
    '<button type="button" class="secondary" data-crop-cancel>取消</button><button class="confirm" type="submit">应用裁切</button></div></form>';
  document.body.append(dialog);
  const form=dialog.querySelector('form'), canvas=dialog.querySelector('canvas');
  const context=canvas.getContext('2d');
  const {naturalWidth:width,naturalHeight:height}=image;
  let x=width/2,y=height/2,capture,working=false,result;

  function region() {
    const ratio=Number(form.elements.ratio.value), zoom=Number(form.elements.magnify.value);
    const w=Math.min(width,height*ratio)/zoom,h=w/ratio;
    x=Math.max(w/2,Math.min(width-w/2,x));
    y=Math.max(h/2,Math.min(height-h/2,y));
    return {x:x-w/2,y:y-h/2,width:w,height:h};
  }

  function preview() {
    const cut=region(), scale=512/Math.max(cut.width,cut.height);
    canvas.width=Math.max(1,Math.round(cut.width*scale));
    canvas.height=Math.max(1,Math.round(cut.height*scale));
    context.drawImage(image,cut.x,cut.y,cut.width,cut.height,0,0,canvas.width,canvas.height);
    context.strokeStyle='#ffffff75';
    context.beginPath();
    for(const fraction of [1/3,2/3]) {
      context.moveTo(canvas.width*fraction,0);
      context.lineTo(canvas.width*fraction,canvas.height);
      context.moveTo(0,canvas.height*fraction);
      context.lineTo(canvas.width,canvas.height*fraction);
    }
    context.stroke();
  }

  canvas.addEventListener('pointerdown',event=>{
    if(event.button!==0||working) return;
    capture={id:event.pointerId,x:event.clientX,y:event.clientY};
    canvas.setPointerCapture(event.pointerId);
  });
  canvas.addEventListener('lostpointercapture',()=>{capture=null;});
  canvas.addEventListener('pointermove',event=>{
    if(event.pointerId!==capture?.id||working) return;
    const cut=region(), bounds=canvas.getBoundingClientRect();
    x-=(event.clientX-capture.x)*cut.width/bounds.width;
    y-=(event.clientY-capture.y)*cut.height/bounds.height;
    capture.x=event.clientX;
    capture.y=event.clientY;
    preview();
  });
  canvas.addEventListener('keydown',event=>{
    const offset={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[event.key];
    if(!offset||working) return;
    event.preventDefault();
    const cut=region();
    x+=offset[0]*cut.width*.04;
    y+=offset[1]*cut.height*.04;
    preview();
  });
  form.addEventListener('input',preview);
  form.querySelector('[data-crop-cancel]').addEventListener('click',()=>{if(!working) dialog.close();});
  dialog.addEventListener('cancel',event=>{if(working) event.preventDefault();});
  form.addEventListener('submit',async event=>{
    event.preventDefault();
    if(working) return;
    const button=form.querySelector('.confirm');
    working=true;button.disabled=true;
    try {
      result=await compress(image,region());
      dialog.close();
    } catch(error) {
      form.querySelector('.form-note').textContent=error.message;
    } finally {
      working=false;button.disabled=false;
    }
  });

  return new Promise(resolve=>{
    dialog.addEventListener('close',()=>{
      URL.revokeObjectURL(url);
      dialog.remove();
      resolve(result);
    },{once:true});
    preview();
    dialog.showModal();
  });
}

