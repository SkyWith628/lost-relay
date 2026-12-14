// Lost Relay's page: the visitor's report, the desks' answers, and the page object the
// assistant's actions call. Desk data never comes here; only the desks' answers do.
import { DESKS } from "./relay-data.js";
import { DeskCore, CATEGORIES } from "./desk-core.js";

/**
 * Tiers a desk can answer with, plus the case where it did not answer.
 */
export const ANSWER_TIERS = ["likely", "possible", "none", "no_answer"];

/**
 * The page object. The page's own buttons and the assistant's actions call these methods.
 */
export class RelayPage {
  /**
   * Make the page object over the desk directory.
   *
   * :param desks: The desks, each with id, name, kind, serves, siteUrl and tool.
   */
  constructor(desks) {
    this.desks = desks;
    this.report = null;
    this.answers = {};
    this.version = 0;
  }

  /**
   * The desks this site can ask, and today's date in Seoul.
   *
   * :param now: The current time in milliseconds.
   * :return: The directory as plain data.
   */
  listDesks(now = Date.now()) {
    return {
      todayInSeoul: new Date(now + 9 * 3600 * 1000).toISOString().slice(0, 10),
      timezone: "Asia/Seoul (+09:00)",
      desks: this.desks.map((desk) => ({
        id: desk.id,
        name: desk.name,
        kind: desk.kind,
        serves: desk.serves,
        tool: desk.tool,
        link: desk.siteUrl,
      })),
      categories: CATEGORIES,
    };
  }

  /**
   * Set the visitor's report, after the desk rules accept it.
   *
   * :param report: category, lostFrom, lostTo and optional color, brand, keywords, places.
   * :return: {ok, report, version} or {ok: false, reason, field}.
   */
  setReport(report) {
    const problem = DeskCore.reportProblem(report);
    if (problem) {
      return { ok: false, reason: problem };
    }
    this.report = {
      category: report.category,
      color: report.color ?? "",
      brand: report.brand ?? "",
      keywords: report.keywords ?? [],
      lostFrom: report.lostFrom,
      lostTo: report.lostTo,
      places: report.places ?? [],
    };
    this.answers = {};
    this.version += 1;
    RelayView.draw(this);
    return { ok: true, report: this.report, version: this.version, next: "Ask each desk now." };
  }

  /**
   * Record one desk's answer on the page.
   *
   * :param answer: deskId, tier, and for a match itemId, label and collectAt.
   * :return: {ok, answers} or {ok: false, reason}.
   */
  recordDeskAnswer(answer) {
    if (!this.report) {
      return { ok: false, reason: "Set the report with website_set_report first." };
    }
    if (!this.desks.some((desk) => desk.id === answer.deskId)) {
      return { ok: false, reason: "Unknown deskId. Use an id from website_list_desks.", field: "deskId" };
    }
    if (!ANSWER_TIERS.includes(answer.tier)) {
      return { ok: false, reason: `tier must be one of ${ANSWER_TIERS.join(", ")}.`, field: "tier" };
    }
    if ((answer.tier === "likely" || answer.tier === "possible") && !answer.itemId) {
      return { ok: false, reason: "A match needs the itemId the desk gave.", field: "itemId" };
    }
    this.answers[answer.deskId] = {
      tier: answer.tier,
      itemId: answer.itemId ?? "",
      label: answer.label ?? "",
      collectAt: answer.collectAt ?? "",
    };
    this.version += 1;
    RelayView.draw(this);
    return { ok: true, answers: this.answers, version: this.version };
  }

  /**
   * The page's state for tests and the assistant.
   *
   * :return: The report and the answers.
   */
  getState() {
    return { report: this.report, answers: this.answers, version: this.version };
  }
}

/**
 * Draws the report and the desk cards. Does nothing outside the page.
 */
export class RelayView {
  /**
   * Draw the desk cards once, then on every change.
   *
   * :param page: The page object.
   */
  static draw(page) {
    if (typeof document === "undefined" || !document.querySelector("#desk-grid")) {
      return;
    }
    RelayView.drawReport(page.report);
    const grid = document.querySelector("#desk-grid");
    grid.replaceChildren();
    for (const desk of page.desks) {
      const answer = page.answers[desk.id];
      const card = document.createElement("article");
      card.className = `desk-card tier-${answer?.tier ?? "waiting"}`;
      const title = document.createElement("h3");
      const link = document.createElement("a");
      link.href = desk.siteUrl;
      link.textContent = desk.name;
      link.target = "_blank";
      link.rel = "noopener";
      title.append(link);
      const kind = RelayView.text("p", desk.serves, "desk-kind");
      const status = RelayView.text("p", RelayView.statusLine(page.report, answer), "desk-status");
      card.append(title, kind, status);
      grid.append(card);
    }
  }

  /**
   * One line on a desk card.
   *
   * :param report: The current report, or null.
   * :param answer: The desk's answer, or undefined.
   * :return: The text.
   */
  static statusLine(report, answer) {
    if (!report) {
      return "Waiting for your report.";
    }
    if (!answer) {
      return "Not asked yet.";
    }
    if (answer.tier === "likely" || answer.tier === "possible") {
      return `${answer.tier === "likely" ? "Likely" : "Possible"} match: ${answer.label} (${answer.itemId}). Collect at ${answer.collectAt}.`;
    }
    return answer.tier === "none" ? "Not here (yet)." : "Did not answer.";
  }

  /**
   * Show the report as chips.
   *
   * :param report: The current report, or null.
   */
  static drawReport(report) {
    const box = document.querySelector("#report-chips");
    box.replaceChildren();
    if (!report) {
      box.append(RelayView.text("span", "Tell the assistant below what you lost.", "chip muted"));
      return;
    }
    const when = `${report.lostFrom.slice(0, 16).replace("T", " ")} to ${report.lostTo.slice(11, 16)}`;
    for (const text of [report.category.replace("_", " "), report.color, report.brand, ...report.keywords, when, ...report.places]) {
      if (text) {
        box.append(RelayView.text("span", text, "chip"));
      }
    }
  }

  /**
   * Make an element with text.
   *
   * :param tag: The tag name.
   * :param text: Its text.
   * :param className: Its class.
   * :return: The element.
   */
  static text(tag, text, className) {
    const element = document.createElement(tag);
    element.textContent = text;
    element.className = className;
    return element;
  }
}

export const App = { page: new RelayPage(DESKS) };
RelayView.draw(App.page);
