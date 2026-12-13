const { timingSafeEqual } = require("crypto");

exports.getLoginPage = (req, res) => {
  res.render("login", { error: req.query.error || "" });
};

exports.submitLogin = (req, res) => {
  const password = String(req.body?.password || "").trim();
  // Canlıda varsayılan şifre yoktur: ADMIN_PASSWORD ayarlı değilse kimse giremez
  const isLive = process.env.NODE_ENV === "production" || Boolean(process.env.RENDER);
  const correctPassword = process.env.ADMIN_PASSWORD || (isLive ? "" : "admin123");
  if (!correctPassword) {
    console.warn("ADMIN_PASSWORD ortam değişkeni ayarlanmamış; admin girişi kapalı.");
    return res.redirect("/login?error=Admin%20sifresi%20ayarlanmamis");
  }

  const passwordBuffer = Buffer.from(password);
  const expectedBuffer = Buffer.from(correctPassword);
  const isMatch =
    passwordBuffer.length === expectedBuffer.length &&
    timingSafeEqual(passwordBuffer, expectedBuffer);

  if (isMatch) {
    // Girişte oturum kimliği yenilenir (session fixation önlemi)
    return req.session.regenerate((err) => {
      if (err) return res.redirect("/login?error=Oturum%20acilamadi");
      req.session.isAdmin = true;
      res.redirect("/admin/editor");
    });
  }

  res.redirect("/login?error=Yanlis%20sifre");
};

exports.logout = (req, res) => {
  req.session.destroy((err) => {
    res.redirect("/");
  });
};
