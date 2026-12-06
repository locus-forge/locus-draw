import type { SourceNode, SourceArea } from './types.js';
import { validateDiagramSource } from './diagramSource.js';
import { encodePlantumlText, isPlantumlAlias, PLANTUML_LIMIT, quotePlantumlText, syntaxError } from './plantumlSyntax.js';

/** Multi-line details print as a details block when parsing it back yields the same text:
 * no comment terminator or tab, no outer blank lines, no trailing spaces, not uniformly indented. */
function isDetailsBlockText(text: string): boolean {
  if (!text.includes('\n') || text.includes("'/") || text.includes('\t')) return false;
  const lines = text.split('\n');
  return Boolean(lines[0].trim() && lines.at(-1)!.trim()) && lines.every(line => line === line.trimEnd())
    && lines.some(line => line.trim() && !/^\s/u.test(line));
}

/** Canonical, non-executable text for the same schema-v1 authoring data. */
export function printPlantumlSource(input: unknown): string {
  return printSource(input, true);
}

/** A separate native preview intentionally omits Inspector-only details. */
export function printPlantumlPreview(input: unknown): string {
  return printSource(input, false);
}

function printSource(input: unknown, includeDetails: boolean): string {
  const source = validateDiagramSource(input), lines: string[] = [];
  if (includeDetails && source.readingTree) syntaxError('TEXT_NOT_REPRESENTABLE', 'Keep a source with readingTree in JSON to preserve its ordered branch declaration.');
  if (includeDetails && (source.layout.cardWidthPolicy !== undefined || source.nodes.some(node => node.width !== undefined))) {
    syntaxError('TEXT_NOT_REPRESENTABLE', 'Keep a source with cardWidthPolicy or node.width in JSON to preserve its card width controls.');
  }
  for (const object of [...source.nodes, ...(source.areas ?? [])]) {
    if (!isPlantumlAlias(object.id)) syntaxError('ALIAS_INVALID', 'Cannot print node or area ID ' + object.id + ' as a PlantUML alias.');
  }
  for (const value of [source.title, source.page?.eyebrow, source.page?.footer]) {
    if (value !== undefined && value !== value.trim()) syntaxError('TEXT_NOT_REPRESENTABLE', 'Title, eyebrow and footer cannot start or end with whitespace in PlantUML.');
  }
  const q = quotePlantumlText;
  const call = (name: string, args: string[], indent = '') => lines.push(indent + name + '(' + args.join(', ') + ')');
  const named = (args: string[], name: string, value: string | undefined) => { if (value !== undefined) args.push('$' + name + '=' + q(value)); };
  // The diagram folder keeps the preview stub under artifacts/ (see the skill's folder rules).
  lines.push('@startuml ' + source.id, '!include <C4/C4_Component>', '!include artifacts/locus-map.puml');
  if (source.mainPath !== undefined) call('LM_MainPath', [q(source.mainPath.join(' '))]);
  if (source.question !== undefined) call('LM_Question', [q(source.question)]);
  if (source.profile !== 'c4-reference-v1') call('LM_Profile', [q(source.profile)]);
  if (source.language !== undefined && source.language !== 'en') call('LM_Language', [q(source.language)]);
  lines.push('title ' + encodePlantumlText(source.title));
  const routing = source.layout.routing;
  if (routing === 'straight') lines.push('skinparam linetype polyline');
  else if (routing !== undefined && routing !== 'curved') lines.push('skinparam linetype ortho');
  if (routing === 'rounded' || routing === 'curved') call('LM_LineShape', [routing]);
  if (source.page?.eyebrow !== undefined) lines.push('header ' + encodePlantumlText(source.page.eyebrow));
  if (source.page?.footer !== undefined) lines.push('footer ' + encodePlantumlText(source.page.footer));
  const nodeById = new Map(source.nodes.map(node => [node.id, node]));
  const areas = source.areas ?? [], membership = new Set(areas.flatMap(area => area.nodes)), emittedNodes: string[] = [], emittedAreas: string[] = [];
  const emitNode = (node: SourceNode, indent = '') => {
    const kind = node.kind ?? 'component';
    const macro = { person: 'Person', system: 'System', container: 'Container', component: 'Component',
      external: 'System_Ext', store: 'ContainerDb', library: 'Component', artifact: 'Component', decision: 'Component' }[kind];
    const args = [node.id, q(node.label)], tags = [];
    const technology = !['person', 'system', 'external'].includes(kind);
    if (technology) named(args, 'techn', node.technology);
    named(args, 'descr', node.body);
    if (source.accent === node.id) tags.push('accent');
    if (node.external && kind !== 'external') tags.push('external');
    if (['library', 'artifact'].includes(kind)) tags.push(kind);
    if (node.size && node.size !== 'normal') tags.push(node.size);
    if (node.status && node.status !== 'current') tags.push(node.status);
    if (tags.length) named(args, 'tags', tags.join('+'));
    call(macro, args, indent); emittedNodes.push(node.id);
  };
  const emitArea = (area: SourceArea, indent = '') => {
    const args = [area.id, q(area.title)];
    named(args, 'descr', area.subtitle);
    named(args, 'tags', area.style);
    call('Boundary', args, indent); lines[lines.length - 1] += ' {';
    emittedAreas.push(area.id);
    for (const id of area.nodes) emitNode(nodeById.get(id)!, indent + '  ');
    for (const child of areas.filter(candidate => candidate.parent === area.id)) emitArea(child, indent + '  ');
    lines.push(indent + '}');
  };
  for (const node of source.nodes) if (!membership.has(node.id)) emitNode(node);
  for (const area of areas) if (area.parent === undefined) emitArea(area);
  if (source.nodes.some((node, i) => node.id !== emittedNodes[i])) call('LM_NodeOrder', [q(source.nodes.map(node => node.id).join(' '))]);
  if (areas.some((area, i) => area.id !== emittedAreas[i])) call('LM_AreaOrder', [q(areas.map(area => area.id).join(' '))]);
  for (const relation of source.relations ?? []) {
    const automatic = relation.id === relation.from + '-' + relation.to;
    const args = [...(automatic ? [] : [q(relation.id)]), relation.from, relation.to, q(relation.label ?? '')], tags = [];
    named(args, 'techn', relation.technology);
    if (relation.kind && relation.kind !== 'flow') tags.push(relation.kind);
    if (relation.status && relation.status !== 'current') tags.push(relation.status);
    if (relation.colour && relation.colour !== 'default') tags.push(relation.colour);
    if (relation.line && relation.line !== 'solid') tags.push(relation.line);
    if (relation.displayLabel === false) tags.push('nolabel');
    if (tags.length) named(args, 'tags', tags.join('+'));
    call(automatic ? 'Rel' : 'LM_Rel', args);
  }
  for (const node of source.nodes) {
    if (node.tag !== undefined) call('LM_Tag', [node.id, q(node.tag ?? '')]);
    if (node.kind === 'decision') call('LM_Decision', [node.id]);
    if (node.iconId) call('LM_Icon', [node.id, q(node.iconId)]);
    if (node.shape) call('LM_NodeShape', [node.id, q(node.shape)]);
    if (node.badge) call('LM_Badge', [node.id, q(node.badge)]);
    if (node.tone) call('LM_Tone', [node.id, q(node.tone)]);
    if (node.outcome !== undefined) call('LM_Outcome', [node.id, q(node.outcome)]);
    if (['person', 'system', 'external'].includes(node.kind ?? '') && node.technology !== undefined) call('LM_Technology', [node.id, q(node.technology)]);
  }
  for (const object of [...source.nodes, ...(source.relations ?? [])]) {
    if (includeDetails && object.details !== undefined && object.detailsFormat === 'commonmark-v1') {
      const contentLines = new Set(object.details.split(/\r\n|\r|\n/u));
      let delimiter = 'MARKDOWN', suffix = 2;
      while (contentLines.has(delimiter)) delimiter = 'MARKDOWN_' + suffix++;
      const separator = object.details.endsWith('\r') ? '\r' : '\n';
      lines.push('LM_Details(' + q(object.id) + ') <<' + delimiter + '\n' + object.details + separator + delimiter);
    } else if (includeDetails && object.details !== undefined && isDetailsBlockText(object.details)) {
      lines.push("/' LM_Details(" + (isPlantumlAlias(object.id) ? object.id : q(object.id)) + ')', ...object.details.split('\n'), "'/");
    } else if (includeDetails && object.details !== undefined) call('LM_Details', [q(object.id), q(object.details)]);
    if (object.sources !== undefined) call('LM_Sources', [q(object.id), ...object.sources.map(q)]);
  }
  for (const relation of source.relations ?? []) {
    const id = q(relation.id);
    if (relation.condition !== undefined) call('LM_Condition', [id, q(relation.condition)]);
    if (relation.ports !== undefined) call('LM_Ports', [id, ...(['from', 'to'] as const).map(end => {
      const port = relation.ports![end];
      return q(port ? port.side + (port.at === undefined ? '' : ' ' + port.at) : '');
    })]);
    if (relation.labelPosition && relation.labelPosition !== 'auto') {
      const position = relation.labelPosition;
      call('LM_LabelAt', [id, String(position.at), position.side, ...(position.gap === undefined ? [] : [String(position.gap)])]);
    }
    if (relation.shape !== undefined) call('LM_Shape', [id, relation.shape]);
    if (relation.route) call('LM_Route', [id, q(relation.route.waypoints.map(point => point.x + ',' + point.y).join(' '))]);
  }
  if (source.layout.mode === 'grid') {
    for (const node of source.nodes) call('LM_Cell', [node.id, ...source.layout.cells[node.id].map(String)]);
    if (source.layout.gap) call('LM_GridGap', source.layout.gap.map(String));
  } else if (source.layout.mode === 'explicit') {
    for (const node of source.nodes) {
      const point = source.layout.positions[node.id]; call('LM_Position', [node.id, String(point.x), String(point.y)]);
    }
  } else {
    if (source.layout.direction === 'LR') call('LAYOUT_LEFT_RIGHT', []);
    for (const hint of source.layout.hints ?? []) {
      if ('row' in hint) call('LM_Row', [q(hint.row.join(' '))]);
      else if ('column' in hint) call('LM_Column', [q(hint.column.join(' '))]);
      else if ('lane' in hint) call('LM_Lane', [q(hint.lane.join(' '))]);
      else if ('place' in hint) call('LM_Place', [hint.node, hint.place]);
      else if ('below' in hint) call('Lay_D', [hint.below, hint.node]);
      else call('Lay_R', [hint.rightOf, hint.node]);
    }
  }
  for (const area of areas) for (const note of area.notes ?? []) call('LM_AreaNote', [area.id, q(note.id), q(note.text)]);
  for (const note of source.page?.notes ?? []) {
    const args = [q(note.id), q(note.text)];
    named(args, 'place', note.below === undefined ? note.cell ? 'cell:' + note.cell.join(',') : undefined : 'below:' + note.below);
    named(args, 'area', note.area); named(args, 'tone', note.tone);
    call('LM_Note', args);
  }
  const legend = source.page?.legend;
  if (legend !== false) {
    const args: string[] = [];
    if (legend) {
      if (includeDetails && typeof legend.cardAnatomy === 'object') {
        syntaxError('TEXT_NOT_REPRESENTABLE', 'Keep a source with custom cardAnatomy object in JSON to preserve its copy.');
      }
      named(args, 'title', legend.title); named(args, 'position', legend.position); named(args, 'mode', legend.mode);
      if (typeof legend.cardAnatomy === 'boolean') named(args, 'cardAnatomy', String(legend.cardAnatomy));
      call('LM_Legend', args);
      for (const item of legend.items ?? []) {
        const [kind, id] = Object.entries(item.sample)[0];
        call('LM_LegendItem', [q(item.id), q(item.label), q(kind + ':' + id)]);
      }
    } else {
      call('LM_Legend', ['$position="bottom"', '$mode="auto"']);
    }
    call('SHOW_LEGEND', []);
  }
  lines.push('@enduml', '');
  const text = lines.join('\n');
  if (text.length > PLANTUML_LIMIT) syntaxError('INPUT_LIMIT', 'Printed PlantUML exceeds the 2,000,000-character input limit.');
  return text;
}
