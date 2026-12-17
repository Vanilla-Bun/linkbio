/* =====================================================================
   Расписание стримов - чистая логика без DOM (поэтому её легко проверять в node).

   ДАННЫЕ расписания (schemaVersion 1) - один JSON-документ. Его хранит Cloudflare KV
   (правится в админке), а в config.js лежит запасная копия (schedule.fallback):

     {
       "schemaVersion": 1,
       "timezone": "Europe/Moscow",                  // пояс, в котором записано время
       "series": [                                    // повторяющиеся стримы
         { "id": "thu", "weekday": "thu", "time": "19:00", "type": "music" }
       ],
       "exceptions": [                                // исключения для одного повторяющегося стрима на одну дату
         { "series": "thu", "date": "2026-12-24", "status": "cancelled", "note": "..." },
         { "series": "sun", "date": "2026-12-27", "start": "2026-12-27T21:00:00+03:00" }   // перенос
       ],
       "events": [                                    // разовые стримы
         { "id": "movies-1212", "start": "2026-12-12T20:00:00+03:00", "type": "movies", "note": "..." }
       ],
       "vacation": null,                              // или { "until": null } / { "until": "2026-12-20" }
       "updatedAt": "2026-12-05T20:00:00.000Z"        // проставляет сервер
     }

   Заметки (note) нужны только админке, на странице их нет.

   resolve(now, data, cfg)  -> { state: "next", start, type }
                             | { state: "vacation", until: null | { date, y, mo, d } }
                             | { state: "none" }
                             | null                       (данных нет или они непригодны)
   nextStream(now, data, cfg) -> { start, type } | null     (только состояние "next": ближайший стрим, который ещё не начался)
   describe(now, data, cfg, live) -> { state, main, label, type, start } | null   (то, что пишем на кнопке)
                             live - { on: true, since: мс } от Worker: пока эфир идёт, кнопка пишет «Сейчас идёт …»
                             (state "live"), независимо от отпуска и расписания; без live - как раньше
                             label - подпись над датой; пустая, если кнопка состоит из одной строки (live, отпуск, «не запланированы»)
   typeAt(now, data, sinceMs) -> тип запланированного стрима, который идёт сейчас, или null (для маркеров «в эфире» на кнопках):
                             ищем запись расписания, ближайшую к началу эфира (sinceMs, а без него - к текущему моменту),
                             не дальше MATCH_MIN минут в любую сторону; при равенстве разовый стрим выше повторяющегося.
                             Нет sinceMs (Worker не знает начала эфира) - эфир считается внеплановым: null
   upcoming(now, data, cfg, n) -> ближайшие n стримов [{ start, end, type, source, id }] (для предпросмотра в админке)
   validate(data) -> массив замечаний (пустой - данные в порядке)
   zone(tz) -> { parts(ms), offset(ms), toUtc(y, mo, d, h, mi) }, validTz(tz) -> true | false   (часовые пояса, для админки)

   cfg - настройки показа из config.js: tzLabel, weekdayStyle, types, fallbackType, messages.
   ===================================================================== */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.LBSchedule = factory();
})(typeof self !== "undefined" ? self : this, function () {

  var MIN = 60000;
  var MATCH_MIN = 120;       // на сколько минут эфир может начаться раньше или позже расписания, чтобы считаться этим стримом
  var HORIZON_DAYS = 60;     // на сколько дней вперёд ищем ближайший стрим; дальше - «не запланированы»
  var WEEKDAYS = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];
  var LIMITS = { series: 14, exceptions: 200, events: 200, note: 200 };

  var RE_ID = /^[a-z0-9][a-z0-9_-]{0,31}$/;
  var RE_TYPE = /^[a-z][a-z0-9_-]{0,31}$/;
  var RE_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;
  var RE_INSTANT = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2})(?:\.\d+)?)?(Z|[+-](\d{2}):(\d{2}))$/;

  function pad(n) { return (n < 10 ? "0" : "") + n; }
  function isObj(v) { return !!v && typeof v === "object" && !Array.isArray(v); }

  // "19:00" -> минуты от полуночи
  function parseTime(t) {
    var m = /^(\d{1,2}):(\d{2})$/.exec(String(t || "").trim());
    if (!m) return null;
    var h = +m[1], mi = +m[2];
    if (h > 23 || mi > 59) return null;
    return h * 60 + mi;
  }

  function validDate(y, mo, d) {          // mo: 1-12
    var t = new Date(Date.UTC(y, mo - 1, d));
    return t.getUTCFullYear() === y && t.getUTCMonth() === mo - 1 && t.getUTCDate() === d;
  }

  // "2026-12-12T20:00:00+03:00" -> момент (ms) или null. Date.parse сам прощает "31 февраля" и "24:00", поэтому сверяем части.
  function parseInstant(s) {
    var m = RE_INSTANT.exec(String(s || ""));
    if (!m) return null;
    if (!validDate(+m[1], +m[2], +m[3]) || +m[4] > 23 || +m[5] > 59 || (m[6] !== undefined && +m[6] > 59)) return null;
    if (m[8] !== undefined && (+m[8] > 23 || +m[9] > 59)) return null;
    var ms = Date.parse(s);
    return isFinite(ms) ? ms : null;
  }

  /* ---------- часовые пояса (IANA, например Europe/Moscow) ---------- */
  var zones = {};
  function zone(tz) {
    if (zones[tz]) return zones[tz];
    var f = new Intl.DateTimeFormat("en-US", {      // бросает RangeError, если такого пояса нет
      timeZone: tz, hourCycle: "h23", year: "numeric", month: "numeric", day: "numeric",
      hour: "numeric", minute: "numeric", second: "numeric"
    });
    function parts(ms) {                            // момент -> настенные компоненты в поясе (mo: 1-12)
      var o = {};
      f.formatToParts(new Date(ms)).forEach(function (p) { if (p.type !== "literal") o[p.type] = +p.value; });
      if (o.hour === 24) o.hour = 0;
      return {
        y: o.year, mo: o.month, d: o.day, h: o.hour, mi: o.minute, s: o.second,
        dow: new Date(Date.UTC(o.year, o.month - 1, o.day)).getUTCDay()
      };
    }
    function offset(ms) {                           // сдвиг пояса от UTC в этот момент, ms
      var p = parts(ms);
      return Date.UTC(p.y, p.mo - 1, p.d, p.h, p.mi, p.s) - Math.floor(ms / 1000) * 1000;
    }
    function toUtc(y, mo, d, h, mi) {               // настенное время в поясе -> момент (ms); d может выходить за месяц
      var guess = Date.UTC(y, mo - 1, d, h, mi);
      return guess - offset(guess - offset(guess));
    }
    return (zones[tz] = { parts: parts, offset: offset, toUtc: toUtc });
  }
  function validTz(tz) {
    if (typeof tz !== "string" || !tz) return false;
    try { zone(tz); return true; } catch (e) { return false; }
  }

  function addDays(y, mo, d, n) {
    var t = new Date(Date.UTC(y, mo - 1, d + n));
    return { y: t.getUTCFullYear(), mo: t.getUTCMonth() + 1, d: t.getUTCDate(), dow: t.getUTCDay() };
  }
  function dateKey(y, mo, d) { return y + "-" + pad(mo) + "-" + pad(d); }

  /* ---------- все стримы, которые могут понадобиться сейчас ---------- */
  // [{ ms, type, source: "event" | "series", id }]. Повторяющиеся смотрим со вчера (стрим мог идти через полночь)
  // на HORIZON_DAYS вперёд; исключения: cancelled - стрима нет, start - стрим перенесён на другое время.
  function occurrences(nowMs, data) {
    var z = zone(data.timezone), out = [];

    (data.events || []).forEach(function (e) {
      var ms = parseInstant(e && e.start);
      if (ms !== null) out.push({ ms: ms, type: e.type, source: "event", id: e.id });
    });

    var exc = {};
    (data.exceptions || []).forEach(function (x) { if (x) exc[x.series + "|" + x.date] = x; });

    var today = z.parts(nowMs);
    for (var i = -1; i <= HORIZON_DAYS; i++) {
      var day = addDays(today.y, today.mo, today.d, i);
      var key = dateKey(day.y, day.mo, day.d);
      (data.series || []).forEach(function (s) {
        if (!s || WEEKDAYS.indexOf(s.weekday) !== day.dow) return;
        var mins = parseTime(s.time);
        if (mins === null) return;
        var x = exc[s.id + "|" + key], ms;
        if (x && x.status === "cancelled") return;
        if (x && x.start) {
          ms = parseInstant(x.start);
          if (ms === null) return;
        } else {
          ms = z.toUtc(day.y, day.mo, day.d, Math.floor(mins / 60), mins % 60);
        }
        out.push({ ms: ms, type: s.type, source: "series", id: s.id });
      });
    }
    return out;
  }

  function byTime(a, b) {                       // раньше - выше; при равном времени разовый стрим выше повторяющегося
    if (a.ms !== b.ms) return a.ms - b.ms;
    return (a.source === "event" ? 0 : 1) - (b.source === "event" ? 0 : 1);
  }

  function resolve(now, data, cfg) {
    cfg = cfg || {};
    if (!isObj(data) || !validTz(data.timezone)) return null;
    var nowMs = now.getTime(), z = zone(data.timezone);

    // Отпуск перекрывает всё. «До даты» включает эту дату целиком: отпуск кончается в полночь после неё.
    var v = data.vacation;
    if (isObj(v)) {
      if (v.until === null || v.until === undefined) return { state: "vacation", until: null };
      var m = RE_DATE.exec(String(v.until));
      if (m && validDate(+m[1], +m[2], +m[3]) && nowMs < z.toUtc(+m[1], +m[2], +m[3] + 1, 0, 0)) {
        return { state: "vacation", until: { date: v.until, y: +m[1], mo: +m[2], d: +m[3] } };
      }
    }

    // Ближайший стрим - тот, что ещё не начался. Идёт ли эфир сейчас, знает Worker (describe, параметр live).
    var best = occurrences(nowMs, data).filter(function (o) { return o.ms > nowMs; }).sort(byTime)[0];
    if (!best) return { state: "none" };
    return { state: "next", start: new Date(best.ms), type: best.type };
  }

  function nextStream(now, data, cfg) {
    var r = resolve(now, data, cfg);
    return r && r.state === "next" ? { start: r.start, type: r.type } : null;
  }

  // Тип запланированного стрима, к которому относится идущий эфир (или null, если подходящей записи нет).
  function typeAt(now, data, sinceMs) {      // now оставлен для совместимости вызовов
    if (!isObj(data) || !validTz(data.timezone)) return null;
    if (!(typeof sinceMs === "number" && sinceMs > 0)) return null;   // начало эфира неизвестно: считаем внеплановым
    var t = sinceMs;
    var win = MATCH_MIN * MIN, best = null;
    occurrences(t, data).forEach(function (o) {
      var d = Math.abs(o.ms - t);
      if (d > win) return;
      if (!best || d < best.d || (d === best.d && o.source === "event" && best.source !== "event")) best = { d: d, type: o.type, source: o.source };
    });
    return best ? best.type : null;
  }

  function upcoming(now, data, cfg, n) {
    cfg = cfg || {};
    if (!isObj(data) || !validTz(data.timezone)) return [];
    var nowMs = now.getTime();
    return occurrences(nowMs, data)
      .filter(function (o) { return o.ms > nowMs; })
      .sort(byTime).slice(0, n || 5)
      .map(function (o) { return { start: new Date(o.ms), type: o.type, source: o.source, id: o.id }; });
  }

  /* ---------- Подписи по-русски ---------- */
  var WEEKDAYS_LONG  = ["воскресенье", "понедельник", "вторник", "среда", "четверг", "пятница", "суббота"];
  var WEEKDAYS_SHORT = ["вс", "пн", "вт", "ср", "чт", "пт", "сб"];
  var MONTHS = ["января", "февраля", "марта", "апреля", "мая", "июня", "июля",
                "августа", "сентября", "октября", "ноября", "декабря"];

  /* main  - вторая строка кнопки:
       у зрителя другой часовой пояс: "воскресенье, 15 ноября, 21:00 (19:00 мск)"
       у зрителя то же время, что в расписании: "воскресенье, 15 ноября, 19:00 мск"
     День недели и число - по времени зрителя (он может оказаться уже в соседних сутках).
     label - подпись над датой по шаблону messages.next ("Следующий {type}"), {type} - cfg.types[тип] ("музыкальный стрим");
     тип, которого нет в types, - cfg.fallbackType ("стрим").
     «Сейчас идёт»: кнопка из одной строки по шаблону messages.now ("Сейчас идёт {type}"), тип - по расписанию (typeAt).
     Для отпуска и «не запланированы» main - текст из cfg.messages, подписи над ним нет (label пустой). */
  function typeWord(cfg, type) {
    return (type && cfg.types && cfg.types[type]) || cfg.fallbackType || "стрим";
  }
  function fillType(tpl, word) { return String(tpl).replace("{type}", word); }

  function describe(now, data, cfg, live) {
    cfg = cfg || {};
    var msgs = cfg.messages || {};

    if (live && live.on) {
      var lt = typeAt(now, data, live.since);
      return { state: "live", main: fillType(msgs.now || "Сейчас идёт {type}", typeWord(cfg, lt)), label: "", type: lt, start: null };
    }

    var r = resolve(now, data, cfg);
    if (!r) return null;

    var z = zone(data.timezone);

    if (r.state === "none") {
      return { state: "none", main: msgs.none || "Ближайшие стримы не запланированы", label: "", type: null, start: null };
    }
    if (r.state === "vacation") {
      var main = msgs.vacation || "Стример в отпуске";
      if (r.until) {
        var date = r.until.d + " " + MONTHS[r.until.mo - 1];
        if (r.until.y !== z.parts(now.getTime()).y) date += " " + r.until.y;
        main = (msgs.vacationUntil || "Стример в отпуске до {date}").replace("{date}", date);
      }
      return { state: "vacation", main: main, label: "", type: null, start: null };
    }

    var tzLabel = cfg.tzLabel || "МСК";
    var names = cfg.weekdayStyle === "short" ? WEEKDAYS_SHORT : WEEKDAYS_LONG;
    var startMs = r.start.getTime();

    var wall = z.parts(startMs);
    var wallTime = pad(wall.h) + ":" + pad(wall.mi);

    var local = r.start;
    var text;
    if (-local.getTimezoneOffset() === z.offset(startMs) / MIN) {
      text = names[wall.dow] + ", " + wall.d + " " + MONTHS[wall.mo - 1] + ", " + wallTime + " " + tzLabel;
    } else {
      text = names[local.getDay()] + ", " + local.getDate() + " " + MONTHS[local.getMonth()] + ", " +
             pad(local.getHours()) + ":" + pad(local.getMinutes()) + " (" + wallTime + " " + tzLabel + ")";
    }

    var label = fillType(msgs.next || "Следующий {type}", typeWord(cfg, r.type));
    return { state: "next", main: text, label: label, type: r.type, start: r.start };
  }

  /* ---------- проверка данных ----------
     Те же правила применяет Worker при сохранении (worker/live-worker.mjs, validateSchedule):
     файл Worker вставляется в панель Cloudflare целиком, поэтому правила записаны и там. Совпадение проверяет
     tests/worker-schedule.test.js. */
  function validate(d) {
    var e = [];
    function err(path, msg) { e.push(path + ": " + msg); }
    function keys(o, allowed, path) {
      Object.keys(o).forEach(function (k) { if (allowed.indexOf(k) === -1) err(path, "неизвестное поле «" + k + "»"); });
    }
    function note(o, path) {
      if (o.note !== undefined && (typeof o.note !== "string" || o.note.length > LIMITS.note)) err(path, "note - строка не длиннее " + LIMITS.note + " символов");
    }
    function list(name) {
      var v = d[name];
      if (v === undefined) return [];
      if (!Array.isArray(v)) { err(name, "должен быть списком"); return []; }
      if (v.length > LIMITS[name]) { err(name, "не больше " + LIMITS[name] + " записей"); return []; }
      return v;
    }

    if (!isObj(d)) return ["расписание: должно быть объектом"];
    keys(d, ["schemaVersion", "timezone", "series", "exceptions", "events", "vacation", "updatedAt"], "расписание");
    if (d.schemaVersion !== 1) err("schemaVersion", "должна быть равна 1");
    if (!validTz(d.timezone)) err("timezone", "нужно название пояса, например \"Europe/Moscow\"");
    if (d.updatedAt !== undefined && typeof d.updatedAt !== "string") err("updatedAt", "должна быть строкой");

    var seriesIds = {};
    list("series").forEach(function (s, i) {
      var p = "series[" + i + "]";
      if (!isObj(s)) return err(p, "должна быть записью { id, weekday, time, type }");
      keys(s, ["id", "weekday", "time", "type"], p);
      if (typeof s.id !== "string" || !RE_ID.test(s.id)) err(p, "id - латиница, цифры, - и _, до 32 символов");
      else if (seriesIds[s.id]) err(p, "id «" + s.id + "» повторяется");
      else seriesIds[s.id] = true;
      if (WEEKDAYS.indexOf(s.weekday) === -1) err(p, "weekday - одно из " + WEEKDAYS.join(", "));
      if (parseTime(s.time) === null) err(p, "time - время вида \"19:00\"");
      if (typeof s.type !== "string" || !RE_TYPE.test(s.type)) err(p, "type - латиница, например \"music\"");
    });

    var seen = {};
    list("exceptions").forEach(function (x, i) {
      var p = "exceptions[" + i + "]";
      if (!isObj(x)) return err(p, "должна быть записью { series, date, status | start }");
      keys(x, ["series", "date", "status", "start", "note"], p);
      if (typeof x.series !== "string" || !seriesIds[x.series]) err(p, "series «" + x.series + "» нет в series");
      var m = RE_DATE.exec(String(x.date));
      if (!m || !validDate(+m[1], +m[2], +m[3])) err(p, "date - дата вида \"2026-12-24\"");
      if ((x.status === undefined) === (x.start === undefined)) err(p, "нужно ровно одно из: status (\"cancelled\") или start (новое время)");
      if (x.status !== undefined && x.status !== "cancelled") err(p, "status - только \"cancelled\"");
      if (x.start !== undefined && parseInstant(x.start) === null) err(p, "start - момент вида \"2026-12-27T21:00:00+03:00\"");
      note(x, p);
      var k = x.series + "|" + x.date;
      if (seen[k]) err(p, "для этого стрима на эту дату уже есть исключение"); else seen[k] = true;
    });

    var eventIds = {};
    list("events").forEach(function (v, i) {
      var p = "events[" + i + "]";
      if (!isObj(v)) return err(p, "должна быть записью { id, start, type }");
      keys(v, ["id", "start", "type", "note"], p);
      if (typeof v.id !== "string" || !RE_ID.test(v.id)) err(p, "id - латиница, цифры, - и _, до 32 символов");
      else if (eventIds[v.id]) err(p, "id «" + v.id + "» повторяется");
      else eventIds[v.id] = true;
      if (parseInstant(v.start) === null) err(p, "start - момент вида \"2026-12-12T20:00:00+03:00\"");
      if (typeof v.type !== "string" || !RE_TYPE.test(v.type)) err(p, "type - латиница, например \"movies\"");
      note(v, p);
    });

    var vac = d.vacation;
    if (vac !== undefined && vac !== null) {
      if (!isObj(vac)) err("vacation", "должен быть null или { until }");
      else {
        keys(vac, ["until"], "vacation");
        if (vac.until !== undefined && vac.until !== null) {
          var mu = RE_DATE.exec(String(vac.until));
          if (!mu || !validDate(+mu[1], +mu[2], +mu[3])) err("vacation", "until - null или дата вида \"2026-12-20\"");
        }
      }
    }
    return e;
  }

  return {
    resolve: resolve, nextStream: nextStream, describe: describe, upcoming: upcoming, typeAt: typeAt, validate: validate,
    parseTime: parseTime, parseInstant: parseInstant, WEEKDAYS: WEEKDAYS,
    zone: zone, validTz: validTz            // для админки: перевод дат и времени в нужный пояс
  };
});
