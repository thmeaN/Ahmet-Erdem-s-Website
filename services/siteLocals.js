const dataService = require("./dataService");
const { store } = require("./preview");
const seo = require("./seo");

// Zemin rengine göre okunur yazı rengi seçilir
const onColor = (hex) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  return (0.299 * r + 0.587 * g + 0.114 * b) / 255 > 0.6 ? "#101a2b" : "#ffffff";
};
const paint = (color) =>
  /^#[0-9a-f]{6}$/i.test(color || "") ? `--paint:${color};--on-paint:${onColor(color)}` : "";

module.exports = async (req, res, next) => {
  try {
    const data = await dataService.getSiteData();
    const { site, profile } = data;
    const editing = Boolean(store.getStore());
    // Düzenleme işaretleri yalnız önizlemede sayfaya yazılır
    const attr = (name) => (value) => (editing ? `data-${name}="${value}"` : "");
    // Liste boş olsa da düzenleyicide görünen "+ Ekle" düğmesi
    const plus = (path, label, preset = "") =>
      editing ? `<button type="button" class="ve-plus" data-add="${path}" data-preset="${preset}">+ ${label}</button>` : "";
    Object.assign(res.locals, { plus, editing, ed: attr("edit"), it: attr("item"), site, profile, paint, onColor, currentPath: req.path, meta: seo.meta(req, data) });
    next();
  } catch (error) {
    next(error);
  }
};
