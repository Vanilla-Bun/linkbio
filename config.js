/* =====================================================================
   Vanilla Bun - link-in-bio
   ВСЁ, что нужно править на странице, лежит в этом файле.
   Меняешь текст / ссылку / время - сохраняешь - пушишь в GitHub. Готово.
   ===================================================================== */

window.SITE_CONFIG = {

  /* ---------- Шапка ---------- */
  profile: {
    name: "Vanilla Bun",
    tagline: "Музыкальный стример",
    bio: "Привет ✨ Меня зовут Настя. Пою кавера, пишу свои песни и рисую на холстах 🎨 " +
         "Вне стримов - мама и просто хороший человек. " +
         "Заглядывай на Ванильные стримы - у нас уютно и комфортно 🕊️",
    // bio: "Привет ✨ Меня зовут Настя. Пою кавера, пишу свои песни и рисую на холстах 🎨 Вне стримов - мама и просто хороший человек. Заглядывай на Ванильные стримы - у нас уютно и комфортно 🕊️",
    heroImage: "assets/hero.webp",      // если меняешь имя файла, поменяй и <link rel="preload"> в index.html
    // Какую часть фото показывать в шапке: "X% Y%". Меньше Y - выше, больше Y - ниже.
    heroPosition: "0% 52%",
    heroAlt: "Vanilla Bun"
  },

  /* ---------- Оформление ---------- */
  theme: {
    palette: "bordeaux",   // сейчас есть только "bordeaux"; новые палитры - в css/themes.css
    mode: "auto"           // "auto" (как на устройстве) | "light" | "dark"
  },

  /* ---------- Расписание ----------
     Время указывается по московскому времени (utcOffsetMinutes: 180).

     types - какие бывают стримы. Ключ - короткое имя типа (его пишем в rules и extra),
             значение - подпись над датой на кнопке. Подпись пишем целиком, чтобы
             склонение было верным («Следующий киноаукцион», а не «...киноаукцион стрим»).
     defaultType - тип, если у стрима тип не указан.

     rules - обычные стримы по дням недели.
             day: 0 = воскресенье, 1 = понедельник, ... 4 = четверг ... 6 = суббота.
             type: необязательно, по умолчанию defaultType.
     extra - разовые стримы (в любой день). Две записи на выбор:
               "2026-12-31 20:00"                              - тип по умолчанию
               { at: "2026-11-18 20:00", type: "movies" }      - с типом
             Если разовый стрим совпал по времени с обычным, показывается разовый.
     skip  - даты (мск), когда обычного стрима НЕ будет: "2026-11-19".

     weekdayStyle: "auto" (по умолчанию: полные дни недели, а если строка не помещается - короткие),
                   "long" (всегда воскресенье, четверг) или "short" (всегда вс, чт).
                   Полные названия на узких телефонах в одну строку не помещаются.

     Где показывается расписание, задаётся у группы ссылок: showSchedule: true. */
  schedule: {
    utcOffsetMinutes: 180,
    tzLabel: "мск",
    durationMinutes: 180,
    weekdayStyle: "auto",
    // Здесь по умолчанию "above" (подпись над датой), а у обычных ссылок и карты - "below" (под текстом).
    captionPosition: "above",           // подпись над датой ("above") или под ней ("below")
    fallbackLabel: "Следующий стрим",   // если у стрима неизвестный тип

    types: {
      music:   "Следующий музыкальный стрим",
      talk:    "Следующий разговорный стрим",
      irl:     "Следующий IRL-стрим",
      movies:  "Следующий стрим киноаукцион",
      guest:   "Следующий гостевой стрим",
      game:    "Следующий игровой стрим",
      cooking: "Следующий кукинг-стрим"
    },
    defaultType: "music",

    rules: [
      { day: 4, time: "19:00", type: "music" },   // четверг
      { day: 0, time: "19:00", type: "music" }    // воскресенье
    ],
    extra: [
      // { at: "2026-11-17 19:00", type: "movies" }
    ],
    skip: []
  },

  /* ---------- Индикатор «в эфире» ----------
     enabled: true + endpoint - подсветка включается сама, когда Twitch сообщает о стриме.
     Для проверки внешнего вида открой страницу с ?live=1 в конце адреса.    */
  live: {
    enabled: false,
    label: "В ЭФИРЕ",      // надпись на бейдже
    // Адрес Worker (README, «Индикатор В ЭФИРЕ (Twitch)»): https://<имя>.<аккаунт>.workers.dev/live
    // Пока адреса нет, подсветка выключена (кроме проверки через ?live=1).
    endpoint: ""
  },

  /* ---------- Блоки страницы (сверху вниз) ----------
     type: "links"   - группа кнопок
     type: "streams" - главный кадр и ряд миниатюр последних стримов (данные: data/streams.json)
     enabled: false  - у любого блока: временно убрать его со страницы, не удаляя из файла
     liveHighlight: true - группа получает рамку и бейдж, когда включён режим «в эфире»
     showSchedule:  true - внизу группы появляется кнопка с датой ближайшего стрима
     card: { ... }       - внизу группы появляется кнопка «скопировать номер карты»

     note - подпись под заголовком. Одной строкой, либо массивом строк (каждая строка массива
            выводится с новой строки), либо одной строкой с "\n" внутри кавычек.
            Подробности про переносы - README, «Перенос строки».
     Дополнительный текст у кнопки: caption и captionPosition (подробности - README, «Кнопки»).

     icon: youtube | twitch | vkvideo | telegram | vk | instagram | tiktok | boosty |
           musiclist | donationalerts | donatepay | dalink | trula | tbank | link
           (рисунки лежат в js/icons.js)                                              */
  blocks: [
    {
      type: "links",
      id: "watch",
      title: "Смотреть стримы",
      note: "Музыкальные стримы в четверг и воскресенье в 19:00 (мск)",
      liveHighlight: true,
      showSchedule: true,
      links: [
        { title: "YouTube",  url: "https://youtube.com/@_vanilla_bun_",  icon: "youtube" },
        { title: "Twitch",   url: "https://www.twitch.tv/vanilla__bun",  icon: "twitch" },
        { title: "VK Видео", url: "https://live.vkvideo.ru/vanillabun",  icon: "vkvideo" }
      ]
    },

    /* Прошедшие стримы: главный кадр и ряд миниатюр (подробности - README, «Блок стримов»).
       Данные и картинки обновляет GitHub Action (вкладка Actions -> «Обновить превью стримов»
       -> Run workflow); channelId нужен только ему. count - сколько стримов показывать (2-4). */
    {
      type: "streams",
      id: "recent-streams",
      title: "Прошедшие стримы",
      channelId: "UCmyC498PNl_U_OsuwzJAmGw",
      count: 4,
      dataUrl: "data/streams.json",
      moreUrl: "https://youtube.com/@_vanilla_bun_/streams"
    },

    {
      type: "links",
      id: "community",
      title: "Общение",
      note: "Здесь мы общаемся, выходят анонсы, фото и видео",
      links: [
        { title: "VK сообщество",          url: "https://vk.ru/vanilla__bun",                icon: "vk" },
        { title: "Telegram - канал",      url: "https://t.me/Vanilla_Bun_Channel",          icon: "telegram" },
        { title: "Telegram - чат",        url: "https://t.me/+FaVk_Y1WB2FhNWMy",            icon: "telegram" },
        { title: "Telegram - предложка",  url: "https://t.me/Vanilla_Bun_Channel?direct",    icon: "telegram",
          caption: "(для вопросов и предложений)" }
      ]
    },

    {
      type: "links",
      id: "socials",
      title: "Дополнительные площадки",
      links: [
        { title: "Boosty",    url: "https://boosty.to/vanillabun",            icon: "boosty" },
        { title: "Instagram", url: "https://www.instagram.com/_vanillabun_",  icon: "instagram" },
        { title: "TikTok",    url: "https://www.tiktok.com/@vanilla_bun_",    icon: "tiktok" }
      ]
    },

    {
      type: "links",
      id: "songlist",
      title: "Списочки песен",
      links: [
        { title: "Список песен 1", url: "https://www.streamersonglist.com/t/vanilla__bun/songs",  icon: "musiclist" },
        { title: "Список песен 2", url: "https://vanilla-bun.github.io/songlist",                  icon: "musiclist" }
      ]
    },

    {
      type: "links",
      id: "support",
      title: "Поддержать",
      // note: строка, либо массив строк (каждая с новой строки), либо "\n" внутри строки
      note: [
        "Поддержать Ванильку, её творчество и все задуманные идеи"
      ],
      links: [
        { title: "DonationAlerts", url: "https://www.donationalerts.com/r/vanilla_bun_", icon: "donationalerts" },
        { title: "DonatePay",      url: "https://new.donatepay.ru/@vanillabun",          icon: "donatepay" },
        { title: "DALink",         url: "https://dalink.to/vanilla_bun_",                icon: "dalink" },
        { title: "Trula",          url: "https://trula.io/dp/twitch/vanilla__bun",       icon: "trula" }
      ],
      // Кнопка-карта: слева значок банка, справа «скопировать».
      // Номер пишется один раз, в любом виде (с пробелами или без): на кнопке он
      // показывается группами по 4 цифры, а копируется без пробелов.
      // Дополнительный текст собирается из bank и holder: «Т-Банк (Анастасия Г.)».
      card: {
        icon: "tbank",
        bank: "Т-Банк",
        number: "2200 7020 4907 7444",
        holder: "Анастасия Г.",
        captionPosition: "below"
      }
    }
  ],

  /* ---------- Отдельные страницы ----------
     Страница = один блок из blocks (по его id) на своём адресе, с короткой шапкой (фото, имя, подпись).
     Адрес: папка с index.html внутри (сейчас support/ -> .../linkbio/support/).
     Новую страницу делают копией папки support/ (README, «Якорные ссылки и отдельные страницы»).

     block - id блока из списка blocks (кнопки, их порядок и номер карты берутся оттуда).
     title, note, text - по умолчанию title и note берутся из блока, text не показывается:
        не указано - как в блоке (для text - не показывать)
        false      - скрыть
        "текст"    - заменить; для note и text можно массив строк (каждая с новой строки)
        { default: ..., byType: { music: ..., movies: false } } - по типу ближайшего стрима:
           в byType можно false, свой текст или не писать тип совсем (тогда default).
           Посмотреть другой тип: добавь к адресу ?type=movies
     hero - короткая шапка: false - убрать; { tagline: "...", position: "0% 12%" } - подпись и какая часть
            фото видна (X% Y%; меньше Y - выше). Высота и затемнение - переменные в css/style.css (--hero-short-*).
     back - ссылка «← Все ссылки»: false - убрать; { text: "...", url: "..." } - свой текст или адрес. */
  /* Запятая после каждой строки (в том числе последней) - так можно раскомментировать любую строку, ничего не сломав. */
  pages: {
    support: {
      block: "support",
      hero: { position: "0% 36%" },
      // back: { text: "Все ссылки" },
      // text: "Спасибо, что ты рядом ♥",
      //
      // Пример для музыкального стрима: заголовок скрыт, подпись в 4 строки (для остальных типов - как в блоке):
      title: { byType: { music: false } },
      // note: {
      //   byType: {
      //     music: [
      //       "ЗАКАЗ ПЕСНИ без очереди из списка песен - от 300 рублей",
      //       "СИГНА В ПОДАРОК - от 500 рублей",
      //       "SONG REQUESTS from my songlist - from $4",
      //       "FAN SIGN - from $6",
      //     ],
      //   },
      // },
    },
  },
};
