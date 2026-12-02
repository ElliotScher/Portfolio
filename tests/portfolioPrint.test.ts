import { describe, it, expect, beforeEach } from "vitest";
import { renderPortfolioPrint, populatePortfolio, parseVariant, credentials } from "../src/pages/portfolioPrint";
import { projects } from "../src/data/projects/projects";
import { getTechFileName, resolveTechChoicePath, rewriteRelativeAssetUrls } from "../src/utils/projectContent";

async function renderVariant(variant: "full" | "condensed"): Promise<HTMLElement> {
    const root = document.createElement("div");
    await populatePortfolio(root, variant, false);
    return root;
}

describe("Portfolio print page", () => {
    beforeEach(() => {
        delete document.body.dataset.portfolioReady;
    });

    it("parses the variant, defaulting to full", () => {
        expect(parseVariant("condensed")).toBe("condensed");
        expect(parseVariant("full")).toBe("full");
        expect(parseVariant(undefined)).toBe("full");
        expect(parseVariant("bogus")).toBe("full");
    });

    it("renders a cover with credentials and a table of contents in project order", () => {
        const el = renderPortfolioPrint({ variant: "condensed" });
        expect(el.classList.contains("portfolio-condensed")).toBe(true);
        expect(el.querySelectorAll(".portfolio-credentials li").length).toBe(credentials.length);
        const tocTitles = Array.from(el.querySelectorAll(".portfolio-toc a")).map(a => a.textContent);
        expect(tocTitles).toEqual(projects.map(p => p.title));
        expect(el.innerHTML).toContain("https://elliotscher.net");
    });

    it("marks the page as not ready until content is populated", () => {
        renderPortfolioPrint({ variant: "condensed" });
        expect(document.body.dataset.portfolioReady).toBe("false");
    });

    it("full variant includes every project, expanded sections, and no videos", async () => {
        const root = await renderVariant("full");
        const sections = Array.from(root.querySelectorAll(".portfolio-project"));
        expect(sections.map(s => s.id)).toEqual(projects.map(p => `portfolio-${p.id}`));
        expect(root.querySelectorAll("video").length).toBe(0);
        expect(root.querySelector(".project-tech-stack, .project-process-diagram, .project-future-additions, .project-media-gallery")).toBeNull();

        const parkVision = root.querySelector("#portfolio-ParkVision")!;
        const projectData = projects.find(p => p.id === "ParkVision")!;
        expect(parkVision.querySelector(".portfolio-process")?.textContent).toContain(projectData.processData![0].label);
        expect(parkVision.querySelector(".portfolio-future-additions")?.textContent).toContain(projectData.futureAdditionsData![0].title);
        expect(parkVision.querySelector(".portfolio-tech-choices")).toBeTruthy();
        root.querySelectorAll("details").forEach(d => expect(d.hasAttribute("open")).toBe(true));
    });

    it("condensed variant drops interactive sections and details", async () => {
        const root = await renderVariant("condensed");
        expect(root.querySelectorAll(".portfolio-project").length).toBe(projects.length);
        expect(root.querySelector(".portfolio-process, .portfolio-tech-choices, .portfolio-future-additions, .portfolio-media")).toBeNull();
        expect(root.querySelector(".project-tech-stack, .project-process-diagram, details, video")).toBeNull();
    });
});

describe("projectContent helpers", () => {
    it("builds tech-choice file names and paths", () => {
        expect(getTechFileName("C++")).toBe("cpp");
        expect(getTechFileName("ROS 2")).toBe("ros-2");
        expect(resolveTechChoicePath("Java", "FRC1902025Codebase")).toBe("../data/projects/frc190-common/tech-choices/java.md");
        expect(resolveTechChoicePath("Python", "ParkVision", "../data/projects/parkvision/ParkVision.md"))
            .toBe("../data/projects/parkvision/tech-choices/python.md");
        expect(resolveTechChoicePath("Python", "X")).toBe("../data/projects/tech-choices/X/python.md");
        expect(resolveTechChoicePath("Python")).toBe("../data/projects/technologies/python.md");
    });

    it("rewrites relative asset urls only", () => {
        const div = document.createElement("div");
        div.innerHTML = `<img src="assets/a.png"><img src="https://x/b.png"><a href="docs/r.pdf">r</a><a href="page.html">p</a>`;
        rewriteRelativeAssetUrls(div, "/base/");
        const imgs = div.querySelectorAll("img");
        expect(imgs[0].getAttribute("src")).toBe("/base/assets/a.png");
        expect(imgs[1].getAttribute("src")).toBe("https://x/b.png");
        const links = div.querySelectorAll("a");
        expect(links[0].getAttribute("href")).toBe("/base/docs/r.pdf");
        expect(links[1].getAttribute("href")).toBe("page.html");
    });
});
