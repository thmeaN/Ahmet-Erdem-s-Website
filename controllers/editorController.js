const fs = require("fs/promises");
const path = require("path");
const dataService = require("../services/dataService");
const schema = require("../config/contentSchema");
const { applySection, InvalidField } = require("../services/contentService");
const { drafts } = require("../services/preview");
const { SaveError } = require("../services/github");

// Taslağın tamamını alan tanımından geçirir (tanımda olmayan hiçbir şey alınmaz)
const cleanDraft = async (body) => {
  const read = (path) => path.split(".").reduce((o, k) => o?.[k], body);
  let data = await dataService.getSiteData();
  for (const section of schema) {
    const values = {};
    for (const field of section.fields) {
      const value = read(field.path);
      if (value !== undefined) values[field.path] = value;
    }
    data = applySection(data, section, values);
  }
  return data;
};

const handle = (action) => async (req, res) => {
  if (!req.is("application/json")) return res.status(400).json({ ok: false, error: "Geçersiz istek" });
  try {
    await action(req, await cleanDraft(req.body || {}));
    res.json({ ok: true });
  } catch (error) {
    if (error instanceof InvalidField) return res.status(400).json({ ok: false, error: error.message });
    if (error instanceof SaveError) return res.status(502).json({ ok: false, error: error.message });
    console.error("Düzenleyici hatası:", error);
    res.status(500).json({ ok: false, error: "İşlem yapılamadı" });
  }
};

exports.page = async (req, res) => {
  drafts.delete(req.sessionID);
  const uploads = await fs.readdir(path.join(__dirname, "..", "public", "uploads")).catch(() => []);
  res.render("editor", {
    schema,
    data: await dataService.getSiteData(),
    uploads: uploads.filter((f) => !f.startsWith(".")).map((f) => `/uploads/${f}`),
  });
};
exports.preview = handle((req, data) => drafts.set(req.sessionID, data));
exports.save = handle(async (req, data) => {
  await dataService.saveSiteData(data);
  drafts.delete(req.sessionID);
});
