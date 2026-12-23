/* You don't need to edit this file. All questions and settings are in config.js. */
(function () {
  "use strict";

  var config = window.SURVEY_CONFIG;
  var screenEl = document.getElementById("screen");
  var topEl = document.getElementById("top");
  var footEl = document.getElementById("foot");
  var waterEl = document.getElementById("water");

  if (!config) {
    screenEl.append(el("p", { class: "plain" },
      "Setup: config.js has a typing mistake, so the survey can't start. Look for a missing quote or comma near your last change."));
    return;
  }

  // "color" or "blue". Every blue picture has the same name plus "-blue".
  var lookMatch = /[?&]look=(color|blue)/.exec(location.search);
  var look = lookMatch ? lookMatch[1] : config.look;
  var suffix = look === "blue" ? "-blue" : "";
  document.documentElement.setAttribute("data-look", suffix ? "blue" : "color");
  if (suffix) {
    document.querySelector('link[rel="icon"]').href = "assets/favicon-blue.png";
    document.querySelector('link[rel="apple-touch-icon"]').href = "assets/badge-blue.png";
  }

  /* ------------------------------------------------------------------
     Saved progress (stays on this device, deleted once answers are sent)
     ------------------------------------------------------------------ */

  var STORAGE_KEY = "hydration-research";
  var MAX_AGE = 24 * 60 * 60 * 1000;   // Forget half-finished answers after a day.
  var PATHS = ["survey", "test", "interview"];
  var entry = readEntry();
  var state = loadState();
  var sending = false;

  // "path" is the choice on the main menu ("" = the menu itself).
  function newState() {
    return { id: randomId(), path: entry, step: "welcome", src: readSource(), consent: {}, done: {},
             name: "", email: "", answers: {}, versions: {}, savedAt: Date.now() };
  }

  function loadState() {
    var fresh = newState();
    try {
      var saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
      if (saved && saved.id && saved.answers && saved.versions && Date.now() - saved.savedAt < MAX_AGE) {
        // Remember the first link that brought this person here.
        if (saved.src === "direct") saved.src = fresh.src;
        fresh = Object.assign(fresh, saved);
        if (entry && fresh.path !== entry) { fresh.path = entry; fresh.step = "welcome"; }
      }
    } catch (e) { /* Private mode or blocked storage: carry on without saving. */ }
    return fresh;
  }

  // A link with ?go=survey, ?go=test or ?go=interview opens that part directly,
  // without showing the menu (and its logo) first.
  function readEntry() {
    var match = /[?&]go=([a-z]+)/.exec(location.search);
    return match && PATHS.includes(match[1]) ? match[1] : "";
  }

  function saveState() {
    state.savedAt = Date.now();
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch (e) { /* see above */ }
  }

  function clearState() {
    try { localStorage.removeItem(STORAGE_KEY); } catch (e) { /* see above */ }
  }

  function readSource() {
    var match = /[?&]src=([^&#]*)/.exec(location.search);
    var value = "";
    try { value = match ? decodeURIComponent(match[1]) : ""; } catch (e) { /* malformed link */ }
    return value.toLowerCase().replace(/[^a-z0-9_-]/g, "").slice(0, 30) || "direct";
  }

  function randomId() {
    var bytes = crypto.getRandomValues(new Uint8Array(12));
    return Array.from(bytes, function (b) { return b.toString(16).padStart(2, "0"); }).join("");
  }

  function deviceType() {
    var touchMac = /Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1;   // iPad
    return touchMac || /Mobi|Android|iPhone|iPad|iPod/i.test(navigator.userAgent) ? "mobile" : "desktop";
  }

  /* ------------------------------------------------------------------
     Talking to the Google Apps Script
     ------------------------------------------------------------------ */

  // text/plain keeps this a "simple" request, so the browser skips the CORS
  // preflight that Apps Script can't answer.
  async function callScript(action, data, timeout) {
    if (!config.scriptUrl) throw new Error("scriptUrl is empty in config.js");
    var controller = new AbortController();
    var timer = setTimeout(function () { controller.abort(); }, timeout);
    try {
      var response = await fetch(config.scriptUrl, {
        method: "POST",
        headers: { "Content-Type": "text/plain;charset=utf-8" },
        body: JSON.stringify(Object.assign({ action: action }, data)),
        credentials: "omit",
        signal: controller.signal
      });
      if (!response.ok) throw new Error("HTTP " + response.status);
      return await response.json();
    } finally {
      clearTimeout(timer);
    }
  }

  /* ------------------------------------------------------------------
     A/B versions
     ------------------------------------------------------------------ */

  // Random, but leaning towards whichever version has fewer answers so far.
  // It never becomes a certainty: if a whole class starts at the same moment,
  // everyone sees the same counts and must not all get the same version.
  function pickVersion(count) {
    var difference = count ? count.A - count.B : 0;
    var lean = Math.max(-0.35, Math.min(0.35, difference * 0.03));
    return Math.random() < 0.5 - lean ? "A" : "B";
  }

  var countsRequest = null;
  function requestCounts() {
    countsRequest = countsRequest || callScript("counts", {}, 6000)
      .then(function (reply) { return reply.counts || {}; })
      .catch(function () { return {}; });   // No counts: plain 50/50.
    return countsRequest;
  }

  function assignVersions(counts) {
    config.abTests.forEach(function (test) {
      if (!state.versions[test.id]) state.versions[test.id] = pickVersion(counts[test.id]);
    });
  }

  /* ------------------------------------------------------------------
     Steps
     ------------------------------------------------------------------ */

  function isSkipped(question) {
    var rule = question.skipIf;
    return !!rule && state.answers[rule.question] === rule.answer;
  }

  // Rebuilt every time, because some questions depend on earlier answers.
  function steps() {
    if (!state.path) return [{ key: "menu", render: renderMenu }];
    var list = [{ key: "welcome", render: renderWelcome }, { key: "info", counted: true, render: renderInfo }];

    if (state.path === "survey") {
      var groups = [];
      config.questions.forEach(function (q) {
        if (q.withPrevious && groups.length) groups[groups.length - 1].push(q);
        else groups.push([q]);
      });
      groups.forEach(function (group) {
        var visible = group.filter(function (q) { return !isSkipped(q); });
        if (visible.length) list.push({ key: "q:" + group[0].id, counted: true, questions: visible, render: renderSurvey });
      });
    }
    if (state.path === "test") {
      list.push({ key: "reveal", render: renderReveal });
      config.abTests.forEach(function (test) {
        list.push({ key: "ab:" + test.id, counted: true, test: test, render: renderTest });
      });
      list.push({ key: "commitment", counted: true, questions: [config.commitment], render: renderCommitment });
    }
    if (state.path === "interview") {
      list.push({ key: "slot", counted: true, render: renderSlots });
    }
    return list;
  }

  function currentIndex(list) {
    return Math.max(0, list.findIndex(function (s) { return s.key === state.step; }));
  }

  function goTo(key) {
    state.step = key;
    saveState();
    render(true);
  }

  function choosePath(path) {
    state.path = path;
    goTo("welcome");
  }

  function move(offset) {
    var list = steps();
    goTo(list[currentIndex(list) + offset].key);
  }

  function render(moveFocus) {
    var list = steps();
    var index = currentIndex(list);
    var step = list[index];
    screenEl.className = "";
    screenEl.replaceChildren();
    renderTop(list, step);
    renderFoot(step);
    step.render(step, list[index - 1], index === list.length - 1);
    if (moveFocus) focusStart();
  }

  function focusStart() {
    window.scrollTo(0, 0);
    var target = screenEl.querySelector("h1, h2, .label");
    if (!target) return;
    target.setAttribute("tabindex", "-1");
    target.focus({ preventScroll: true });
  }

  function renderTop(list, step) {
    topEl.hidden = !step.counted;
    topEl.replaceChildren();
    var counted = list.filter(function (s) { return s.counted; });
    var position = counted.indexOf(step);
    var percent = step.counted ? Math.round((position + 1) / (counted.length + 1) * 100) : 0;
    // The logo screens stay pure Midnight Black, so no water there.
    setWater(step.key === "reveal" || step.key === "menu" ? 0 : 7 + percent * 0.4);
    if (!step.counted) return;

    var label = (position + 1) + " of " + counted.length;
    var title = state.path === "survey"   // No brand during the survey.
      ? el("p", { class: "top-title" }, config.paths.survey.title)
      : el("div", { class: "brand" },
          el("img", { src: "assets/badge" + suffix + ".png", width: 40, height: 40, alt: "Kraken Hydration logo" }),
          el("p", { class: "top-title" }, "Kraken Hydration"));
    var bar = el("span");
    bar.style.width = percent + "%";
    topEl.append(
      el("div", { class: "top-row" }, title, el("p", { class: "top-step" }, label)),
      el("div", { class: "progress", role: "progressbar", "aria-label": "Progress",
                  "aria-valuemin": 0, "aria-valuemax": 100, "aria-valuenow": percent, "aria-valuetext": "Step " + label }, bar));
  }

  function setWater(level) {
    waterEl.style.transform = "translateY(" + (level ? 100 - level : 110) + "%)";
  }

  function renderFoot(step) {
    footEl.replaceChildren();
    var onMenu = step.key === "menu";
    if (!onMenu && !entry) {
      footEl.append(el("button", { class: "link", type: "button", onclick: openMenu }, "Main menu"));
    }
    // On a shared computer the next person needs a way to clear someone else's answers.
    if (step.counted || (onMenu && state.name)) {
      footEl.append(el("button", { class: "link", type: "button", onclick: function () { askToErase(step); } }, "Not you? Start over"));
    }
    footEl.hidden = !footEl.children.length;
  }

  function openMenu() {
    if (sending) return;
    state.path = "";
    goTo("menu");
  }

  function askToErase(step) {
    if (sending) return;
    footEl.replaceChildren(
      el("p", { id: "erase-text" }, "Erase these answers and start again?"),
      el("button", { class: "link", type: "button", "aria-describedby": "erase-text", onclick: function () {
        clearState();
        state = newState();
        countsRequest = null;
        render(true);
      } }, "Yes, erase"),
      el("button", { class: "link", type: "button", onclick: function () { renderFoot(step); } }, "Keep going"));
    footEl.querySelector("button").focus();
  }

  /* ------------------------------------------------------------------
     Screens
     ------------------------------------------------------------------ */

  function setupBox() {
    var problems = configProblems();
    return problems.length ? el("div", { class: "card setup" },
      el("p", {}, el("strong", {}, "Setup: fix this in config.js before sharing")),
      el("ul", {}, problems.map(function (p) { return el("li", {}, p); }))) : null;
  }

  function logo(extraClass) {
    return el("img", { class: "logo " + extraClass, src: "assets/logo" + suffix + ".webp", width: 1536, height: 1024, alt: "Kraken Hydration logo" });
  }

  function renderMenu() {
    screenEl.className = "is-wide is-menu";
    screenEl.append(el("div", {}, setupBox(), el("div", { class: "menu" },
      logo("logo-menu"),
      el("div", {},
        el("h1", { class: "screen-title" }, config.menuQuestion),
        el("div", { class: "menu-list" }, PATHS.map(function (path) {
          var text = config.paths[path];
          var done = state.done[path];
          var item = el("button", { class: "menu-item menu-" + path, type: "button", onclick: function () { choosePath(path); } },
            el("span", { class: "menu-name" }, text.menuTitle),
            el("span", { class: "menu-text" }, done ? "Done. Thank you!" : text.menuText));
          item.disabled = !!done;
          return item;
        }))))));
  }

  function renderWelcome() {
    screenEl.className = "is-wide";
    var path = state.path;
    var text = config.paths[path];
    var checkbox = el("input", { type: "checkbox", id: "consent", "aria-describedby": "consent-error" });
    checkbox.checked = !!state.consent[path];
    var option = optionLabel(checkbox, config.consent, "consent");
    var error = errorBox("consent-error");
    var block = el("div", {}, option, error);
    checkbox.addEventListener("change", function () {
      state.consent[path] = checkbox.checked;
      saveState();
      setError(block, error, "");
    });

    var form = makeForm(function () {
      if (!state.consent[path]) {
        setError(block, error, "Please tick the box to take part.");
        checkbox.focus();
        return;
      }
      if (path === "test") { requestCounts(); countsRequest = null; }   // Wakes the script up, so later replies are quicker.
      move(1);
    }, "Start");
    form.prepend(block);

    screenEl.append(el("div", {},
      setupBox(),
      el("div", { class: "welcome" },
        el("div", {},
          el("h1", { class: "welcome-title" }, text.title),
          el("p", { class: "lead" }, text.purpose),
          el("p", { class: "duration" }, text.duration)),
        el("div", {},
          el("div", { class: "card" }, el("dl", { class: "privacy" }, config.privacy.map(function (row) {
            var own = row[0] === "Your name and email" && text.nameAndEmail;
            return el("div", {}, el("dt", {}, row[0]), el("dd", {}, own || row[1]));
          }))),
          form))));
    form.style.marginTop = "20px";
  }

  function renderInfo() {
    var name = textField("name", "Full name", { autocomplete: "name", maxlength: 60 });
    var email = textField("email", "Email", { type: "email", inputmode: "email", autocomplete: "email",
      autocapitalize: "none", spellcheck: "false", maxlength: 120, placeholder: "name@gmail.com" });

    var form = makeForm(async function (button) {
      setError(name.block, name.error, nameProblem(state.name));
      setError(email.block, email.error, emailProblem(state.email));
      var firstBad = form.querySelector(".has-error input");
      if (firstBad) return firstBad.focus();

      // An early check, so nobody answers everything only to be turned away.
      // If it fails, continue: the script checks again when saving.
      setBusy(button, true, "Checking…");
      var duplicate = false;
      try {
        duplicate = (await callScript("check", { path: state.path, email: state.email.trim() }, 8000)).duplicate === true;
      } catch (e) { /* offline or not set up yet */ }
      setBusy(button, false, "Continue");
      if (duplicate) {
        setError(email.block, email.error, state.path === "interview"
          ? "This email already has an interview booked. Each person can book one."
          : "Someone already answered this part with this email. Each person can answer once, so thank you if that was you!");
        email.input.focus();
        return;
      }
      if (state.returnTo) {
        var next = state.returnTo;
        delete state.returnTo;
        return goTo(next);
      }
      move(1);
    }, "Continue");
    form.prepend(el("div", { class: "form" }, name.block, email.block));

    screenEl.append(
      el("h1", { class: "screen-title" }, "First, who's answering?"),
      el("p", { class: "screen-text" }, "Use a Google or Microsoft email, such as Gmail or Outlook" + schoolHint() + "."),
      form);
  }

  function renderSurvey(step, previous, isLast) {
    if (isLast) return renderLast(step.questions, "Send my answers", previous.key);
    var form = makeForm(function () {
      if (checkQuestions(form, step.questions)) move(1);
    }, "Next", previous.key);
    form.prepend.apply(form, step.questions.map(questionBlock));
    screenEl.append(form);
  }

  // The last screen of each part: same as a question screen, but it sends.
  function renderLast(questions, buttonText, backTo) {
    var notice = el("div", { role: "alert" });
    var form = makeForm(function (button) {
      if (checkQuestions(form, questions)) send(button, notice, buttonText);
    }, buttonText, backTo);
    form.prepend.apply(form, questions.map(questionBlock));
    form.append(notice);
    screenEl.append(form);
    return notice;
  }

  function renderReveal() {
    screenEl.className = "is-brand";
    requestCounts();
    config.abTests.forEach(function (test) {   // Load pictures early.
      ["A", "B"].forEach(function (v) { if (test[v].image) new Image().src = test[v].image; });
    });
    var form = makeForm(async function (button) {
      setBusy(button, true, "Loading…");
      assignVersions(await requestCounts());
      move(1);
    }, "Continue");
    screenEl.append(
      logo("logo-reveal"),
      el("h1", { class: "reveal-line" }, config.revealLine),
      form);
  }

  function renderTest(step) {
    var test = step.test;
    if (!state.versions[test.id]) { assignVersions({}); saveState(); }
    var version = test[state.versions[test.id]];
    var question = { id: "ab_" + test.id, type: "single", text: config.abQuestion, options: config.abOptions };

    var picture = el("div", { class: "product-picture" });
    var form = makeForm(function () {
      if (checkQuestions(form, [question])) move(1);
    }, "Next");
    if (version.image) loadPicture(picture, version);
    else picture.innerHTML = BOTTLE_DRAWING;

    form.prepend(
      el("div", { class: "card product" }, picture,
        el("p", { class: "product-name" }, test.product),
        version.detail ? el("p", { class: "product-detail" }, version.detail) : null),
      questionBlock(question));
    screenEl.append(form);
  }

  function loadPicture(holder, version) {
    var img = el("img", { src: version.image, alt: version.alt || "" });
    img.onerror = function () {
      holder.replaceChildren(el("div", {},
        el("p", {}, "The picture didn't load."),
        el("button", { class: "link", type: "button", onclick: function () {
          loadPicture(holder, { image: version.image.split("?")[0] + "?retry=" + Date.now(), alt: version.alt });
        } }, "Load it again")));
    };
    holder.replaceChildren(img);
  }

  function renderCommitment(step) {
    renderLast(step.questions, "Send my answers");
  }

  async function renderSlots(step, previous, isLast, message) {
    screenEl.append(el("p", { role: "status" }, "Loading free times…"));
    var taken = null;
    try {
      taken = (await callScript("slots", {}, 15000)).taken;
    } catch (e) { console.error("Loading times failed:", e); }
    if (state.path !== "interview" || state.step !== step.key) return;   // They left meanwhile.
    screenEl.replaceChildren();

    if (!Array.isArray(taken)) {
      var retry = makeForm(function () { render(true); }, "Try again");
      retry.prepend(el("h1", { class: "screen-title" }, "We couldn't load the free times."),
        el("p", { class: "screen-text" }, "Check your internet connection, then press Try again."));
      screenEl.append(retry);
      return focusStart();
    }
    var free = config.interview.slots.filter(function (slot) { return !taken.includes(slot.trim()); });
    if (!free.includes(state.answers.interview_time)) delete state.answers.interview_time;
    if (!free.length) {
      screenEl.append(el("h1", { class: "screen-title" }, config.interview.noSlots));
      return focusStart();
    }
    var notice = renderLast([{ id: "interview_time", type: "single", text: config.interview.text,
                               note: config.interview.note, options: free }], "Book this time", previous.key);
    focusStart();
    if (message) notice.append(el("div", { class: "card notice" }, el("p", {}, el("strong", {}, message))));
  }

  function renderThanks(path, slot) {
    var own = path === "interview" ? config.interview : config;
    screenEl.className = "is-brand";
    topEl.hidden = true;
    footEl.hidden = true;
    setWater(0);
    var form = makeForm(function () {
      if (entry) {   // Arrived by a direct link: from now on behave as if they came by the menu.
        entry = "";
        history.replaceState(null, "", location.href.replace(/([?&])go=[a-z]+&?/, "$1"));
      }
      render(true);
    }, "Main menu");
    screenEl.replaceChildren(
      logo("logo-thanks"),
      el("p", { class: "tagline" }, config.tagline),
      el("h1", { class: "screen-title thanks-title" }, own.thanksTitle),
      slot ? el("p", { class: "booked" }, slot) : "",
      el("p", { class: "thanks-text" }, own.thanksText),
      form);
    focusStart();
  }

  /* ------------------------------------------------------------------
     Sending
     ------------------------------------------------------------------ */

  function buildAnswers() {
    var row = {};
    if (state.path === "survey") {
      config.questions.forEach(function (q) {
        var answer = isSkipped(q) ? "Not asked" : state.answers[q.id];
        row[q.id] = Array.isArray(answer) ? answer.join(", ") : String(answer).trim();
      });
    } else if (state.path === "test") {
      config.abTests.forEach(function (test) {
        row[test.id + "_version"] = state.versions[test.id];
        row[test.id + "_answer"] = state.answers["ab_" + test.id];
      });
      row[config.commitment.id] = state.answers[config.commitment.id];
    } else {
      row.interview_time = state.answers.interview_time.trim();
    }
    return row;
  }

  // The first step with a missing answer (only possible if config.js changed midway).
  function firstIncomplete() {
    if (nameProblem(state.name) || emailProblem(state.email)) return "info";
    var bad = steps().find(function (s) {
      if (s.questions) return s.questions.some(questionProblem);
      if (s.test) return !state.versions[s.test.id] || questionProblem({ id: "ab_" + s.test.id, options: config.abOptions });
    });
    return bad && bad.key;
  }

  async function send(button, notice, buttonText) {
    if (sending) return;
    var incomplete = firstIncomplete();
    if (incomplete) return goTo(incomplete);

    sending = true;
    screenEl.querySelectorAll("input").forEach(function (i) { i.disabled = true; });
    setBusy(button, true, "Sending…");
    notice.replaceChildren();

    var reply;
    try {
      reply = await callScript("submit", {
        path: state.path, id: state.id, name: state.name.trim(), email: state.email.trim(),
        src: state.src, device: deviceType(), answers: buildAnswers()
      }, 40000);
    } catch (e) {
      console.error("Sending failed:", e);
      reply = {};
    }
    sending = false;

    // Only an explicit confirmation for this exact response counts as saved.
    if (reply.ok === true && reply.id === state.id) {
      var path = state.path;
      var slot = state.answers.interview_time;
      // Nothing stays on the device. Until the page is closed, the name and email
      // are kept in memory so they needn't be typed again for another part.
      clearState();
      state.done[path] = true;
      state.path = "";
      state.step = "menu";
      state.answers = {};
      return renderThanks(path, path === "interview" && slot);
    }

    if (reply.error === "taken") {   // Show the times that are still free.
      delete state.answers.interview_time;
      var list = steps();
      var index = currentIndex(list);
      screenEl.replaceChildren();
      return renderSlots(list[index], list[index - 1], true, "Someone just booked that time. Please choose another one.");
    }
    screenEl.querySelectorAll("input").forEach(function (i) { i.disabled = false; });
    if (reply.error === "duplicate") {
      setBusy(button, false, buttonText);
      notice.append(el("div", { class: "card notice" },
        el("p", {}, el("strong", {}, state.path === "interview"
          ? "This email already has an interview booked." : "We already have answers from this email.")),
        el("p", {}, "Each person can do this once, so this one wasn't saved. If you typed the wrong email, you can correct it."),
        el("button", { class: "link", type: "button", onclick: function () {
          state.returnTo = state.step;
          goTo("info");
        } }, "Correct my email")));
      return;
    }
    setBusy(button, false, "Try again");
    notice.append(el("div", { class: "card notice" },
      el("p", {}, el("strong", {}, state.path === "interview" ? "Your interview isn't booked yet." : "Your answers haven't been saved yet.")),
      el("p", {}, "What you chose is still on this page. Check your internet connection, then press Try again.")));
  }

  /* ------------------------------------------------------------------
     Checking answers
     ------------------------------------------------------------------ */

  function nameProblem(value) {
    var length = value.trim().length;
    if (!length) return "Please write your full name.";
    if (length < 2 || length > 60) return "Your name needs 2 to 60 characters.";
    return "";
  }

  function emailProblem(value) {
    var email = value.trim().toLowerCase();
    if (!email) return "Please write your email.";
    if (!/^[a-z0-9_][a-z0-9._%+\-]*@[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(email)) {
      return "That email doesn't look complete. It should look like name@gmail.com.";
    }
    var domain = email.split("@")[1];
    var allowed = config.emailDomains.concat(config.extraEmailDomains || []);
    if (!allowed.some(function (d) { return d.trim().toLowerCase().replace(/^@/, "") === domain; })) {
      return "We can't accept @" + domain + ". Please use a Google or Microsoft email, such as Gmail or Outlook" + schoolHint() + ".";
    }
    return "";
  }

  function schoolHint() {
    return (config.extraEmailDomains || []).length ? ", or your school email" : "";
  }

  function questionProblem(q) {
    var answer = state.answers[q.id];
    if (q.type === "text") return answer && answer.trim() ? "" : "Please write an answer.";
    if (q.type === "multi") {
      return answer && answer.length && answer.every(function (a) { return q.options.includes(a); })
        ? "" : "Please choose at least one answer.";
    }
    return q.options.includes(answer) ? "" : "Please choose an answer.";
  }

  function checkQuestions(form, questions) {
    questions.forEach(function (q) {
      var block = form.querySelector('[data-question="' + q.id + '"]');
      setError(block, block.querySelector(".error"), questionProblem(q));
    });
    var firstBad = form.querySelector(".has-error input");
    if (firstBad) {
      firstBad.focus({ preventScroll: true });
      firstBad.closest("[data-question]").scrollIntoView({ block: "start" });
    }
    return !firstBad;
  }

  // Catches the usual mistakes when editing config.js. Shown on the menu and first screens.
  function configProblems() {
    var problems = [];
    if (!/^https?:\/\/.+\/exec$/.test(config.scriptUrl)) {
      problems.push("scriptUrl: paste your Apps Script address (it ends in /exec). Until then, answers can't be saved.");
    }
    if (!config.interview.slots.length) {
      problems.push("interview slots: add the times people can book.");
    } else if (new Set(config.interview.slots).size < config.interview.slots.length) {
      problems.push("interview slots: the same time is written twice.");
    }
    var seen = ["timestamp", "response_id", "name", "email", "source", "device"];
    function checkId(id) {
      if (!/^[a-z][a-z0-9_]{0,30}$/.test(id || "")) problems.push('"' + id + '": an id can only use small letters, numbers and _, starting with a letter.');
      if (seen.includes(id)) problems.push('"' + id + '": this id is used twice or is reserved.');
      seen.push(id);
    }
    config.questions.concat([config.commitment]).forEach(function (q) {
      checkId(q.id);
      if (q.type !== "text" && !(q.options && q.options.length > 1)) problems.push('"' + q.id + '": needs at least two options.');
      if (q.skipIf) {
        var source = config.questions.find(function (other) { return other.id === q.skipIf.question; });
        if (!source || !source.options.includes(q.skipIf.answer)) problems.push('"' + q.id + '": skipIf must match another question\'s id and one of its options exactly.');
      }
      if (q.exclusive && !q.options.includes(q.exclusive)) problems.push('"' + q.id + '": exclusive must match one of its options exactly.');
    });
    config.abTests.forEach(function (test) {
      checkId(test.id);
      if (!test.A || !test.B) problems.push('"' + test.id + '": needs both an A and a B version.');
    });
    return problems;
  }

  /* ------------------------------------------------------------------
     Building blocks
     ------------------------------------------------------------------ */

  function el(tag, attributes) {
    var node = document.createElement(tag);
    Object.keys(attributes || {}).forEach(function (key) {
      if (key === "onclick") node.addEventListener("click", attributes[key]);
      else node.setAttribute(key, attributes[key]);
    });
    Array.prototype.slice.call(arguments, 2).flat().forEach(function (child) {
      if (child !== null && child !== undefined) node.append(child);
    });
    return node;
  }

  function makeForm(onSubmit, buttonText, backTo) {
    var button = el("button", { class: "button", type: "submit" }, buttonText);
    var back = backTo ? el("button", { class: "button-quiet", type: "button", onclick: function () { goTo(backTo); } }, "Back") : null;
    var form = el("form", { novalidate: "" }, el("div", { class: "actions" }, back, button));
    form.addEventListener("submit", function (event) {
      event.preventDefault();
      if (!button.disabled) onSubmit(button);
    });
    return form;
  }

  function setBusy(button, busy, text) {
    button.disabled = busy;
    button.textContent = text;
  }

  function errorBox(id) {
    return el("p", { class: "error", id: id, role: "alert" });
  }

  function setError(block, box, message) {
    block.classList.toggle("has-error", !!message);
    box.textContent = message;
    block.querySelectorAll("input").forEach(function (input) {
      if (message) input.setAttribute("aria-invalid", "true");
      else input.removeAttribute("aria-invalid");
    });
  }

  function optionLabel(input, text, extraClass) {
    var label = el("label", { class: "option " + (extraClass || "") }, input, el("span", {}, text));
    label.classList.toggle("is-on", input.checked);
    input.addEventListener("change", function () { label.classList.toggle("is-on", input.checked); });
    return label;
  }

  function textField(key, label, attributes) {
    var input = el("input", Object.assign({ class: "field", id: key, name: key, type: "text", required: "",
                                            "aria-describedby": key + "-error" }, attributes));
    var error = errorBox(key + "-error");
    var block = el("div", {}, el("label", { for: key }, label), input, error);
    input.value = state[key];
    input.addEventListener("input", function () {
      state[key] = input.value;
      saveState();
      setError(block, error, "");
    });
    return { block: block, input: input, error: error };
  }

  function questionBlock(q) {
    var errorId = q.id + "-error";
    var error = errorBox(errorId);
    var block;

    if (q.type === "text") {
      var field = el("input", { class: "field", id: q.id, type: "text", maxlength: 80, autocomplete: "off", required: "",
                                placeholder: q.placeholder || "", "aria-describedby": errorId });
      field.value = state.answers[q.id] || "";
      field.addEventListener("input", function () {
        state.answers[q.id] = field.value;
        saveState();
        setError(block, error, "");
      });
      block = el("div", { class: "question", "data-question": q.id },
        el("label", { class: "label", for: q.id }, q.text), field, error);
      return block;
    }

    var multi = q.type === "multi";
    var inputs = q.options.map(function (text) {
      var input = el("input", { type: multi ? "checkbox" : "radio", name: q.id, value: text, "aria-describedby": errorId });
      input.checked = multi ? (state.answers[q.id] || []).includes(text) : state.answers[q.id] === text;
      return input;
    });
    var labels = inputs.map(function (input) { return optionLabel(input, input.value); });

    function update(changed) {
      if (multi && changed.checked && q.exclusive) {
        inputs.forEach(function (input) {
          if (input !== changed && (changed.value === q.exclusive || input.value === q.exclusive)) input.checked = false;
        });
      }
      var chosen = inputs.filter(function (i) { return i.checked; }).map(function (i) { return i.value; });
      state.answers[q.id] = multi ? chosen : chosen[0];
      inputs.forEach(function (input, i) { labels[i].classList.toggle("is-on", input.checked); });
      saveState();
      setError(block, error, "");
    }
    inputs.forEach(function (input) { input.addEventListener("change", function () { update(input); }); });

    var hint = multi ? "Choose all that apply." : q.note;
    var short = q.options.every(function (text) { return text.length <= 13; });
    block = el("fieldset", { class: "question", "data-question": q.id },
      el("legend", {}, el("h2", {}, q.text)),
      hint ? el("p", { class: "hint", id: q.id + "-hint" }, hint) : null,
      el("div", { class: "options" + (short ? " is-short" : "") }, labels),
      error);
    if (hint) block.setAttribute("aria-describedby", q.id + "-hint");
    return block;
  }

  // Neutral drawing used in the price, flavor and sugar tests. Same in both versions.
  var BOTTLE_DRAWING =
    '<svg viewBox="0 0 120 260" role="img" aria-label="Drawing of a sports drink bottle">' +
      '<rect x="44" y="4" width="32" height="26" rx="6" style="fill:var(--cream)"/>' +
      '<rect x="36" y="30" width="48" height="16" rx="5" style="fill:var(--cream-soft)"/>' +
      '<path d="M38 50h44c2 16 22 24 22 48v136a22 22 0 0 1-22 22H38a22 22 0 0 1-22-22V98c0-24 20-32 22-48Z" fill="#2C3033" style="stroke:var(--cream)" stroke-width="4"/>' +
      '<path d="M20 104c14-9 26-9 40 0s26 9 40 0v130a18 18 0 0 1-18 18H38a18 18 0 0 1-18-18Z" style="fill:var(--turquoise)"/>' +
      '<rect x="18" y="138" width="84" height="62" style="fill:var(--cream)"/>' +
      '<path d="M32 170c9-9 19-9 28 0s19 9 28 0" fill="none" stroke="#17191B" stroke-width="6" stroke-linecap="round"/>' +
    '</svg>';

  render(false);
})();
