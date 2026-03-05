export const MESSAGE_TYPES = {
  CONTENT_TOGGLE: "qnr/content/toggle",
  CONTENT_REEVALUATE: "qnr/content/reevaluate",
  CONTENT_GET_STATUS: "qnr/content/get-status",
  BACKGROUND_TOGGLE_TAB: "qnr/background/toggle-tab",
  BACKGROUND_GET_TAB_CONTEXT: "qnr/background/get-tab-context",
  REPORT_BROKEN_LAYOUT: "qnr/report-broken-layout"
} as const;

export interface ContentStatus {
  supported: boolean;
  applied: boolean;
  rulePackId: string | null;
  lastUrl: string;
  hiddenCount: number;
}

export interface ContentToggleMessage {
  type: typeof MESSAGE_TYPES.CONTENT_TOGGLE;
}

export interface ContentReevaluateMessage {
  type: typeof MESSAGE_TYPES.CONTENT_REEVALUATE;
}

export interface ContentGetStatusMessage {
  type: typeof MESSAGE_TYPES.CONTENT_GET_STATUS;
}

export type ContentMessage =
  | ContentToggleMessage
  | ContentReevaluateMessage
  | ContentGetStatusMessage;

export interface BackgroundToggleTabMessage {
  type: typeof MESSAGE_TYPES.BACKGROUND_TOGGLE_TAB;
  tabId: number;
}

export interface BackgroundGetTabContextMessage {
  type: typeof MESSAGE_TYPES.BACKGROUND_GET_TAB_CONTEXT;
  tabId: number;
  url: string;
}

export interface ReportBrokenLayoutMessage {
  type: typeof MESSAGE_TYPES.REPORT_BROKEN_LAYOUT;
  tabId: number;
  url: string;
  hostname: string;
}

export type BackgroundMessage =
  | BackgroundToggleTabMessage
  | BackgroundGetTabContextMessage
  | ReportBrokenLayoutMessage;

export interface TabContextResponse {
  supported: boolean;
  hostname: string | null;
  siteKey: string | null;
  applied: boolean;
  siteEnabled: boolean;
  autoApply: boolean;
  rulePackName: string | null;
}

export function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

export async function sendMessageToTab<T>(
  tabId: number,
  message: ContentMessage
): Promise<T | null> {
  try {
    return (await chrome.tabs.sendMessage(tabId, message)) as T;
  } catch {
    return null;
  }
}
