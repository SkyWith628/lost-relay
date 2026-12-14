// The pickup request another site's assistant can start, made in a window on this desk.
//
// The owner types a detail only they would know, their name and phone number here, on
// the desk's own page. The desk's code checks the detail against the item's hidden
// details. The calling assistant gets back only a reference and the visit day, never what
// the owner typed.
import { DESK, CALLERS } from "../js/desk-data.js";
import { DeskCore } from "../js/desk-core.js";

/**
 * Shares one write, a pickup request, with the sites listed in CALLERS.
 */
export class WriteWindow {
  /**
   * The owner's own details, which the agents never see.
   */
  static FIELDS = [
    {
      name: "ownerDetail",
      label: "Something only the owner would know, such as what was inside",
      type: "text",
      autocomplete: "off",
      maxLength: 120,
    },
    {
      name: "name",
      label: "Your name",
      type: "text",
      autocomplete: "name",
      maxLength: 60,
    },
    {
      name: "phone",
      label: "Phone number",
      type: "tel",
      autocomplete: "tel",
      maxLength: 20,
    },
  ];

  static CONFIRM_LABEL = "Request pickup";

  /**
   * Describe the shared write.
   *
   * :return: The action definition.
   */
  static definition() {
    return {
      name: "request_pickup",
      description: "Ask this desk to hold a found item for the owner to collect on a day. Call search_found first and use its itemId. A window opens on this desk, where the owner types a detail only they would know, their name and phone number, so never ask for them. The desk checks the detail itself. Returns only once the owner has confirmed or cancelled there: with ok true, a reference, the item and the visit day; or ok false with the desk's reason.",
      effect: "irreversible",
      availability: "bridge",
      callerOrigins: CALLERS,
      confirmsInWindow: true,
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["itemId", "visitDate"],
        properties: {
          itemId: {
            type: "string",
            enum: DESK.items.map((item) => item.id),
            description: "Item id from search_found.",
          },
          visitDate: {
            type: "string",
            pattern: "^\\d{4}-\\d{2}-\\d{2}$",
            description: "The day the owner will come, YYYY-MM-DD, on a day the desk opens.",
          },
        },
      },
      execute: WriteWindow.start,
    };
  }

  /**
   * Check the request with the desk's rules, then ask the owner in this window.
   *
   * :param args: The validated request.
   * :param context: The bridge's call details, with the calling site's origin.
   * :return: A refusal now, or a promise of the result or the owner's cancel.
   */
  static start(args, context) {
    const problem = DeskCore.pickupProblem(DESK, args);
    if (problem) {
      return { ok: false, reason: problem };
    }
    const state = {
      item: DESK.items.find((item) => item.id === args.itemId),
      request: args,
      caller: WriteWindow.hostOf(context?.callerOrigin),
      done: false,
      tries: 0,
    };
    return new Promise(WriteWindow.showForm.bind(null, state));
  }

  /**
   * Show the item, the visit day and the owner's form, and wait.
   *
   * :param state: The window's state.
   * :param resolve: Resolves the action with its result.
   */
  static showForm(state, resolve) {
    state.resolve = resolve;
    document.title = DESK.desk.name;
    const sheet = document.createElement("link");
    sheet.rel = "stylesheet";
    sheet.href = new URL("../styles.css", import.meta.url).href;
    document.head.append(sheet);
    document.documentElement.style.setProperty("--desk-accent", DESK.desk.accent);
    const header = document.createElement("header");
    header.className = "site-header";
    header.append(WriteWindow.element("span", DESK.desk.name, "brand"));
    const box = WriteWindow.element("main", "", "write-window");
    box.append(
      WriteWindow.intro(state),
      WriteWindow.summaryCard(state),
      WriteWindow.form(state, box),
    );
    document.body.append(header, box);
    state.form.elements[WriteWindow.FIELDS[0].name].focus();
  }

  /**
   * Say which site asked, and that the owner's details stay here.
   *
   * :param state: The window's state.
   * :return: The intro section.
   */
  static intro(state) {
    const intro = WriteWindow.element("section", "", "intro");
    intro.append(
      WriteWindow.element("h1", "Collect your item"),
      WriteWindow.element("p", `The assistant on ${state.caller} asked us to hold this item for you. Type your answers here, not in the chat. Its chat gets only the reference and your visit day.`),
    );
    return intro;
  }

  /**
   * Show the item and the visit, with the desk's terms.
   *
   * :param state: The window's state.
   * :return: The summary section.
   */
  static summaryCard(state) {
    const card = WriteWindow.element("section", "", "panel");
    card.setAttribute("aria-label", "What you are requesting");
    const place = DESK.places.find((candidate) => candidate.id === state.item.place);
    for (const line of [
      `Item: ${state.item.label}, found ${state.item.foundAt.slice(0, 16).replace("T", " ")} at ${place?.names[0] ?? state.item.place}.`,
      `Visit: ${state.request.visitDate} at ${DESK.desk.office} (${DESK.desk.hours}).`,
      "Bring a photo ID. Staff check it at the counter before handing anything over.",
    ]) {
      card.append(WriteWindow.element("p", line));
    }
    return card;
  }

  /**
   * Make the owner's form.
   *
   * :param state: The window's state.
   * :param box: The window's main box.
   * :return: The form.
   */
  static form(state, box) {
    const form = WriteWindow.element("form", "", "panel");
    form.noValidate = true;
    state.form = form;
    state.messages = { request: WriteWindow.message("request") };
    state.messages.request.setAttribute("role", "alert");
    const fieldset = document.createElement("fieldset");
    fieldset.append(WriteWindow.element("legend", "Your answers"));
    for (const field of WriteWindow.FIELDS) {
      fieldset.append(WriteWindow.field(state, field));
    }
    const confirmButton = WriteWindow.element("button", WriteWindow.CONFIRM_LABEL);
    confirmButton.type = "submit";
    const cancelButton = WriteWindow.element("button", "Don't request", "secondary");
    cancelButton.type = "button";
    const actions = WriteWindow.element("div", "", "actions");
    actions.append(confirmButton, cancelButton);
    form.append(state.messages.request, fieldset, actions);
    form.addEventListener("submit", (event) => WriteWindow.submit(state, box, event));
    cancelButton.addEventListener("click", () => WriteWindow.cancel(state, box));
    return form;
  }

  /**
   * Make one labelled field with its error line.
   *
   * :param state: The window's state.
   * :param field: The field's description.
   * :return: The field's wrapper.
   */
  static field(state, field) {
    const id = `write-${field.name}`;
    const wrap = WriteWindow.element("div", "", "field");
    const label = WriteWindow.element("label", field.label);
    label.htmlFor = id;
    const input = document.createElement("input");
    Object.assign(input, { id, name: field.name, type: field.type, autocomplete: field.autocomplete, maxLength: field.maxLength, required: true });
    state.messages[field.name] = WriteWindow.message(field.name);
    input.setAttribute("aria-describedby", state.messages[field.name].id);
    wrap.append(label, input, state.messages[field.name]);
    return wrap;
  }

  /**
   * Check the owner's answers, then make the request.
   *
   * :param state: The window's state.
   * :param box: The window's main box.
   * :param event: The submit event.
   */
  static async submit(state, box, event) {
    event.preventDefault();
    if (state.done) {
      return;
    }
    const details = Object.fromEntries(WriteWindow.FIELDS.map((field) => [field.name, state.form.elements[field.name].value.trim()]));
    const errors = WriteWindow.detailErrors(details);
    if (Object.keys(errors).length === 0 && !(await DeskCore.checkOwnerDetail(DESK, state.item, details.ownerDetail))) {
      state.tries += 1;
      errors.ownerDetail = state.tries >= 3
        ? "That still does not match our record. Please visit the desk with photo ID, and staff will help."
        : "That does not match what we noted about this item. Try another detail, such as something inside it.";
    }
    WriteWindow.showErrors(state, errors);
    if (Object.keys(errors).length > 0) {
      if (state.tries >= 3) {
        WriteWindow.finish(state, box, { ok: false, reason: "The owner check did not match after 3 tries. Nothing was reserved; the owner can still visit the desk with photo ID." }, "Not reserved");
      }
      return;
    }
    const reference = DeskCore.pickupReference(state.request);
    WriteWindow.finish(state, box, {
      ok: true,
      reference,
      item: state.item.label,
      visitDate: state.request.visitDate,
      collectAt: DESK.desk.office,
      hours: DESK.desk.hours,
      note: "Reserved. The owner answered the desk's check and gave their details in this desk's window, which has now closed. They must bring photo ID.",
    }, `Reserved: ${reference}`);
  }

  /**
   * The checks the form runs before the owner check.
   *
   * :param details: The owner's answers.
   * :return: Field name to message.
   */
  static detailErrors(details) {
    const errors = {};
    if (details.ownerDetail.length < 2) {
      errors.ownerDetail = "Tell us one thing only the owner would know.";
    }
    if (details.name.length < 1) {
      errors.name = "Type your name.";
    }
    if (!/^[0-9+\-\s]{8,20}$/.test(details.phone)) {
      errors.phone = "Type a phone number with 8 to 20 digits.";
    }
    return errors;
  }

  /**
   * Show the end of the request and give the calling assistant its result.
   *
   * :param state: The window's state.
   * :param box: The window's main box.
   * :param result: What the calling assistant gets.
   * :param title: The heading the owner sees.
   */
  static finish(state, box, result, title) {
    state.done = true;
    const end = WriteWindow.element("section", "", "panel");
    end.append(
      WriteWindow.element("h2", title),
      WriteWindow.element("p", result.ok ? `Come on ${result.visitDate} to ${result.collectAt} with photo ID. This window closes now.` : result.reason),
    );
    box.replaceChildren(end);
    state.resolve(result);
  }

  /**
   * The owner cancelled.
   *
   * :param state: The window's state.
   * :param box: The window's main box.
   */
  static cancel(state, box) {
    if (state.done) {
      return;
    }
    WriteWindow.finish(state, box, { ok: false, reason: "The visitor cancelled in the desk's window. Nothing was reserved." }, "Cancelled");
  }

  /**
   * Show each field's error, and focus the first.
   *
   * :param state: The window's state.
   * :param errors: Field name to message.
   */
  static showErrors(state, errors) {
    let first = null;
    for (const name of Object.keys(state.messages)) {
      const text = errors[name] || "";
      state.messages[name].textContent = text;
      state.messages[name].hidden = !text;
      const input = state.form.elements[name];
      if (input) {
        input.setAttribute("aria-invalid", text ? "true" : "false");
        first ??= text ? input : null;
      }
    }
    first?.focus();
  }

  /**
   * The calling site's host, for the intro.
   *
   * :param origin: The calling site's origin.
   * :return: Its host, or "another site".
   */
  static hostOf(origin) {
    try {
      return new URL(origin).host;
    } catch {
      return "another site";
    }
  }

  /**
   * Make an element with text.
   *
   * :param tag: The tag name.
   * :param text: Its text.
   * :param className: An optional class.
   * :return: The element.
   */
  static element(tag, text, className = "") {
    const element = document.createElement(tag);
    element.textContent = text;
    if (className) {
      element.className = className;
    }
    return element;
  }

  /**
   * Make a hidden error line for a field.
   *
   * :param name: The field's name.
   * :return: The line.
   */
  static message(name) {
    const line = WriteWindow.element("p", "", "field-error");
    line.id = `write-${name}-error`;
    line.hidden = true;
    return line;
  }
}
