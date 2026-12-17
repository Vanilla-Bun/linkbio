/* =====================================================================
   Проверка config.js: находит ошибки, которые иначе молча ничего не делают
   (опечатка в названии поля, неизвестный значок, тип стрима без подписи, страница
   со ссылкой на несуществующий блок и т.п.).

   check(cfg, { icons: [имена значков], validateSchedule: LBSchedule.validate }) -> массив строк-замечаний
   (пустой - всё в порядке). validateSchedule не обязателен: без него запасное расписание не проверяется.

   Где работает:
     - в браузере: на локальном сервере и по адресу с ?check=1 (js/app.js подгружает этот файл только тогда,
       у обычных посетителей он не грузится); замечания - в консоли (F12), с пометкой [linkbio];
     - в терминале: node tests/config.test.js.
   Файл ничего не меняет в странице и не мешает ей работать.
   ===================================================================== */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.LBConfigCheck = factory();
})(typeof self !== "undefined" ? self : this, function () {

  var KEYS = {
    top:      ["profile", "blocks", "pages", "footer", "api", "schedule", "live", "theme"],
    profile:  ["name", "tagline", "bio"],
    theme:    ["palette", "mode", "newYear"],
    live:     ["enabled", "label", "platforms"],
    schedule: ["tzLabel", "weekdayStyle", "captionPosition", "fallbackType",
               "types", "defaultType", "messages", "fallback"],
    links:    ["type", "id", "title", "enabled", "note", "links", "liveHighlight", "showSchedule", "card"],
    streams:  ["type", "id", "title", "enabled", "channelId", "count", "dataUrl", "moreUrl", "moreText"],
    link:     ["title", "url", "icon", "caption", "captionPosition", "platform"],
    card:     ["icon", "bank", "number", "holder", "captionPosition"],
    page:     ["block", "title", "note", "text", "hero", "back", "footer"],
    hero:     ["tagline"],
    back:     ["text", "url"]
  };

  function isObj(v) { return !!v && typeof v === "object" && !Array.isArray(v); }
  function has(o, k) { return Object.prototype.hasOwnProperty.call(o, k); }

  // Расстояние между словами (сколько правок отделяет одно от другого) - чтобы подсказать «возможно, имелось в виду ...»
  function dist(a, b) {
    var m = [], i, j;
    for (i = 0; i <= a.length; i++) m[i] = [i];
    for (j = 1; j <= b.length; j++) m[0][j] = j;
    for (i = 1; i <= a.length; i++) {
      for (j = 1; j <= b.length; j++) {
        m[i][j] = Math.min(m[i - 1][j] + 1, m[i][j - 1] + 1, m[i - 1][j - 1] + (a.charAt(i - 1) === b.charAt(j - 1) ? 0 : 1));
      }
    }
    return m[a.length][b.length];
  }
  function nearest(word, list) {
    var w = String(word).toLowerCase();
    var best = null, bestD = Math.max(2, Math.floor(w.length / 3)) + 1;   // чем длиннее слово, тем больше правок прощаем
    list.forEach(function (c) {
      var d = dist(w, c.toLowerCase());
      if (d < bestD) { bestD = d; best = c; }
    });
    return best;
  }

  function validDate(y, mo, d) {
    var t = new Date(Date.UTC(y, mo - 1, d));
    return t.getUTCFullYear() === y && t.getUTCMonth() === mo - 1 && t.getUTCDate() === d;
  }
  function validTime(h, mi) { return h >= 0 && h <= 23 && mi >= 0 && mi <= 59; }

  function check(cfg, opts) {
    var out = [];
    opts = opts || {};
    function warn(where, msg) { out.push(where + ": " + msg); }

    function keys(obj, allowed, where) {
      Object.keys(obj).forEach(function (k) {
        if (allowed.indexOf(k) !== -1) return;
        var s = nearest(k, allowed);
        warn(where, "неизвестное поле «" + k + "»" + (s ? " - возможно, имелось в виду «" + s + "»" : " (допустимые: " + allowed.join(", ") + ")"));
      });
    }

    if (!isObj(cfg)) return ["config.js не найден или в нём нет window.SITE_CONFIG = { ... }"];
    keys(cfg, KEYS.top, "config.js");

    var sch = isObj(cfg.schedule) ? cfg.schedule : null;
    var types = sch && isObj(sch.types) ? sch.types : null;
    function typeKnown(t) { return !types || has(types, t); }
    function typeWarn(t, where) {
      if (typeKnown(t)) return;
      var s = nearest(t, Object.keys(types));
      warn(where, "тип «" + t + "» не описан в schedule.types" + (s ? " - возможно, имелось в виду «" + s + "»" : ""));
    }

    /* ---- profile, theme, live ---- */
    if (cfg.profile !== undefined) {
      if (!isObj(cfg.profile)) warn("profile", "должен быть объектом { name, tagline, bio }");
      else {
        keys(cfg.profile, KEYS.profile, "profile");
        if (!cfg.profile.name) warn("profile", "не указано name");
      }
    }
    if (cfg.theme !== undefined) {
      if (!isObj(cfg.theme)) warn("theme", "должен быть объектом { palette, mode, newYear }");
      else {
        keys(cfg.theme, KEYS.theme, "theme");
        if (cfg.theme.mode !== undefined && ["auto", "light", "dark"].indexOf(cfg.theme.mode) === -1) warn("theme.mode", "допустимо только \"auto\", \"light\" или \"dark\"");
        if (cfg.theme.palette !== undefined && typeof cfg.theme.palette !== "string") warn("theme.palette", "должно быть названием палитры из css/themes.css");
        if (cfg.theme.newYear !== undefined && typeof cfg.theme.newYear !== "boolean") warn("theme.newYear", "должно быть true или false (новогоднее оформление)");
      }
    }
    var live = isObj(cfg.live) ? cfg.live : null;
    if (cfg.live !== undefined) {
      if (!live) warn("live", "должен быть объектом { enabled, label, platforms }");
      else {
        keys(live, KEYS.live, "live");
        if (has(live, "endpoint")) warn("live", "поле «endpoint» заменено общим адресом сервера: api: \"https://<имя>.<аккаунт>.workers.dev\" (без /live)");
      }
    }
    if (cfg.api !== undefined && cfg.api !== "") {
      if (typeof cfg.api !== "string" || !/^https?:\/\/[^/]+$/i.test(cfg.api)) warn("api", "должен быть адресом сервера без слэша на конце, например \"https://link-live.example.workers.dev\" (без /live и /schedule)");
    } else if (live && live.enabled) {
      warn("api", "live.enabled: true, но адрес сервера api не задан - подсветка «в эфире» работать не будет");
    }

    /* ---- schedule ---- */
    if (cfg.schedule !== undefined && !sch) warn("schedule", "должен быть объектом");
    if (sch) {
      keys(sch, KEYS.schedule, "schedule");
      if (sch.tzLabel !== undefined && (typeof sch.tzLabel !== "string" || !sch.tzLabel.trim())) warn("schedule.tzLabel", "должна быть непустой строкой, например \"мск\"");
      if (sch.fallbackType !== undefined && (typeof sch.fallbackType !== "string" || !sch.fallbackType.trim())) warn("schedule.fallbackType", "должно быть непустой строкой, например \"стрим\"");
      if (sch.weekdayStyle !== undefined && ["auto", "long", "short"].indexOf(sch.weekdayStyle) === -1) warn("schedule.weekdayStyle", "допустимо только \"auto\", \"long\" или \"short\"");
      if (sch.captionPosition !== undefined && ["above", "below"].indexOf(sch.captionPosition) === -1) warn("schedule.captionPosition", "допустимо только \"above\" или \"below\"");

      if (!types) warn("schedule.types", "не задан: нечем подписывать стримы");
      else Object.keys(types).forEach(function (k) {
        if (!/^[a-z][a-z0-9_-]{0,31}$/.test(k)) warn("schedule.types." + k, "имя типа - латиница, цифры, - и _, начинается с буквы (так требует сервер расписания)");
        if (typeof types[k] !== "string" || !types[k].trim()) warn("schedule.types." + k, "название должно быть непустой строкой, например \"музыкальный стрим\"");
        else if (/^(следующий|сейчас)(\s|$)/i.test(types[k].trim())) warn("schedule.types." + k, "пиши только название типа («музыкальный стрим»), слова «Следующий» и «Сейчас идёт» берутся из schedule.messages.next и messages.now");
      });
      if (sch.defaultType !== undefined) typeWarn(sch.defaultType, "schedule.defaultType");

      if (sch.messages !== undefined) {
        if (!isObj(sch.messages)) warn("schedule.messages", "должен быть объектом { next, now, none, vacation, vacationUntil }");
        else {
          keys(sch.messages, ["next", "now", "none", "vacation", "vacationUntil"], "schedule.messages");
          Object.keys(sch.messages).forEach(function (k) {
            if (typeof sch.messages[k] !== "string" || !sch.messages[k].trim()) warn("schedule.messages." + k, "должна быть непустой строкой");
          });
          ["next", "now"].forEach(function (k) {
            if (typeof sch.messages[k] === "string" && sch.messages[k].indexOf("{type}") === -1) warn("schedule.messages." + k, "нет {type}: название типа стрима в подпись не попадёт");
          });
          if (typeof sch.messages.vacationUntil === "string" && sch.messages.vacationUntil.indexOf("{date}") === -1) warn("schedule.messages.vacationUntil", "нет {date}: дата окончания отпуска нигде не покажется");
        }
      }

      if (!isObj(sch.fallback)) warn("schedule.fallback", "нет запасного расписания: если сервер недоступен, на кнопке будет только запасной текст");
      else {
        if (typeof opts.validateSchedule === "function") opts.validateSchedule(sch.fallback).forEach(function (m) { warn("schedule.fallback", m); });
        (Array.isArray(sch.fallback.series) ? sch.fallback.series : []).forEach(function (s, i) {
          if (isObj(s) && typeof s.type === "string") typeWarn(s.type, "schedule.fallback.series[" + i + "]");
        });
        (Array.isArray(sch.fallback.events) ? sch.fallback.events : []).forEach(function (e, i) {
          if (isObj(e) && typeof e.type === "string") typeWarn(e.type, "schedule.fallback.events[" + i + "]");
        });
      }
    }

    /* ---- blocks ---- */
    var byId = {}, streams = 0, anyLive = false;
    if (cfg.blocks !== undefined && !Array.isArray(cfg.blocks)) warn("blocks", "должен быть списком [ ... ]");
    (Array.isArray(cfg.blocks) ? cfg.blocks : []).forEach(function (b, i) {
      if (!isObj(b)) return warn("blocks[" + i + "]", "должен быть блоком { type, id, ... }");
      var w = "блок «" + (b.id || b.title || i) + "»";
      if (b.type !== "links" && b.type !== "streams") return warn(w, "type должен быть \"links\" или \"streams\"");
      keys(b, KEYS[b.type], w);

      if (b.id !== undefined) {
        if (!/^[A-Za-z][\w-]*$/.test(String(b.id))) warn(w, "id «" + b.id + "» лучше писать латиницей без пробелов: он же якорь ссылки #id");
        if (has(byId, b.id)) warn(w, "id «" + b.id + "» уже занят другим блоком");
        else byId[b.id] = b;
      }

      if (b.type === "streams") {
        streams++;
        if (!/^UC[\w-]{22}$/.test(String(b.channelId || ""))) warn(w, "channelId должен быть вида UC... (24 символа): без него GitHub Action не обновит превью");
        if (b.count !== undefined && !(typeof b.count === "number" && b.count >= 1 && b.count <= 4 && b.count % 1 === 0)) warn(w, "count - целое число от 1 до 4");
        return;
      }

      if (b.liveHighlight) anyLive = true;
      if (b.showSchedule && !sch) warn(w, "showSchedule: true, но раздела schedule нет");
      if (b.links !== undefined && !Array.isArray(b.links)) warn(w, "links должен быть списком [ ... ]");
      (Array.isArray(b.links) ? b.links : []).forEach(function (l, j) {
        var lw = w + ", кнопка " + (j + 1);
        if (!isObj(l)) return warn(lw, "должна быть записью { title, url, icon }");
        keys(l, KEYS.link, lw);
        if (!l.title) warn(lw, "не указано title (на кнопке будет виден адрес)");
        var ok = false;
        try { var u = new URL(String(l.url || ""), "https://example.invalid/"); ok = !!String(l.url || "").trim() && (u.protocol === "https:" || u.protocol === "http:"); } catch (e) {}
        if (!ok) warn(lw, "url «" + (l.url || "") + "» пустой или не http(s): кнопка не будет показана");
        if (l.icon !== undefined && opts.icons && opts.icons.indexOf(l.icon) === -1) warn(lw, "значок «" + l.icon + "» не найден (будет запасной «link»)");
        if (l.captionPosition !== undefined && ["above", "below"].indexOf(l.captionPosition) === -1) warn(lw, "captionPosition - \"above\" или \"below\"");
      });
      if (b.card !== undefined) {
        if (!isObj(b.card)) warn(w, "card должен быть записью { icon, bank, number, holder }");
        else {
          keys(b.card, KEYS.card, w + ", card");
          if (!String(b.card.number || "").replace(/\D/g, "")) warn(w + ", card", "не указан number (в нём нет цифр)");
          if (b.card.icon !== undefined && opts.icons && opts.icons.indexOf(b.card.icon) === -1) warn(w + ", card", "значок «" + b.card.icon + "» не найден");
        }
      }
    });
    if (live && has(live, "platforms")) {
      if (!isObj(live.platforms)) warn("live.platforms", "должен быть объектом { тип: [площадки] }, например { music: [\"youtube\", \"twitch\"], default: [\"twitch\"] }");
      else {
        var used = {};
        (cfg.blocks || []).forEach(function (b) {
          if (b && b.liveHighlight) (b.links || []).forEach(function (l) { if (l) used[l.platform || l.icon] = true; });
        });
        var known = isObj(cfg.schedule) && isObj(cfg.schedule.types) ? Object.keys(cfg.schedule.types) : null;
        Object.keys(live.platforms).forEach(function (k) {
          var list = live.platforms[k], at = "live.platforms." + k;
          if (k !== "default" && known && known.indexOf(k) === -1) warn(at, "тип «" + k + "» не описан в schedule.types" + (nearest(k, known) ? " (может быть, «" + nearest(k, known) + "»?)" : ""));
          if (!Array.isArray(list) || list.some(function (p) { return typeof p !== "string"; })) { warn(at, "должен быть списком площадок, например [\"twitch\", \"vkvideo\"]"); return; }
          list.forEach(function (p) {
            if (anyLive && !used[p]) warn(at, "площадка «" + p + "» не совпадает ни с одной кнопкой группы с liveHighlight" + (nearest(p, Object.keys(used)) ? " (может быть, «" + nearest(p, Object.keys(used)) + "»?)" : ""));
          });
        });
      }
    }
    if (streams > 1) warn("blocks", "блоков type: \"streams\" несколько, GitHub Action обновляет только первый");
    if (live && live.enabled && !anyLive) warn("live", "индикатор включён, но ни у одного блока нет liveHighlight: true");

    /* ---- pages ---- */
    function checkText(v, where, nested) {
      if (v === undefined || v === false || typeof v === "string") return;
      if (Array.isArray(v)) {
        if (!v.every(function (x) { return typeof x === "string"; })) warn(where, "в списке строк должны быть только строки");
        return;
      }
      if (isObj(v) && !nested) {
        keys(v, ["default", "byType"], where);
        if (v.byType !== undefined && !isObj(v.byType)) return warn(where, "byType должен быть записью { music: ..., movies: ... }");
        Object.keys(v.byType || {}).forEach(function (t) {
          typeWarn(t, where + ".byType");
          checkText(v.byType[t], where + ".byType." + t, true);
        });
        checkText(v["default"], where + ".default", true);
        return;
      }
      warn(where, "ожидается строка, список строк, false или { default, byType }");
    }

    if (cfg.pages !== undefined && !isObj(cfg.pages)) warn("pages", "должен быть объектом { имя: { block: \"...\" } }");
    Object.keys(isObj(cfg.pages) ? cfg.pages : {}).forEach(function (key) {
      var p = cfg.pages[key], w = "страница «" + key + "»";
      if (!isObj(p)) return warn(w, "должна быть записью { block, ... }");
      keys(p, KEYS.page, w);
      var blk = byId[p.block];
      if (!p.block) warn(w, "не указан block");
      else if (!blk) warn(w, "блока с id «" + p.block + "» нет в blocks");
      else if (blk.type !== "links") warn(w, "блок «" + p.block + "» не type: \"links\": страницы работают только для групп кнопок");
      else if (blk.enabled === false) warn(w, "блок «" + p.block + "» выключен (enabled: false), страница будет пустой");
      ["title", "note", "text"].forEach(function (f) { checkText(p[f], w + ", " + f); });
      if (p.hero !== undefined && p.hero !== false) {
        if (!isObj(p.hero)) warn(w, "hero - false или { tagline: \"...\" }"); else keys(p.hero, KEYS.hero, w + ", hero");
      }
      if (p.footer !== undefined && p.footer !== false && typeof p.footer !== "string") warn(w, "footer - false или строка");
      if (p.back !== undefined && p.back !== false) {
        if (!isObj(p.back)) warn(w, "back - false или { text, url }"); else keys(p.back, KEYS.back, w + ", back");
      }
    });

    return out;
  }

  return { check: check };
});
