// What this desk shares with other agent sites through its action bridge. The bridge
// runs this in a hidden frame on the desk's own origin, so the desk's data and code never
// leave it: a caller gets only the search result.
import { DESK, CALLERS } from "../js/desk-data.js";
import { DeskCore } from "../js/desk-core.js";
import { DeskPage } from "../js/desk-page.js";
import { SEARCH_SCHEMA } from "../site-actions.js";
import { WriteWindow } from "./write-window.js";

/**
 * Shares the desk's two reads with every site, and the pickup request with the sites the
 * desk trusts to send people to its counter.
 */
class BridgeActions {
  /**
   * Every site on the web. Both reads return only what the public board shows, cut down
   * to at most three matches.
   */
  static EVERY_SITE = ["*"];

  /**
   * Register the shared reads and the pickup write.
   *
   * :param actions: The runtime registry facade with a register(definition) method.
   */
  static registerActions(actions) {
    const page = new DeskPage(DESK);
    actions.register({
      name: "desk_info",
      description: "Read this lost-and-found desk's facts: who runs it, where to collect, opening hours and days, how long items are kept, the places it serves, the item categories and today's date in the desk's time zone. Changes nothing.",
      effect: "read",
      availability: "bridge",
      callerOrigins: BridgeActions.EVERY_SITE,
      inputSchema: { type: "object", properties: {}, additionalProperties: false },
      execute: () => page.deskInfo(),
    });
    actions.register({
      name: "search_found",
      description: "Search the items handed in at this desk for one lost item. The desk's code matches on category, time window, place, color, brand and keywords, and returns a tier (likely, possible or none) with at most 3 matches: item id, short label, when and where found, where and until when to collect. Never returns hidden details or who found it. Changes nothing.",
      effect: "read",
      availability: "bridge",
      callerOrigins: BridgeActions.EVERY_SITE,
      inputSchema: SEARCH_SCHEMA,
      execute: (args) => DeskCore.search(DESK, args),
    });
    if (CALLERS.length > 0) {
      actions.register(WriteWindow.definition());
    }
  }
}

export const registerActions = BridgeActions.registerActions;
