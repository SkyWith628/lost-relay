// The lost-and-found desk's rules: matching a lost-item report against the desk's own
// found items, and checking an owner's hidden detail. Pure functions, no page access, so
// the page, the agent actions, the bridge and the tests all run the same rules.

/**
 * Item categories, shared by every desk built with the Desk Kit. A report and a found
 * item must have the same category to match.
 */
export const CATEGORIES = [
  "bag",
  "wallet",
  "phone",
  "electronics",
  "id_card",
  "keys",
  "clothing",
  "umbrella",
  "jewelry",
  "documents",
  "other",
];

/**
 * How long after the loss a found item still counts, in hours. Items are often handed
 * in the next day or moved between offices.
 */
const HANDOVER_HOURS = 72;

/**
 * Points needed for each tier. Category and time window are required before any points
 * count.
 */
const TIER_POINTS = {
  likely: 4,
  possible: 2,
};

/**
 * Most results a search returns, so a desk never hands over its whole list.
 */
const MAX_RESULTS = 3;

/**
 * Words dropped from places before comparing, in English and Korean.
 */
const PLACE_NOISE = /\b(station|stn|stop|line|exit|near|around|bus|subway|metro)\b|역$|정류장$|호선$|근처$|부근$/giu;

export class DeskCore {
  /**
   * Move a demo desk's found dates forward to today, keeping their distance from the day
   * the data was generated for. A real desk (demo false) is returned unchanged.
   *
   * Without this the demo goes stale: items pass their holding date a week after the
   * data was made, and "yesterday evening" no longer matches the scripted backpack.
   *
   * :param data: The desk data as generated, with generatedFor (YYYY-MM-DD, desk time).
   * :param now: The current time in milliseconds.
   * :return: The desk data with each item's foundAt moved by whole days.
   */
  static liveDates(data, now = Date.now()) {
    if (!data.desk?.demo || !/^\d{4}-\d{2}-\d{2}$/.test(data.generatedFor ?? "")) {
      return data;
    }
    const today = new Date(now + 9 * 3600 * 1000).toISOString().slice(0, 10);
    const days = Math.round((Date.parse(today) - Date.parse(data.generatedFor)) / 86400000);
    if (days <= 0) {
      return data;
    }
    const shift = (stamp) => {
      const moved = new Date(Date.parse(stamp) + days * 86400000 + 9 * 3600 * 1000).toISOString().slice(0, 19);
      return `${moved}+09:00`;
    };
    return {
      ...data,
      generatedFor: today,
      items: data.items.map((item) => ({ ...item, foundAt: shift(item.foundAt) })),
    };
  }

  /**
   * Lower-case a word and drop punctuation and spaces, for comparing tokens.
   *
   * :param text: Any text.
   * :return: The normalized text.
   */
  static normalize(text) {
    return String(text ?? "")
      .normalize("NFKC")
      .toLowerCase()
      .replace(/[\s\p{P}\p{S}]+/gu, "");
  }

  /**
   * Normalize a place name: drop words such as "station" or "역" first.
   *
   * :param text: A place name as someone typed it.
   * :return: The normalized place name.
   */
  static normalizePlace(text) {
    const words = String(text ?? "").normalize("NFKC").trim().split(/\s+/u);
    const kept = words.map((word) => word.replace(PLACE_NOISE, "")).filter(Boolean);
    return DeskCore.normalize(kept.join(""));
  }

  /**
   * Find the desk's place ids a report names, by any of each place's names.
   *
   * :param places: The desk's places, each with id and names.
   * :param mentioned: Place names from the report.
   * :return: The set of matching place ids.
   */
  static resolvePlaces(places, mentioned) {
    const wanted = new Set((mentioned ?? []).map(DeskCore.normalizePlace).filter(Boolean));
    const ids = new Set();
    for (const place of places) {
      for (const name of place.names) {
        if (wanted.has(DeskCore.normalizePlace(name))) {
          ids.add(place.id);
        }
      }
    }
    return ids;
  }

  /**
   * Score how close a found item's place is to the places in the report.
   *
   * :param desk: The desk's data, with places.
   * :param placeIds: The place ids the report names.
   * :param itemPlace: The place id where the item was found.
   * :return: 2 for the same place, 1 for a neighbor or the same route, 0 otherwise.
   */
  static placePoints(desk, placeIds, itemPlace) {
    if (placeIds.has(itemPlace)) {
      return 2;
    }
    const found = desk.places.find((place) => place.id === itemPlace);
    if (!found) {
      return 0;
    }
    for (const id of placeIds) {
      const named = desk.places.find((place) => place.id === id);
      if (found.neighbors?.includes(id) || named?.neighbors?.includes(itemPlace)) {
        return 1;
      }
      if (found.route && named?.route === found.route) {
        return 1;
      }
    }
    return 0;
  }

