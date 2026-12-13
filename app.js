require("dotenv").config();
const express = require("express");
const session = require("express-session");
const app = express();
const { randomBytes } = require("crypto");
const indexRoute = require("./routes/index");
const security = require("./middleware/security");

// Trust proxy (Nginx, Render, Heroku vb. arkasında gerçek IP'yi almak için)
app.set("trust proxy", 1);

// Görünüm motoru ayarı
app.set("view engine", "ejs");
app.set("views", __dirname + "/views");

app.disable("x-powered-by");
app.use(security.headers);
app.use("/uploads", security.uploadHeaders);

// Statik dosyalar (CSS, Resimler) için yol tanımı
app.use(express.static("public"));

// Form ve JSON isteklerini okuyabilmek icin
app.use(express.urlencoded({ extended: false }));
app.use(express.json({ limit: "1mb" }));

// Session middleware
const isProduction = process.env.NODE_ENV === "production";
app.use(
  session({
    // Ortam değişkeni yoksa her açılışta rastgele anahtar üretilir (kodda sabit anahtar durmaz)
    secret: process.env.SESSION_SECRET || randomBytes(32).toString("hex"),
    resave: false,
    saveUninitialized: false,
    cookie: {
      secure: isProduction,
      httpOnly: true,
      sameSite: "lax",
      maxAge: 24 * 60 * 60 * 1000, // 24 saat
    },
  }),
);

// Debug middleware
app.use((req, res, next) => {
  console.log(`${req.method} ${req.path}`);
  next();
});

// Rotaları kullan
app.use("/", indexRoute);

// Global error handler
app.use((err, req, res, next) => {
  console.error("Sunucu hatası:", err);
  res.status(err.status || 500).send("Sunucu hatası oluştu.");
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`Sunucu aktif: http://localhost:${PORT}`);
});
