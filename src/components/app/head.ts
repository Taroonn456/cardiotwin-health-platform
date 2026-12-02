export function appHead(title: string, description: string) {
  return {
    meta: [
      { title: `${title} — CardioTwin` },
      { name: "description", content: description },
      { property: "og:title", content: `${title} — CardioTwin` },
      { property: "og:description", content: description },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  };
}
