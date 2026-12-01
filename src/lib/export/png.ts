import type { BoardProject } from '../annotations/types';
import { getDocumentBounds } from '../geometry';

export async function exportPng(project: BoardProject, editor: SVGSVGElement, scale=1, padding=24) {
  const bounds=getDocumentBounds(project.annotations,project.width,project.height,padding), width=Math.ceil(bounds.width*scale), height=Math.ceil(bounds.height*scale);
  if(width*height>100_000_000) throw new Error('Export is too large. Choose a lower scale.');
  const fontFamily=getComputedStyle(document.documentElement).fontFamily;
  const imageData=project.image?await new Promise<string>((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(String(reader.result));reader.onerror=()=>reject(reader.error);reader.readAsDataURL(project.image!);}):'';
  await document.fonts.ready;
  const annotations=[...editor.querySelectorAll<SVGGElement>('.annotation-content')].map(node=>{
    const clone=node.cloneNode(true) as SVGGElement;
    const source=[node,...node.querySelectorAll('*')], target=[clone,...clone.querySelectorAll('*')];
    source.forEach((element,i)=>{if(element.tagName.toLowerCase()==='text'){const style=getComputedStyle(element);target[i].setAttribute('font-family',style.fontFamily);}});
    return new XMLSerializer().serializeToString(clone);
  }).join('');
  const svg=`<svg xmlns="http://www.w3.org/2000/svg" font-family="${fontFamily.replace(/&/g,'&amp;').replace(/"/g,'&quot;')}" width="${width}" height="${height}" viewBox="${bounds.x} ${bounds.y} ${bounds.width} ${bounds.height}">${imageData?`<image href="${imageData}" x="0" y="0" width="${project.width}" height="${project.height}"/>`:''}${annotations}</svg>`;
  const svgUrl=URL.createObjectURL(new Blob([svg],{type:'image/svg+xml'}));
  try {
    const image=new Image(); image.src=svgUrl; await image.decode();
    const canvas=document.createElement('canvas'); canvas.width=width; canvas.height=height;
    const ctx=canvas.getContext('2d'); if(!ctx) throw new Error('PNG export is unavailable in this browser.');
    ctx.scale(scale,scale); ctx.drawImage(image,0,0);
    return await new Promise<Blob>((resolve,reject)=>canvas.toBlob(blob=>blob?resolve(blob):reject(new Error('PNG export failed')),'image/png'));
  } finally { URL.revokeObjectURL(svgUrl); }
}
