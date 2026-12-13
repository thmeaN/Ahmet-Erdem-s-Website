const dataService = require("../services/dataService");

exports.getProjectsPage = async (req, res) => {
  try {
    const siteData = await dataService.getSiteData();
    res.render("projects", {
      pageTitle: `${siteData.site.projectsPage.title} | ${siteData.profile.name}`,
      activePage: "projects",
      projects: siteData.projects || [],
    });
  } catch (error) {
    console.error("Projects page error:", error);
    res.status(500).send("Sayfa yüklenirken hata oluştu.");
  }
};

exports.getProjectDetail = async (req, res) => {
  try {
    const siteData = await dataService.getSiteData();
    const all = siteData.projects || [];
    const index = all.findIndex((p) => p.id === req.params.id);
    const project = all[index];
    if (!project) return res.status(404).render("404", { pageTitle: "Sayfa bulunamadı" });
    res.render("project", {
      pageTitle: `${project.name} | ${siteData.profile.name}`,
      activePage: "projects",
      project,
      index,
      next: all.length > 1 ? all[(index + 1) % all.length] : null,
    });
  } catch (error) {
    console.error("Project detail error:", error);
    res.status(500).send("Sayfa yüklenirken hata oluştu.");
  }
};
