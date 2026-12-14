// The desk's page: the public found-items board, the manual search form, and the page
// object the assistant's actions call. Every rule lives in desk-core.js.
import { DESK } from "./desk-data.js";
import { DeskCore, CATEGORIES } from "./desk-core.js";

/**
 * The page object. The page's own search form and the assistant's actions call the same
 * methods, so both always get the same answer.
 */
export class DeskPage {
  /**
   * Make the page object over this desk's data.
   *
   * :param desk: The desk's data, as desk.json holds it.
   */
  constructor(desk) {
    this.desk = desk;
    this.lastSearch = null;
  }

  /**
   * The desk's public facts: who runs it, where to collect, opening hours, today's date.
   *
   * :param now: The current time in milliseconds.
   * :return: The facts as plain data.
   */
  deskInfo(now = Date.now()) {
    const today = new Date(now + 9 * 3600 * 1000).toISOString().slice(0, 10);
    return {
      name: this.desk.desk.name,
      kind: this.desk.desk.kind,
      collectAt: this.desk.desk.office,
      address: this.desk.desk.address,
      hours: this.desk.desk.hours,
      openDays: DeskCore.dayNames(this.desk.desk.openDays),
      keepsItemsForDays: this.desk.desk.holdDays,
      timezone: this.desk.desk.timezone,
      todayInDeskTimezone: today,
      placesServed: this.desk.places.map((place) => place.names[0]),
      categories: CATEGORIES,
      itemsHeld: this.desk.items.length,
      demoData: Boolean(this.desk.desk.demo),
    };
  }

  /**
   * Search the desk's found items for a lost-item report.
   *
   * :param report: category, lostFrom, lostTo and optional color, brand, keywords, places.
   * :return: The search result from DeskCore.search.
   */
  searchFound(report) {
    const result = DeskCore.search(this.desk, report);
    this.lastSearch = result;
    DeskView.showResult(result);
    return result;
  }

  /**
   * The page's state for the assistant: the desk's facts and the last search.
   *
   * :return: The state as plain data.
   */
  getState() {
    return {
      desk: this.deskInfo(),
      lastSearch: this.lastSearch,
    };
  }
}

/**
 * Draws the board and the search form. Does nothing outside a browser.
 */
export class DeskView {
  /**
   * Fill the page from the desk's data and wire the search form.
   *
   * :param page: The page object.
   */
  static mount(page) {
    if (typeof document === "undefined" || !document.querySelector("#search-form")) {
      return;
    }
    const info = page.deskInfo();
    document.title = info.name;
    document.documentElement.style.setProperty("--desk-accent", page.desk.desk.accent);
    for (const node of document.querySelectorAll("[data-desk]")) {
      node.textContent = info[node.dataset.desk] ?? "";
    }
    const select = document.querySelector("#search-category");
    for (const category of CATEGORIES) {
      select.append(new Option(category.replace("_", " "), category));
    }
    DeskView.drawBoard(page.desk);
    document.querySelector("#search-form").addEventListener("submit", (event) => {
      event.preventDefault();
      const form = event.currentTarget.elements;
      const day = form.lostDate.value;
      page.searchFound({
        category: form.category.value,
        color: form.color.value.trim(),
        keywords: form.keywords.value.split(/[ ,]+/).filter(Boolean),
        places: form.place.value ? [form.place.value] : [],
        lostFrom: `${day}T00:00:00+09:00`,
        lostTo: `${day}T23:59:59+09:00`,
      });
    });
  }

  /**
   * Show the public board: what was found, when and where, without hidden details.
   *
   * :param desk: The desk's data.
   */
  static drawBoard(desk) {
    const body = document.querySelector("#board tbody");
    const recent = [...desk.items].sort((a, b) => b.foundAt.localeCompare(a.foundAt)).slice(0, 30);
    for (const item of recent) {
      const place = desk.places.find((candidate) => candidate.id === item.place);
      const row = document.createElement("tr");
      for (const text of [item.foundAt.slice(0, 16).replace("T", " "), item.category.replace("_", " "), item.label, place?.names[0] ?? item.place]) {
        const cell = document.createElement("td");
        cell.textContent = text;
        row.append(cell);
      }
      body.append(row);
    }
  }

  /**
   * Show a search result under the form.
   *
   * :param result: The result from DeskPage.searchFound.
   */
  static showResult(result) {
    if (typeof document === "undefined") {
      return;
    }
    const box = document.querySelector("#search-result");
    if (!box) {
      return;
    }
    box.replaceChildren();
    if (!result.ok) {
      box.append(DeskView.line(result.reason));
      return;
    }
    if (result.matches.length === 0) {
      box.append(DeskView.line(`No match. Checked ${result.checked}.`));
      return;
    }
    for (const match of result.matches) {
      box.append(DeskView.line(`${match.tier === "likely" ? "Likely match" : "Possible match"}: ${match.label}, found ${match.foundAt.slice(0, 16).replace("T", " ")} at ${match.foundPlace}. Collect at ${match.heldAt} until ${match.holdUntil}. (ref ${match.itemId})`));
    }
  }

  /**
   * Make one paragraph of text.
   *
   * :param text: The text.
   * :return: The paragraph.
   */
  static line(text) {
    const p = document.createElement("p");
    p.textContent = text;
    return p;
  }
}

export const App = { page: new DeskPage(DESK) };
DeskView.mount(App.page);
