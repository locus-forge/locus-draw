import { isRoleCardProfile } from '../profiles.js';
// Authored diagram language, independent of the editor's interface language.
// Canonical C4 types and claim statuses remain their closed machine values.
export const PRESENTATION_LANGUAGES = Object.freeze(['en', 'ru']);
type TypeLabels = Record<string, string | undefined>;
const labels = {
  en: {
    types: { Person: 'Person', 'External Person': 'External Person', 'Software System': 'Software System', 'External Software System': 'External Software System', Container: 'Container', Component: 'Component', 'Data Store': 'Data Store', Database: 'Database', Artifact: 'Artifact', Decision: 'Decision' } satisfies TypeLabels,
    statuses: { current: 'Current', proposed: 'Proposed', unknown: 'Unknown' }, external: 'External',
    emphasis: { negative: 'Negative', positive: 'Positive', caution: 'Caution', accent: 'Accent' },
    flow: 'Call / dependency / flow', data: 'Data transfer',
    claims: { current: 'Solid = current claim', proposed: 'dashed = proposed', unknown: 'dotted = unknown' },
    freshness: 'Claim status is separate from source freshness.',
    order: 'Arrows: source → target; action / guard on the edge.',
    sequence: 'Message numbers define order; time runs downward. Dashed vertical lines are participant lifelines.',
    component: 'Nested boundaries show declared ownership.', decision: 'Branch conditions appear in [brackets].',
    key: 'Default key:', appearance: 'Default appearance.',
    about: 'About this map', howTo: 'How to read this diagram', keyAria: 'Default diagram key',
    selection: 'Gold: selected · green: direct relationships. Highlights are temporary and are not exported. Escape closes details.',
  },
  ru: {
    types: { Person: 'Человек', 'External Person': 'Внешний человек', 'Software System': 'Программная система', 'External Software System': 'Внешняя программная система', Container: 'Контейнер', Component: 'Компонент', 'Data Store': 'Хранилище данных', Database: 'База данных', Artifact: 'Артефакт', Decision: 'Решение' } satisfies TypeLabels,
    statuses: { current: 'Действует', proposed: 'Предложение', unknown: 'Неизвестно' }, external: 'Внешний участник',
    emphasis: { negative: 'Ухудшение', positive: 'Улучшение', caution: 'Внимание', accent: 'Акцент' },
    flow: 'Вызов / зависимость / поток', data: 'Передача данных',
    claims: { current: 'Сплошная линия = действующее утверждение', proposed: 'штриховая = предложение', unknown: 'пунктирная = неизвестно' },
    freshness: 'Статус утверждения не равен свежести источника.',
    order: 'Стрелки: источник → получатель; действие и условие указаны у связи.',
    sequence: 'Номера сообщений задают порядок; время идёт сверху вниз. Штриховые вертикали — линии жизни участников.',
    component: 'Вложенные границы показывают заявленное владение.', decision: 'Условия ветвления указаны в [скобках].',
    key: 'Обозначения:', appearance: 'Обычное оформление.',
    about: 'О карте', howTo: 'Как читать эту схему', keyAria: 'Обозначения схемы',
    selection: 'Золотой: выбранный элемент · зелёный: прямые связи. Подсветка временная и не экспортируется. Escape закрывает подробности.',
  },
};

// Unknown languages are refused by presentationDiagnostics before generation;
// the omitted language retains the existing English presentation.
export function presentationLabels(language: unknown, profile?: string) {
  const copy = language === 'ru' ? labels.ru : labels.en;
  if (!isRoleCardProfile(profile)) return copy;
  return { ...copy, claims: language === 'ru'
    ? { current: 'Действующий внешний участник — штриховая рамка', proposed: 'Предложение — подпись и штриховая рамка', unknown: copy.claims.unknown }
    : { current: 'Current external roles have dashed borders', proposed: 'Proposed claims have a label and dashed border', unknown: copy.claims.unknown } };
}
export const diagramLanguage = (model: { nodes: readonly { technical?: { language?: string } }[] }) => model.nodes.length > 0 && model.nodes.every(node => node.technical?.language === 'ru') ? 'ru' : 'en';
