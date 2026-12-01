<script lang="ts">
  import { onMount, tick } from 'svelte';
  import type { Base, BoardProject, Direction, Point, Rect } from './lib/annotations/types';
  import { calloutCorner, calloutLabelEdge, documentToScreen, getAnnotationBounds, getDocumentBounds, normalizeRect, pinCells, screenToDocument, snapSeriesPoint, wrapText, zoomAtPoint } from './lib/geometry';
  import { loadProject, saveProject } from './lib/storage/db';
  import { exportPng } from './lib/export/png';
  let project: BoardProject = { schemaVersion:1, name:'Untitled board', image:null, imageName:'', width:0, height:0, annotations:[] };
  let view={x:0,y:0,zoom:1}, screen={w:900,h:600}, state='idle', menu:Point|null=null, region:Rect|null=null, pointer:Point={x:0,y:0}, selected:string[]=[];
  let theme='xianii', busy=false, message='', inputEditActive=false, hoveredKind=-1, exportDialog:HTMLDialogElement, exportScale=1, exportPadding=24, exportName='boardmark', numberNext=1, seriesBuffer='', seriesTyping=false, seriesPoints:Point[]=[], activeSeries=false, draftId='';
  let drag:{kind:string;start:Point;origin:Point;id?:string;seed?:Base}|null=null, spaceHeld=false, altHeld=false, history:BoardProject[]=[], future:BoardProject[]=[], svg:SVGSVGElement, fileInput:HTMLInputElement, inspectorInput:HTMLTextAreaElement, numberInputEl:HTMLInputElement, groupInput:HTMLInputElement, imageUrl='', lastImage:Blob|null=null;
  $: current=project.annotations.find(a=>a.id===selected[0]);
  $: if(project.image!==lastImage){if(imageUrl)URL.revokeObjectURL(imageUrl);lastImage=project.image;imageUrl=project.image?URL.createObjectURL(project.image):'';}
  $: previewPoint=activeSeries?snapSeriesPoint(pointer,seriesPoints,view.zoom,altHeld):pointer;
  $: usedColors=[...new Set(project.annotations.flatMap(a=>[a.color,a.fill,a.stroke,a.outlineColor]).filter((c):c is string=>!!c&&/^#[\da-f]{6}$/i.test(c)))];
  const radialKinds=['Text','Pinout','Group','Callout','Number'];

  const dirs:Direction[]=['Top','Right','Bottom','Left'];
  onMount(()=>{void restore();resize();const observer=new ResizeObserver(resize);observer.observe(svg);window.addEventListener('resize',resize);const themeSaved=localStorage.getItem('boardmark-theme');if(themeSaved){theme=themeSaved;document.documentElement.dataset.theme=theme;}return()=>{observer.disconnect();window.removeEventListener('resize',resize);}});
  async function restore(){try{const saved=await loadProject();if(saved)project=saved;}catch{message='Local storage is unavailable.'}}
  function resize(){const r=svg?.getBoundingClientRect();if(r)screen={w:r.width,h:r.height};}
  function saveHistory(){history=[...history.slice(-79),structuredClone(project)];future=[];}
  let saveTimer:number;
  $: { clearTimeout(saveTimer); saveTimer=window.setTimeout(()=>{saveProject(project).catch(()=>message='Unable to save locally. Export a project file to keep your work.');},350); }
  function local(e:PointerEvent|WheelEvent){const b=svg.getBoundingClientRect();return{x:e.clientX-b.left,y:e.clientY-b.top};}
  function doc(e:PointerEvent|WheelEvent){return screenToDocument(local(e),view);}
  function uid(){return crypto.randomUUID();}
  function hit(p:Point){return [...project.annotations].reverse().find(a=>{const b=getAnnotationBounds(a);return p.x>=b.x&&p.x<=b.x+b.width&&p.y>=b.y&&p.y<=b.y+b.height;});}
  function polar(radius:number,angle:number){const radians=angle*Math.PI/180;return{x:116+Math.cos(radians)*radius,y:116+Math.sin(radians)*radius};}
  function sectorPath(i:number){const start=-126+i*72,end=start+72,a=polar(112,start),b=polar(112,end),c=polar(40,end),d=polar(40,start);return `M ${a.x} ${a.y} A 112 112 0 0 1 ${b.x} ${b.y} L ${c.x} ${c.y} A 40 40 0 0 0 ${d.x} ${d.y} Z`;}
  function sectorLabel(i:number){return polar(76,-90+i*72);}
  function directionPath(d:Direction){return d==='Top'?'M8 14V2m-5 5 5-5 5 5':d==='Right'?'M2 8h12M9 3l5 5-5 5':d==='Bottom'?'M8 2v12m-5-5 5 5 5-5':'M14 8H2m5-5L2 8l5 5';}
  function chooseOnKey(e:KeyboardEvent,kind:string){if(e.key==='Enter'||e.key===' '){e.preventDefault();void choose(kind);}}
  function directionControls():Partial<Record<Direction,{left:number;top:number}>>{if(!current?.rect)return{};const r=current.rect,left=Math.max(70,Math.min(screen.w-70,(r.x+r.width/2)*view.zoom+view.x)),top=Math.max(22,Math.min(screen.h-22,(r.y+r.height)*view.zoom+view.y+28));return{Top:{left:left-54,top},Right:{left:left-18,top},Bottom:{left:left+18,top},Left:{left:left+54,top}};}
  function pointerDown(e:PointerEvent){if(menu){cancel();return;}if(activeSeries||state==='placing-callout')return;if(e.button===1||spaceHeld){state='panning';drag={kind:'pan',start:local(e),origin:{x:view.x,y:view.y}};svg.setPointerCapture(e.pointerId);return;}const p=doc(e),found=e.shiftKey?undefined:hit(p);if(found){if(e.shiftKey)selected=selected.includes(found.id)?selected.filter(x=>x!==found.id):[...selected,found.id];else if(!selected.includes(found.id))selected=[found.id];if(found.kind==='Callout'&&calloutLabelHit(found,p)){saveHistory();drag={kind:'move-label',start:p,origin:found.label??{x:found.x+100,y:found.y-60},id:found.id,seed:structuredClone(found)};}else{const b={x:found.x,y:found.y};saveHistory();drag={kind:'move',start:p,origin:b,id:found.id,seed:structuredClone(found)};}state='dragging-annotation';}else{if(!e.shiftKey)selected=[];drag={kind:'select',start:p,origin:p};region={x:p.x,y:p.y,width:0,height:0};state='selecting-region';}svg.setPointerCapture(e.pointerId);}
  function calloutLabelHit(a:Base,p:Point){const label=a.label??{x:a.x+100,y:a.y-60},w=Math.max(28,a.text.length*a.size*.72);return p.x>=label.x-8&&p.x<=label.x+w+8&&p.y>=label.y-a.size-8&&p.y<=label.y+a.size*.4+8;}
  function pointerMove(e:PointerEvent){pointer=doc(e);if(!drag)return;const p=doc(e);if(drag.kind==='pan'){const q=local(e);view={...view,x:drag.origin.x+q.x-drag.start.x,y:drag.origin.y+q.y-drag.start.y};}else if(drag.kind==='select'){region=normalizeRect(drag.start,p);}else if(drag.kind==='move'&&drag.id){const dx=p.x-drag.start.x,dy=p.y-drag.start.y;project={...project,annotations:project.annotations.map(a=>a.id===drag!.id?move(drag!.seed!,dx,dy):a)};}else if(drag.kind==='move-label'&&drag.id){const dx=p.x-drag.start.x,dy=p.y-drag.start.y;project={...project,annotations:project.annotations.map(a=>a.id===drag!.id?{...drag!.seed!,label:{x:drag!.origin.x+dx,y:drag!.origin.y+dy}}:a)};}}
  function move(a:Base,dx:number,dy:number):Base{return{...a,x:a.x+dx,y:a.y+dy,rect:a.rect?{...a.rect,x:a.rect.x+dx,y:a.rect.y+dy}:undefined,anchor:a.anchor?{x:a.anchor.x+dx,y:a.anchor.y+dy}:undefined,label:a.label?{x:a.label.x+dx,y:a.label.y+dy}:undefined};}
  function pointerUp(e:PointerEvent){if(!drag){canvasClick(e);return;}const d=drag;drag=null;if(d.kind==='select'){const r=region;if(r&&r.width>4&&r.height>4){saveHistory();state='choosing-annotation-type';const c=documentToScreen({x:r.x+r.width/2,y:r.y+r.height/2},view);menu={x:Math.max(124,Math.min(screen.w-124,c.x)),y:Math.max(124,Math.min(screen.h-124,c.y))};}else state='idle';}else if(d.kind==='move'||d.kind==='move-label'){state='idle';}}
  function lostCapture(){if(drag)cancel();}
  function cancel(){state='idle';menu=null;region=null;activeSeries=false;seriesBuffer='';seriesTyping=false;seriesPoints=[];drag=null;}
  async function choose(kind:string){if(!region)return;const r=region,cx=r.x+r.width/2,cy=r.y+r.height/2;menu=null;hoveredKind=-1;state='idle';let a:Base={id:uid(),kind:kind as Base['kind'],x:kind==='Text'?r.x+8:cx,y:kind==='Text'?r.y+8:cy,text:kind==='Text'?'Label':kind==='Number'?'1':'',size:kind==='Number'?22:18,color:'#ffffff',fill:kind==='Number'?'#111111':'none',stroke:'none',outlineMode:'none',outlineColor:'#000000',outlineWidth:3,rect:{...r},pins:[],direction:'Bottom',pinStyle:'plain'};
    if(kind==='Callout'){saveHistory();a.style='Point';a.anchor={x:cx,y:cy};a.label={x:cx+100,y:cy-60};state='placing-callout';project={...project,annotations:[...project.annotations,a]};selected=[a.id];draftId=a.id;region=null;return;}
    if(kind==='Group'||kind==='Pinout'){saveHistory();state='choosing-direction';project={...project,annotations:[...project.annotations,a]};selected=[a.id];draftId=a.id;region=null;return;}
    saveHistory();project={...project,annotations:[...project.annotations,a]};selected=[a.id];region=null;if(kind==='Number'){numberNext=2;state='placing-number-series';await focus();}else{state='editing-annotation';await focus();}}
  async function focus(){await tick();const input=current?.kind==='Number'?numberInputEl:current?.kind==='Group'||current?.kind==='Pinout'?groupInput:inspectorInput;input?.focus();input?.select();}
  function direction(d:Direction){const a=project.annotations.find(x=>x.id===draftId);if(a){saveHistory();project={...project,annotations:project.annotations.map(x=>x.id===draftId?{...x,direction:d}:x)};}state='editing-annotation';focus();}
  function patch(p:Partial<Base>){if(!current)return;saveHistory();project={...project,annotations:project.annotations.map(a=>a.id===current!.id?{...a,...p}:a)};}
  function labelText(a:Base){const r=a.rect;return wrapText(a.text,Math.max(1,(r?.width??Math.max(120,a.text.length*a.size*.7))-16),a.size);}
  function calloutStart(a:Base){const label=a.label??{x:a.x+100,y:a.y-60};return a.style==='Boxed'&&a.rect?calloutCorner(a.rect,label):a.anchor??{x:a.x,y:a.y};}
  function calloutEnd(a:Base){const label=a.label??{x:a.x+100,y:a.y-60};return calloutLabelEdge(calloutStart(a),label,a.text,a.size);}
  function chooseDirection(d:Direction){if(current){saveHistory();project={...project,annotations:project.annotations.map(a=>a.id===current!.id?{...a,direction:d}:a)};}state='editing-annotation';}
  function beginInputEdit(){inputEditActive=false;}
  function setText(text:string){if(!current)return;if(!inputEditActive){saveHistory();inputEditActive=true;}project={...project,annotations:project.annotations.map(a=>a.id===current!.id?{...a,text}:a)};}
  function startNumberSeries(){if(!current)return;activeSeries=true;state='placing-number-series';numberNext=Number(current.text||0)+1;seriesPoints=[{x:current.x,y:current.y}];seriesBuffer='';seriesTyping=false;numberInputEl?.blur();}
  function numberInput(e:KeyboardEvent){if(e.key==='Enter'){e.preventDefault();e.stopPropagation();startNumberSeries();} }
  function canvasClick(e:PointerEvent){if(state==='placing-callout'&&draftId){const a=project.annotations.find(a=>a.id===draftId);if(a){saveHistory();project={...project,annotations:project.annotations.map(x=>x.id===draftId?{...x,label:doc(e)}:x)};}state='editing-annotation';focus();return;}if(activeSeries&&current){const p=snapSeriesPoint(doc(e),seriesPoints,view.zoom,e.altKey);saveHistory();const n:Base={...current,id:uid(),x:p.x,y:p.y,text:String(numberNext),rect:undefined};project={...project,annotations:[...project.annotations,n]};seriesPoints=[...seriesPoints,{x:p.x,y:p.y}];numberNext++;seriesBuffer='';seriesTyping=false;selected=[n.id];}}
  function wheel(e:WheelEvent){e.preventDefault();view=zoomAtPoint(view,local(e),e.deltaY<0?1.1:.9);}
  function fit(){if(!project.width)return;view={x:(screen.w-project.width*.85)/2,y:(screen.h-project.height*.85)/2,zoom:Math.min(screen.w/project.width,screen.h/project.height)*.85};}
  async function importImage(file?:File){if(!file)return;if(!/^image\/(png|jpeg|webp)$/.test(file.type)){message='Choose a PNG, JPEG, or WebP image.';return;}try{const u=URL.createObjectURL(file),im=new Image();im.src=u;await im.decode();URL.revokeObjectURL(u);saveHistory();project={...project,name:file.name.replace(/\.[^.]+$/,''),image:file,imageName:file.name,width:im.naturalWidth,height:im.naturalHeight};view={x:60,y:50,zoom:Math.min((screen.w-120)/im.naturalWidth,(screen.h-100)/im.naturalHeight,1)};message='';}catch{message='This image could not be decoded.'}}
  async function paste(e:ClipboardEvent){const f=[...(e.clipboardData?.items??[])].find(i=>i.type.startsWith('image/'))?.getAsFile();if(f)await importImage(f);}
  function undo(){if(!history.length)return;future=[structuredClone(project),...future];project=history.at(-1)!;history=history.slice(0,-1);selected=[];}
  function redo(){if(!future.length)return;history=[...history,structuredClone(project)];project=future[0];future=future.slice(1);}
  function keydown(e:KeyboardEvent){if(e.code==='Space'){spaceHeld=true;return;}if(e.key==='Alt'){altHeld=true;return;}if(e.key==='Escape'){if(menu||activeSeries||state!=='idle'){e.preventDefault();cancel();return;}}if(activeSeries){if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='z'){e.preventDefault();e.shiftKey?redo():undo();return;}if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='y'){e.preventDefault();redo();return;}if(/^\d$/.test(e.key)){e.preventDefault();seriesBuffer=seriesTyping?seriesBuffer+e.key:e.key;seriesTyping=true;numberNext=Number(seriesBuffer);return;}if(e.key==='Backspace'){e.preventDefault();if(seriesTyping){seriesBuffer=seriesBuffer.slice(0,-1);numberNext=Number(seriesBuffer||0);}return;}if(e.key==='Enter'){e.preventDefault();seriesBuffer='';seriesTyping=false;return;}if(e.key==='Delete'){e.preventDefault();return;}return;}const target=e.target as HTMLElement;if(/INPUT|TEXTAREA|SELECT/.test(target.tagName)||target.isContentEditable)return;if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='z'){e.preventDefault();e.shiftKey?redo():undo();}else if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='y'){e.preventDefault();redo();}else if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='o'){e.preventDefault();fileInput.click();}else if(e.key==='Delete'||e.key==='Backspace'){saveHistory();project={...project,annotations:project.annotations.filter(a=>!selected.includes(a.id))};selected=[];}else if(e.key==='f'||e.key==='F')fit();}
  function keyup(e:KeyboardEvent){if(e.code==='Space')spaceHeld=false;if(e.key==='Alt')altHeld=false;}
  function toggleTheme(){theme=theme==='xianii'?'xianii-light':'xianii';document.documentElement.dataset.theme=theme;localStorage.setItem('boardmark-theme',theme);}
  function openExport(){exportName=project.name||'boardmark';exportDialog.showModal();}
  function exportSize(){const b=getDocumentBounds(project.annotations,project.width,project.height,exportPadding);return `${Math.ceil(b.width*exportScale)} × ${Math.ceil(b.height*exportScale)} px`;}
  async function png(){try{busy=true;const blob=await exportPng(project,exportScale,exportPadding);download(blob,`${exportName||project.name||'boardmark'}.png`);exportDialog.close();}catch(e){message=e instanceof Error?e.message:'PNG export failed.'}finally{busy=false;}}
  function download(blob:Blob,name:string){const u=URL.createObjectURL(blob),a=document.createElement('a');a.href=u;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(u),500);}
  async function saveFile(){const image=project.image?await new Promise<string>((resolve,reject)=>{const r=new FileReader();r.onload=()=>resolve(String(r.result));r.onerror=()=>reject(r.error);r.readAsDataURL(project.image!)}):null;download(new Blob([JSON.stringify({...project,image},null,2)],{type:'application/json'}),`${project.name||'boardmark'}.boardmark`);}
  async function openProject(file?:File){if(!file)return;try{const data=JSON.parse(await file.text());if(data.schemaVersion!==1||!Array.isArray(data.annotations)||typeof data.width!=='number')throw Error('Unsupported or invalid project file.');data.image=data.image?(typeof data.image==='string'&&/^data:image\/(png|jpeg|webp);base64,/.test(data.image)?await (await fetch(data.image)).blob():(()=>{throw Error('Project image data is invalid.')})()):null;saveHistory();project=data;}catch(e){message=e instanceof Error?e.message:'Invalid project file.'}}
  function updateField(e:Event,key:keyof Base){const value=(e.currentTarget as HTMLInputElement).value;project={...project,annotations:project.annotations.map(a=>a.id===current?.id?{...a,[key]:key==='size'?Number(value):value}:a)};}
