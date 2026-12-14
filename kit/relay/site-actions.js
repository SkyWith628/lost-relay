// Registers Lost Relay's page operations with the agent runtime. The desks' own actions
// are not here: the assistant reaches them only through each desk's network, after the
// visitor agrees on a consent card.
import { App, ANSWER_TIERS } from "./js/relay-page.js";
import { CATEGORIES } from "./js/desk-core.js";

class SiteActions {
  /**
   * Register every page action with the runtime.
   *
   * :param actions: The runtime registry facade with a register(definition) method.
   */
  static registerActions(actions) {
    actions.register({
      name: "list_desks",
      description: "Read the lost-and-found desks this site can ask (name, kind, what they serve, the partner tool to ask them, their page link), the item categories and today's date in Seoul. Call it first in each turn.",
      effect: "read",
      inputSchema: { type: "object", properties: {}, additionalProperties: false },
      execute: () => App.page.listDesks(),
    });
    actions.register({
      name: "set_report",
      description: "Show the visitor's lost-item report on the page, after the site checks it. Call it once you know what was lost and the day, before asking any desk. Replaces any earlier report and clears the desks' answers. Returns the report as the site understood it, or ok false with a reason.",
      effect: "write",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["category", "lostFrom", "lostTo"],
        properties: {
          category: { type: "string", enum: CATEGORIES, description: "What kind of item." },
          color: { type: "string", maxLength: 20, description: "Main color in English. Empty if unknown." },
          brand: { type: "string", maxLength: 30, description: "Brand if named. Empty if unknown." },
          keywords: { type: "array", maxItems: 5, items: { type: "string", maxLength: 30 }, description: "Up to 5 English words for the item itself, such as backpack. Never contents or names." },
          lostFrom: { type: "string", maxLength: 40, description: "Earliest time, ISO 8601 with +09:00, such as 2026-12-13T18:00:00+09:00." },
          lostTo: { type: "string", maxLength: 40, description: "Latest time, ISO 8601 with +09:00." },
          places: { type: "array", maxItems: 5, items: { type: "string", maxLength: 40 }, description: "Places as the visitor said them, such as Gangnam station or 2호선." },
        },
      },
      execute: (args) => App.page.setReport(args),
    });
    actions.register({
      name: "record_desk_answer",
      description: "Show one desk's answer on its card on the page. Call it once per desk after the desk replies, or with tier no_answer if the visitor declined or the desk failed.",
      effect: "write",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["deskId", "tier"],
        properties: {
          deskId: { type: "string", enum: App.page.desks.map((desk) => desk.id), description: "Desk id from website_list_desks." },
          tier: { type: "string", enum: ANSWER_TIERS, description: "The desk's tier, or no_answer." },
          itemId: { type: "string", maxLength: 20, description: "The item id the desk gave, for a match." },
          label: { type: "string", maxLength: 80, description: "The desk's short label for the item." },
          collectAt: { type: "string", maxLength: 120, description: "Where the desk says to collect it." },
        },
      },
      execute: (args) => App.page.recordDeskAnswer(args),
    });
  }
}

export const registerActions = SiteActions.registerActions;
