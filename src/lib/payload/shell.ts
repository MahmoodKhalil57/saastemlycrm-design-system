import { helper } from "../contracts/data.ts";
import type { Access, CollectionConfig, GlobalConfig } from "payload";
import { tones, type OptionTone } from "../contracts/config.ts";
import { anyone, loggedIn, words } from "./helpers.ts";

type Localized = { en: string; ar: string };

export interface NotificationKind {
  value: string;
  label: Localized;
  tone?: OptionTone;
}

export interface ShellOptions {
  manage?: Access;
  people?: Localized;
  settings?: Localized;
  kinds?: NotificationKind[];
}

export const DEFAULT_KINDS: NotificationKind[] = [
  { value: "Alert", label: { en: "Alert", ar: "تنبيه" }, tone: "error" },
  { value: "Update", label: { en: "Update", ar: "تحديث" } },
];

export const shell = helper(function shell({
  manage = loggedIn,
  people = { en: "Team", ar: "الفريق" },
  settings = { en: "Configuration", ar: "الإعدادات" },
  kinds = DEFAULT_KINDS,
}: ShellOptions = {}) {
  const own: Access = ({ req }) => (req.user ? { user: { equals: req.user.id } } : false);

  const Notifications: CollectionConfig = {
    slug: "notifications",
    labels: { singular: { en: "Notification", ar: "إشعار" }, plural: { en: "Notifications", ar: "الإشعارات" } },
    admin: { useAsTitle: "title", defaultColumns: ["at", "title", "kind", "read"], group: people },
    defaultSort: "-at",
    access: { read: own, create: loggedIn, update: own, delete: own },
    fields: [
      {
        name: "user",
        type: "relationship",
        label: { en: "User", ar: "المستخدم" },
        relationTo: "users",
        required: true,
        index: true,
        defaultValue: ({ user }: { user?: { id?: string } }) => user?.id,
        admin: {
          position: "sidebar",
          description: { en: "The person who sees it in their bell.", ar: "الشخص الذي يراه في جرس الإشعارات." },
          placeholder: words({ en: "Search users", ar: "ابحث في المستخدمين" }),
        },
      },
      {
        name: "title",
        type: "text",
        label: { en: "Title", ar: "العنوان" },
        localized: true,
        required: true,
        admin: {
          description: { en: "The headline they read first.", ar: "العنوان الذي يقرؤه أولًا." },
          placeholder: {
            en: "e.g. An order needs your approval",
            ar: "مثال: طلب يحتاج موافقتك",
          },
        },
      },
      {
        name: "detail",
        type: "text",
        label: { en: "Detail", ar: "التفاصيل" },
        localized: true,
        admin: {
          description: { en: "One more line of context.", ar: "سطر إضافي للسياق." },
          placeholder: { en: "e.g. Due before Friday.", ar: "مثال: مستحق قبل الجمعة." },
        },
      },
      {
        type: "row",
        fields: [
          {
            name: "kind",
            type: "select",
            label: { en: "Kind", ar: "النوع" },
            required: true,
            defaultValue: "Update",
            options: kinds.map(({ value, label }) => ({ value, label })),
            custom: tones(Object.fromEntries(kinds.filter((k) => k.tone).map((k) => [k.value, k.tone!]))),
            admin: {
              description: { en: "What sort of news it is.", ar: "نوع الخبر." },
              placeholder: words({ en: "Pick a kind", ar: "اختر نوعًا" }),
            },
          },
          {
            name: "href",
            type: "text",
            label: { en: "Link", ar: "الرابط" },
            admin: {
              description: { en: "The dashboard page it opens.", ar: "صفحة لوحة التحكم التي يفتحها." },
              placeholder: { en: "e.g. /collections/orders/1042", ar: "مثال: /collections/orders/1042" },
            },
          },
        ],
      },
      {
        name: "at",
        type: "date",
        label: { en: "At", ar: "الوقت" },
        required: true,
        defaultValue: () => new Date().toISOString(),
        admin: {
          position: "sidebar",
          date: { pickerAppearance: "dayAndTime" },
          description: { en: "When it was sent.", ar: "وقت إرساله." },
        },
      },
      {
        name: "read",
        type: "checkbox",
        label: { en: "Read", ar: "مقروء" },
        defaultValue: false,
        admin: {
          position: "sidebar",
          description: { en: "Set once the person has opened it.", ar: "يُضبط بعد أن يفتحه الشخص." },
        },
      },
    ],
  };

  const Bookmarks: CollectionConfig = {
    slug: "bookmarks",
    labels: { singular: { en: "Bookmark", ar: "إشارة مرجعية" }, plural: { en: "Bookmarks", ar: "الإشارات المرجعية" } },
    admin: { useAsTitle: "label", defaultColumns: ["label", "href"], group: people, hidden: true },
    defaultSort: "createdAt",
    access: { read: own, create: loggedIn, update: own, delete: own },
    fields: [
      {
        name: "user",
        type: "relationship",
        label: { en: "User", ar: "المستخدم" },
        relationTo: "users",
        required: true,
        index: true,
        defaultValue: ({ user }: { user?: { id?: string } }) => user?.id,
        admin: {
          description: { en: "The person whose list it is in.", ar: "الشخص الذي تخصه القائمة." },
          placeholder: words({ en: "Search users", ar: "ابحث في المستخدمين" }),
        },
      },
      {
        name: "label",
        type: "text",
        label: { en: "Label", ar: "التسمية" },
        required: true,
        admin: {
          description: { en: "The name shown in the side panel.", ar: "الاسم الظاهر في اللوحة الجانبية." },
          placeholder: { en: "e.g. Open orders", ar: "مثال: الطلبات المفتوحة" },
        },
      },
      {
        name: "href",
        type: "text",
        label: { en: "Href", ar: "الرابط" },
        required: true,
        admin: {
          description: { en: "The dashboard page it opens.", ar: "صفحة لوحة التحكم التي يفتحها." },
          placeholder: { en: "e.g. /collections/orders", ar: "مثال: /collections/orders" },
        },
      },
    ],
  };

  const Branding: GlobalConfig = {
    slug: "branding",
    label: { en: "Branding", ar: "الهوية" },
    admin: {
      group: settings,
      description: {
        en: "Name, icon and photos of the dashboard; shown before sign-in too.",
        ar: "اسم لوحة التحكم وأيقونتها وصورها؛ تظهر قبل تسجيل الدخول أيضًا.",
      },
    },
    access: { read: anyone, update: manage },
    fields: [
      {
        name: "name",
        type: "text",
        label: { en: "Name", ar: "الاسم" },
        required: true,
        defaultValue: "Dashboard",
        admin: {
          description: {
            en: "Shown in the browser tab, the sidebar and the login page.",
            ar: "يظهر في تبويب المتصفح والشريط الجانبي وصفحة الدخول.",
          },
          placeholder: { en: "e.g. Riverside Bakery", ar: "مثال: Riverside Bakery" },
        },
      },
      {
        name: "description",
        type: "textarea",
        label: { en: "Description", ar: "الوصف" },
        admin: {
          description: {
            en: "One line about the business, used for search results and link previews.",
            ar: "سطر واحد عن العمل، يُستخدم في نتائج البحث ومعاينات الروابط.",
          },
          placeholder: {
            en: "e.g. Fresh bread delivered across the city.",
            ar: "مثال: خبز طازج يُوصَّل في أنحاء المدينة.",
          },
        },
      },
      {
        name: "icon",
        type: "text",
        label: { en: "Icon", ar: "الأيقونة" },
        defaultValue: "grid",
        admin: {
          description: {
            en: "An icon name from the design system, such as grid, cube or globe.",
            ar: "اسم أيقونة من نظام التصميم، مثل grid أو cube أو globe.",
          },
          placeholder: { en: "e.g. grid", ar: "مثال: grid" },
        },
      },
      {
        name: "loginIntro",
        type: "textarea",
        localized: true,
        label: { en: "Line on the login page", ar: "سطر صفحة الدخول" },
        admin: {
          description: {
            en: "A welcome line shown above the sign-in form.",
            ar: "سطر ترحيب يظهر فوق نموذج تسجيل الدخول.",
          },
          placeholder: {
            en: "e.g. Sign in to manage orders.",
            ar: "مثال: سجّل الدخول لإدارة الطلبات.",
          },
        },
      },
      {
        name: "poweredBy",
        type: "text",
        label: { en: "Footer: powered by", ar: "التذييل: مشغَّل بواسطة" },
        admin: {
          description: { en: "Credit line in the footer of the login page.", ar: "سطر الإشادة في تذييل صفحة الدخول." },
          placeholder: { en: "e.g. Powered by SaaSTEMLY", ar: "مثال: Powered by SaaSTEMLY" },
        },
      },
      {
        name: "backgrounds",
        type: "array",
        label: { en: "Background photos", ar: "صور الخلفية" },
        admin: { description: { en: "Login page photos, one row each.", ar: "صور صفحة الدخول، صف لكل صورة." } },
        custom: {
          about: {
            en: "Paths are below the site root without .jpg. Each photo needs a -thumb.jpg next to it.",
            ar: "المسارات تحت جذر الموقع بدون .jpg. تحتاج كل صورة ملف -thumb.jpg بجانبها.",
          },
        },
        fields: [
          {
            name: "path",
            type: "text",
            label: { en: "Path", ar: "المسار" },
            required: true,
            admin: {
              description: { en: "Where the photo lives, without .jpg.", ar: "مكان الصورة، بدون .jpg." },
              placeholder: { en: "e.g. backgrounds/waves", ar: "مثال: backgrounds/waves" },
            },
          },
          {
            name: "label",
            type: "text",
            label: { en: "Label", ar: "التسمية" },
            localized: true,
            required: true,
            admin: {
              description: { en: "Caption naming what the photo shows.", ar: "تعليق يوضح ما تعرضه الصورة." },
              placeholder: { en: "e.g. Ocean waves", ar: "مثال: أمواج المحيط" },
            },
          },
        ],
      },
      {
        name: "backgroundCredit",
        type: "text",
        label: { en: "Photo credit", ar: "حقوق الصور" },
        admin: {
          description: { en: "Who took the background photos.", ar: "من التقط صور الخلفية." },
          placeholder: { en: "e.g. Photos by Unsplash contributors", ar: "مثال: صور من مساهمي Unsplash" },
        },
      },
    ],
  };

  const GuideTopics: CollectionConfig = {
    slug: "guide-topics",
    labels: {
      singular: { en: "Guide topic", ar: "موضوع الدليل" },
      plural: { en: "Guide topics", ar: "موضوعات الدليل" },
    },
    admin: {
      useAsTitle: "topic",
      defaultColumns: ["topic", "keywords"],
      group: settings,
      description: {
        en: "How the platform works, in short sections the helper looks up and quotes.",
        ar: "كيف تعمل المنصة، في أقسام قصيرة يبحث فيها المساعد ويقتبس منها.",
      },
    },
    access: { read: loggedIn, create: manage, update: manage, delete: manage },
    fields: [
      {
        name: "topic",
        type: "text",
        label: { en: "Topic", ar: "الموضوع" },
        localized: true,
        required: true,
        admin: {
          description: { en: "The section title the helper quotes.", ar: "عنوان القسم الذي يقتبسه المساعد." },
          placeholder: { en: "e.g. How approvals work", ar: "مثال: كيف تعمل الموافقات" },
        },
      },
      {
        name: "keywords",
        type: "text",
        label: { en: "Keywords", ar: "الكلمات المفتاحية" },
        admin: {
          description: { en: "Words people use when they ask about it.", ar: "كلمات يستخدمها الناس عند السؤال عنه." },
          placeholder: { en: "e.g. approve, sign off", ar: "مثال: اعتماد، موافقة" },
        },
      },
      {
        name: "text",
        type: "textarea",
        label: { en: "Text", ar: "النص" },
        localized: true,
        required: true,
        admin: {
          rows: 6,
          description: { en: "The explanation, in short plain sentences.", ar: "الشرح، في جمل قصيرة بسيطة." },
          placeholder: {
            en: "e.g. Orders over 5,000 need a manager's approval.",
            ar: "مثال: الطلبات التي تزيد على 5,000 تحتاج موافقة المدير.",
          },
        },
      },
    ],
  };

  const Tours: CollectionConfig = {
    slug: "tours",
    labels: { singular: { en: "Tour", ar: "جولة" }, plural: { en: "Tours", ar: "الجولات" } },
    admin: {
      useAsTitle: "title",
      defaultColumns: ["title", "summary"],
      group: settings,
      description: {
        en: "Guided tours, started from the side panel. A step can sign in as another user, open a page and click.",
        ar: "جولات إرشادية تبدأ من اللوحة الجانبية. يمكن للخطوة تسجيل الدخول كمستخدم آخر وفتح صفحة والنقر.",
      },
    },
    access: { read: loggedIn, create: manage, update: manage, delete: manage },
    fields: [
      {
        name: "title",
        type: "text",
        label: { en: "Title", ar: "العنوان" },
        localized: true,
        required: true,
        admin: {
          description: { en: "The tour's name in the side panel.", ar: "اسم الجولة في اللوحة الجانبية." },
          placeholder: { en: "e.g. Your first order", ar: "مثال: طلبك الأول" },
        },
      },
      {
        name: "summary",
        type: "text",
        label: { en: "Summary", ar: "الملخص" },
        localized: true,
        required: true,
        admin: {
          description: { en: "One line saying what the tour teaches.", ar: "سطر واحد عمّا تعلّمه الجولة." },
          placeholder: {
            en: "e.g. Follow an order from request to delivery.",
            ar: "مثال: تتبّع طلبًا من الاستلام حتى التسليم.",
          },
        },
      },
      {
        name: "steps",
        type: "array",
        label: { en: "Steps", ar: "الخطوات" },
        admin: {
          initCollapsed: true,
          description: { en: "The tour's steps, shown in order.", ar: "خطوات الجولة، بالترتيب." },
        },
        fields: [
          {
            name: "title",
            type: "text",
            label: { en: "Title", ar: "العنوان" },
            localized: true,
            required: true,
            admin: {
              description: { en: "A short heading for this step.", ar: "عنوان قصير لهذه الخطوة." },
              placeholder: { en: "e.g. Open the orders", ar: "مثال: افتح الطلبات" },
            },
          },
          {
            name: "body",
            type: "textarea",
            label: { en: "Body", ar: "النص" },
            localized: true,
            required: true,
            admin: {
              description: { en: "What to notice or do in this step.", ar: "ما يُلاحظ أو يُفعل في هذه الخطوة." },
              placeholder: {
                en: "e.g. New orders land here. Open one to read it.",
                ar: "مثال: تصل الطلبات الجديدة هنا. افتح أحدها لقراءته.",
              },
            },
          },
          {
            type: "row",
            fields: [
              {
                name: "as",
                type: "text",
                label: { en: "Sign in as (user id)", ar: "تسجيل الدخول باسم (معرّف المستخدم)" },
                admin: {
                  width: "33%",
                  description: { en: "Switch to this user first.", ar: "التبديل إلى هذا المستخدم أولًا." },
                  placeholder: { en: "e.g. lh", ar: "مثال: lh" },
                },
              },
              {
                name: "go",
                type: "text",
                label: { en: "Go to path", ar: "الانتقال إلى المسار" },
                admin: {
                  width: "33%",
                  description: { en: "Page to open for this step.", ar: "الصفحة التي تُفتح في هذه الخطوة." },
                  placeholder: { en: "e.g. /collections/orders", ar: "مثال: /collections/orders" },
                },
              },
              {
                name: "open",
                type: "select",
                options: [
                  { value: "aside", label: { en: "aside", ar: "اللوحة الجانبية" } },
                  { value: "nav", label: { en: "nav", ar: "التنقل" } },
                ],
                label: { en: "Open column", ar: "فتح عمود" },
                admin: {
                  width: "33%",
                  description: { en: "Side column to open.", ar: "العمود الجانبي الذي يُفتح." },
                  placeholder: words({ en: "Pick a column", ar: "اختر عمودًا" }),
                },
              },
            ],
          },
          {
            type: "row",
            fields: [
              {
                name: "click",
                type: "text",
                localized: true,
                label: { en: "Click the button with text", ar: "النقر على الزر الذي نصه" },
                admin: {
                  width: "66%",
                  description: { en: "Button label to press.", ar: "نص الزر المطلوب الضغط عليه." },
                  placeholder: { en: "e.g. Create order", ar: "مثال: إنشاء طلب" },
                },
              },
              {
                name: "wait",
                type: "number",
                label: { en: "Wait (ms)", ar: "الانتظار (ملّي ثانية)" },
                admin: {
                  width: "33%",
                  description: { en: "Pause after the step, in milliseconds.", ar: "التوقف بعد الخطوة، بالملّي ثانية." },
                  placeholder: { en: "e.g. 800", ar: "مثال: 800" },
                },
              },
            ],
          },
          {
            name: "target",
            type: "group",
            label: { en: "Spotlight", ar: "التسليط" },
            admin: {
              description: {
                en: "Which element to highlight in this step.",
                ar: "العنصر المطلوب إبرازه في هذه الخطوة.",
              },
            },
            fields: [
              {
                name: "text",
                type: "text",
                localized: true,
                label: { en: "Element with text", ar: "عنصر بنص" },
                admin: {
                  description: { en: "Text the highlighted element contains.", ar: "النص الذي يحتويه العنصر المُبرز." },
                  placeholder: { en: "e.g. Open orders", ar: "مثال: الطلبات المفتوحة" },
                },
              },
              {
                name: "sel",
                type: "text",
                label: { en: "CSS selector (default: a card)", ar: "محدِّد CSS (الافتراضي: بطاقة)" },
                admin: {
                  description: {
                    en: "A CSS selector, used when text is not enough.",
                    ar: "محدِّد CSS، يُستخدم عندما لا يكفي النص.",
                  },
                  placeholder: { en: "e.g. #order-total", ar: "مثال: #order-total" },
                },
              },
            ],
          },
        ],
      },
    ],
  };

  return { collections: [Notifications, Bookmarks, GuideTopics, Tours], globals: [Branding] };
});
