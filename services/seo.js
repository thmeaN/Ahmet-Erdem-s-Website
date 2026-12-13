// Arama motorları (SEO) ve yapay zeka yanıt motorları (GEO) için üst veri.
// Her şey siteData.json içeriğinden üretilir; panelden yapılan değişiklik buraya da yansır.

// Sitenin asıl adresi. Canlıda onrender.com üzerinden açılsa bile arama motorlarına bu verilir.
const SITE_URL = "https://ozturkerdem.com.tr";
const baseUrl = (req) =>
  (process.env.SITE_URL || (process.env.RENDER ? SITE_URL : `${req.protocol}://${req.get("host")}`)).replace(/\/+$/, "");

const plain = (html) => String(html || "").replace(/<[^>]*>/g, "").replace(/\s+/g, " ").trim();

const shorten = (text, max = 160) => {
  const t = plain(text);
  return t.length <= max ? t : `${t.slice(0, max - 1).replace(/\s+\S*$/, "")}…`;
};

const absolute = (base, url) => (/^https?:\/\//i.test(url) ? url : base + encodeURI(url));

const shownLinks = (list) => (list || []).filter((s) => s.show && /^https?:/i.test(s.url)).map((s) => s.url);

const projectUrl = (base, p) => `${base}/projelerim/${encodeURIComponent(p.id)}`;

// Sitedeki sabit sayfalar (site haritası ve llms.txt ortak kullanır)
const pages = (d) => [
  ["/", d.profile.name],
  ["/hakkimda", d.about?.title],
  ["/projelerim", d.site.projectsPage?.title],
  ["/liderlik", d.leadership?.roleTitle],
  ["/iletisim", d.site.contact?.title],
];

function description(path, d, project) {
  const home = d.site.seo?.description || d.profile.bioLead;
  if (project) return shorten(`${project.name}: ${project.tagline}. ${project.problemSolution || ""}`);
  switch (path) {
    case "/hakkimda":
      return shorten(`${d.profile.name}. ${d.about?.bioParagraphs?.[0] || ""}`);
    case "/projelerim":
      return shorten(`${d.profile.name} projeleri: ${(d.projects || []).map((p) => p.name).join(", ")}.`);
    case "/liderlik":
      return shorten(`${d.leadership?.roleTitle}. ${d.leadership?.subtitle}. ${d.leadership?.descriptionParagraphs?.at(-1) || ""}`);
    case "/iletisim":
      return shorten(`${d.profile.name} ile iletişim. ${d.site.contact?.lead || ""}`);
    default:
      return shorten(home);
  }
}

function jsonLd(base, path, d, project) {
  const person = {
    "@type": "Person",
    "@id": `${base}/#kisi`,
    name: d.profile.name,
    url: `${base}/`,
    description: plain(d.profile.bioLead),
    ...(d.profile.avatar && { image: absolute(base, d.profile.avatar) }),
    ...(d.profile.location && { address: { "@type": "PostalAddress", addressLocality: d.profile.location, addressCountry: "TR" } }),
    sameAs: shownLinks(d.profile.socials),
    knowsAbout: (d.about?.skillCategories || []).flatMap((c) => c.tags || []),
    ...(d.leadership?.roleTitle && {
      affiliation: { "@type": "Organization", name: d.leadership.roleTitle, sameAs: shownLinks(d.leadership.socials) },
    }),
    hasCredential: (d.certificates || []).map((c) => ({
      "@type": "EducationalOccupationalCredential",
      name: c.title,
      ...(c.issuer && { recognizedBy: { "@type": "Organization", name: c.issuer } }),
      ...(c.verifyUrl && { url: c.verifyUrl }),
    })),
  };
  const graph = [
    person,
    { "@type": "WebSite", "@id": `${base}/#site`, url: `${base}/`, name: d.profile.name, inLanguage: "tr-TR", publisher: { "@id": person["@id"] } },
  ];
  if (path === "/" || path === "/hakkimda") {
    graph.push({ "@type": "ProfilePage", url: base + path, mainEntity: { "@id": person["@id"] }, inLanguage: "tr-TR" });
  }
  if (project) {
    graph.push(
      {
        "@type": "CreativeWork",
        name: project.name,
        headline: project.tagline,
        description: project.problemSolution,
        url: projectUrl(base, project),
        keywords: (project.techStack || []).join(", "),
        contributor: { "@id": person["@id"] },
        ...(project.status && { creativeWorkStatus: project.status }),
      },
      {
        "@type": "BreadcrumbList",
        itemListElement: [
          { "@type": "ListItem", position: 1, name: d.site.projectsPage?.title, item: `${base}/projelerim` },
          { "@type": "ListItem", position: 2, name: project.name, item: projectUrl(base, project) },
        ],
      },
    );
  }
  return JSON.stringify({ "@context": "https://schema.org", "@graph": graph }).replace(/</g, "\\u003c");
}

function meta(req, d) {
  const base = baseUrl(req);
  const path = req.path.toLowerCase().replace(/(.)\/+$/, "$1");
  const match = req.path.match(/^\/projelerim\/([^/]+)\/?$/i);
  const project = match && (d.projects || []).find((p) => p.id === decodeURIComponent(match[1]));
  const known = project || pages(d).some(([p]) => p === path);
  return {
    index: Boolean(known),
    url: project ? projectUrl(base, project) : base + path,
    description: description(path, d, project),
    image: absolute(base, d.site.seo?.shareImage || "/Pictures/og.png"),
    siteName: d.profile.name,
    jsonLd: known ? jsonLd(base, path, d, project) : "",
  };
}

const robots = (req) => `User-agent: *
Disallow: /admin
Disallow: /login
Disallow: /logout

Sitemap: ${baseUrl(req)}/sitemap.xml
`;

function sitemap(req, d) {
  const base = baseUrl(req);
  const urls = [...pages(d).map(([p]) => base + p), ...(d.projects || []).map((p) => projectUrl(base, p))];
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.map((u) => `  <url><loc>${u.replace(/&/g, "&amp;")}</loc></url>`).join("\n")}
</urlset>
`;
}

// llms.txt: yapay zeka araçlarının siteyi tek dosyadan doğru okuması için düz metin özet
function llms(req, d) {
  const base = baseUrl(req);
  const line = (items) => items.filter(Boolean).join("\n");
  const section = (title, body) => body && `## ${title}\n\n${body}`;
  return [
    `# ${d.profile.name}`,
    `> ${plain(d.profile.bioLead)}`,
    line([d.profile.statusBadge, d.profile.location && `Şehir: ${d.profile.location}`]),
    section(d.about?.title, (d.about?.bioParagraphs || []).map(plain).join("\n\n")),
    section("Projeler", line((d.projects || []).map((p) =>
      `- [${p.name}](${projectUrl(base, p)}): ${plain(p.tagline)}. ${[p.status, p.featuredBadge].filter(Boolean).join(", ")}. ${plain(p.problemSolution)}${p.role ? ` Rol: ${p.role}.` : ""}`))),
    section(d.leadership?.roleTitle, line([d.leadership?.subtitle, ...(d.leadership?.descriptionParagraphs || []).map(plain), `Takım alanları: ${(d.leadership?.teams || []).join(", ")}`])),
    section("Yetenekler", line((d.about?.skillCategories || []).map((c) => `- ${c.title}: ${(c.tags || []).join(", ")}`))),
    section("Sertifikalar", line((d.certificates || []).map((c) => `- ${c.title} (${c.issuer})`))),
    section("Bağlantılar", line([...pages(d).map(([p, t]) => `- [${t}](${base}${p})`), ...(d.profile.socials || []).filter((s) => s.show && s.url).map((s) => `- [${s.label}](${s.url})`)])),
  ].filter(Boolean).join("\n\n") + "\n";
}

module.exports = { meta, robots, sitemap, llms };
