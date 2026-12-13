// Güvenlik başlıkları ve istek sınırlama
const isProduction = process.env.NODE_ENV === "production";

exports.headers = (req, res, next) => {
  res.set({
    "X-Content-Type-Options": "nosniff",
    "X-Frame-Options": "SAMEORIGIN", // görsel düzenleyici kendi sitesini iframe'de açar
    "Referrer-Policy": "strict-origin-when-cross-origin",
    "Permissions-Policy": "camera=(), microphone=(), geolocation=()",
  });
  if (isProduction) res.set("Strict-Transport-Security", "max-age=31536000");
  next();
};

// Yüklenen dosyalar (ör. SVG) doğrudan açılsa bile içindeki betik çalışmasın
exports.uploadHeaders = (req, res, next) => {
  res.set("Content-Security-Policy", "default-src 'none'; style-src 'unsafe-inline'; sandbox");
  next();
};

// IP başına sınır. Rotaya bağlanır; böylece /Login ya da /login/ gibi yazımlar atlatamaz.
exports.rateLimit = ({ max, windowMs, onLimit }) => {
  const hits = new Map();
  setInterval(() => {
    const now = Date.now();
    for (const [ip, times] of hits) if (now - times.at(-1) >= windowMs) hits.delete(ip);
  }, windowMs).unref();

  return (req, res, next) => {
    const now = Date.now();
    const times = (hits.get(req.ip) || []).filter((t) => now - t < windowMs);
    if (times.length >= max) return onLimit(req, res);
    times.push(now);
    hits.set(req.ip, times);
    next();
  };
};
