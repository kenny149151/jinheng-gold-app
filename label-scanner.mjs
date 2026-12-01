import {parseLabel,parseNumericFragment} from './label-parser.mjs';
const CDN='https://cdn.jsdelivr.net/npm/tesseract.js@6.0.1/dist/';
export function setupLabelScanner({targets,apply}){
 const $=id=>document.getElementById(id),dialog=$('scanDialog'),canvas=$('scanCanvas'),ctx=canvas.getContext('2d');
 let image=null,box=null,start=null,busy=false,worker=null,generation=0,lastFile=null;
 const status=s=>$('scanStatus').textContent=s;
 function draw(){if(!image)return;ctx.drawImage(image,0,0,canvas.width,canvas.height);if(box&&box.w>0&&box.h>0){ctx.fillStyle='rgba(25,12,20,.42)';ctx.fillRect(0,0,canvas.width,box.y);ctx.fillRect(0,box.y,box.x,box.h);ctx.fillRect(box.x+box.w,box.y,canvas.width-box.x-box.w,box.h);ctx.fillRect(0,box.y+box.h,canvas.width,canvas.height-box.y-box.h);ctx.strokeStyle='#ae285d';ctx.lineWidth=Math.max(2,canvas.width/300);ctx.strokeRect(box.x,box.y,box.w,box.h);}}
 function clearReview(){for(const id of ['scanWeight','scanLabor'])$(id).value='';$('scanUnit').value='gram';$('scanConfirmed').checked=false;$('scanReview').hidden=true;$('scanMessage').textContent='';}
 function showManual(message){$('scanReview').hidden=false;$('scanMessage').textContent=message;status(message);}
 function endPhoto(clearFile=true){generation++;if(worker){worker.terminate().catch(()=>{});worker=null;}busy=false;$('recognizeLabel').disabled=false;image=null;box=null;canvas.width=1;canvas.height=1;$('scanImageArea').hidden=true;if(clearFile){$('scanFile').value='';lastFile=null;}clearReview();}
 $('openScanner').onclick=()=>{endPhoto();$('scanMode').value='full';$('scanTarget').replaceChildren(...targets().map((t,i)=>new Option(t,i)));status('只拍单件新货标签，包含金重和工费；不要拍客户资料或整张换金单。');dialog.showModal();};
 $('closeScan').onclick=()=>dialog.close();dialog.addEventListener('close',endPhoto);
 $('manualScan').onclick=()=>{generation++;if(worker){worker.terminate().catch(()=>{});worker=null;}busy=false;$('recognizeLabel').disabled=false;clearReview();showManual('可手动输入。重量与销售工费均需核对；空白项不会覆盖原有输入。');};
 async function readPhoto(e){
  const file=e.target.files?.[0];if(!file||file===lastFile)return;lastFile=file;endPhoto(false);status('正在读取照片…');
  if(!/^image\/(jpeg|png|webp|heic|heif)$/i.test(file.type)&&! /\.(jpe?g|png|webp|heic|heif)$/i.test(file.name)){showManual('无法读取此图片格式，请选照片或手动输入。');return;}
  if(file.size>20*1024*1024){showManual('照片超过 20MB，请换较小图片或手动输入。');return;}
  const id=generation,url=URL.createObjectURL(file),im=new Image();
  try{await new Promise((resolve,reject)=>{im.onload=resolve;im.onerror=reject;im.src=url;});if(id!==generation)return;
   const scale=Math.min(1,2400/Math.max(im.naturalWidth,im.naturalHeight));canvas.width=Math.round(im.naturalWidth*scale);canvas.height=Math.round(im.naturalHeight*scale);image=im;box=null;$('scanImageArea').hidden=false;draw();status('可拖动框选标签，避开背景其他货品和手写单据，再点开始识别。');
  }catch{showManual('照片无法打开，请用 JPG / PNG 重拍，或手动输入。');}finally{URL.revokeObjectURL(url);}
 }
 $('scanFile').onchange=readPhoto;$('scanFile').oninput=readPhoto;
 function point(e){const r=canvas.getBoundingClientRect();return {x:Math.max(0,Math.min(canvas.width,(e.clientX-r.left)*canvas.width/r.width)),y:Math.max(0,Math.min(canvas.height,(e.clientY-r.top)*canvas.height/r.height))};}
 canvas.onpointerdown=e=>{if(busy||!image)return;start=point(e);canvas.setPointerCapture(e.pointerId);box=null;if($('scanMode').value==='full')clearReview();else $('scanConfirmed').checked=false;};
 canvas.onpointermove=e=>{if(!start)return;const p=point(e);box={x:Math.min(p.x,start.x),y:Math.min(p.y,start.y),w:Math.abs(p.x-start.x),h:Math.abs(p.y-start.y)};draw();};
 canvas.onpointerup=()=>{start=null;if(box&&(box.w<20||box.h<20))box=null;draw();};canvas.onpointercancel=()=>{start=null;};
 $('resetCrop').onclick=()=>{if(busy)return;box=null;clearReview();draw();};
 $('rotateScan').onclick=()=>{if(busy||!image)return;const rotated=document.createElement('canvas');rotated.width=canvas.height;rotated.height=canvas.width;const c=rotated.getContext('2d');c.translate(rotated.width,0);c.rotate(Math.PI/2);c.drawImage(image,0,0,canvas.width,canvas.height);image=rotated;canvas.width=rotated.width;canvas.height=rotated.height;box=null;clearReview();draw();};
 async function loadEngine(){if(window.Tesseract)return;await new Promise((resolve,reject)=>{const s=document.createElement('script');s.src=CDN+'tesseract.min.js';s.onload=resolve;s.onerror=()=>{s.remove();reject(Error('识别组件下载失败'));};document.head.append(s);});}
 $('recognizeLabel').onclick=async()=>{
  if(busy||!image)return;const mode=$('scanMode').value;if(mode!=='full'&&!box){status('请先框选单个重量或工费的数字，避开单位和其他数字。');return;}busy=true;if(mode==='full')clearReview();else $('scanConfirmed').checked=false;$('recognizeLabel').disabled=true;const id=generation;
  let timer,active=true;
  try{
   status('正在加载识别组件，首次使用可能需要一点时间…');
   await Promise.race([(async()=>{await loadEngine();if(id!==generation)throw Error('已取消');const created=await window.Tesseract.createWorker(mode==='full'?['chi_sim','eng']:'eng',1,{workerPath:CDN+'worker.min.js',corePath:'https://cdn.jsdelivr.net/npm/tesseract.js-core@6.0.0',logger:m=>{if(id===generation&&active&&m.status==='recognizing text')status('识别中 '+Math.round(m.progress*100)+'%');}});if(id!==generation||!active){await created.terminate();return;}worker=created;await worker.setParameters(mode==='full'?{tessedit_pageseg_mode:'6'}:{tessedit_pageseg_mode:'7',tessedit_char_whitelist:'0123456789.'});
    const crop=document.createElement('canvas'),r=box||{x:0,y:0,w:canvas.width,h:canvas.height},scale=Math.min(3,Math.max(1,1400/r.w));crop.width=Math.round(r.w*scale);crop.height=Math.round(r.h*scale);crop.getContext('2d').drawImage(image,r.x*image.width/canvas.width,r.y*image.height/canvas.height,r.w*image.width/canvas.width,r.h*image.height/canvas.height,0,0,crop.width,crop.height);
    const {data}=await worker.recognize(crop,{}, {text:true,blocks:true});if(id!==generation||!active)return;
    if(mode!=='full'){const value=parseNumericFragment(data);$('scanReview').hidden=false;$(mode==='weight'?'scanWeight':'scanLabor').value=value??'';$('scanMessage').textContent=value===null?'局部数字认唔到，请手动输入。':'已读取局部数字 '+value+'，请核对小数点、数字与工费单位。';status('请核对后确认；局部数字识别不推断材质或工费单位。');return;}const result=parseLabel(data);$('scanReview').hidden=false;$('scanWeight').value=result.weight??'';$('scanLabor').value=result.labor?.value??'';$('scanUnit').value=result.labor?.unit??'gram';
    const found=[result.weight!==null?'重量 '+result.weight+' 克':'重量未识别',result.labor?'标签工费 '+result.labor.value+' 元/'+(result.labor.unit==='gram'?'克':'件'):'工费未识别'];
    $('scanMessage').textContent=found.join('；')+'。'+result.warnings.join(' ');status('请对照照片确认。标签工费可能与活动成交工费不同，优惠和成本须另填。');
   })(),new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('识别超时')),90000);})]);
  }catch(e){if(id===generation)showManual((e.message==='识别超时'?'识别超时':'认唔到，或识别组件加载失败')+'，请重拍或手动输入。');}
  finally{active=false;clearTimeout(timer);if(id===generation){if(worker)await worker.terminate().catch(()=>{});worker=null;busy=false;$('recognizeLabel').disabled=false;}}
 };
 $('applyScan').onclick=()=>{
  const rawW=$('scanWeight').value.trim(),rawL=$('scanLabor').value.trim(),w=rawW===''?null:Number(rawW),l=rawL===''?null:Number(rawL);
  if(!$('scanConfirmed').checked){status('请先核对标签，并勾选确认按克黄金和实际销售工费。');return;}
  if((w!==null&&(!Number.isFinite(w)||w<=0||w>10000))||(l!==null&&(!Number.isFinite(l)||l<0||l>10000))||(w===null&&l===null)){status('请填写有效重量或销售工费；认不清的项请手动核对后填入。');return;}
  if(l!==null&&$('scanUnit').value==='piece'&&w===null){status('元/件工费需要同时填写本件重量，才能转换成元/克。');return;}
  const labor=l===null?null:$('scanUnit').value==='piece'?l/w:l;
  apply({target:Number($('scanTarget').value),weight:w,labor});dialog.close();
 };
}
