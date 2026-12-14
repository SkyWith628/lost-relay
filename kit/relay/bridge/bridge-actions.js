// What Lost Relay shares with other agent sites: its directory of desks. Any site's
// assistant can read which desks exist and how to ask them. The visitor's report and the
// desks' answers stay on the visitor's own page and are never shared.
import { DESKS } from "../js/relay-data.js";
import { RelayPage } from "../js/relay-page.js";

class BridgeActions {
  /**
   * Register the shared read.
   *
   * :param actions: The runtime registry facade with a register(definition) method.
   */
  static registerActions(actions) {
    const page = new RelayPage(DESKS);
    actions.register({
      name: "list_desks",
      description: "Read the lost-and-found desks Lost Relay knows (name, kind, what they serve, their network tool and page link), the item categories and today's date in Seoul. Changes nothing.",
      effect: "read",
      availability: "bridge",
      callerOrigins: ["*"],
      inputSchema: { type: "object", properties: {}, additionalProperties: false },
      execute: () => page.listDesks(),
    });
  }
}

export const registerActions = BridgeActions.registerActions;
