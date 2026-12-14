// Registers the desk's operations with the agent runtime. agent-manifest.json loads this
// module through "actions.module". The rules live in js/desk-core.js.
import { App } from "./js/desk-page.js";
import { CATEGORIES } from "./js/desk-core.js";

/**
 * The input schema of a lost-item search, shared with the bridge so callers on other
 * sites send the same shape.
 */
export const SEARCH_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["category", "lostFrom", "lostTo"],
  properties: {
    category: {
      type: "string",
      enum: CATEGORIES,
      description: "What kind of item was lost.",
    },
    color: {
      type: "string",
      maxLength: 20,
      description: "Main color in English, such as black. Empty if unknown.",
    },
    brand: {
      type: "string",
      maxLength: 30,
      description: "Brand if the owner named one. Empty if unknown.",
    },
    keywords: {
      type: "array",
      maxItems: 5,
      items: { type: "string", maxLength: 30 },
      description: "Up to 5 English words for the item itself, such as backpack or wallet. Never the owner's name or contents.",
    },
    lostFrom: {
      type: "string",
      maxLength: 40,
      description: "Earliest time it could have been lost, ISO 8601 with offset, such as 2026-12-13T18:00:00+09:00.",
    },
    lostTo: {
      type: "string",
      maxLength: 40,
      description: "Latest time it could have been lost, ISO 8601 with offset.",
    },
    places: {
      type: "array",
      maxItems: 5,
      items: { type: "string", maxLength: 40 },
      description: "Stations, stops, branches or districts the owner named, as they said them.",
    },
  },
};

/**
 * The desk's actions: two reads. Pickup requests happen in the desk's own window
 * (bridge/write-window.js), never from a chat.
 */
class SiteActions {
  /**
   * Register every desk action with the runtime.
   *
   * :param actions: The runtime registry facade with a register(definition) method.
   */
  static registerActions(actions) {
    actions.register(SiteActions.deskInfoAction());
    actions.register(SiteActions.searchFoundAction());
  }

  /**
   * Describe the read of the desk's public facts.
   *
   * :return: The action definition.
   */
  static deskInfoAction() {
    return {
      name: "desk_info",
      description: "Read this lost-and-found desk's facts: who runs it, where to collect, opening hours and days, how long items are kept, the places it serves, the item categories and today's date in the desk's time zone. Call it first in each turn, before turning words like 'yesterday evening' into times.",
      effect: "read",
      inputSchema: { type: "object", properties: {}, additionalProperties: false },
      execute: () => App.page.deskInfo(),
    };
  }

  /**
   * Describe the search of the desk's found items.
   *
   * :return: The action definition.
   */
  static searchFoundAction() {
    return {
      name: "search_found",
      description: "Search the items handed in at this desk for one lost item. Matching is done by the desk's code on category, time window, place, color, brand and keywords. Returns a tier (likely, possible or none) and at most 3 matches with an item id, a short label, when and where it was found, and where and until when to collect it. Never returns hidden details or who found it.",
      effect: "read",
      inputSchema: SEARCH_SCHEMA,
      execute: (args) => App.page.searchFound(args),
    };
  }
}

export const registerActions = SiteActions.registerActions;
