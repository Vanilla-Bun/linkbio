/* Чистые функции для обновления превью стримов (без сети и без файлов), чтобы их можно было проверить тестами. */
"use strict";

// Достаёт записи из RSS YouTube-канала: [{ id, published, title }] в порядке файла.
function parseFeed(xml) {
  var out = [];
  var re = /<entry>([\s\S]*?)<\/entry>/g;
  var m;
  while ((m = re.exec(xml))) {
    var body = m[1];
    var id = (body.match(/<yt:videoId>([^<]+)<\/yt:videoId>/) || [])[1];
    var published = (body.match(/<published>([^<]+)<\/published>/) || [])[1];
    var title = (body.match(/<title>([^<]*)<\/title>/) || [])[1] || "";
    if (id && published) out.push({ id: id.trim(), published: published.trim(), title: title });
  }
  return out;
}

// Календарный день даты в часовом поясе tz: "2026-11-16".
function dayKey(iso, tz) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(iso));
}

// Берёт count самых новых (по дате публикации), без повторов.
// Если задан часовой пояс tz, то из нескольких записей одного дня остаётся одна (самая поздняя):
// два куска одного вечера - это один стрим.
function pickLatest(entries, count, tz) {
  var seen = {}, days = {};
  return entries
    .filter(function (e) { return !isNaN(new Date(e.published)) && !seen[e.id] && (seen[e.id] = true); })
    .sort(function (a, b) { return new Date(b.published) - new Date(a.published); })
    .filter(function (e) {
      if (!tz) return true;
      var d = dayKey(e.published, tz);
      return !days[d] && (days[d] = true);
    })
    .slice(0, count);
}

// Что делать с обложкой стрима:
//   "download" - файла нет: скачать (любого доступного качества)
//   "skip"     - файл уже хороший (скачан как maxresdefault) или стрим старый: не трогать
//   "upgrade"  - файл есть, но качеством ниже или неизвестно, а стрим свежий (до retryDays суток):
//                попробовать скачать maxresdefault ещё раз (YouTube готовит его не сразу)
function thumbPlan(o) {
  if (!o.exists) return "download";
  if (o.prevSrc === "maxres") return "skip";
  var ageDays = (o.now - new Date(o.published)) / 86400000;
  return ageDays <= o.retryDays ? "upgrade" : "skip";
}

// Что записываем в data/streams.json. thumbs: { id: "data/streams/id.webp" },
// sources (необязательно): { id: "maxres" | "hq720" | "sd" } - откуда скачана обложка.
function buildJson(picked, thumbs, sources) {
  return {
    streams: picked
      .filter(function (e) { return thumbs[e.id]; })
      .map(function (e) {
        return {
          id: e.id,
          published: new Date(e.published).toISOString(),
          url: "https://www.youtube.com/watch?v=" + e.id,
          thumb: thumbs[e.id]
        };
      })
      .map(function (s) {
        if (sources && sources[s.id]) s.thumbSrc = sources[s.id];
        return s;
      })
  };
}

// Адреса RSS. У каждого канала YouTube есть служебные плейлисты: UU... — все загрузки,
// UULV... — только прямые трансляции (то есть без Shorts и обычных роликов).
function channelFeedUrl(channelId) {
  return "https://www.youtube.com/feeds/videos.xml?channel_id=" + channelId;
}
function liveFeedUrl(channelId) {
  return "https://www.youtube.com/feeds/videos.xml?playlist_id=UULV" + channelId.slice(2);
}

// Берёт count самых новых записей, для которых isShort(id) вернул false (isShort может быть async).
// Если задан tz, то из записей одного дня берётся одна (самая поздняя из не-Shorts).
async function pickNonShorts(entries, count, isShort, tz) {
  var sorted = pickLatest(entries, entries.length);
  var out = [], days = {};
  for (var i = 0; i < sorted.length && out.length < count; i++) {
    var d = tz ? dayKey(sorted[i].published, tz) : null;
    if (d && days[d]) continue;
    if (!(await isShort(sorted[i].id))) { out.push(sorted[i]); if (d) days[d] = true; }
  }
  return out;
}

module.exports = {
  parseFeed: parseFeed, pickLatest: pickLatest, buildJson: buildJson, dayKey: dayKey, thumbPlan: thumbPlan,
  channelFeedUrl: channelFeedUrl, liveFeedUrl: liveFeedUrl, pickNonShorts: pickNonShorts
};
