const path = require("path");
const fs = require("fs/promises");
const { randomUUID } = require("crypto");
const multer = require("multer");
const dataService = require("../services/dataService");
const github = require("../services/github");
const schema = require("../config/contentSchema");
const { applySection, InvalidField } = require("../services/contentService");

const UPLOAD_DIR = path.join(__dirname, "..", "public", "uploads");
const IMAGE_EXT = /\.(png|jpe?g|webp|gif|svg|ico)$/i;

const CONTACTS_PATH = path.join(__dirname, "..", "data", "contacts.jsonl");

// Multer upload konfigürasyonu
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, UPLOAD_DIR);
  },
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    const safeBase = path
      .basename(file.originalname, ext)
      .replace(/[^a-zA-Z0-9_-]/g, "_")
      .slice(0, 30);
    cb(null, `${safeBase}-${Date.now()}${ext}`);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: 10 * 1024 * 1024 }, // 10MB
  fileFilter: (req, file, cb) => {
    if (file.mimetype.startsWith("image/") && IMAGE_EXT.test(file.originalname)) {
      cb(null, true);
    } else {
      cb(new Error("Yalnızca görsel dosyaları yüklenebilir!"));
    }
  },
});

exports.uploadMiddleware = upload.single("image");

/**
 * Admin Paneli Ana Görünümü (Dashboard)
 */
exports.getAdminDashboard = async (req, res) => {
  try {
    // 1. İletişim Mesajlarını Oku
    let data = "";
    try {
      data = await fs.readFile(CONTACTS_PATH, "utf8");
    } catch (err) {
      if (err.code !== "ENOENT") throw err;
    }

    const allMessages = [];
    if (data) {
      for (const line of data.trim().split("\n")) {
        if (!line.trim()) continue;
        try {
          allMessages.push(JSON.parse(line));
        } catch (e) {
          console.error("Bozuk mesaj kaydı atlandı:", line);
        }
      }
    }
    allMessages.reverse();

    const searchQuery = String(req.query.search || "")
      .toLowerCase()
      .trim();
    let filteredMessages = allMessages;

    if (searchQuery) {
      filteredMessages = allMessages.filter(
        (msg) =>
          (msg.name && msg.name.toLowerCase().includes(searchQuery)) ||
          (msg.email && msg.email.toLowerCase().includes(searchQuery)) ||
          (msg.message && msg.message.toLowerCase().includes(searchQuery)),
      );
    }

    const stats = {
      totalMessages: allMessages.length,
      filteredCount: filteredMessages.length,
      todayCount: allMessages.filter((msg) => {
        const today = new Date().toDateString();
        const msgDate = new Date(msg.createdAt).toDateString();
        return today === msgDate;
      }).length,
      uniqueEmails: new Set(allMessages.map((m) => m.email).filter(Boolean)).size,
    };

    // 2. Site İçerik Verilerini Oku
    const siteData = await dataService.getSiteData();

    // 3. Yüklenen Medyaları Listele
    let uploadedFiles = [];
    try {
      const files = await fs.readdir(UPLOAD_DIR);
      uploadedFiles = files
        .filter((f) => f !== ".gitkeep")
        .map((f) => `/uploads/${f}`);
    } catch (e) {}

    const activeTab = req.query.tab || "messages";
    const notification = {
      success: req.query.success || "",
      error: req.query.error || "",
    };

    res.render("admin", {
      messages: filteredMessages,
      count: filteredMessages.length,
      searchQuery,
      stats,
      siteData,
      schema,
      uploadedFiles,
      activeTab,
      notification,
    });
  } catch (error) {
    console.error("Admin paneli yükleme hatası:", error);
    res.status(500).send("Sunucu hatası: " + error.message);
  }
};

/**
 * İçerik kaydetme: her sekme aynı yoldan geçer
 */
