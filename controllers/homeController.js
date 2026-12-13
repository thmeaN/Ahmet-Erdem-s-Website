const dataService = require("../services/dataService");

exports.getHomePage = async (req, res) => {
  try {
    const siteData = await dataService.getSiteData();
    res.render("index", {
      pageTitle: `${siteData.profile.name} | ${siteData.site.home.pageTitle}`,
      activePage: "home",
      profile: siteData.profile,
      projects: siteData.projects || [],
      about: siteData.about,
      certificates: siteData.certificates || [],
    });
  } catch (error) {
    console.error("Home page error:", error);
    res.status(500).send("Sayfa yüklenirken hata oluştu.");
  }
};