</script>
<svelte:window onkeydown={keydown} onkeyup={keyup} onpaste={paste} onblur={()=>{if(state==='selecting-region')cancel();}} />
<header class="topbar">
  <div class="brand"><span class="mark">B</span><strong>BoardMark</strong><span class="divider"></span><span class="project-name">{project.name}</span></div>
  <div class="actions">
    <button title="New project" aria-label="New project" onclick={()=>{saveHistory();project={schemaVersion:1,name:'Untitled board',image:null,imageName:'',width:0,height:0,annotations:[]};selected=[]}}>＋</button>
    <button title="Open project" aria-label="Open project" onclick={()=>document.getElementById('project-file')?.click()}>Open</button>
    <button class="primary" onclick={()=>fileInput.click()}>Import image</button>
    <button title="Save project file" aria-label="Save project file" onclick={saveFile}>Save</button>
    <span class="divider"></span>
    <button title="Undo (Ctrl+Z)" aria-label="Undo" disabled={!history.length} onclick={undo}>↶</button><button title="Redo (Ctrl+Shift+Z)" aria-label="Redo" disabled={!future.length} onclick={redo}>↷</button>
    <span class="divider"></span><button onclick={fit}>Fit</button><span class="zoom">{Math.round(view.zoom*100)}%</span><button aria-label="Export PNG" class="export" onclick={openExport} disabled={!project.width||busy}>{busy?'Exporting…':'Export PNG'}</button><button aria-label="Toggle theme" onclick={toggleTheme}>{theme==='xianii'?'☼':'◐'}</button>
  </div>
  <input bind:this={fileInput} hidden type="file" accept="image/png,image/jpeg,image/webp" onchange={e=>importImage(e.currentTarget.files?.[0])} />
  <input id="project-file" hidden type="file" accept=".boardmark,application/json" onchange={e=>openProject(e.currentTarget.files?.[0])} />
