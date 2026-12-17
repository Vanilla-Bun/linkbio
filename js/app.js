/* =====================================================================
   Сборка страницы из config.js.
   Все тексты из конфига вставляются через textContent (не innerHTML),
   поэтому случайный символ < или & в конфиге ничего не сломает.
   ===================================================================== */
(function () {
  "use strict";

  var cfg = window.SITE_CONFIG;
  var ICONS = window.LB_ICONS || {};
  var GLASS = window.LB_GLASS || {};
  if (!cfg) { return; }

  var root = document.documentElement;
  var query = new URLSearchParams(location.search);

  /* ---------- КОНСТАНТЫ ----------
     Числа и тексты, которые не хочется искать по коду. Размеры и скорости анимаций
     лежат в css/style.css (блок «ПАРАМЕТРЫ»). */
  var FIT_SLACK = 16;            // строка может зайти в промежуток возле значка (по 8px с каждой стороны)
  var FIT_MIN_PX = 9.5;          // мельче этого размер строки не уменьшаем
  var FIT_MIN_RATIO = 0.62;      // и не меньше этой доли от исходного размера
  var RESIZE_DEBOUNCE_MS = 120;  // пауза после изменения размера окна перед пересчётом строк
  var TOAST_MS = 2200;           // сколько висит подсказка «Номер карты скопирован» и галочка на кнопке
  var SCHEDULE_REFRESH_MS = 60000;   // как часто обновлять кнопку расписания
  var CARD_GROUP_MIN_DIGITS = 13;    // номер карты от стольких цифр показываем группами по 4
  var STREAMS_DATA_URL = "data/streams.json";    // где лежат данные о стримах, если не задано в config.js (путь от корня сайта)
  var STREAMS_MAX = 4;                           // сколько стримов показывать максимум (1 главный + 3 в ряду)
  var STREAMS_MORE_TEXT = "Все стримы на YouTube →";
  var STREAM_TZ = "Europe/Moscow";               // по какому часовому поясу писать дату стрима
  var SWIPE_MIN_PX = 40;                         // насколько надо сдвинуть палец, чтобы это считалось свайпом
  var SWIPE_TAP_SLOP_PX = 10;                    // меньший сдвиг считается нажатием, а не свайпом
  var FALLBACK_LABEL = "Следующий стрим";      // подпись кнопки, пока нет ни расписания, ни запасной копии
  var NO_DATE_TEXT = "Скоро объявим дату";     // если расписания нет совсем (данных нет или они неверны)
  var LIVE_LABEL = "в эфире";                  // если в config.js не задан live.label
  var LIVE_POLL_MS = 10 * 60 * 1000;           // как часто спрашивать «идёт ли стрим» (кроме загрузки страницы и возврата на вкладку)
  var API_TIMEOUT_MS = 8000;                   // сколько ждать ответа Worker (расписание и «в эфире»)
  var SCHEDULE_FETCH_MIN_MS = 5 * 60 * 1000;   // как часто можно заново запрашивать расписание
  var SCHEDULE_CACHE_KEY = "lb-schedule";      // копия расписания в браузере (localStorage)
  var BACK_TEXT = "Все ссылки";                // ссылка «← Все ссылки» на отдельных страницах (pages.<имя>.back.text)

  /* ---------- маленькие помощники ---------- */
  function el(tag, className, text) {
    var n = document.createElement(tag);
    if (className) n.className = className;
    if (text != null) n.textContent = text;
    return n;
  }

  function icon(name, extraClass) {
    var span = el("span", "icon" + (extraClass ? " " + extraClass : ""));
    span.setAttribute("aria-hidden", "true");
    span.innerHTML = ICONS[name] || ICONS.link || "";   // только наши собственные SVG
    return span;
  }

  /* «Стеклянная» кнопка в форме значка (см. LB_GLASS в js/icons.js). Слои снизу вверх:
     тень и стекло (размытие за ним, вырезано по форме маской). */
  function glassShape(name) {
    var g = GLASS[name];
    var NS = "http://www.w3.org/2000/svg";
    var box = el("span", "glassshape");
    if (!g) return box;
    var shape = (g.fill ? 'fill="#000" ' : 'fill="none" ') + 'stroke="#000" stroke-width="' + g.sw +
                '" stroke-linecap="round" stroke-linejoin="round"';
    var mask = '<svg xmlns="' + NS + '" viewBox="' + g.vb + '"><path d="' + g.d + '" ' + shape + '/></svg>';
    box.style.setProperty("--gs-mask", 'url("data:image/svg+xml,' + encodeURIComponent(mask) + '")');
    var vb = g.vb.split(" ");
    box.style.aspectRatio = vb[2] + " / " + vb[3];
    box.appendChild(el("span", "gs-shadow"));
    box.appendChild(el("span", "gs-glass"));

    return box;
  }

  // Кнопка со стеклянной формой внутри; ширина кнопки берётся из пропорций формы.
  function addShape(btn, name) {
    var shape = glassShape(name);
    btn.appendChild(shape);
    btn.style.aspectRatio = shape.style.aspectRatio;
  }

  var revealIndex = 0;
  function reveal(node) {
    node.classList.add("reveal");
    node.style.setProperty("--i", revealIndex++);
    return node;
  }

  // Возвращает безопасный адрес или null (пустой, битый, не http/https).
  function safeUrl(url) {
    if (!url || !String(url).trim()) return null;      // пустой адрес URL() принял бы за адрес самой страницы
    try {
      var u = new URL(url, location.href);
      return (u.protocol === "https:" || u.protocol === "http:") ? u.href : null;
    } catch (e) { return null; }
  }

  /* ---------- текст кнопки: основной + необязательный дополнительный ----------
     position: "above" — дополнительный текст над основным, иначе — под ним. */
  function buildBtnText(mainText, captionText, position, mainExtraClass) {
    var box = el("span", "btn__text");
    var main = el("span", "btn__main btn__fit" + (mainExtraClass ? " " + mainExtraClass : ""), mainText);
    var caption = captionText ? el("span", "btn__caption btn__fit", captionText) : null;

    if (caption && position === "above") box.appendChild(caption);
    box.appendChild(main);
    if (caption && position !== "above") box.appendChild(caption);

    return { box: box, main: main, caption: caption };
  }

  /* ---------- подгонка текста по ширине ----------
     Строки не переносятся (.btn__fit). Если строка шире свободного места между
     значками, размер её шрифта чуть уменьшается — настолько, чтобы она влезла.
     Так длинный текст не вылезает за кнопку на любом телефоне и в любом шрифте. */
  // Сбрасывает размер строки до CSS-шного и мерит: сколько места есть и сколько нужно строке.
  function measureFit(node) {
    node.style.fontSize = "";
    var box = node.parentNode;
    if (!box) return null;
    var cs = getComputedStyle(box);
    var avail = box.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight) + FIT_SLACK;
    if (avail <= FIT_SLACK) return null;                        // скрыто
    return { max: parseFloat(getComputedStyle(node).fontSize), avail: avail, width: node.getBoundingClientRect().width };
  }

  function fitEl(node) {
    var m = measureFit(node);
    if (!m || m.width <= m.avail) return;                       // скрыто или уже влезает
    var size = Math.max(FIT_MIN_PX, m.max * FIT_MIN_RATIO, m.max * m.avail / m.width);
    node.style.fontSize = (Math.floor(size * 10) / 10) + "px";
  }

  function overflows(node) {
    var m = measureFit(node);
    return !!m && m.width > m.avail;
  }

  /* ---------- одинаковый отступ между строками в двухстрочных кнопках ----------
     Оба текста разного размера и шрифта, поэтому одинаковый CSS-отступ выглядит по-разному.
     Здесь мерится видимый зазор: от базовой линии верхней строки до верха заглавных
     нижней, и нижней строке добавляется поправка, чтобы зазор стал равен --caption-gap. */
  var capCanvas = document.createElement("canvas").getContext("2d");

  function baselineY(node) {
    // Во flex/grid-контейнере (заголовок группы с линиями по бокам) метка стала бы отдельным элементом
    // и встала бы по центру блока, а не на строку. Поэтому на время замера прячем содержимое в строчную обёртку.
    var flow = /flex|grid/.test(getComputedStyle(node).display);
    var host = node, wrap = null;
    if (flow) {
      wrap = document.createElement("span");
      while (node.firstChild) wrap.appendChild(node.firstChild);
      node.appendChild(wrap);
      host = wrap;
    }
    var probe = document.createElement("span");
    probe.style.cssText = "display:inline-block;width:0;height:0";
    host.appendChild(probe);
    var y = probe.getBoundingClientRect().bottom;
    host.removeChild(probe);
    if (wrap) {
      while (wrap.firstChild) node.insertBefore(wrap.firstChild, wrap);
      node.removeChild(wrap);
    }
    return y;
  }

  function capHeight(node) {
    var cs = getComputedStyle(node);
    capCanvas.font = cs.fontStyle + " " + cs.fontWeight + " " + cs.fontSize + " " + cs.fontFamily;
    return capCanvas.measureText("H").actualBoundingBoxAscent;
  }

  // Насколько буквы строки уходят ниже базовой линии (хвосты р, у, д, запятых). У цифр это 0.
  function inkDescent(node) {
    var cs = getComputedStyle(node);
    var text = node.textContent;
    if (cs.textTransform === "uppercase") text = text.toUpperCase();
    capCanvas.font = cs.fontStyle + " " + cs.fontWeight + " " + cs.fontSize + " " + cs.fontFamily;
    return Math.max(0, capCanvas.measureText(text).actualBoundingBoxDescent);
  }

  function cssPx(name, fallback) {
    var v = parseFloat(getComputedStyle(root).getPropertyValue(name));
    return isFinite(v) ? v : fallback;
  }

  /* Отступы в группе. Структура у всех групп одна:
       header.group__head
         div.group__titlebar  (заголовок + бейдж)
         p.group__note        (необязательно)
       ul.group__list (или видео)
     Два отступа: внутри шапки (заголовок -> подпись) и между шапкой и содержимым
     (последняя строка шапки -> первая кнопка). Мерится видимый зазор от низа букв
     верхнего элемента до верха букв (или края кнопки) нижнего; недостающее
     добавляется отступом. */
  function equalizeGroupGaps() {
    var tn = cssPx("--gap-title-note", 10);
    var hl = cssPx("--gap-head-list", 14);
    var groups = document.querySelectorAll(".group");
    for (var i = 0; i < groups.length; i++) {
      var g = groups[i];
      var head = g.querySelector(".group__head");
      var title = g.querySelector(".group__title");
      var note = g.querySelector(".group__head .group__note");
      var list = g.querySelector(".group__list, .streams__view");
      if (!head || !list || (!title && !note)) continue;
      head.style.marginBottom = "";
      if (note) note.style.marginTop = "";
      if (!(title || note).clientWidth || g.hidden) continue;

      var titleBottom = title ? baselineY(title) + inkDescent(title) : 0;
      var listTop = list.getBoundingClientRect().top;
      var headBottom = titleBottom;                       // низ букв последней строки шапки

      if (note) {
        // первая строка подписи: пустой маркер в начале текста даёт её базовую линию
        var probe = document.createElement("span");
        probe.style.cssText = "display:inline-block;width:0;height:0";
        note.insertBefore(probe, note.firstChild);
        var firstBase = probe.getBoundingClientRect().bottom;
        note.removeChild(probe);
        headBottom = baselineY(note) + inkDescent(note);
        if (title) note.style.marginTop = round1(tn - ((firstBase - capHeight(note)) - titleBottom)) + "px";
      }
      head.style.marginBottom = round1(hl - (listTop - headBottom)) + "px";
    }
  }

  function round1(x) { return Math.round(x * 10) / 10; }

  function equalizeCaptionGaps() {
    var target = parseFloat(getComputedStyle(root).getPropertyValue("--caption-gap")) || 6;
    var boxes = document.querySelectorAll(".btn__text");
    for (var i = 0; i < boxes.length; i++) {
      var kids = boxes[i].children;
      if (kids.length !== 2) continue;
      var upper = kids[0], lower = kids[1];
      lower.style.marginTop = "";
      if (!boxes[i].clientWidth) continue;                       // скрыто
      if (upper.style.display === "none" || lower.style.display === "none") continue;   // одна строка: выравнивать нечего
      var gap = (baselineY(lower) - capHeight(lower)) - (baselineY(upper) + inkDescent(upper));
      if (isFinite(gap)) lower.style.marginTop = (Math.round((target - gap) * 10) / 10) + "px";
    }
  }

  function fitAll() {
    updateSchedule();                  // заново выбираем «полные/короткие дни» под текущую ширину
    var nodes = document.querySelectorAll(".btn__fit");
    for (var i = 0; i < nodes.length; i++) fitEl(nodes[i]);
    equalizeCaptionGaps();
    equalizeGroupGaps();
  }

  var fitTimer = null;
  function fitSoon() {
    clearTimeout(fitTimer);
    fitTimer = setTimeout(fitAll, RESIZE_DEBOUNCE_MS);
  }

  /* ---------- тема ---------- */
  root.setAttribute("data-palette", (cfg.theme && cfg.theme.palette) || "bordeaux");

  function currentTheme() { return root.getAttribute("data-theme") === "dark" ? "dark" : "light"; }

  // Цвет строки браузера (theme-color) берём из --bg палитры, отдельно его нигде не храним.
  // Запасные значения совпадают с --bg из css/themes.css (и с inline-скриптом в index.html).
  function applyTheme(mode) {
    root.setAttribute("data-theme", mode);
    var meta = document.querySelector('meta[name="theme-color"]');
    if (!meta) return;
    var bg = getComputedStyle(root).getPropertyValue("--bg").trim();
    meta.setAttribute("content", bg || (mode === "dark" ? "#1d0f13" : "#f6eeea"));
  }

  // Принудительный режим из конфига действует, пока человек сам не выбрал тему кнопкой
  (function initMode() {
    var mode = cfg.theme && cfg.theme.mode;
    var saved = null;
    try { saved = localStorage.getItem("lb-theme"); } catch (e) {}
    if (!saved && (mode === "light" || mode === "dark")) applyTheme(mode);
  })();

  /* ---------- переключатель темы (в шапке и на отдельных страницах) ---------- */
  function buildThemeToggle() {
    var btn = el("button", "theme-toggle");
    btn.type = "button";
    btn.setAttribute("aria-label", "Переключить светлую и тёмную тему");
    btn.appendChild(icon("sun", "icon--sun"));
    btn.appendChild(icon("moon", "icon--moon"));
    btn.addEventListener("click", function () {
      var next = currentTheme() === "dark" ? "light" : "dark";
      applyTheme(next);
      try { localStorage.setItem("lb-theme", next); } catch (e) {}
    });
    return btn;
  }

  /* ---------- шапка ---------- */
  // Фото уже лежит в <header id="hero"> в HTML (и главной, и отдельных страниц); здесь добавляются
  // ссылка «назад», переключатель темы, имя и подпись.
  // opts (для отдельных страниц): back - ссылка «← Все ссылки», tagline - подпись под именем
  function buildHero(opts) {
    opts = opts || {};
    var p = cfg.profile || {};
    var hero = document.getElementById("hero");

    if (opts.back) hero.appendChild(opts.back);
    hero.appendChild(buildThemeToggle());

    var text = el("div", "hero__text");
    text.appendChild(el("h1", "hero__name", p.name || ""));
    var tagline = opts.tagline === undefined ? p.tagline : opts.tagline;
    if (tagline) text.appendChild(el("p", "hero__tagline", tagline));
    hero.appendChild(text);
  }

  function buildBio(parent) {
    var p = cfg.profile || {};
    if (p.bio) parent.appendChild(reveal(el("p", "bio", p.bio)));
  }

  /* ---------- кнопка-расписание (не ссылка, но выглядит как кнопка) ---------- */
  var scheduleEls = null;
  // Данные расписания (формат - js/schedule.js). Сейчас это запасная копия из config.js;
  // расписание с сервера (Worker, GET /schedule) подключается отдельным шагом и заменит эту переменную.
  // Порядок источников: свежий ответ сервера -> копия прошлого ответа в браузере -> schedule.fallback из config.js.
  var scheduleData = loadCachedSchedule() || (cfg.schedule && cfg.schedule.fallback) || null;

  function apiUrl(path) {
    var base = typeof cfg.api === "string" ? cfg.api.replace(/\/+$/, "") : "";
    return base ? base + path : "";
  }

  // Принимаем только расписание, которое проходит ту же проверку, что и на сервере.
  function acceptableSchedule(d) {
    return !!d && typeof d === "object" && window.LBSchedule && window.LBSchedule.validate(d).length === 0;
  }

  function loadCachedSchedule() {
    try {
      var d = JSON.parse(localStorage.getItem(SCHEDULE_CACHE_KEY));
      return acceptableSchedule(d) ? d : null;
    } catch (e) { return null; }
  }

  // Спрашиваем сервер при загрузке и при возврате на вкладку (не чаще раза в SCHEDULE_FETCH_MIN_MS).
  // Любая ошибка (нет сети, 404 «ещё не задано», неверные данные) - остаёмся с тем, что уже есть.
  var scheduleBusy = false, scheduleFetchedAt = 0;
  function fetchSchedule() {
    var href = apiUrl("/schedule");
    if (!href || scheduleBusy || !window.LBSchedule || !cfg.schedule) return;
    if (Date.now() - scheduleFetchedAt < SCHEDULE_FETCH_MIN_MS) return;
    scheduleBusy = true;
    var ctrl = typeof AbortController === "function" ? new AbortController() : null;
    var timer = setTimeout(function () { if (ctrl) ctrl.abort(); }, API_TIMEOUT_MS);
    fetch(href, ctrl ? { signal: ctrl.signal } : {})
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (d) {
        if (!acceptableSchedule(d)) return;
        scheduleFetchedAt = Date.now();
        scheduleData = d;
        try { localStorage.setItem(SCHEDULE_CACHE_KEY, JSON.stringify(d)); } catch (e) {}
        updateSchedule();
        updateLiveMarkers();               // тип идущего эфира мог измениться вместе с расписанием
      })
      .catch(function () {})
      .then(function () { clearTimeout(timer); scheduleBusy = false; });
  }

  function buildScheduleButton() {
    if (!cfg.schedule || !window.LBSchedule) return null;

    var box = el("div", "btn btn--static");
    box.setAttribute("aria-live", "polite");
    box.appendChild(icon("calendar"));

    var t = buildBtnText("", FALLBACK_LABEL,
                         cfg.schedule.captionPosition || "above");
    box.appendChild(t.box);

    scheduleEls = { main: t.main, caption: t.caption };
    updateSchedule();
    return box;
  }

  function describeSchedule(now, weekdayStyle) {
    var c = {};
    for (var k in cfg.schedule) c[k] = cfg.schedule[k];
    c.weekdayStyle = weekdayStyle;
    return window.LBSchedule.describe(now, scheduleData, c, { on: liveState.on, since: liveState.since });
  }

  function updateSchedule() {
    if (!scheduleEls) return;
    // weekdayStyle: "auto" (по умолчанию) — полные дни недели, а если строка не влезает, то короткие;
    // "long" — всегда полные; "short" — всегда короткие.
    var style = cfg.schedule.weekdayStyle || "auto";
    var now = new Date();
    var d = describeSchedule(now, style === "short" ? "short" : "long");
    scheduleEls.main.textContent = d ? d.main : NO_DATE_TEXT;
    if (style === "auto" && d && overflows(scheduleEls.main)) {
      d = describeSchedule(now, "short");
      scheduleEls.main.textContent = d.main;
    }
    // Подпись над строкой нужна только у «Следующий …»; у «Сейчас идёт», отпуска и «не запланированы» кнопка из одной строки
    var label = d ? d.label : FALLBACK_LABEL;
    scheduleEls.caption.textContent = label;
    scheduleEls.caption.style.display = label ? "" : "none";
    fitEl(scheduleEls.main);
    fitEl(scheduleEls.caption);
    equalizeCaptionGaps();
  }

  /* ---------- кнопка-карта: копирование номера в один клик ---------- */
  var toastTimer = null;
  function showToast(msg) {
    var t = document.getElementById("toast");
    t.textContent = msg;
    t.classList.add("is-visible");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.classList.remove("is-visible"); }, TOAST_MS);
  }

  function copyText(text) {
    if (navigator.clipboard && window.isSecureContext) {
      return navigator.clipboard.writeText(text);
    }
    // Запасной вариант для старых браузеров / http. execCommand устарел: когда нужно
    // поддерживать только браузеры с navigator.clipboard, этот блок можно удалить.
    return new Promise(function (resolve, reject) {
      var ta = document.createElement("textarea");
      ta.value = text;
      ta.setAttribute("readonly", "");
      ta.style.cssText = "position:fixed;top:0;left:0;opacity:0";
      document.body.appendChild(ta);
      ta.select();
      ta.setSelectionRange(0, text.length);
      try { document.execCommand("copy") ? resolve() : reject(); }
      catch (e) { reject(e); }
      document.body.removeChild(ta);
    });
  }

  // Номер хранится в конфиге один раз. Для показа — группы по 4 цифры,
  // для копирования — только цифры.
  function cardDigits(number) { return String(number || "").replace(/\D/g, ""); }
  function cardDisplay(number) {
    var d = cardDigits(number);
    return d.length >= CARD_GROUP_MIN_DIGITS ? d.replace(/(\d{4})(?=\d)/g, "$1 ") : String(number || "");
  }

  function buildCardButton(card) {
    var btn = el("button", "btn btn--end-icon");
    btn.type = "button";

    btn.appendChild(icon(card.icon || "tbank"));

    // дополнительный текст: «Т-Банк (Анастасия Г.)»
    var caption = ((card.bank || "") + (card.holder ? " (" + card.holder + ")" : "")).trim();
    var t = buildBtnText(cardDisplay(card.number), caption, card.captionPosition || "below", "btn__number");
    btn.appendChild(t.box);
    // Название для скринридера и голосового управления начинается с видимого текста кнопки
    // (номер и «банк (держатель)»), потом действие.
    btn.setAttribute("aria-label", cardDisplay(card.number) + (caption ? " " + caption : "") + ", скопировать номер карты");

    btn.appendChild(icon("copy", "icon--copy"));
    btn.appendChild(icon("check", "icon--check"));

    var resetTimer = null;
    btn.addEventListener("click", function () {
      copyText(cardDigits(card.number)).then(function () {
        btn.classList.add("is-copied");
        showToast("Номер карты скопирован");
        clearTimeout(resetTimer);
        resetTimer = setTimeout(function () { btn.classList.remove("is-copied"); }, TOAST_MS);
      }, function () {
        showToast("Не получилось скопировать — выдели номер вручную");
      });
    });

    return btn;
  }

  /* ---------- группа ссылок ---------- */
  // opts (для отдельных страниц): title / note - false скрыть, строка заменить; text - абзац под кнопками;
  // titleTag - "h1" вместо "h2"
  function buildLinks(block, opts) {
    opts = opts || {};
    var group = el("section", "group");
    if (block.id) group.id = block.id;
    if (block.liveHighlight) group.setAttribute("data-live-group", "");

    // Шапка группы: строка заголовка и, если есть, подпись note
    var head = el("header", "group__head");
    var title = textOf(opts.title === undefined ? block.title : opts.title);
    var note = opts.note === undefined ? block.note : opts.note;
    if (title) {
      var bar = el("div", "group__titlebar");
      bar.appendChild(el(opts.titleTag || "h2", "group__title", title));
      head.appendChild(bar);
    }

    // note: строка ИЛИ массив строк. Каждая строка массива выводится с новой строки.
    // Внутри одной строки "\n" тоже переносит (white-space: pre-line в CSS).
    var noteText = textOf(note);
    if (noteText) head.appendChild(el("p", "group__note", noteText));
    if (head.children.length) group.appendChild(head);

    var list = el("ul", "group__list");

    (block.links || []).forEach(function (l) {
      var href = safeUrl(l.url);
      if (!href) {                                      // пустой или битый адрес — кнопки не будет
        console.warn("[linkbio] ссылка пропущена, неверный url:", l.title || l);
        return;
      }
      var li = el("li");
      var a = el("a", "btn");
      a.href = href;
      a.target = "_blank";
      a.rel = "noopener noreferrer";
      a.appendChild(icon(l.icon || "link"));
      a.appendChild(buildBtnText(l.title || l.url, l.caption, l.captionPosition).box);
      if (block.liveHighlight) {
        // Маркер «в эфире» на кнопке площадки: виден, только когда на этой площадке идёт эфир (updateLiveMarkers)
        a.setAttribute("data-platform", l.platform || l.icon || "");
        a.appendChild(el("span", "live-chip", (cfg.live && cfg.live.label) || LIVE_LABEL));
      }
      li.appendChild(a);
      list.appendChild(li);
    });

    if (block.showSchedule) {
      var sched = buildScheduleButton();
      if (sched) { var sli = el("li"); sli.appendChild(sched); list.appendChild(sli); }
    }

    if (block.card) {
      var cli = el("li");
      cli.appendChild(buildCardButton(block.card));
      list.appendChild(cli);
    }

    group.appendChild(list);

    var tail = textOf(opts.text);
    if (tail) group.appendChild(el("p", "group__note group__text", tail));
    return group;
  }

  // Значение поля страницы с учётом типа стрима. Поле может быть:
  //   не задано (undefined) - берётся из блока; false - скрыть; строка / массив строк - свой текст;
  //   { default: ..., byType: { music: ..., movies: false } } - по типу ближайшего стрима,
  //   для типа без записи в byType берётся default (а если и его нет - значение из блока).
  function pick(v, type) {
    if (v && !Array.isArray(v) && typeof v === "object") {
      if (type && v.byType && Object.prototype.hasOwnProperty.call(v.byType, type)) return v.byType[type];
      return v["default"];
    }
    return v;
  }

  // Тип ближайшего стрима из расписания (music, movies...) или null. Для проверки: ?type=movies в адресе.
  function currentStreamType() {
    var q = query.get("type");
    if (q) return q;
    try {
      var n = window.LBSchedule.nextStream(new Date(), scheduleData, cfg.schedule);
      return n ? n.type : null;
    } catch (e) { return null; }
  }

  // Текст из config.js: строка, массив строк или { default, byType }. Возвращает строку или "".
  // Для отдельных страниц тип стрима уже учтён в pick(), сюда приходит готовое значение.
  // Объект с byType, записанный у блока на главной, не разбирается по типу: берётся default.
  function textOf(v) {
    if (v && !Array.isArray(v) && typeof v === "object") v = v["default"];
    if (Array.isArray(v)) return v.join("\n");
    return v ? String(v) : "";
  }

  /* ---------- прошедшие стримы: главный кадр + ряд миниатюр ----------
     Данные лежат в data/streams.json (их обновляет GitHub Action, см. README).
     Картинки берутся с нашего хостинга, а не с YouTube, поэтому блок виден и там,
     где YouTube недоступен. Нет данных или не загрузились — блок удаляется.

     Показывается один главный стрим (active) и ниже ряд из остальных в порядке
     «после главного, по кругу»: если главный третий, ряд — четвёртый, первый, второй.
     Тап по миниатюре делает её главной, свайп по главному кадру листает
     (влево — следующий, вправо — предыдущий), ▶ открывает видео на YouTube. */
  function streamDate(iso, short) {
    var d = new Date(iso);
    if (isNaN(d)) return "";
    var text = d.toLocaleDateString("ru-RU", { day: "numeric", month: short ? "short" : "long", timeZone: STREAM_TZ });
    return text.replace(".", "");
  }

  // Путь от корня сайта: страница лежит в папке (links/, support/), а data/, assets/ - в корне.
  // Корень задаёт <body data-root="../">; полные адреса и пути с «/» в начале остаются как есть.
  function fromRoot(path) {
    path = String(path || "");
    if (/^([a-z][a-z0-9+.-]*:|\/)/i.test(path)) return path;
    return (document.body.getAttribute("data-root") || "") + path;
  }

  // Проверяем запись из data/streams.json; возвращаем нормальную или null.
  function cleanStream(raw) {
    if (!raw || !/^[\w-]{6,20}$/.test(String(raw.id || ""))) return null;
    var thumb;
    try {
      var u = new URL(fromRoot(raw.thumb), location.href);
      if (u.origin !== location.origin) return null;      // картинки только с нашего хостинга
      thumb = u.href;
    } catch (e) { return null; }
    var url = safeUrl(raw.url) || "https://www.youtube.com/watch?v=" + encodeURIComponent(raw.id);
    return { id: raw.id, thumb: thumb, url: url, published: raw.published || "" };
  }

  function buildStreams(block) {
    var group = el("section", "group streams");
    group.hidden = true;
    if (block.id) group.id = block.id;

    var head = el("header", "group__head");
    var bar = el("div", "group__titlebar");
    if (block.title) bar.appendChild(el("h2", "group__title", block.title));
    head.appendChild(bar);
    group.appendChild(head);

    var box = el("div", "streams__box");            // контейнер: по его ширине считаются размеры ряда
    var view = el("div", "streams__view");
    var main = el("div", "streams__main");
    var frames = el("div", "streams__frames");
    var chip = el("span", "streams__chip glass");
    var play = el("a", "streams__ctl streams__play");
    play.target = "_blank";
    play.rel = "noopener noreferrer";
    addShape(play, "play");
    var prev = el("button", "streams__ctl streams__nav streams__nav--prev");
    prev.type = "button";
    prev.setAttribute("aria-label", "Предыдущий стрим");
    addShape(prev, "chevron-left");
    var next = el("button", "streams__ctl streams__nav streams__nav--next");
    next.type = "button";
    next.setAttribute("aria-label", "Следующий стрим");
    addShape(next, "chevron-right");
    main.appendChild(frames);
    main.appendChild(chip);
    main.appendChild(prev);
    main.appendChild(next);
    main.appendChild(play);
    var rail = el("ul", "streams__rail");
    view.appendChild(main);
    view.appendChild(rail);
    box.appendChild(view);
    group.appendChild(box);

    if (safeUrl(block.moreUrl)) {
      var more = el("a", "streams__more", block.moreText || STREAMS_MORE_TEXT);
      more.href = safeUrl(block.moreUrl);
      more.target = "_blank";
      more.rel = "noopener noreferrer";
      group.appendChild(more);
    }

    function start(list) {
      var n = list.length;
      var active = 0;
      var imgs = list.map(function (s) {
        var img = el("img", "streams__img");
        img.src = s.thumb;
        img.alt = "";
        img.draggable = false;
        img.decoding = "async";
        frames.appendChild(img);
        return img;
      });

      var slots = [];
      for (var k = 0; k < n - 1; k++) {
        (function (slot) {
          var li = el("li");
          slot.btn = el("button", "streams__thumb");
          slot.btn.type = "button";
          slot.img = el("img");
          slot.img.alt = "";
          slot.img.draggable = false;
          slot.date = el("span", "streams__thumbdate");
          slot.btn.appendChild(slot.img);
          slot.btn.appendChild(slot.date);
          slot.btn.addEventListener("click", function () { go(slot.idx); });
          li.appendChild(slot.btn);
          rail.appendChild(li);
          slots.push(slot);
        })({ idx: 0 });
      }

      function render() {
        var s = list[active];
        imgs.forEach(function (img, i) { img.classList.toggle("is-active", i === active); });
        var date = streamDate(s.published, false);
        chip.textContent = date;
        chip.hidden = !date;
        play.href = s.url;
        play.setAttribute("aria-label", "Смотреть стрим" + (date ? " от " + date : "") + " на YouTube");

        // Ряд: после главного, по кругу. Кнопки ряда создаются один раз и только обновляются,
        // чтобы при листании клавишами фокус не терялся.
        for (var k = 1; k < n; k++) {
          var idx = (active + k) % n;
          var slot = slots[k - 1];
          var t = list[idx];
          var d = streamDate(t.published, false);
          slot.idx = idx;
          slot.img.src = t.thumb;
          slot.btn.setAttribute("aria-label", "Показать стрим" + (d ? " от " + d : ""));
          slot.date.textContent = streamDate(t.published, true);
        }
      }

      function go(i) {
        active = ((i % n) + n) % n;
        render();
      }

      prev.addEventListener("click", function () { go(active - 1); });
      next.addEventListener("click", function () { go(active + 1); });
      view.addEventListener("keydown", function (e) {
        if (e.key === "ArrowLeft") { go(active - 1); e.preventDefault(); }
        else if (e.key === "ArrowRight") { go(active + 1); e.preventDefault(); }
      });

      // Свайп по главному кадру (пальцем или мышью). Вертикальную прокрутку страницы
      // не трогаем: в CSS у кадра touch-action: pan-y.
      var sx = 0, sy = 0, tracking = false, moved = false;
      main.addEventListener("pointerdown", function (e) {
        if (e.pointerType === "mouse" && e.button !== 0) return;
        tracking = true; moved = false; sx = e.clientX; sy = e.clientY;
      });
      main.addEventListener("pointermove", function (e) {
        if (tracking && Math.abs(e.clientX - sx) > SWIPE_TAP_SLOP_PX) moved = true;
      });
      main.addEventListener("pointerup", function (e) {
        if (!tracking) return;
        tracking = false;
        var dx = e.clientX - sx, dy = e.clientY - sy;
        if (Math.abs(dx) >= SWIPE_MIN_PX && Math.abs(dx) > Math.abs(dy) * 1.2) go(active + (dx < 0 ? 1 : -1));
      });
      main.addEventListener("pointercancel", function () { tracking = false; });
      play.addEventListener("click", function (e) { if (moved) e.preventDefault(); });   // это был свайп, а не нажатие

      render();
      group.hidden = false;
      group.classList.add("is-ready");
      equalizeGroupGaps();
    }

    fetch(fromRoot(block.dataUrl || STREAMS_DATA_URL), { cache: "no-cache" })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (data) {
        var list = ((data && data.streams) || []).map(cleanStream).filter(Boolean)
                     .slice(0, Math.max(1, Math.min(block.count || STREAMS_MAX, STREAMS_MAX)));
        if (!list.length) { group.remove(); return; }
        start(list);
      })
      .catch(function () { group.remove(); });

    return group;
  }

  /* ---------- «в эфире» ---------- */
  // liveState: идёт ли эфир и когда он начался (мс)
  var liveState = { on: false, since: null };

  function setLive(isLive, since) {
    liveState.on = !!isLive;
    liveState.since = typeof since === "number" ? since : null;
    var groups = document.querySelectorAll("[data-live-group]");
    for (var i = 0; i < groups.length; i++) groups[i].classList.toggle("is-live", liveState.on);
    updateLiveMarkers();
    updateSchedule();                  // кнопка расписания: «Сейчас идёт …» или ближайший стрим
  }

  // Маркер «в эфире» - на кнопках тех площадок, где идёт эфир этого типа. Тип берём из расписания: запись, ближайшая
  // к началу эфира. Нет подходящей записи - используется правило "default" из live.platforms (config.js).
  function updateLiveMarkers() {
    var shown = {};
    if (liveState.on) {
      var type = null;
      if (window.LBSchedule && scheduleData) type = window.LBSchedule.typeAt(new Date(), scheduleData, liveState.since);
      var rules = (cfg.live && cfg.live.platforms) || {};
      var list = (type && rules[type]) || rules["default"] || [];
      for (var i = 0; i < list.length; i++) shown[list[i]] = true;
    }
    var links = document.querySelectorAll("[data-live-group] .btn[data-platform]");
    for (var j = 0; j < links.length; j++) {
      links[j].classList.toggle("is-streaming", !!shown[links[j].getAttribute("data-platform")]);
    }
  }

  function initLive() {
    if (!(cfg.live && cfg.live.enabled)) return;
    setLive(false);
    var liveHref = apiUrl("/live");
    if (!liveHref || !document.querySelector("[data-live-group]")) return;

    // GET <api>/live -> { live: true|false }.
    // Спрашиваем при загрузке, при возврате на вкладку и раз в LIVE_POLL_MS, пока вкладка видна.
    // Ошибка или нет ответа - состояние не меняется.
    var busy = false;
    function poll() {
      if (busy || document.hidden) return;
      busy = true;
      var url;
      try { url = new URL(liveHref, location.href); } catch (e) { busy = false; return; }
      var ctrl = typeof AbortController === "function" ? new AbortController() : null;
      var timer = setTimeout(function () { if (ctrl) ctrl.abort(); }, API_TIMEOUT_MS);
      fetch(url.href, ctrl ? { signal: ctrl.signal } : {})
        .then(function (r) { return r.ok ? r.json() : null; })
        .then(function (d) { if (d && typeof d.live === "boolean") setLive(d.live, d.since); })
        .catch(function () {})
        .then(function () { clearTimeout(timer); busy = false; });
    }
    poll();
    setInterval(poll, LIVE_POLL_MS);
    document.addEventListener("visibilitychange", function () { if (!document.hidden) poll(); });
  }

  /* ---------- сборка ---------- */
  // Отдельная страница (<body data-page="support">): один блок из config.js, без шапки и био
  function buildSinglePage(key) {
    var page = (cfg.pages || {})[key] || {};
    var type = currentStreamType();
    var siteRoot = document.body.getAttribute("data-root") || "";   // путь к корню сайта ("../")
    var pageEl = document.getElementById("page");
    var content = document.getElementById("content");
    content.classList.add("content--page");

    // «← Все ссылки»: слева сверху (на фото или, без шапки, на фоне страницы)
    var back = null;
    if (page.back !== false) {
      var b = page.back || {};
      back = el("a", "back-link", "← " + (b.text || BACK_TEXT));
      back.href = b.url || siteRoot || "./";
    }

    // Короткая шапка с фото лежит в HTML страницы; hero: false - убрать её. Подпись по умолчанию - profile.tagline.
    var withHero = page.hero !== false;
    if (withHero) {
      buildHero({ back: back, tagline: (page.hero || {}).tagline });
    } else {
      document.getElementById("hero").remove();
      pageEl.appendChild(buildThemeToggle()).classList.add("theme-toggle--page");
      if (back) { back.classList.add("back-link--page"); pageEl.appendChild(back); }
    }

    var block = null;
    (cfg.blocks || []).forEach(function (b) { if (b.id === page.block) block = b; });
    if (!block || block.type !== "links" || block.enabled === false) {
      console.warn("[linkbio] страница «" + key + "»: блок links с id «" + page.block + "» не найден");
      return;
    }
    content.appendChild(reveal(buildLinks(block, {
      title: pick(page.title, type), note: pick(page.note, type), text: pick(page.text, type),
      titleTag: withHero ? "h2" : "h1"
    })));
  }

  // Проверка config.js (js/config-check.js): только на локальном сервере и по адресу с ?check=1,
  // обычным посетителям файл не грузится. Замечания - в консоли браузера (F12).
  function runConfigCheck() {
    if (!(/^(localhost|127\.0\.0\.1)$/.test(location.hostname) || query.has("check"))) return;
    var s = document.createElement("script");
    s.src = (document.body.getAttribute("data-root") || "") + "js/config-check.js";
    s.onload = function () {
      var found = window.LBConfigCheck.check(cfg, {
        icons: Object.keys(ICONS),
        validateSchedule: window.LBSchedule && window.LBSchedule.validate
      });
      found.forEach(function (msg) { console.warn("[linkbio] config.js, " + msg); });
      if (!found.length) console.info("[linkbio] config.js: замечаний нет");
    };
    document.head.appendChild(s);
  }

  function build() {
    var pageKey = document.body.getAttribute("data-page");
    var content = document.getElementById("content");

    if (pageKey) {
      buildSinglePage(pageKey);
    } else {
      buildHero();
      buildBio(content);

      (cfg.blocks || []).forEach(function (block) {
        if (block.enabled === false) return;              // блок выключен в config.js
        if (block.type === "links") {
          content.appendChild(reveal(buildLinks(block)));
        } else if (block.type === "streams") {
          content.appendChild(buildStreams(block));
        }
      });
    }

    // Подвал: pages.<имя>.footer на отдельной странице (false - скрыть, строка - свой текст), иначе общий cfg.footer
    var footer = document.getElementById("footer");
    var ft = cfg.footer;
    if (pageKey && ((cfg.pages || {})[pageKey] || {}).footer !== undefined) ft = cfg.pages[pageKey].footer;
    if (ft && footer) footer.textContent = ft; else if (footer) footer.remove();

    initLive();
    fetchSchedule();
    runConfigCheck();

    // Размеры строк в кнопках подгоняем после вставки в страницу и при изменении окна
    fitAll();
    window.addEventListener("resize", fitSoon);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(fitAll);
    // шрифты могут догрузиться позже первой отрисовки: пересчитываем размеры строк, когда они готовы
    if (document.fonts && document.fonts.addEventListener) document.fonts.addEventListener("loadingdone", fitSoon);

    // Обновляем расписание раз в минуту и когда вкладка снова становится активной
    setInterval(updateSchedule, SCHEDULE_REFRESH_MS);
    document.addEventListener("visibilitychange", function () {
      if (!document.hidden) { updateSchedule(); fetchSchedule(); }
    });
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", build);
  else build();
})();
