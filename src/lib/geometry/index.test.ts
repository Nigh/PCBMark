import { describe,it,expect } from 'vitest';
import { calloutPath, documentToScreen, getAnnotationBounds, getDocumentBounds, groupBracket, labelRect, normalizeRect, pinCells, screenToDocument, snapPoint, snapSeriesPoint, zoomAtPoint } from './index';

describe('editor geometry',()=>{
  it('normalizes drags in either direction and converts coordinates',()=>{expect(normalizeRect({x:9,y:7},{x:2,y:1})).toEqual({x:2,y:1,width:7,height:6});const v={x:30,y:-4,zoom:2};expect(screenToDocument(documentToScreen({x:-3,y:9},v),v)).toEqual({x:-3,y:9});});
  it('keeps the zoom anchor fixed',()=>{const z=zoomAtPoint({x:5,y:8,zoom:1},{x:100,y:90},2);expect(z).toEqual({x:-90,y:-74,zoom:2});});
  it('builds all four bracket directions',()=>{const r={x:0,y:0,width:50,height:20};expect(groupBracket(r,'Top')).toContain('H 50');expect(groupBracket(r,'Bottom')).toContain('V 38');expect(groupBracket(r,'Left')).toContain('V 20');expect(groupBracket(r,'Right')).toContain('V 20');});
  it('uses diagonal and axis-aligned callout segments',()=>{expect(calloutPath({x:0,y:0},{x:100,y:40})).toBe('M 0 0 L 40 40 L 100 40');expect(calloutPath({x:10,y:10},{x:10,y:60})).toBe('M 10 10 L 10 60');expect(calloutPath({x:0,y:0},{x:0,y:0})).toBe('M 0 0');});
  it('extends even spacing after two confirmed placements',()=>{expect(snapSeriesPoint({x:29,y:11},[{x:10,y:10},{x:20,y:10}],1)).toEqual({x:30,y:10});expect(snapSeriesPoint({x:29,y:11},[{x:10,y:10},{x:20,y:10}],1,true)).toEqual({x:29,y:11});});
  it('snaps within a screen-space threshold and includes negative content bounds',()=>{expect(snapPoint({x:19,y:9},[{x:20,y:20}],1)).toEqual({x:20,y:9});expect(snapPoint({x:19,y:9},[{x:20,y:20}],1,true)).toEqual({x:19,y:9});expect(getDocumentBounds([],100,50,0)).toEqual({x:0,y:0,width:100,height:50});});
});

describe('annotation layout',()=>{
  it('keeps pin labels compact, filters blank rows, and aligns side text away from brackets',async()=>{
    const rect={x:100,y:50,width:360,height:120};
    const top=pinCells(['GND','','CAN_L','  ','CAN_H'],rect,'Top',18);
    expect(top).toHaveLength(3);
    expect(top[1].x).toBeGreaterThan(top[0].x);
    expect(top[2].x-top[1].x).toBeLessThan(100);
    const left=pinCells(['A','','B'],rect,'Left',18);
    expect(left).toHaveLength(2);
    expect(left.every(cell=>cell.anchor==='end'&&cell.textX<rect.x)).toBe(true);
    const right=pinCells(['A','B'],rect,'Right',18);
    expect(right.every(cell=>cell.anchor==='start'&&cell.textX>rect.x+rect.width)).toBe(true);
  });
  it('connects callouts to the nearest label edge and box corner',async()=>{
    const {calloutCorner,calloutLabelEdge}=await import('./index');
    const rect={x:10,y:20,width:100,height:60};
    expect(calloutCorner(rect,{x:180,y:0})).toEqual({x:110,y:20});
    const edge=calloutLabelEdge({x:0,y:0},{x:100,y:50},'LABEL',16);
    expect(edge.x).toBeLessThan(100);
    expect(edge.y).toBeGreaterThan(30);
  });
  it('uses uniform joined pin boxes and keeps top boxes clear of the bracket',()=>{
    const rect={x:100,y:50,width:360,height:120},left=pinCells(['A','CAN_H'],rect,'Left',18,0),top=pinCells(['A','CAN_H'],rect,'Top',18,0);
    expect(left[0].width).toBe(left[1].width);
    expect(left[0].x+left[0].width-left[0].textX).toBeCloseTo(18*.32);
    expect(left[0].width).toBeCloseTo('CAN_H'.length*18*.64+18*.64);
    expect(top[0].width).toBe(top[1].width);
    expect(top[0].x+top[0].width).toBe(top[1].x);
    expect(top[0].y+top[0].height).toBeLessThan(rect.y-18);
  });
  it('bounds callouts from visible geometry and keeps text padding asymmetric',()=>{
    const base={id:'c',kind:'Callout' as const,x:20,y:30,text:'MCU',size:18,color:'#fff',fill:'none',stroke:'none',rect:{x:0,y:0,width:900,height:700},anchor:{x:20,y:30},label:{x:160,y:80},style:'Point'};
    const point=getAnnotationBounds(base);
    expect(point.width).toBeLessThan(200);
    expect(point.height).toBeLessThan(120);
    const boxed=getAnnotationBounds({...base,style:'Boxed'});
    expect(boxed.width).toBeGreaterThan(900);
    const padded=labelRect('MCU',10,30,18,{top:1,right:2,bottom:3,left:4});
    expect(padded).toMatchObject({x:6,y:14.24,width:39.48});
    expect(padded.height).toBeCloseTo(25.6);
    const tight=labelRect('MCU',10,30,18,{top:-100,right:-100,bottom:-100,left:-100});
    expect(tight.width).toBe(0);
    expect(tight.height).toBe(0);
  });
});