  /**
   * Check a report before searching. Returns the problem or null.
   *
   * :param report: The lost-item report.
   * :return: A reason the report cannot be searched, or null.
   */
  static reportProblem(report) {
    if (!CATEGORIES.includes(report.category)) {
      return `Unknown category. Use one of: ${CATEGORIES.join(", ")}.`;
    }
    const from = Date.parse(report.lostFrom);
    const to = Date.parse(report.lostTo);
    if (Number.isNaN(from) || Number.isNaN(to)) {
      return "lostFrom and lostTo must be dates with a time, such as 2026-12-13T18:00:00+09:00.";
    }
    if (to < from) {
      return "lostTo is before lostFrom.";
    }
    if (to - from > 14 * 24 * 3600 * 1000) {
      return "The time window is longer than 14 days. Ask when the item was last seen.";
    }
    return null;
  }

  /**
   * Match a lost-item report against the desk's found items.
   *
   * Only the category, color, brand, keywords and public label of an item are compared.
   * Hidden owner details are never read here.
   *
   * :param desk: The desk's data, with places and items.
   * :param report: category, lostFrom, lostTo, and optional color, brand, keywords, places.
   * :param now: The current time in milliseconds, for items past their holding date.
   * :return: {ok, tier, matches, checked} or {ok: false, reason}.
   */
  static search(desk, report, now = Date.now()) {
    const problem = DeskCore.reportProblem(report);
    if (problem) {
      return { ok: false, reason: problem };
    }
    const from = Date.parse(report.lostFrom);
    const until = Date.parse(report.lostTo) + HANDOVER_HOURS * 3600 * 1000;
    const placeIds = DeskCore.resolvePlaces(desk.places, report.places);
    const scored = [];
    for (const item of desk.items) {
      if (item.category !== report.category) {
        continue;
      }
      const foundAt = Date.parse(item.foundAt);
      if (foundAt < from || foundAt > until) {
        continue;
      }
      if (DeskCore.holdUntil(desk, item) < now) {
        continue;
      }
      const points = DeskCore.itemPoints(desk, report, placeIds, item);
      const tier = DeskCore.tierFor(points);
      if (tier !== "none") {
        scored.push({ item, points, tier });
      }
    }
    scored.sort((a, b) => b.points - a.points || Date.parse(a.item.foundAt) - Date.parse(b.item.foundAt));
    const matches = scored.slice(0, MAX_RESULTS).map((entry) => DeskCore.publicMatch(desk, entry));
    return {
      ok: true,
      desk: desk.desk.name,
      tier: matches[0]?.tier ?? "none",
      matches,
      placesUnderstood: [...placeIds],
      checked: `${desk.items.length} items held at ${desk.desk.name}`,
    };
  }

  /**
   * Add up the points of one item against a report.
   *
   * :param desk: The desk's data.
   * :param report: The report.
   * :param placeIds: The place ids the report names.
   * :param item: A found item of the same category, inside the time window.
   * :return: The item's points.
   */
  static itemPoints(desk, report, placeIds, item) {
    let points = 1;
    points += DeskCore.placePoints(desk, placeIds, item.place);
    if (report.color && item.color) {
      // A stated color that differs is strong evidence against: people rarely misname it.
      points += DeskCore.normalize(report.color) === DeskCore.normalize(item.color) ? 1 : -2;
    }
    if (report.brand && DeskCore.normalize(report.brand) === DeskCore.normalize(item.brand)) {
      points += 1;
    }
    const label = DeskCore.normalize(item.label);
    const keywords = (report.keywords ?? []).map(DeskCore.normalize).filter((word) => word.length > 1);
    if (keywords.some((word) => label.includes(word))) {
      points += 1;
    }
    return points;
  }

  /**
   * Turn points into a tier.
   *
   * :param points: The item's points.
   * :return: "likely", "possible" or "none".
   */
  static tierFor(points) {
    if (points >= TIER_POINTS.likely) {
      return "likely";
    }
    if (points >= TIER_POINTS.possible) {
      return "possible";
    }
    return "none";
  }

  /**
   * The last moment the desk keeps an item before it moves to the police or is disposed.
   *
   * :param desk: The desk's data, with desk.holdDays.
   * :param item: A found item.
   * :return: The time in milliseconds.
   */
  static holdUntil(desk, item) {
    return Date.parse(item.foundAt) + desk.desk.holdDays * 24 * 3600 * 1000;
  }

