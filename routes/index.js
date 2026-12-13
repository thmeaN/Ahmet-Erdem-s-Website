const express = require("express");
const router = express.Router();

const homeController = require("../controllers/homeController");
const aboutController = require("../controllers/aboutController");
const leadershipController = require("../controllers/leadershipController");
const projectsController = require("../controllers/projectsController");
const contactController = require("../controllers/contactController");
const authController = require("../controllers/authController");
const adminController = require("../controllers/adminController");
const siteLocals = require("../services/siteLocals");
const preview = require("../services/preview");
const editorController = require("../controllers/editorController");

// Admin middleware - Admin panelini koruma
const requireAdmin = (req, res, next) => {
  if (req.session && req.session.isAdmin) {
    return next();
  }
  res.redirect("/login");
};

// Menü, alt bilgi ve renkler her sayfada kullanılır
router.use(preview.middleware);
router.use(siteLocals);

// Sayfa Rotaları
router.get("/", homeController.getHomePage);
router.get("/hakkimda", aboutController.getAboutPage);
// Sertifikalar artık Hakkımda sayfasının içinde
router.get("/sertifikalar", (req, res) => res.redirect(301, "/hakkimda#sertifikalar"));
router.get("/liderlik", leadershipController.getLeadershipPage);
router.get("/projelerim", projectsController.getProjectsPage);
router.get("/projelerim/:id", projectsController.getProjectDetail);

// İletişim Rotaları
router.get("/iletisim", contactController.getContactPage);
router.post("/contact", contactController.submitContactForm);
router.post("/iletisim", contactController.submitContactForm);

// Auth Rotaları
router.get("/login", authController.getLoginPage);
router.post("/login", authController.submitLogin);
router.get("/logout", authController.logout);

// Admin Rotaları (Korumalı)
// /admin görsel düzenleyiciyi açar; form paneli sekme adresleriyle (/admin?tab=...) gelir
router.get("/admin", requireAdmin, (req, res, next) =>
  req.query.tab ? adminController.getAdminDashboard(req, res, next) : res.redirect("/admin/editor"),
);

// Görsel düzenleyici
router.get("/admin/editor", requireAdmin, editorController.page);
router.post("/admin/editor/preview", requireAdmin, editorController.preview);
router.post("/admin/editor/save", requireAdmin, editorController.save);

// İçerik (bütün sekmeler)
router.post("/admin/content/:section", requireAdmin, adminController.saveSection);

// Medya / Dosya Yükleme
router.post(
  "/admin/upload",
  requireAdmin,
  adminController.uploadMiddleware,
  adminController.uploadMedia,
);

router.delete("/admin/media/:name", requireAdmin, adminController.deleteMedia);

// Mesaj Silme
router.delete("/admin/messages/:id", requireAdmin, adminController.deleteMessage);

module.exports = router;
