import type { Point, Rect, Base, Direction, TextPadding } from '../annotations/types';
export const normalizeRect = (a: Point, b: Point): Rect => ({ x: Math.min(a.x,b.x), y: Math.min(a.y,b.y), width: Math.abs(b.x-a.x), height: Math.abs(b.y-a.y) });
export const screenToDocument = (p: Point, view: {x:number;y:number;zoom:number}): Point => ({ x:(p.x-view.x)/view.zoom, y:(p.y-view.y)/view.zoom });
export const documentToScreen = (p: Point, view: {x:number;y:number;zoom:number}): Point => ({ x:p.x*view.zoom+view.x, y:p.y*view.zoom+view.y });
export const zoomAtPoint = (view: {x:number;y:number;zoom:number}, p: Point, factor:number) => { const zoom=Math.max(.08,Math.min(8,view.zoom*factor)); return {x:p.x-(p.x-view.x)*zoom/view.zoom,y:p.y-(p.y-view.y)*zoom/view.zoom,zoom}; };
export const groupBracket = (r: Rect, d: Direction, offset=18, cap=10) => d==='Top'?`M ${r.x} ${r.y-offset+cap} V ${r.y-offset} H ${r.x+r.width} V ${r.y-offset+cap}`:d==='Bottom'?`M ${r.x} ${r.y+r.height+offset-cap} V ${r.y+r.height+offset} H ${r.x+r.width} V ${r.y+r.height+offset-cap}`:d==='Left'?`M ${r.x-offset+cap} ${r.y} H ${r.x-offset} V ${r.y+r.height} H ${r.x-offset+cap}`:`M ${r.x+r.width+offset-cap} ${r.y} H ${r.x+r.width+offset} V ${r.y+r.height} H ${r.x+r.width+offset-cap}`;
export type PinCell = { text: string; x: number; y: number; width: number; height: number; textX: number; textY: number; anchor: 'start' | 'middle' | 'end' };
export const labelRect = (text:string,x:number,baseline:number,size:number,padding:TextPadding={top:0,right:0,bottom:0,left:0},anchor:'start'|'middle'|'end'='start'):Rect => {
  const lines=text.split('\n'), width=Math.max(size*.5,...lines.map(line=>line.length*size*.62)), height=Math.max(1,lines.length)*size*1.2;
  const left=anchor==='middle'?x-width/2:anchor==='end'?x-width:x;
  return{x:left-padding.left,y:baseline-size*.82-padding.top,width:Math.max(0,width+padding.left+padding.right),height:Math.max(0,height+padding.top+padding.bottom)};
};
export const pinCells = (pins: string[], r: Rect, d: Direction, size: number, gap=10): PinCell[] => {
  const clean = pins.map(text => text.trim()).filter(Boolean);
  const vertical = d === 'Left' || d === 'Right';
  const halfChar=size*.32, charWidth=halfChar*2, width=Math.max(charWidth,...clean.map(text=>text.length*charWidth))+charWidth;
  if (vertical) {
    const height = Math.max(size * 1.5, size + gap);
    const x=d==='Left'?r.x-32-width:r.x+r.width+32,textX=d==='Left'?x+width-halfChar:x+halfChar;
    const anchor = d === 'Left' ? 'end' : 'start';
    const total = clean.length * height;
    const top = r.y + r.height / 2 - total / 2;
    return clean.map((text, i) => ({ text, x, y:top+i*height, width, height, textX, textY:top+i*height+height*.72, anchor }));
  }
  const total = clean.length*width + Math.max(0,clean.length-1)*gap;
  let left = r.x + r.width / 2 - total / 2;
  const y = d === 'Top' ? r.y - 56 : r.y + r.height + 24;
  return clean.map((text, i) => {
    const cell = { text, x: left, y, width, height: size + 14, textX: left + width / 2, textY: y + size, anchor: 'middle' as const };
    left += width + gap;
    return cell;
  });
};
export const calloutCorner = (r: Rect, p: Point): Point => [
  { x: r.x, y: r.y }, { x: r.x + r.width, y: r.y },
  { x: r.x + r.width, y: r.y + r.height }, { x: r.x, y: r.y + r.height }
].reduce((best, q) => Math.hypot(q.x - p.x, q.y - p.y) < Math.hypot(best.x - p.x, best.y - p.y) ? q : best);
export const calloutLabelEdge = (from: Point, label: Point, text: string, size: number, padding:TextPadding={top:4,right:4,bottom:4,left:4}): Point => {
  const b=labelRect(text,label.x,label.y,size,padding),cx=b.x+b.width/2,cy=b.y+b.height/2,dx=from.x-cx,dy=from.y-cy;
  if(!dx&&!dy)return{x:label.x,y:label.y-size*.55};
  const t=Math.min(dx===0?Infinity:(b.width/2)/Math.abs(dx),dy===0?Infinity:(b.height/2)/Math.abs(dy));
  return{x:cx+dx*t,y:cy+dy*t};
};
export const wrapText = (value: string, width: number, size: number): string[] => {
  const limit = Math.max(1, Math.floor(width / Math.max(1, size * .62)));
  return value.split('\n').flatMap(line => {
    if (!line) return [''];
    const words = line.split(/\s+/);
    const rows: string[] = [];
    let row = '';
    for (const rawWord of words) {
      let word = rawWord;
      if (row && (row + ' ' + word).length > limit) { rows.push(row); row = ''; }
      while (word.length > limit) { if (row) { rows.push(row); row = ''; } rows.push(word.slice(0, limit)); word = word.slice(limit); }
      row = row ? `${row} ${word}` : word;
    }
    rows.push(row);
    return rows;
  });
};
export const calloutPath = (a:Point,b:Point,mode='45-degree') => { const dx=b.x-a.x,dy=b.y-a.y; if (!dx&&!dy) return `M ${a.x} ${a.y}`; if(mode==='Straight') return `M ${a.x} ${a.y} L ${b.x} ${b.y}`; if(mode==='Orthogonal') return `M ${a.x} ${a.y} H ${b.x} V ${b.y}`; const step=Math.min(Math.abs(dx),Math.abs(dy)); const p={x:a.x+Math.sign(dx)*step,y:a.y+Math.sign(dy)*step}; return step===0?`M ${a.x} ${a.y} L ${b.x} ${b.y}`:`M ${a.x} ${a.y} L ${p.x} ${p.y} L ${b.x} ${b.y}`; };
export const getAnnotationBounds=(a:Base):Rect=>{
  const size=Math.max(a.size,a.nameSize??a.size,a.pinSize??a.size),outlinePad=Math.max(a.textOutlineMode&&a.textOutlineMode!=='none'?a.textOutlineWidth??a.outlineWidth??3:0,a.lineOutlineMode&&a.lineOutlineMode!=='none'?a.lineOutlineWidth??a.outlineWidth??3:0,a.outlineMode&&a.outlineMode!=='none'?a.outlineWidth??3:0),pad=Math.max(2,size*.12+2,outlinePad),padding=a.textPadding??{top:4,right:4,bottom:4,left:4};
  let b:Rect={x:a.x,y:a.y-a.size,width:Math.max(1,...a.text.split('\n').map(s=>s.length))*a.size*.72,height:a.size*1.25*Math.max(1,a.text.split('\n').length)};
  if(a.kind==='Number')b={x:a.x-a.size,y:a.y-a.size,width:a.size*2,height:a.size*2};
  if(a.kind==='Text'&&a.rect)b={...a.rect};
  if((a.kind==='Group'||a.kind==='Pinout')&&a.rect){
    const r=a.rect,d=a.direction??'Bottom',vertical=d==='Left'||d==='Right',nameSize=a.nameSize??a.size,pinSize=a.pinSize??a.size,cells=pinCells(a.pins??[],r,d,pinSize,a.pinStyle==='boxes'||a.pinStyle==='dividers'?0:10),lx=vertical?(d==='Left'?r.x-30:r.x+r.width+30):r.x+r.width/2,anchor=vertical?(d==='Left'?'end':'start'):'middle',nameY=vertical?(cells[0]?.textY??r.y)-nameSize-8:d==='Top'?r.y-nameSize*3-16:r.y+r.height+nameSize*3+20;
    const extents:Rect[]=[r];
    const contents:Rect[]=[labelRect(a.text,lx,nameY,nameSize+2,padding,anchor)];
    for(const c of cells)contents.push(a.pinStyle==='boxes'?{x:c.x,y:c.y,width:c.width,height:c.height}:labelRect(c.text,c.textX,c.textY,pinSize,padding,c.anchor));
    const x=Math.min(...contents.map(q=>q.x),r.x),y=Math.min(...contents.map(q=>q.y),r.y),right=Math.max(...contents.map(q=>q.x+q.width),r.x+r.width),bottom=Math.max(...contents.map(q=>q.y+q.height),r.y+r.height);
    const bracket=d==='Top'?{x:r.x,y:r.y-(a.offset??18),width:r.width,height:(a.offset??18)-10}:d==='Bottom'?{x:r.x,y:r.y+r.height+10,width:r.width,height:(a.offset??18)-10}:d==='Left'?{x:r.x-(a.offset??18),y:r.y,width:(a.offset??18)-10,height:r.height}:{x:r.x+r.width+10,y:r.y,width:(a.offset??18)-10,height:r.height};
    extents.push({x,y,width:right-x,height:bottom-y},bracket);b=union(extents);
  }
  if(a.kind==='Callout'){
    const label=a.label??{x:a.x+90,y:a.y-60},origin=a.style==='Boxed'&&a.rect?calloutCorner(a.rect,label):a.anchor??{x:a.x,y:a.y},end=calloutLabelEdge(origin,label,a.text,a.size,a.textBackground&&a.textBackground!=='none'?padding:{top:0,right:0,bottom:0,left:0});
    const shapes:Rect[]=[labelRect(a.text,label.x,label.y,a.size,a.textBackground&&a.textBackground!=='none'?padding:{top:0,right:0,bottom:0,left:0}),{x:Math.min(origin.x,end.x)-3,y:Math.min(origin.y,end.y)-3,width:Math.abs(origin.x-end.x)+6,height:Math.abs(origin.y-end.y)+6}];
    if(a.style==='Boxed'&&a.rect)shapes.push(a.rect);b=union(shapes);
  }
  return{x:b.x-pad,y:b.y-pad,width:b.width+pad*2,height:b.height+pad*2};
};
const union=(rects:Rect[]):Rect=>{const x=Math.min(...rects.map(r=>r.x)),y=Math.min(...rects.map(r=>r.y)),right=Math.max(...rects.map(r=>r.x+r.width)),bottom=Math.max(...rects.map(r=>r.y+r.height));return{x,y,width:right-x,height:bottom-y};};
export const getDocumentBounds=(items:Base[],width:number,height:number,padding=20):Rect=>{const bs=[{x:0,y:0,width,height},...items.map(getAnnotationBounds)];const x=Math.min(...bs.map(b=>b.x))-padding,y=Math.min(...bs.map(b=>b.y))-padding;const right=Math.max(...bs.map(b=>b.x+b.width))+padding,bottom=Math.max(...bs.map(b=>b.y+b.height))+padding;return{x,y,width:right-x,height:bottom-y};};
export const snapPoint=(p:Point,points:Point[],zoom:number,alt=false,threshold=8)=>{if(alt)return p;let best=p,dist=threshold/zoom;for(const q of points){for(const c of [{x:q.x,y:p.y},{x:p.x,y:q.y}]){const d=Math.hypot(c.x-p.x,c.y-p.y);if(d<dist){best=c;dist=d;}}}return best;};

export const snapSeriesPoint=(p:Point,points:Point[],zoom:number,alt=false,threshold=8):Point=>{if(alt||!points.length)return p;const candidates:Point[]=[];if(points.length>=2){const a=points.at(-2)!,b=points.at(-1)!;candidates.push({x:b.x+(b.x-a.x),y:b.y+(b.y-a.y)});}const aligned=snapPoint(p,points,zoom,false,threshold);if(aligned.x!==p.x||aligned.y!==p.y)candidates.push(aligned);const limit=threshold/zoom;if(points.length>=2&&Math.hypot(candidates[0].x-p.x,candidates[0].y-p.y)<limit)return candidates[0];let best=p,dist=limit;for(const q of candidates.slice(points.length>=2?1:0)){const d=Math.hypot(q.x-p.x,q.y-p.y);if(d<dist){best=q;dist=d;}}return best;};
