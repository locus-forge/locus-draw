import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { exportDrawing } from '../../src/standalone/node/exportDrawing.js';
import { existsSync } from 'node:fs';
import { chromium } from 'playwright-core';
import { expect, it } from 'vitest';
import { buildScene, presentation } from '../../src/scene/index.js';
import { drawingModel } from '../../src/scene/input.js';
import { inspectPresentation } from '../../src/geometry/index.js';
import { parsePlantumlSource, printPlantumlSource, toDrawing, type DiagramSource, type NodeAppearance } from '../../src/source/index.js';
import { buildDrawing } from '../../src/standalone/node/build.js';
import { snapshot, moveNode } from '../geometry/helpers.js';
import { loadIconSvg } from '../../src/assets/browser.js';

const iconId = 'data_data_quality_check_02-11';
const base: DiagramSource = {
  schemaVersion:1,id:'appearance',title:'Verification',profile:'editorial-v2',page:{legend:false},
  layout:{mode:'explicit',positions:{gate:{x:0,y:0},copy:{x:600,y:0}}},
  nodes:[{id:'gate',label:'Verify',kind:'component',tag:'QUALITY',technology:'Rules',status:'proposed'},
    {id:'copy',label:'Report',kind:'artifact'}],
};
const withAppearance = (fields: NodeAppearance, profile = base.profile): DiagramSource => ({
  ...base,profile,nodes:[{...base.nodes[0],...fields},base.nodes[1]],
});

it.each(['editorial-v2','editorial-v3','c4-modern-v1'] as const)('compiles sparse and independent fields on %s, and measures each badge and image', profile => {
  expect(toDrawing({...base,profile}).layout.presentation).not.toHaveProperty('nodeAppearance');
  for (const fields of [{badge:'check.json'},{iconId},{shape:'hexagon' as const},{iconId,shape:'hexagon' as const,badge:'verification in progress'}]) {
    const source = withAppearance(fields,profile);
    const input = toDrawing(source);
    expect(input.layout.presentation!.nodeAppearance).toEqual({gate:fields});
    expect(toDrawing(parsePlantumlSource(printPlantumlSource(source)).source).layout.presentation!.nodeAppearance).toEqual({gate:fields});
    for (const style of ['default','handwritten'] as const) {
      const state = snapshot(buildScene(input,{style}));
      expect(inspectPresentation(input,state).diagnostics).toEqual([]);
      const part = (role:string) => state.elements.find(e=>e.id==='lm:node:gate:'+role);
      expect(!!part('icon-image')).toBe(!!fields.iconId);
      expect(!!part('badge')).toBe(!!fields.badge);
      expect(!!part('card-outline')).toBe(!!fields.shape);
      expect(part('tag')?.originalText).toBe('QUALITY');
      expect(part('technology')?.originalText).toBe('Rules');
      expect(part('claim')?.originalText).toBe('Proposed');
      if (fields.badge) expect(part('badge')!.y + part('badge')!.height!).toBeLessThanOrEqual(part('name')!.y);
      moveNode(state,'gate',20,30);
      expect(inspectPresentation(input,state).valid).toBe(true);
      if (fields.iconId) {
        const image = part('icon-image')!;
        image.x += 12;
        expect(inspectPresentation(input,state).diagnostics.some(d=>d.code==='NODE_APPEARANCE_GEOMETRY_CHANGED')).toBe(true);
        image.x -= 12;
        image.fileId='draw-icon:v1:trading_order_book_01-15';
        expect(inspectPresentation(input,state).diagnostics.some(d=>d.code==='NODE_ICON_CHANGED')).toBe(true);
      }
    }
  }
});

it('rejects incompatible roles, hidden artwork, malformed badges, duplicates and unknown targets', () => {
  for (const invalid of [
    ...['cylinder','document','arbitrary'].map(shape=>({shape})),
    ...['data_quality_check','__proto__','../icons/a.svg','<svg/>','https://example.org/x'].map(iconId=>({iconId})),
    ...['',' a','a ','a\nb','a\tb','a\u2028b','<img>','a'.repeat(25)].map(badge=>({badge})),
  ]) {
    const source=withAppearance(invalid as NodeAppearance);
    expect(()=>toDrawing(source)).toThrow();
    const input=toDrawing(base);
    input.layout.presentation!.nodeAppearance={gate:invalid as NodeAppearance};
    expect(()=>buildScene(input)).toThrow();
  }
  expect(()=>toDrawing({...withAppearance({badge:'result'}),profile:'c4-reference-v1'})).toThrow();
  expect(()=>buildScene(toDrawing(withAppearance({badge:'W'.repeat(24),shape:'hexagon'})))).toThrowError(
    expect.objectContaining({code:'CARD_TEXT_OVERFLOW'}));
  const input=toDrawing(base);
  input.layout.presentation!.nodeAppearance={absent:{badge:'result'}};
  expect(()=>buildScene(input)).toThrow();
  const printed=printPlantumlSource(withAppearance({iconId,badge:'report',shape:'hexagon'}));
  for (const macro of ['LM_Icon','LM_Badge','LM_NodeShape']) {
    const call=printed.split('\n').find(line=>line.startsWith(macro+'('))!;
    for(const invalid of [printed.replace(call,call+'\n'+call),printed.replace(call,call.replace('(gate,','(absent,'))])
      expect(()=>parsePlantumlSource(invalid)).toThrowError(expect.objectContaining({
        diagnostics:expect.arrayContaining([expect.objectContaining({line:expect.any(Number)})]),
      }));
  }
});

