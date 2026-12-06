import { colorLabel, type ColorRole } from "../authoring/colors.js";
import type { HtmlViewerLocale } from "./types.js";

export interface ViewerStrings {
  legendAria: string;
  toolbarAria: string;
  zoomOutAria: string;
  zoomFitLabel: string;
  zoomFitAria: string;
  zoomFitTitle: string;
  zoomActualLabel: string;
  zoomActualAria: string;
  zoomInAria: string;
  foldAllLabel: string;
  foldAllAria: string;
  foldAllTitle: string;
  expandAllLabel: string;
  expandAllAria: string;
  collapseBranch: string;
  expandBranch: string;
  copy: string;
  copied: string;
  closeDetailsAria: string;
  detailsLabel: string;
  sourcesLabel: string;
  emptyTitle: string;
  emptyHint: string;
  searchPlaceholder: string;
  searchAria: string;
  searchNoMatches: string;
  breadcrumbAria: string;
  themeToggleAria: string;
  themeAuto: string;
  themeLight: string;
  themeDark: string;
  kinds: {
    node: string;
    edge: string;
    area: string;
  };
  roleLabels: Record<ColorRole, string>;
}

const EN_STRINGS: ViewerStrings = {
  legendAria: "Diagram legend",
  toolbarAria: "Diagram view controls",
  zoomOutAria: "Zoom out",
  zoomFitLabel: "Fit",
  zoomFitAria: "Fit diagram to view",
  zoomFitTitle: "Fit to view",
  zoomActualLabel: "1:1",
  zoomActualAria: "Actual size (1:1)",
  zoomInAria: "Zoom in",
  foldAllLabel: "Fold",
  foldAllAria: "Collapse all branches",
  foldAllTitle: "Collapse or expand branches",
  expandAllLabel: "Expand",
  expandAllAria: "Expand all branches",
  collapseBranch: "Collapse branch",
  expandBranch: "Expand branch",
  copy: "Copy",
  copied: "Copied",
  closeDetailsAria: "Close details",
  detailsLabel: "Details",
  sourcesLabel: "Sources",
  emptyTitle: "Inspector",
  emptyHint: "Select a node or edge to inspect details.",
  searchPlaceholder: "Filter objects...",
  searchAria: "Filter diagram objects",
  searchNoMatches: "No matching objects",
  breadcrumbAria: "Breadcrumb",
  themeToggleAria: "Toggle color theme",
  themeAuto: "Theme: Auto",
  themeLight: "Theme: Light",
  themeDark: "Theme: Dark",
  kinds: {
    node: "node",
    edge: "edge",
    area: "area",
  },
  roleLabels: {
    default: colorLabel("default"),
    added: colorLabel("added"),
    changed: colorLabel("changed"),
    removed: colorLabel("removed"),
    risk: colorLabel("risk"),
    note: colorLabel("note"),
    external: colorLabel("external"),
  },
};

const RU_STRINGS: ViewerStrings = {
  legendAria: "Легенда диаграммы",
  toolbarAria: "Управление просмотром диаграммы",
  zoomOutAria: "Уменьшить",
  zoomFitLabel: "Вписать",
  zoomFitAria: "Вписать диаграмму в область",
  zoomFitTitle: "Вписать в область",
  zoomActualLabel: "1:1",
  zoomActualAria: "Исходный масштаб (1:1)",
  zoomInAria: "Увеличить",
  foldAllLabel: "Свернуть",
  foldAllAria: "Свернуть все ветки",
  foldAllTitle: "Свернуть или развернуть ветки",
  expandAllLabel: "Развернуть",
  expandAllAria: "Развернуть все ветки",
  collapseBranch: "Свернуть ветку",
  expandBranch: "Развернуть ветку",
  copy: "Копировать",
  copied: "Скопировано",
  closeDetailsAria: "Закрыть подробности",
  detailsLabel: "Подробности",
  sourcesLabel: "Источники",
  emptyTitle: "Инспектор",
  emptyHint: "Выберите узел или связь для просмотра подробностей.",
  searchPlaceholder: "Поиск по объектам...",
  searchAria: "Поиск объектов на диаграмме",
  searchNoMatches: "Совпадений не найдено",
  breadcrumbAria: "Путь",
  themeToggleAria: "Переключить тему",
  themeAuto: "Тема: Авто",
  themeLight: "Тема: Светлая",
  themeDark: "Тема: Тёмная",
  kinds: {
    node: "узел",
    edge: "связь",
    area: "область",
  },
  roleLabels: {
    default: "Основной",
    added: "Добавлено",
    changed: "Изменено",
    removed: "Удалено",
    risk: "Риск",
    note: "Заметка",
    external: "Внешний",
  },
};

export function resolveViewerLocale(locale: HtmlViewerLocale | undefined): HtmlViewerLocale {
  return locale === "ru" ? "ru" : "en";
}

export function getViewerStrings(locale: HtmlViewerLocale | undefined): ViewerStrings {
  return resolveViewerLocale(locale) === "ru" ? RU_STRINGS : EN_STRINGS;
}
