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
const dataService = require("../services/dataService");
const seo = require("../services/seo");
const { rateLimit } = require("../middleware/security");

const contactLimit = rateLimit({
  max: 5,
  windowMs: 60 * 60 * 1000,
  onLimit: (req, res) => {
    const error = "Çok fazla istek gönderdiniz. Lütfen 1 saat sonra tekrar deneyin.";
    if (req.accepts(["html", "json"]) === "json") return res.status(429).json({ ok: false, error });
    res.status(429).send(error);
  },
});

const loginLimit = rateLimit({
  max: 5,
  windowMs: 15 * 60 * 1000,
  onLimit: (req, res) =>
    res.redirect("/login?error=Cok%20fazla%20deneme%20yaptiniz.%20Lutfen%2015%20dakika%20bekleyin."),
});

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

// Arama motorları ve yapay zeka araçları için
router.get("/robots.txt", (req, res) => res.type("text/plain").send(seo.robots(req)));
router.get("/sitemap.xml", async (req, res) => res.type("application/xml").send(seo.sitemap(req, await dataService.getSiteData())));
router.get("/llms.txt", async (req, res) => res.type("text/plain").send(seo.llms(req, await dataService.getSiteData())));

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
router.post("/contact", contactLimit, contactController.submitContactForm);
router.post("/iletisim", contactLimit, contactController.submitContactForm);

// Auth Rotaları
router.get("/login", authController.getLoginPage);
router.post("/login", loginLimit, authController.submitLogin);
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

// Hiçbir rotaya uymayan adresler
router.use((req, res) => res.status(404).render("404", { pageTitle: "Sayfa bulunamadı" }));

module.exports = router;
