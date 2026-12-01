import type { Point, Rect, Base, Direction } from '../annotations/types';
export const normalizeRect = (a: Point, b: Point): Rect => ({ x: Math.min(a.x,b.x), y: Math.min(a.y,b.y), width: Math.abs(b.x-a.x), height: Math.abs(b.y-a.y) });
export const screenToDocument = (p: Point, view: {x:number;y:number;zoom:number}): Point => ({ x:(p.x-view.x)/view.zoom, y:(p.y-view.y)/view.zoom });
export const documentToScreen = (p: Point, view: {x:number;y:number;zoom:number}): Point => ({ x:p.x*view.zoom+view.x, y:p.y*view.zoom+view.y });
export const zoomAtPoint = (view: {x:number;y:number;zoom:number}, p: Point, factor:number) => { const zoom=Math.max(.08,Math.min(8,view.zoom*factor)); return {x:p.x-(p.x-view.x)*zoom/view.zoom,y:p.y-(p.y-view.y)*zoom/view.zoom,zoom}; };
export const groupBracket = (r: Rect, d: Direction, offset=18, cap=10) => d==='Top'?`M ${r.x} ${r.y-offset+cap} V ${r.y-offset} H ${r.x+r.width} V ${r.y-offset+cap}`:d==='Bottom'?`M ${r.x} ${r.y+r.height+offset-cap} V ${r.y+r.height+offset} H ${r.x+r.width} V ${r.y+r.height+offset-cap}`:d==='Left'?`M ${r.x-offset+cap} ${r.y} H ${r.x-offset} V ${r.y+r.height} H ${r.x-offset+cap}`:`M ${r.x+r.width+offset-cap} ${r.y} H ${r.x+r.width+offset} V ${r.y+r.height} H ${r.x+r.width+offset-cap}`;
export type PinCell = { text: string; x: number; y: number; width: number; height: number; textX: number; textY: number; anchor: 'start' | 'middle' | 'end' };
export const pinCells = (pins: string[], r: Rect, d: Direction, size: number, gap=10): PinCell[] => {
  const clean = pins.map(text => text.trim()).filter(Boolean);
  const vertical = d === 'Left' || d === 'Right';
  if (vertical) {
    const height = Math.max(size * 1.5, size + gap);
    const x = d === 'Left' ? r.x - 32 : r.x + r.width + 32;
    const anchor = d === 'Left' ? 'end' : 'start';
    const total = clean.length * height;
    const top = r.y + r.height / 2 - total / 2;
    return clean.map((text, i) => ({ text, x, y: top + i * height, width: Math.max(24, text.length * size * .64), height, textX: x, textY: top + i * height + height * .72, anchor }));
  }
  const widths = clean.map(text => Math.max(size * 1.8, text.length * size * .64 + 16));
  const total = widths.reduce((sum, width) => sum + width, 0) + Math.max(0, clean.length - 1) * gap;
  let left = r.x + r.width / 2 - total / 2;
  const y = d === 'Top' ? r.y - 48 : r.y + r.height + 24;
  return clean.map((text, i) => {
    const width = widths[i];
    const cell = { text, x: left, y, width, height: size + 14, textX: left + width / 2, textY: y + size, anchor: 'middle' as const };
    left += width + gap;
    return cell;
  });
};
export const calloutCorner = (r: Rect, p: Point): Point => [
  { x: r.x, y: r.y }, { x: r.x + r.width, y: r.y },
  { x: r.x + r.width, y: r.y + r.height }, { x: r.x, y: r.y + r.height }
].reduce((best, q) => Math.hypot(q.x - p.x, q.y - p.y) < Math.hypot(best.x - p.x, best.y - p.y) ? q : best);
export const calloutLabelEdge = (from: Point, label: Point, text: string, size: number, padding=4): Point => {
  const w=Math.max(size,text.length*size*.62)+padding*2,h=size*1.25+padding*2,cx=label.x+w/2-padding,cy=label.y-size*.55;
  const dx=from.x-cx,dy=from.y-cy;
  if(!dx&&!dy)return{x:label.x,y:label.y-size*.55};
  const t=Math.min(dx===0?Infinity:(w/2)/Math.abs(dx),dy===0?Infinity:(h/2)/Math.abs(dy));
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
export const getAnnotationBounds=(a:Base):Rect=>{const pad=Math.max(2,a.size*.12+2), textW=Math.max(1,...a.text.split('\n').map(s=>s.length))*a.size*.72, textH=a.size*1.25*Math.max(1,a.text.split('\n').length);let b:Rect={x:a.x,y:a.y-a.size,width:textW,height:textH};if(a.kind==='Number')b={x:a.x-a.size,y:a.y-a.size,width:a.size*2,height:a.size*2};if(a.rect){const r=a.rect;b={x:r.x,y:r.y,width:r.width,height:r.height};if(a.kind==='Group'||a.kind==='Pinout'){const d=a.direction??'Bottom',cells=pinCells(a.pins??[],r,d,a.size),lx=d==='Left'?r.x-30:d==='Right'?r.x+r.width+30:r.x+r.width/2,vertical=d==='Left'||d==='Right',nameY=vertical?(cells[0]?.textY??r.y)-a.size-8:d==='Top'?r.y-a.size*3-16:r.y+r.height+a.size*3+20,nameX=vertical&&d==='Left'?lx-textW:vertical?lx:lx-textW/2;const extents=[b,...cells.map(c=>({x:a.pinStyle==='boxes'?c.x:c.textX-(c.anchor==='end'?c.width:c.anchor==='middle'?c.width/2:0),y:a.pinStyle==='boxes'?c.y:c.textY-a.size,width:c.width,height:a.pinStyle==='boxes'?c.height:a.size*1.4})),{x:nameX,y:nameY-a.size,width:textW,height:a.size*1.5}];const x=Math.min(...extents.map(q=>q.x)),y=Math.min(...extents.map(q=>q.y)),right=Math.max(...extents.map(q=>q.x+q.width)),bottom=Math.max(...extents.map(q=>q.y+q.height));b={x,y,width:right-x,height:bottom-y};}}if(a.kind==='Callout'){const q=a.anchor??{x:a.x,y:a.y},l=a.label??{x:a.x+80,y:a.y-30};const points=[q,l,...(a.rect?[{x:a.rect.x,y:a.rect.y},{x:a.rect.x+a.rect.width,y:a.rect.y+a.rect.height}]:[])];const x=Math.min(...points.map(p=>p.x)),y=Math.min(...points.map(p=>p.y)),right=Math.max(...points.map(p=>p.x+textW)),bottom=Math.max(...points.map(p=>p.y+textH));b={x,y,width:right-x,height:bottom-y};}return{x:b.x-pad,y:b.y-pad,width:b.width+pad*2,height:b.height+pad*2};};
export const getDocumentBounds=(items:Base[],width:number,height:number,padding=20):Rect=>{const bs=[{x:0,y:0,width,height},...items.map(getAnnotationBounds)];const x=Math.min(...bs.map(b=>b.x))-padding,y=Math.min(...bs.map(b=>b.y))-padding;const right=Math.max(...bs.map(b=>b.x+b.width))+padding,bottom=Math.max(...bs.map(b=>b.y+b.height))+padding;return{x,y,width:right-x,height:bottom-y};};
export const snapPoint=(p:Point,points:Point[],zoom:number,alt=false,threshold=8)=>{if(alt)return p;let best=p,dist=threshold/zoom;for(const q of points){for(const c of [{x:q.x,y:p.y},{x:p.x,y:q.y}]){const d=Math.hypot(c.x-p.x,c.y-p.y);if(d<dist){best=c;dist=d;}}}return best;};

export const snapSeriesPoint=(p:Point,points:Point[],zoom:number,alt=false,threshold=8):Point=>{if(alt||!points.length)return p;const candidates:Point[]=[];if(points.length>=2){const a=points.at(-2)!,b=points.at(-1)!;candidates.push({x:b.x+(b.x-a.x),y:b.y+(b.y-a.y)});}const aligned=snapPoint(p,points,zoom,false,threshold);if(aligned.x!==p.x||aligned.y!==p.y)candidates.push(aligned);const limit=threshold/zoom;if(points.length>=2&&Math.hypot(candidates[0].x-p.x,candidates[0].y-p.y)<limit)return candidates[0];let best=p,dist=limit;for(const q of candidates.slice(points.length>=2?1:0)){const d=Math.hypot(q.x-p.x,q.y-p.y);if(d<dist){best=q;dist=d;}}return best;};