exports.saveSection = async (req, res) => {
  const section = schema.find((s) => s.id === req.params.section);
  if (!section || !req.is("application/json")) {
    return res.status(400).json({ ok: false, error: "Geçersiz istek" });
  }
  try {
    const next = applySection(await dataService.getSiteData(), section, req.body || {});
    await dataService.saveSiteData(next);
    res.json({ ok: true });
  } catch (error) {
    if (error instanceof InvalidField) {
      return res.status(400).json({ ok: false, error: error.message });
    }
    if (error instanceof github.SaveError) return res.status(502).json({ ok: false, error: error.message });
    console.error("İçerik kaydetme hatası:", error);
    res.status(500).json({ ok: false, error: "Kaydedilemedi" });
  }
};

exports.deleteMedia = async (req, res) => {
  const name = path.basename(req.params.name);
  if (!IMAGE_EXT.test(name)) return res.status(400).json({ ok: false, error: "Geçersiz dosya" });
  try {
    const data = JSON.stringify(await dataService.getSiteData());
    if (data.includes(`/uploads/${name}`)) {
      return res.status(409).json({ ok: false, error: "Bu görsel sitede kullanılıyor; önce ilgili alandan kaldır." });
    }
    if (github.enabled()) await github.remove(`public/uploads/${name}`, { message: `Panelden görsel silindi: ${name}` });
    await fs.unlink(path.join(UPLOAD_DIR, name));
    res.json({ ok: true });
  } catch (error) {
    console.error("Görsel silme hatası:", error);
    res.status(500).json({ ok: false, error: error instanceof github.SaveError ? error.message : "Silinemedi" });
  }
};

/**
 * Dosya & Medya Yükleme
 */
exports.uploadMedia = async (req, res) => {
  try {
    if (!req.file) {
      return res.redirect("/admin?tab=media&error=Dosya%20se%C3%A7ilmedi!");
    }
    const publicUrl = `/uploads/${req.file.filename}`;
    if (github.enabled()) {
      try {
        // Yayını içerik "Kaydet"e basılınca tetikler; yükleme tek başına yayınlatmaz
        await github.put(`public${publicUrl}`, await fs.readFile(req.file.path), {
          message: `Panelden görsel yüklendi: ${req.file.filename}`,
          deploy: false,
        });
      } catch (error) {
        await fs.unlink(req.file.path).catch(() => {});
        if (req.accepts(["html", "json"]) === "json") return res.status(502).json({ ok: false, error: error.message });
        return res.redirect(`/admin?tab=media&error=${encodeURIComponent(error.message)}`);
      }
    }
    if (req.accepts(["html", "json"]) === "json") {
      return res.status(200).json({ ok: true, url: publicUrl });
    }
    res.redirect(`/admin?tab=media&success=Dosya%20y%C3%BCklendi:%20${encodeURIComponent(publicUrl)}`);
  } catch (error) {
    console.error("Medya yükleme hatası:", error);
    res.redirect("/admin?tab=media&error=Dosya%20y%C3%BCklenirken%20hata%20olu%C5%9Ftu!");
  }
};

/**
 * Mesaj Silme (Geriye Uyumluluk)
 */
exports.deleteMessage = async (req, res) => {
  try {
    const { id } = req.params;
    let data = "";
    try {
      data = await fs.readFile(CONTACTS_PATH, "utf8");
    } catch (err) {
      if (err.code === "ENOENT") {
        return res.status(404).json({ ok: false, error: "Mesaj bulunamadı" });
      }
      throw err;
    }

    const messages = [];
    for (const line of data.trim().split("\n")) {
      if (!line.trim()) continue;
      try {
        const parsed = JSON.parse(line);
        if (parsed.id !== id) {
          messages.push(parsed);
        }
      } catch (e) {}
    }

    await fs.writeFile(
      CONTACTS_PATH,
      messages.length > 0
        ? messages.map((m) => JSON.stringify(m)).join("\n") + "\n"
        : "",
      "utf8",
    );

    res.status(200).json({ ok: true, message: "Mesaj silindi" });
  } catch (error) {
    console.error("Mesaj silme hatası:", error);
    res.status(500).json({ ok: false, error: "Sunucu hatasi" });
  }
};
