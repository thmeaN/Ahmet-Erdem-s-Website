// Görsel düzenleyici: kaydedilmemiş taslak, yalnız yönetici önizlemesinde kullanılır.
const { AsyncLocalStorage } = require("async_hooks");

const store = new AsyncLocalStorage();
const drafts = new Map(); // oturum kimliği -> taslak veri

const middleware = (req, res, next) => {
  if (req.method !== "GET" || req.query.preview !== "1" || !req.session?.isAdmin) return next();
  store.run({ data: drafts.get(req.sessionID) || null }, next);
};

module.exports = { store, drafts, middleware };
