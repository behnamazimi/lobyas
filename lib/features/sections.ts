import { STUDY_SECTIONS } from "./study-sections";
import type { FeatureSection } from "./types";

export type * from "./types";

/** The Features page, in reading order. Ids are anchors, so keep them stable. */
export const FEATURE_SECTIONS: FeatureSection[] = [
  ...STUDY_SECTIONS,
  {
    layout: "cards",
    id: "find",
    title: "Manage your collections",
    lead: "Keep big collections tidy.",
    items: [
      {
        icon: "book",
        title: "Library",
        body: "Browse by collection and search every term and definition.",
      },
      {
        icon: "pencil",
        title: "Edit anything",
        body: "Every field, category and link between terms, any time. Say whether a collection holds field terms or words and phrases, and its quizzes follow.",
      },
      { icon: "download", title: "Export", body: "Take a collection out as text or JSON." },
      {
        icon: "share",
        title: "Share a collection",
        body: "List it in Browse and send friends a link. They see a few terms and add it in a tap.",
      },
    ],
  },
  {
    layout: "cards",
    id: "everywhere",
    title: "Wherever you are",
    lead: "Pick up where you left off on any device.",
    items: [
      {
        icon: "phone",
        title: "Phone and a wide screen",
        body: "Home, Library, Goals and Me sit in a tab bar on a phone. On a wide screen they sit in a rail that stays put while the page scrolls.",
      },
      {
        icon: "phone",
        title: "Install as an app",
        body: "Add it to your phone. The layout is built for thumbs.",
      },
      {
        icon: "bug",
        title: "Report an issue",
        body: "Send a problem or an idea from any page, with a screenshot if it helps.",
      },
    ],
  },
  {
    layout: "cards",
    id: "ai-and-cost",
    title: "Free and Pro",
    lead: "Studying is free. AI quizzes and Stories have a monthly amount. Pro has much more and gets you ready by a date. It isn't on sale yet.",
    items: [
      {
        icon: "star",
        title: "Be ready by a date",
        body: "Part of Pro. Pick the day you need a collection by, and your daily goals adjust to get you there.",
      },
      {
        icon: "star",
        title: "Some AI every month",
        body: "Every account gets some, and it renews each month. Limits can change.",
      },
      {
        icon: "shield",
        title: "Voices",
        body: "Hearing a term is free. Making a story's audio counts as AI use, once per story.",
      },
    ],
  },
];
