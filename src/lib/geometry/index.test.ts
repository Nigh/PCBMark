import { describe,it,expect } from 'vitest';
import { calloutPath, documentToScreen, getDocumentBounds, groupBracket, normalizeRect, screenToDocument, snapPoint, snapSeriesPoint, zoomAtPoint } from './index';

describe('editor geometry',()=>{
  it('normalizes drags in either direction and converts coordinates',()=>{expect(normalizeRect({x:9,y:7},{x:2,y:1})).toEqual({x:2,y:1,width:7,height:6});const v={x:30,y:-4,zoom:2};expect(screenToDocument(documentToScreen({x:-3,y:9},v),v)).toEqual({x:-3,y:9});});
  it('keeps the zoom anchor fixed',()=>{const z=zoomAtPoint({x:5,y:8,zoom:1},{x:100,y:90},2);expect(z).toEqual({x:-90,y:-74,zoom:2});});
  it('builds all four bracket directions',()=>{const r={x:0,y:0,width:50,height:20};expect(groupBracket(r,'Top')).toContain('H 50');expect(groupBracket(r,'Bottom')).toContain('V 38');expect(groupBracket(r,'Left')).toContain('V 20');expect(groupBracket(r,'Right')).toContain('V 20');});
  it('uses diagonal and axis-aligned callout segments',()=>{expect(calloutPath({x:0,y:0},{x:100,y:40})).toBe('M 0 0 L 40 40 L 100 40');expect(calloutPath({x:10,y:10},{x:10,y:60})).toBe('M 10 10 L 10 60');expect(calloutPath({x:0,y:0},{x:0,y:0})).toBe('M 0 0');});
  it('extends even spacing after two confirmed placements',()=>{expect(snapSeriesPoint({x:29,y:11},[{x:10,y:10},{x:20,y:10}],1)).toEqual({x:30,y:10});expect(snapSeriesPoint({x:29,y:11},[{x:10,y:10},{x:20,y:10}],1,true)).toEqual({x:29,y:11});});
  it('snaps within a screen-space threshold and includes negative content bounds',()=>{expect(snapPoint({x:19,y:9},[{x:20,y:20}],1)).toEqual({x:20,y:9});expect(snapPoint({x:19,y:9},[{x:20,y:20}],1,true)).toEqual({x:19,y:9});expect(getDocumentBounds([],100,50,0)).toEqual({x:0,y:0,width:100,height:50});});
});
