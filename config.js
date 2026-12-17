window.SITE_CONFIG = {

  profile: {
    name: "Vanilla Bun",
    tagline: "Музыкальный стример",
    bio: "Привет ✨ Меня зовут Настя. Пою кавера, пишу свои песни и рисую на холстах 🎨 " +
         "Вне стримов - мама и просто хороший человек. " +
         "Заглядывай на Ванильные стримы - у нас уютно и комфортно 🕊️"
  },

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

    {
      type: "streams",
      id: "recent-streams",
      title: "Прошедшие стримы",
      channelId: "UCmyC498PNl_U_OsuwzJAmGw",
      count: 4,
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
      note: [
        "Поддержать Ванильку, её творчество и все задуманные идеи"
      ],
      links: [
        { title: "DonationAlerts", url: "https://www.donationalerts.com/r/vanilla_bun_", icon: "donationalerts" },
        { title: "DonatePay",      url: "https://new.donatepay.ru/@vanillabun",          icon: "donatepay" },
        { title: "DALink",         url: "https://dalink.to/vanilla_bun_",                icon: "dalink" },
        { title: "Trula",          url: "https://trula.io/dp/twitch/vanilla__bun",       icon: "trula" }
      ],
      card: {
        icon: "tbank",
        bank: "Т-Банк",
        number: "2200 7020 4907 7444",
        holder: "Анастасия Г.",
        captionPosition: "below"
      }
    }
  ],

  pages: {
    support: {
      block: "support",
      hero: { tagline: "Страница поддержки" },
      back: { url: "/links/" },
      // text: "Спасибо, что ты рядом ♥",
      footer: false,
      title: { byType: { music: false } },
    },
  },

  footer: "Сделано с ♥ для ванильных стримов",

  api: "https://link-live.icamanbella.workers.dev",

  schedule: {
    tzLabel: "мск",
    weekdayStyle: "auto",
    captionPosition: "above",
    fallbackType: "стрим",

    types: {
      music:   "музыкальный стрим",
      talk:    "разговорный стрим",
      irl:     "IRL-стрим",
      movies:  "стрим киноаукцион",
      guest:   "гостевой стрим",
      game:    "игровой стрим",
      cooking: "кукинг-стрим"
    },
    defaultType: "music",

    messages: {
      next: "Следующий {type}",
      now: "Сейчас идёт {type}",
      none: "Ближайшие стримы не запланированы",
      vacation: "Стример в отпуске",
      vacationUntil: "Стример в отпуске до {date}"
    },

		fallback: {
			schemaVersion: 1,
			timezone: "Europe/Moscow",
			series: [
				{ id: "thu", weekday: "thu", time: "19:00", type: "music" },
				{ id: "sun", weekday: "sun", time: "19:00", type: "music" }
			],
			exceptions: [
				{ series: "thu", date: "2026-12-17", status: "cancelled" },
				{ series: "sun", date: "2026-12-20", status: "cancelled" }
			],
			events: [
				{ id: "ev-20261222-1300", start: "2026-12-22T13:00:00+03:00", type: "guest" },
				{ id: "ev-20261223-1300", start: "2026-12-23T13:00:00+03:00", type: "cooking" },
				{ id: "ev-20261225-2000", start: "2026-12-25T20:00:00+03:00", type: "movies" },
				{ id: "ev-20261226-2000", start: "2026-12-26T20:00:00+03:00", type: "movies" },
				{ id: "ev-20261228-1300", start: "2026-12-28T13:00:00+03:00", type: "talk" },
				{ id: "ev-20261229-1900", start: "2026-12-29T19:00:00+03:00", type: "music" }
			],
			vacation: null
		},
  },

  live: {
    enabled: true,
    label: "в эфире",
    platforms: {
      music:   ["youtube", "twitch", "vkvideo"],
      irl:     ["twitch"],
      default: ["twitch", "vkvideo"]
    }
  },

  theme: {
    palette: "bordeaux",
    mode: "auto",
    newYear: true
  }
};