it('rejects edited outline vertices, resized frames and changed badge type sizes', () => {
  const input = toDrawing(withAppearance({shape:'hexagon',badge:'verified'}));
  const before = snapshot(buildScene(input));
  for (const [role,change,code] of [
    ['card-outline',{points:[[0,0],[100,0],[100,100],[0,0]]},'NODE_SHAPE_CHANGED'],
    ['shape',{width:700},'NODE_APPEARANCE_GEOMETRY_CHANGED'],
    ['badge',{fontSize:30},'NODE_BADGE_CHANGED'],
  ] as const) {
    const state = structuredClone(before);
    Object.assign(state.elements.find(e => e.id === 'lm:node:gate:' + role)!, change);
    expect(inspectPresentation(input,state).diagnostics.some(d => d.code === code)).toBe(true);
  }
});

it('uses the expanded component frame for the outline and intrinsic header for the badge', () => {
  const input = toDrawing(withAppearance({shape:'hexagon', badge:'report.json', iconId}));
  input.layout.family = 'component';
  input.layout.presentation!.routing = 'orthogonal';
  input.edges = [{id:'group',from:'gate',to:'copy',label:'',kind:'contains',status:'current',displayText:'',authoredText:''}];
  input.layout.presentation!.relations.group = {display:false,line:'solid',colour:'default'};
  const state = snapshot(buildScene(input));
  const get = (role: string) => state.elements.find(e => e.id === 'lm:node:gate:' + role)!;
  expect(get('shape').width).toBeGreaterThan(320);
  expect(get('badge').x - get('badge-shape').x).toBe(6);
  expect(get('card-outline').width).toBe(get('shape').width);
  expect(inspectPresentation(input,state).diagnostics.filter(d => d.code.startsWith('NODE_'))).toEqual([]);
});

it('inherits the original reading key when a view filters out its last appearance entry', () => {
  const input = toDrawing(base), view = structuredClone(input);
  view.layout.presentation!.nodeAppearance = {};
  const plain = presentation.nativeLegend(drawingModel(input));
  expect(presentation.nativeLegend(drawingModel(view))).toEqual(plain);
  for (const model of [input,view]) Object.assign(model,{guide:{roles:plain.roles,relationKeys:plain.relations,
    title:'Key',scope:'',fillLabel:'',appearance:'',claims:'',orderHint:''}});
  const options = {style:'handwritten',handwrittenCardFill:'hachure'} as const;
  expect(buildScene(view,options).elements).toEqual(buildScene(input,options).elements);
});

const chromiumPath=process.env.CHROMIUM_PATH ?? chromium.executablePath();
it.skipIf(!existsSync(chromiumPath)).each(['editorial-v2','editorial-v3','c4-modern-v1'] as const)(
  'restores two independent %s icon slots from a single trusted SVG file',async profile=>{
    const source:DiagramSource={...base,profile,nodes:[{...base.nodes[0],iconId,badge:'quality',shape:'hexagon'},
      {...base.nodes[1],iconId,shape:'document'}]};
    const { scene,checks }=await buildDrawing(source,{chromiumPath,style:'handwritten'});
    expect(checks.officialRestore).toBe(true);
    const file='draw-icon:v1:'+iconId;
    expect(Object.keys(scene.files)).toEqual([file]);
    const data=scene.files[file].dataURL.split(',')[1];
    expect(Buffer.from(data,'base64').toString('utf8')).toBe(await loadIconSvg(iconId));
    const images=scene.elements.filter(e=>e.type==='image');
    expect(images).toHaveLength(2);
    expect(images.every(e=>e.fileId===file && e.groupIds.length===1)).toBe(true);
    if (profile === 'editorial-v2') {
      const dir = await mkdtemp(join(tmpdir(),'draw-icon-export-'));
      try {
        const output = join(dir,'export');
        await exportDrawing(scene as Parameters<typeof exportDrawing>[0], output, {chromiumPath,svg:true});
        const svg = await readFile(join(output,'scene.svg'),'utf8');
        expect(svg).toContain(scene.files[file].dataURL);
        expect(svg.match(/<use\s/g)).toHaveLength(2);
        const reopened = JSON.parse(await readFile(join(output,'scene.excalidraw'),'utf8'));
        expect(reopened.files[file].id).toBe(file);
      } finally { await rm(dir,{recursive:true,force:true}); }
    }
  },60000);