</header>
<main class="workspace">
  <div class="canvas-wrap" class:has-inspector={!!current}>
    <div class="canvas-grid"></div>
    <svg bind:this={svg} class="canvas" ondragover={e=>e.preventDefault()} ondrop={e=>{e.preventDefault();void importImage(e.dataTransfer?.files[0])}} onpointerdown={pointerDown} onpointermove={pointerMove} onpointerup={pointerUp} onpointercancel={cancel} onlostpointercapture={lostCapture}  onwheel={wheel} role="application" aria-label="PCB annotation canvas">
      <g transform={`translate(${view.x} ${view.y}) scale(${view.zoom})`}>
        {#if project.image}<image href={imageUrl} x="0" y="0" width={project.width} height={project.height} preserveAspectRatio="none" />{/if}
        {#each project.annotations as a (a.id)}
          {@const outline=a.outlineColor??'#000000'}
          {@const glow=a.outlineMode==='glow'?`drop-shadow(0 0 ${a.outlineWidth??3}px ${outline})`:''}
          <g style:filter={glow}>
            {#if a.kind==='Text'}
              {@const r=a.rect??{x:a.x,y:a.y,width:Math.max(120,a.text.length*a.size*.7),height:a.size*3}}
              {@const lines=labelText(a)}
              <defs><clipPath id={`clip-${a.id}`}><rect x={r.x} y={r.y} width={r.width} height={r.height}/></clipPath></defs>
              <text x={r.x+8} y={r.y+a.size+4} clip-path={`url(#clip-${a.id})`} fill={a.color} font-size={a.size} stroke={a.outlineMode==='stroke'?outline:a.stroke} stroke-width={a.outlineMode==='stroke'?(a.outlineWidth??3):a.stroke==='none'?0:2} paint-order="stroke fill" font-family="var(--font-sans)">{#each lines as line,i}<tspan x={r.x+8} dy={i===0?0:a.size*1.2}>{line}</tspan>{/each}</text>
            {:else if a.kind==='Number'}
              <circle cx={a.x} cy={a.y} r={a.size} fill={a.fill} stroke={a.outlineMode==='stroke'?outline:'none'} stroke-width={(a.outlineWidth??3)*2}/><text x={a.x} y={a.y+a.size*.34} fill={a.color} stroke={a.outlineMode==='stroke'?outline:'none'} stroke-width={a.outlineMode==='stroke'?(a.outlineWidth??3)*2:0} paint-order="stroke fill" text-anchor="middle" font-weight="700" font-size={a.size}>{a.text}</text>
            {:else if a.kind==='Group'||a.kind==='Pinout'}
              {@const r=a.rect??{x:a.x,y:a.y,width:20,height:20}}
              {@const d=a.direction??'Bottom'}
              {@const vertical=d==='Left'||d==='Right'}
              {@const anchor=d==='Left'?'end':d==='Right'?'start':'middle'}
              {@const labelX=vertical?(d==='Left'?r.x-30:r.x+r.width+30):r.x+r.width/2}
              {@const pins=a.reverse?[...(a.pins??[])].reverse():(a.pins??[])}
              {@const cells=pinCells(pins,r,d,a.size)}
              {@const outlineMode=a.outlineMode??'none'}
              {@const cellEdge=a.outlineColor??'#000000'}
              {@const cellEdgeWidth=a.outlineWidth??3}
              <path d={bracket(r,d)} fill="none" stroke={a.outlineMode==='stroke'?outline:'none'} stroke-width={2+(a.outlineWidth??3)*2}/><path d={bracket(r,d)} fill="none" stroke={a.color} stroke-width="2"/>
              <text x={labelX} y={vertical?(cells[0]?.textY??r.y)-a.size-8:(d==='Top'?r.y-a.size*3-16:r.y+r.height+a.size*3+20)} fill={a.color} text-anchor={anchor} font-size={a.size+2} font-weight="700">{a.text}</text>
              {#each cells as cell,i}
                {@const divider=vertical?`M ${cell.x-2} ${cell.y} H ${cell.x+cell.width+2}`:`M ${cell.x} ${cell.y-2} V ${cell.y+cell.height+2}`}
                {#if a.pinStyle==='boxes'}<rect x={cell.x} y={cell.y} width={cell.width} height={cell.height} fill={a.fill==='none'?'none':a.fill} stroke={a.outlineMode==='stroke'?cellEdge:'none'} stroke-width={1+cellEdgeWidth*2}/><rect x={cell.x} y={cell.y} width={cell.width} height={cell.height} fill={a.fill==='none'?'none':a.fill} stroke={a.color} stroke-width="1"/>{:else if a.pinStyle==='dividers'&&i>0}<path d={divider} fill="none" stroke={a.outlineMode==='stroke'?cellEdge:'none'} stroke-width={1+cellEdgeWidth*2}/><path d={divider} fill="none" stroke={a.color} stroke-width="1"/>{/if}
                <text x={cell.textX} y={cell.textY} fill={a.color} text-anchor={cell.anchor} font-family="monospace" font-size={a.size}>{cell.text}</text>
              {/each}
            {:else if a.kind==='Callout'}
              {@const label=a.label??{x:a.x+100,y:a.y-60}}
              {@const origin=calloutStart(a)}
              {#if a.style==='Boxed'&&a.rect}<rect x={a.rect.x} y={a.rect.y} width={a.rect.width} height={a.rect.height} fill="none" stroke={a.outlineMode==='stroke'?outline:'none'} stroke-width={2+(a.outlineWidth??3)*2}/><rect x={a.rect.x} y={a.rect.y} width={a.rect.width} height={a.rect.height} fill="none" stroke={a.color}/>{/if}
              <path d={callout(origin,calloutLabelEdge(origin,label,a.text,a.size))} fill="none" stroke={a.outlineMode==='stroke'?outline:'none'} stroke-width={2+(a.outlineWidth??3)*2}/><path d={callout(origin,calloutLabelEdge(origin,label,a.text,a.size))} fill="none" stroke={a.color} stroke-width="2"/><circle cx={origin.x} cy={origin.y} r="3" fill={a.color}/><text x={label.x} y={label.y} fill={a.color} font-size={a.size} stroke={a.outlineMode==='stroke'?outline:a.stroke} stroke-width={a.outlineMode==='stroke'?(a.outlineWidth??3):a.stroke==='none'?0:2} paint-order="stroke fill">{a.text}</text>
            {/if}
          </g>
          {#if selected.includes(a.id)}{@const b=getAnnotationBounds(a)}<rect class="selected-bounds" x={b.x} y={b.y} width={b.width} height={b.height} pointer-events="none"/>{/if}
        {/each}
        {#if region}<rect x={region.x} y={region.y} width={region.width} height={region.height} fill="#f58b9b22" stroke="var(--color-primary)" stroke-dasharray="5 4" vector-effect="non-scaling-stroke"/>{/if}
        {#if activeSeries}<circle cx={previewPoint.x} cy={previewPoint.y} r="22" fill="#111" opacity=".85"/><text x={previewPoint.x} y={previewPoint.y+7} fill="white" text-anchor="middle" font-size="22">{numberNext}</text>{/if}
        {#if state==='placing-callout'&&current?.label}<path d={callout(calloutStart(current),pointer)} fill="none" stroke="#fff" stroke-dasharray="4 3"/>{/if}
      </g>
    </svg>
    {#if !project.image}<div class="empty"><div class="empty-icon">⌗</div><h1>Start with a board image</h1><p>Drop a PCB image here, or import a PNG, JPEG, or WebP.</p><button class="primary" onclick={()=>fileInput.click()}>Import image</button><span>Ctrl + V to paste an image</span></div>{/if}
    {#if menu}<div class="radial" style={`left:${menu.x}px;top:${menu.y}px`} aria-label="Annotation types"><button class="radial-dismiss" aria-label="Close annotation menu" onclick={cancel}></button><svg viewBox="0 0 232 232" class="radial-ring" role="group" aria-label="Choose annotation type">{#each radialKinds as kind,i}{@const label=sectorLabel(i)}<g role="button" tabindex="0" aria-label={kind} onkeydown={e=>chooseOnKey(e,kind)} onpointerenter={()=>hoveredKind=i} onpointerleave={()=>hoveredKind=-1} onclick={()=>choose(kind)}><path class="radial-slice" d={sectorPath(i)} fill={hoveredKind===i?'var(--color-interactive-active)':'var(--color-base-100)'}/><g class="radial-glyph" transform={`translate(${label.x} ${label.y-1})`}>{#if i===0}<text text-anchor="middle" y="6">T</text>{:else if i===1}<path d="M-7 -5H7 M-7 0H7 M-7 5H7"/>{:else if i===2}<path d="M-7 -6V6H7 M-4 -2H4"/>{:else if i===3}<path d="M-7 6L6 -7 M0 -7H6V-1"/>{:else}<circle r="8"/><text text-anchor="middle" y="4">1</text>{/if}</g><text x={label.x} y={label.y+17} text-anchor="middle" class="radial-label">{kind}</text></g>{/each}</svg><button class="radial-center" aria-label="Close annotation menu" onclick={cancel}><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 3l10 10M13 3L3 13"/></svg></button></div>{/if}
    {#if current?.kind==='Group'}{@const controls=directionControls()}<div class="direction-orbit">{#each dirs as d}<button class={`direction direction-${d.toLowerCase()} ${current.direction===d?'active':''}`} style={`left:${controls[d]?.left??0}px;top:${controls[d]?.top??0}px`} aria-label={`Set group direction ${d}`} title={d} onclick={()=>chooseDirection(d)}><svg viewBox="0 0 16 16" aria-hidden="true"><path d={directionPath(d)}/></svg></button>{/each}</div>{/if}
    {#if activeSeries}<div class="series-hint">Place {numberNext} <kbd>Enter</kbd> confirm · <kbd>Esc</kbd> finish</div>{/if}
  </div>
  {#if current}<aside class="inspector"><div class="inspector-head"><strong>{current.kind}</strong><button aria-label="Close inspector" onclick={()=>selected=[]}>×</button></div>
    {#if current.kind==='Text'||current.kind==='Callout'}<label>Label<textarea bind:this={inspectorInput} value={current.text} onfocus={beginInputEdit} onblur={()=>inputEditActive=false} oninput={e=>setText(e.currentTarget.value)} rows="2"></textarea></label>{/if}
    {#if current.kind==='Number'}<label>Number<input bind:this={numberInputEl} value={current.text} onfocus={beginInputEdit} onblur={()=>inputEditActive=false} oninput={e=>setText(e.currentTarget.value)} onkeydown={numberInput}/></label><label class="check"><input type="checkbox" checked={current.fill!=='none'} onchange={e=>patch({fill:e.currentTarget.checked?(current?.fill==='none'?'#111111':current?.fill??'#111111'):'none'})}/>Show background</label>{#if current.fill!=='none'}<label>Background color<input aria-label="Background color" type="color" value={current.fill} oninput={e=>patch({fill:e.currentTarget.value})}/></label>{#if usedColors.length}<div class="color-palette" aria-label="Background colors used in project">{#each usedColors as color}<button aria-label={`Use background color ${color}`} title={color} style={`--swatch:${color}`} onclick={()=>patch({fill:color})}></button>{/each}</div>{/if}{/if}{#if !activeSeries}<button onclick={startNumberSeries}>Place series</button>{/if}{/if}
    {#if current.kind==='Group'||current.kind==='Pinout'}<label>{current.kind==='Group'?'Group name':'Interface name'}<input bind:this={groupInput} value={current.text} onfocus={beginInputEdit} onblur={()=>inputEditActive=false} oninput={e=>setText(e.currentTarget.value)}/></label><label>Pins <textarea value={(current.pins??[]).join('\n')} onfocus={beginInputEdit} onblur={()=>inputEditActive=false} oninput={e=>{if(!inputEditActive){saveHistory();inputEditActive=true;}const pins=e.currentTarget.value.split('\n');project={...project,annotations:project.annotations.map(a=>a.id===current?.id?{...a,pins}:a)}}} rows="7" placeholder="One pin per line"></textarea></label><label>Pin layout<select value={current.pinStyle??'plain'} onchange={e=>patch({pinStyle:e.currentTarget.value as Base['pinStyle']})}><option value="plain">Plain</option><option value="boxes">Pin boxes</option><option value="dividers">Separators</option></select></label><label class="check"><input type="checkbox" checked={current.reverse??false} onchange={e=>patch({reverse:e.currentTarget.checked})}/>Reverse order</label>{/if}
    {#if current.kind==='Callout'}<label>Style<select value={current.style} onchange={e=>patch({style:e.currentTarget.value})}><option>Point</option><option>Boxed</option></select></label><button onclick={()=>{saveHistory();project={...project,annotations:project.annotations.map(a=>a.id===current?.id?{...a,label:{x:a.x+100,y:a.y-60}}:a)}}}>Reposition label</button>{/if}
    <div class="field-row"><label>Size<input type="number" min="8" max="160" value={current.size} oninput={e=>patch({size:Number(e.currentTarget.value)})}/></label><label>Text color<input aria-label="Text color" type="color" value={current.color} oninput={e=>patch({color:e.currentTarget.value})}/></label></div>
    {#if usedColors.length}<div class="color-palette" aria-label="Colors used in this project"><span>Used colors</span>{#each usedColors as color}<button aria-label={`Use color ${color}`} title={color} style={`--swatch:${color}`} onclick={()=>patch({color})}></button>{/each}</div>{/if}
    <label>Outline mode<select value={current.outlineMode??'none'} onchange={e=>patch({outlineMode:e.currentTarget.value as Base['outlineMode']})}><option value="none">None</option><option value="stroke">Stroke</option><option value="glow">Glow</option></select></label>
    {#if current.outlineMode&&current.outlineMode!=='none'}<div class="field-row"><label>Outline color<input aria-label="Outline color" type="color" value={current.outlineColor??'#000000'} oninput={e=>patch({outlineColor:e.currentTarget.value})}/></label><label>Width<input type="number" min="1" max="16" value={current.outlineWidth??3} oninput={e=>patch({outlineWidth:Number(e.currentTarget.value)})}/></label></div><div class="color-palette" aria-label="Colors used for outline">{#each usedColors as color}<button aria-label={`Use outline color ${color}`} title={color} style={`--swatch:${color}`} onclick={()=>patch({outlineColor:color})}></button>{/each}</div>{/if}
    <div class="inspector-foot"><button onclick={()=>{saveHistory();project={...project,annotations:project.annotations.filter(a=>a.id!==current?.id)};selected=[]}}>Delete</button><button onclick={()=>{saveHistory();const c=structuredClone(current!);c.id=uid();c.x+=20;c.y+=20;project={...project,annotations:[...project.annotations,c]};selected=[c.id]}}>Duplicate</button></div>
  </aside>{/if}
  {#if message}<div class="toast" role="status">{message}<button onclick={()=>message=''}>×</button></div>{/if}
</main>
<dialog bind:this={exportDialog} class="export-dialog"><form method="dialog" onsubmit={e=>e.preventDefault()}><div class="inspector-head"><strong>Export PNG</strong><button aria-label="Close export settings" onclick={()=>exportDialog.close()}>×</button></div><label>File name<input bind:value={exportName} /></label><label>Resolution scale<select bind:value={exportScale}><option value={1}>1×</option><option value={2}>2×</option><option value={4}>4×</option></select></label><label>Padding<input type="number" min="0" max="512" bind:value={exportPadding} /></label><div class="export-size">Transparent PNG · {exportSize()}</div><div class="dialog-actions"><button type="button" onclick={()=>exportDialog.close()}>Cancel</button><button type="button" class="primary" onclick={png} disabled={busy}>Export PNG</button></div></form></dialog>
<script context="module" lang="ts">
  import { groupBracket, calloutPath } from './lib/geometry';
  function bracket(r:Rect,d:Direction){return groupBracket(r,d,18,10)}
  function callout(a:Point,b:Point){return calloutPath(a,b,'45-degree')}
</script>
