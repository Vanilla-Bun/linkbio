/* =====================================================================
   Новогоднее оформление: включение и кнопка-выключатель (стили - css/season-newyear.css).
   Работает, если в config.js стоит theme.newYear: true, и только на главной (в support/ не подключается).
   Скрипт ничего не рисует сам: он добавляет в страницу пустые элементы для гирлянды, инея и снега,
   ставит <html data-winter="on"> и кнопку-снежинку слева в шапке.
   Кнопка выключает только снег и мерцание гирлянды (<html data-snow="off">): снег плавно исчезает, гирлянда горит ровно,
   иней и рамка «в эфире» остаются. Выбор зрителя запоминается в браузере: localStorage "lb-winter" = "off".
   ===================================================================== */
(function () {
  "use strict";
  var cfg = window.SITE_CONFIG || {};
  var hero = document.getElementById("hero");
  if (!(cfg.theme && cfg.theme.newYear === true) || document.body.getAttribute("data-page") || !hero) return;

  var root = document.documentElement;
  var KEY = "lb-winter";
  var on = true;                                   // true: снег идёт и гирлянда мигает
  try { on = localStorage.getItem(KEY) !== "off"; } catch (e) {}

  function add(parent, cls, first) {
    var n = document.createElement("i");
    n.className = cls;
    if (first && parent.firstChild) parent.insertBefore(n, parent.firstChild); else parent.appendChild(n);
    return n;
  }

  // Шапка: гирлянда (провод и две группы лампочек, мигающие по очереди) и иней. Лежит сразу после фото.
  var decor = document.createElement("div");
  decor.className = "winter-hero";
  decor.setAttribute("aria-hidden", "true");
  ["w-wire", "w-glow-a", "w-glow-b", "w-frost"].forEach(function (c) { add(decor, c); });
  var img = hero.querySelector(".hero__img");
  hero.insertBefore(decor, img ? img.nextSibling : hero.firstChild);

  // Снег: три слоя на весь экран
  var snow = document.createElement("div");
  snow.className = "w-snow";
  snow.setAttribute("aria-hidden", "true");
  for (var i = 0; i < 3; i++) add(snow, "");
  document.body.appendChild(snow);

  // Кнопка-выключатель
  var btn = document.createElement("button");
  btn.type = "button";
  btn.className = "theme-toggle winter-toggle";
  btn.setAttribute("aria-label", "Снег и мерцание гирлянды");
  btn.innerHTML = (window.LB_ICONS && window.LB_ICONS.snowflake) || "";
  hero.appendChild(btn);

  // Рамка «в эфире»: огоньки по скруглённому контуру (радиус 24px, как у рамки основной темы), равным шагом.
  // Рисуется один раз и перерисовывается при изменении размера группы; видна только у группы с классом is-live.
  var NS = "http://www.w3.org/2000/svg";
  var BULBS = ["#ffcf8a", "#ff6b86", "#fff0d6", "#ffb58a"];   // цвета гирлянды
  var R = 24, INSET = 6, STEP = 18;                            // радиус контура, отступ огонька от края, шаг
  function svgEl(name, attrs, parent) {
    var n = document.createElementNS(NS, name);
    for (var k in attrs) n.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(n);
    return n;
  }
  function drawFrame(svg) {
    var w = svg.clientWidth, h = svg.clientHeight;
    if (!w || !h) return;
    while (svg.firstChild) svg.removeChild(svg.firstChild);
    svg.setAttribute("viewBox", "0 0 " + w + " " + h);
    var defs = svgEl("defs", {}, svg);
    BULBS.forEach(function (c, i) {
      var g = svgEl("radialGradient", { id: "wf" + i }, defs);
      svgEl("stop", { offset: 0, "stop-color": c, "stop-opacity": .6 }, g);
      svgEl("stop", { offset: 1, "stop-color": c, "stop-opacity": 0 }, g);
    });
    var r = R - INSET, x0 = INSET, y0 = INSET, sw = w - 2 * INSET - 2 * r, sh = h - 2 * INSET - 2 * r;
    var arc = Math.PI * r / 2, total = 2 * sw + 2 * sh + 4 * arc;
    var n = Math.max(4, Math.round(total / STEP)), step = total / n;
    for (var i = 0; i < n; i++) {
      var d = i * step + step / 2, x, y;                 // от середины верхней линии по часовой стрелке
      d = (d + sw / 2) % total;
      var segs = [sw, arc, sh, arc, sw, arc, sh, arc], k = 0;
      while (d > segs[k]) { d -= segs[k]; k++; }
      var t = d / (segs[k] || 1);
      if (k === 0) { x = x0 + r + t * sw; y = y0; }
      else if (k === 1) { var a = -Math.PI / 2 + t * Math.PI / 2; x = x0 + r + sw + r * Math.cos(a); y = y0 + r + r * Math.sin(a); }
      else if (k === 2) { x = x0 + 2 * r + sw; y = y0 + r + t * sh; }
      else if (k === 3) { var a3 = t * Math.PI / 2; x = x0 + r + sw + r * Math.cos(a3); y = y0 + r + sh + r * Math.sin(a3); }
      else if (k === 4) { x = x0 + r + sw - t * sw; y = y0 + 2 * r + sh; }
      else if (k === 5) { var a5 = Math.PI / 2 + t * Math.PI / 2; x = x0 + r + r * Math.cos(a5); y = y0 + r + sh + r * Math.sin(a5); }
      else if (k === 6) { x = x0; y = y0 + r + sh - t * sh; }
      else { var a7 = Math.PI + t * Math.PI / 2; x = x0 + r + r * Math.cos(a7); y = y0 + r + r * Math.sin(a7); }
      var ci = i % BULBS.length;
      svgEl("circle", { cx: x.toFixed(1), cy: y.toFixed(1), r: 6, fill: "url(#wf" + ci + ")" }, svg);
      svgEl("circle", { cx: x.toFixed(1), cy: y.toFixed(1), r: 2.2, fill: BULBS[ci], "data-c": 1 }, svg);
      svgEl("circle", { cx: x.toFixed(1), cy: y.toFixed(1), r: .9, fill: "#fffaf2" }, svg);
    }
  }
  function initFrame(group) {
    if (group.querySelector(".w-frame")) return;
    var svg = svgEl("svg", { "class": "w-frame", "aria-hidden": "true" });
    group.insertBefore(svg, group.firstChild);
    var redraw = function () { drawFrame(svg); };
    if (window.ResizeObserver) { var ro = new ResizeObserver(redraw); ro.observe(group); ro.observe(svg); } else window.addEventListener("resize", redraw);
    redraw();
  }
  Array.prototype.forEach.call(document.querySelectorAll("[data-live-group]"), initFrame);

  function apply() {
    root.setAttribute("data-winter", "on");
    root.setAttribute("data-snow", on ? "on" : "off");
    btn.setAttribute("aria-pressed", on ? "true" : "false");
  }
  btn.addEventListener("click", function () {
    on = !on;
    apply();
    try { if (on) localStorage.removeItem(KEY); else localStorage.setItem(KEY, "off"); } catch (e) {}
  });
  apply();
})();