  /**
   * What a match may show outside the desk: no hidden details, no finder.
   *
   * :param desk: The desk's data.
   * :param entry: The scored item.
   * :return: The public match.
   */
  static publicMatch(desk, entry) {
    const place = desk.places.find((candidate) => candidate.id === entry.item.place);
    return {
      itemId: entry.item.id,
      tier: entry.tier,
      label: entry.item.label,
      foundAt: entry.item.foundAt,
      foundPlace: place?.names[0] ?? entry.item.place,
      heldAt: desk.desk.office,
      holdUntil: new Date(DeskCore.holdUntil(desk, entry.item)).toISOString().slice(0, 10),
    };
  }

  /**
   * Hash an owner detail the way the desk stores it.
   *
   * :param salt: The desk's salt.
   * :param word: One normalized word.
   * :return: A promise of the hex SHA-256 of salt and word.
   */
  static async hashWord(salt, word) {
    const bytes = new TextEncoder().encode(`${salt}:${word}`);
    const digest = await crypto.subtle.digest("SHA-256", bytes);
    return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
  }

  /**
   * Check the detail a claimant gives against the item's hidden details.
   *
   * The desk keeps only salted hashes of a few words, such as what was inside the bag. A
   * claimant's answer matches when any of its words hashes to one of them. This is a
   * first check before the visit; staff still check ID at the counter.
   *
   * :param desk: The desk's data, with desk.salt.
   * :param item: The found item, with hidden (a list of hashes).
   * :param answer: The claimant's own words.
   * :return: A promise of true when a word matches.
   */
  static async checkOwnerDetail(desk, item, answer) {
    const words = String(answer ?? "")
      .normalize("NFKC")
      .toLowerCase()
      .split(/[\s,.;/]+/u)
      .map(DeskCore.normalize)
      .filter((word) => word.length > 1);
    const hidden = new Set(item.hidden ?? []);
    for (const word of words.flatMap(DeskCore.stems)) {
      if (hidden.has(await DeskCore.hashWord(desk.desk.salt, word))) {
        return true;
      }
    }
    return false;
  }

  /**
   * A word and the word without a trailing Korean particle, such as 노트북이 → 노트북.
   *
   * :param word: One normalized word.
   * :return: The word, and its stem when a particle was removed.
   */
  static stems(word) {
    const stem = word.replace(/(이랑|하고|에서|이|가|을|를|은|는|과|와|도|랑)$/u, "");
    return stem && stem !== word && stem.length > 1 ? [word, stem] : [word];
  }

  /**
   * Check a pickup request before asking the visitor anything.
   *
   * :param desk: The desk's data.
   * :param request: itemId and visitDate (YYYY-MM-DD).
   * :param now: The current time in milliseconds.
   * :return: A reason the request cannot go ahead, or null.
   */
  static pickupProblem(desk, request, now = Date.now()) {
    const item = desk.items.find((candidate) => candidate.id === request.itemId);
    if (!item) {
      return "No found item has that id at this desk. Search again first.";
    }
    const visit = Date.parse(`${request.visitDate}T23:59:59Z`);
    if (Number.isNaN(visit)) {
      return "visitDate must be a date such as 2026-12-15.";
    }
    if (visit < now) {
      return "visitDate is in the past.";
    }
    if (visit > DeskCore.holdUntil(desk, item) + 24 * 3600 * 1000) {
      return `The desk keeps this item until ${new Date(DeskCore.holdUntil(desk, item)).toISOString().slice(0, 10)}. Pick an earlier day.`;
    }
    const weekday = new Date(`${request.visitDate}T12:00:00Z`).getUTCDay();
    if (!desk.desk.openDays.includes(weekday)) {
      return `The desk is closed that day. It opens on ${DeskCore.dayNames(desk.desk.openDays)}.`;
    }
    return null;
  }

  /**
   * Name the days of the week a desk opens.
   *
   * :param days: Day numbers, 0 for Sunday.
   * :return: The day names, comma-separated.
   */
  static dayNames(days) {
    const names = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
    return days.map((day) => names[day]).join(", ");
  }

  /**
   * Make a short pickup reference from the item and visit date.
   *
   * :param request: itemId and visitDate.
   * :return: A reference such as "LR-M014-1215".
   */
  static pickupReference(request) {
    const day = request.visitDate.slice(5).replace("-", "");
    return `LR-${request.itemId.toUpperCase()}-${day}`;
  }
}
