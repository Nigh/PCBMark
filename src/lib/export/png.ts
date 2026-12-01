import type { Base, BoardProject, Point, Rect } from '../annotations/types';
import { calloutCorner, calloutLabelEdge, calloutPath, getDocumentBounds, groupBracket, labelRect, pinCells, wrapText } from '../geometry';

const esc = (s: string) => s.replace(/[&<>"']/g, c => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&apos;' }[c]!));
const outline = (a: Base) => ({ mode:a.outlineMode??'none', color:a.outlineColor??'#000000', width:a.outlineWidth??3 });

export async function exportPng(project: BoardProject, scale=1, padding=24) {
  const bounds=getDocumentBounds(project.annotations,project.width,project.height,padding), width=Math.ceil(bounds.width*scale), height=Math.ceil(bounds.height*scale);
  if(width*height>100_000_000) throw new Error('Export is too large. Choose a lower scale.');
  const imageData=project.image?await new Promise<string>((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(String(reader.result));reader.onerror=()=>reject(reader.error);reader.readAsDataURL(project.image!);}):'';
  const markup=project.annotations.map(render).join('');
  const svg=`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="${bounds.x} ${bounds.y} ${bounds.width} ${bounds.height}">${imageData?`<image href="${imageData}" x="0" y="0" width="${project.width}" height="${project.height}"/>`:''}${markup}</svg>`;
  const svgUrl=URL.createObjectURL(new Blob([svg],{type:'image/svg+xml'}));
  try {
    const image=new Image(); image.src=svgUrl; await image.decode();
    const canvas=document.createElement('canvas'); canvas.width=width; canvas.height=height;
    const ctx=canvas.getContext('2d'); if(!ctx) throw new Error('PNG export is unavailable in this browser.');
    ctx.scale(scale,scale); ctx.drawImage(image,0,0);
    return await new Promise<Blob>((resolve,reject)=>canvas.toBlob(blob=>blob?resolve(blob):reject(new Error('PNG export failed')),'image/png'));
  } finally { URL.revokeObjectURL(svgUrl); }
}

function path(d:string,color:string,width:number,mode:string,edge:string,edgeWidth:number) {
  return `${mode==='stroke'?`<path d="${d}" fill="none" stroke="${edge}" stroke-width="${width+edgeWidth*2}"/>`:''}<path d="${d}" fill="none" stroke="${color}" stroke-width="${width}"/>`;
}
function textLines(text:string,x:number,y:number,size:number,color:string,mode:string,edge:string,edgeWidth:number,clip?:Rect,bold=false) {
  const rows=wrapText(text,Math.max(1,(clip?.width??Math.max(120,text.length*size*.7))-16),size), id=clip?`clip-${Math.random().toString(36).slice(2)}`:'';
  const defs=clip?`<defs><clipPath id="${id}"><rect x="${clip.x}" y="${clip.y}" width="${clip.width}" height="${clip.height}"/></clipPath></defs>`:'';
  const spans=rows.map((line,i)=>`<tspan x="${x}" dy="${i?size*1.2:0}">${esc(line)}</tspan>`).join('');
  const stroke=mode==='stroke'?edge:'none', strokeWidth=mode==='stroke'?edgeWidth:0;
  return `${defs}<text x="${x}" y="${y}" ${clip?`clip-path="url(#${id})"`:''} fill="${color}" font-size="${size}" font-weight="${bold?700:400}" stroke="${stroke}" stroke-width="${strokeWidth}" paint-order="stroke fill">${spans}</text>`;
}
function render(a:Base) {
  const o=outline(a), filter=o.mode==='glow'?`style="filter:drop-shadow(0 0 ${o.width}px ${o.color})"`:'';
  if(a.kind==='Text') {
    const r=a.rect??{x:a.x,y:a.y,width:Math.max(120,a.text.length*a.size*.7),height:a.size*3};
    return `<g ${filter}>${a.textBackground&&a.textBackground!=='none'?`<rect x="${r.x}" y="${r.y}" width="${r.width}" height="${r.height}" fill="${a.textBackground}"/>`:''}${textLines(a.text,r.x+8,r.y+a.size+4,a.size,a.color,o.mode,o.color,o.width,r,a.bold)}</g>`;
  }
  if(a.kind==='Group'||a.kind==='Pinout') {
    const r=a.rect??{x:a.x,y:a.y,width:0,height:0}, d=a.direction??'Bottom', vertical=d==='Left'||d==='Right', anchor=d==='Left'?'end':d==='Right'?'start':'middle', lx=vertical?(d==='Left'?r.x-30:r.x+r.width+30):r.x+r.width/2;
    const padding=a.textPadding??{top:4,right:4,bottom:4,left:4},nameSize=a.nameSize??a.size,pinSize=a.pinSize??a.size, bracket=groupBracket(r,d,a.offset??18), cells=pinCells(a.reverse?[...(a.pins??[])].reverse():(a.pins??[]),r,d,pinSize,a.pinStyle==='boxes'||a.pinStyle==='dividers'?0:10);
    const nameY=vertical?(cells[0]?.textY??r.y)-nameSize-8:d==='Top'?r.y-nameSize*3-16:r.y+r.height+nameSize*3+20;
    const nameBox=labelRect(a.text,lx,nameY,nameSize+2,padding,anchor);
    const labels=cells.map((cell,i)=>pinCellSvg(a,cell,i,vertical,o)).join('');
    return `<g ${filter}>${a.textBackground&&a.textBackground!=='none'?`<rect x="${nameBox.x}" y="${nameBox.y}" width="${nameBox.width}" height="${nameBox.height}" fill="${a.textBackground}"/>`:''}${path(bracket,a.color,2,o.mode,o.color,o.width)}<text x="${lx}" y="${nameY}" text-anchor="${anchor}" fill="${a.color}" font-size="${nameSize+2}" font-weight="${a.bold?700:400}">${esc(a.text)}</text>${labels}</g>`;
  }
  if(a.kind==='Callout') {
    const r=a.rect, label=a.label??{x:a.x+90,y:a.y-60}, padding=a.textBackground&&a.textBackground!=='none'?a.textPadding??{top:4,right:4,bottom:4,left:4}:{top:0,right:0,bottom:0,left:0}, origin=a.style==='Boxed'&&r?calloutCorner(r,label):a.anchor??{x:a.x,y:a.y}, end=calloutLabelEdge(origin,label,a.text,a.size,padding), d=calloutPath(origin,end), labelBox=labelRect(a.text,label.x,label.y,a.size,padding);
    let box='';
    if(r&&a.style==='Boxed') {
      const edge=o.mode==='stroke'?`<rect x="${r.x}" y="${r.y}" width="${r.width}" height="${r.height}" fill="none" stroke="${o.color}" stroke-width="${2+o.width*2}"/>`:'';
      box=`${edge}<rect x="${r.x}" y="${r.y}" width="${r.width}" height="${r.height}" fill="none" stroke="${a.color}"/>`;
    }
    return `<g ${filter}>${box}${path(d,a.color,2,o.mode,o.color,o.width)}<circle cx="${origin.x}" cy="${origin.y}" r="3" fill="${a.color}"/>${a.textBackground&&a.textBackground!=='none'?`<rect x="${labelBox.x}" y="${labelBox.y}" width="${labelBox.width}" height="${labelBox.height}" fill="${a.textBackground}"/>`:''}${textLines(a.text,label.x,label.y,a.size,a.color,o.mode,o.color,o.width,undefined,a.bold)}</g>`;
  }
  const fill=a.fill==='none'?'none':a.fill;
  return `<g ${filter}><circle cx="${a.x}" cy="${a.y}" r="${a.size}" fill="${fill}" stroke="${o.mode==='stroke'?o.color:'none'}" stroke-width="${o.width*2}"/><text x="${a.x}" y="${a.y+a.size*.34}" text-anchor="middle" fill="${a.color}" stroke="${o.mode==='stroke'?o.color:'none'}" stroke-width="${o.mode==='stroke'?o.width*2:0}" paint-order="stroke fill" font-size="${a.size}" font-weight="${a.bold===false?400:700}">${esc(a.text)}</text></g>`;
}

function pinCellSvg(a:Base,cell:ReturnType<typeof pinCells>[number],i:number,vertical:boolean,o:ReturnType<typeof outline>) {
  const fill=a.textBackground&&a.textBackground!=='none'?a.textBackground:a.fill==='none'?'none':a.fill, d=vertical?`M ${cell.x-2} ${cell.y} H ${cell.x+cell.width+2}`:`M ${cell.x} ${cell.y-2} V ${cell.y+cell.height+2}`, padding=a.textPadding??{top:4,right:4,bottom:4,left:4}, size=a.pinSize??a.size, textBox=labelRect(cell.text,cell.textX,cell.textY,size,padding,cell.anchor);
  const box=a.pinStyle==='boxes'?`${o.mode==='stroke'?`<rect x="${cell.x}" y="${cell.y}" width="${cell.width}" height="${cell.height}" fill="${fill}" stroke="${o.color}" stroke-width="${1+o.width*2}"/>`:''}<rect x="${cell.x}" y="${cell.y}" width="${cell.width}" height="${cell.height}" fill="${fill}" stroke="${a.color}"/>`:'';
  const divider=a.pinStyle==='dividers'&&i?path(d,a.color,1,o.mode,o.color,o.width):'';
  const background=a.pinStyle!=='boxes'&&a.textBackground&&a.textBackground!=='none'?`<rect x="${textBox.x}" y="${textBox.y}" width="${textBox.width}" height="${textBox.height}" fill="${a.textBackground}"/>`:'';
  return `${box}${background}${divider}<text x="${cell.textX}" y="${cell.textY}" text-anchor="${cell.anchor}" fill="${a.color}" font-family="monospace" font-size="${size}" font-weight="${a.bold?700:400}">${esc(cell.text)}</text>`;
}
