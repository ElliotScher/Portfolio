// Print-only rendering of the whole portfolio, captured to PDF by
// scripts/build-resumes.js. Everything here is derived from the repo's
// project data in a fixed order (no analytics ranking or localStorage) so
// every CI build produces the same document from the same source.
//
//   #/portfolio-print?variant=full       every section of every project
//   #/portfolio-print?variant=condensed  header + main write-up only

import { projects } from "../data/projects/projects.ts";
import type { Project } from "../data/projects/projects.ts";
import type { MediaItem } from "../components/mediaGallery.ts";
import { markdownConverter } from "../utils/markdown";
import { resolveTechChoicePath, rewriteRelativeAssetUrls } from "../utils/projectContent";
import hljs from "highlight.js";

export type PortfolioVariant = "full" | "condensed";

export const PORTFOLIO_URL = "https://elliotscher.net";

const markdownFiles = import.meta.glob('../data/projects/**/*.md', { query: '?raw', import: 'default' });

interface Credential {
    title: string;
    detail: string;
}

// Abridged version of the About page: who I am, in a few lines.
export const credentials: Credential[] = [
    {
        title: "B.S. Robotics Engineering, Worcester Polytechnic Institute (expected May 2027)",
        detail: "WPI's project-based curriculum is the context for the RBE course projects in this portfolio.",
    },
    {
        title: "WPI Interactive Qualifying Project with the National Park Service (Summer 2026)",
        detail: "Co-developed Park Vision, a computer vision app for visitor-use monitoring in Acadia National Park.",
    },
    {
        title: "Computer Vision Developer, WPI Robotics Resource Center (Summer 2025)",
        detail: "Built GompeiVision, a multi-camera localization system for WPI's competition robots.",
    },
    {
        title: "Software Developer, Private Contract (Summer 2025)",
        detail: "Wrote control and data-acquisition software for an optical density lab instrument.",
    },
    {
        title: "FRC Electrical Engineering Intern, FIRST Headquarters (Summer 2024)",
        detail: "Built WPICal, a camera and field calibration tool now part of the open-source WPILib library.",
    },
    {
        title: "Lead Controls Mentor, FRC Team 190",
        detail: "Guide student programmers on WPI's FIRST Robotics team; the context for the FRC 190 codebases.",
    },
];

export function parseVariant(value: string | undefined | null): PortfolioVariant {
    return value === "condensed" ? "condensed" : "full";
}

function escapeHtml(text: string): string {
    return text
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;");
}

function sectionId(project: Project): string {
    return `portfolio-${project.id}`;
}

async function loadMarkdownHtml(path: string): Promise<string | null> {
    const load = markdownFiles[path] as (() => Promise<string>) | undefined;
    if (!load) return null;
    return markdownConverter.makeHtml(await load());
}

function isVideo(src: string): boolean {
    return /\.(mp4|webm|ogg|mov)$/i.test(src.split(/[?#]/)[0]);
}

export interface PortfolioPart {
    id: string;
    title: string;
    description: string;
    projectIds: string[];
}

// How projects are grouped into parts in the PDF. Within a part, projects keep
// their projects.ts order. Any project not listed here still gets printed, in
// a trailing "Other Projects" part, so new projects never silently disappear.
export const portfolioParts: PortfolioPart[] = [
    {
        id: "professional",
        title: "Professional & Research Work",
        description: "Software built for outside users: an internship at FIRST Headquarters, the WPI Robotics Resource Center, and a research project with the National Park Service.",
        projectIds: ["GompeiVision", "WPICal", "ParkVision"],
    },
    {
        id: "frc",
        title: "FRC Team 190",
        description: "Robot software and shared libraries for WPI's FIRST Robotics Competition team, where I am the lead controls mentor.",
        projectIds: ["GompeiLib", "FRCSharedCodebase", "FRC1902024Codebase", "FRC1902025Codebase", "FRC1902026Codebase"],
    },
    {
        id: "coursework",
        title: "WPI Coursework",
        description: "Robotics Engineering course projects, from introductory mobile robots through manipulation, navigation, perception, and AI.",
        projectIds: ["RBE1001", "RBE3001", "RBE3002", "RBE300X", "RBE4540", "RBE4701"],
    },
    {
        id: "personal",
        title: "Personal Projects",
        description: "Projects built on my own time.",
        projectIds: ["NixHub"],
    },
];

export interface ResolvedPart {
    part: PortfolioPart;
    projects: Project[];
}

// Groups projects into parts, dropping empty parts.
export function resolveParts(): ResolvedPart[] {
    const listed = new Set(portfolioParts.flatMap(p => p.projectIds));
    const resolved = portfolioParts.map(part => ({
        part,
        projects: projects.filter(p => part.projectIds.includes(p.id)),
    }));
    const others = projects.filter(p => !listed.has(p.id));
    if (others.length) {
        resolved.push({
            part: { id: "other", title: "Other Projects", description: "", projectIds: others.map(p => p.id) },
            projects: others,
        });
    }
    return resolved.filter(r => r.projects.length > 0);
}

const ROMAN = ["I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X"];

function renderCover(variant: PortfolioVariant): string {
    const credentialItems = credentials
        .map(c => `<li><strong>${escapeHtml(c.title)}</strong><span>${escapeHtml(c.detail)}</span></li>`)
        .join("");

    return `
        <section class="portfolio-cover">
            <div class="portfolio-cover-band">
                <h1>Elliot Scher</h1>
                <p class="portfolio-subtitle">Project Portfolio${variant === "condensed" ? " — Condensed" : ""}</p>
            </div>
            <p class="portfolio-contact">
                (803) 873-3478 &nbsp;|&nbsp; <a href="mailto:ecscher@wpi.edu">ecscher@wpi.edu</a><br>
                <a href="${PORTFOLIO_URL}">elliotscher.net</a> &nbsp;|&nbsp;
                <a href="https://github.com/ElliotScher">github.com/ElliotScher</a> &nbsp;|&nbsp;
                <a href="https://linkedin.com/in/elliotscher">linkedin.com/in/elliotscher</a>
            </p>
            <p class="portfolio-note">
                Printable version of <a href="${PORTFOLIO_URL}">elliotscher.net</a>. Videos and interactive
                diagrams are available on the website.
            </p>

            <h2>About</h2>
            <ul class="portfolio-credentials">${credentialItems}</ul>
        </section>

        <section class="portfolio-toc-page">
            <h2>Contents</h2>
            <ol class="portfolio-toc"></ol>
        </section>
    `;
}

function renderPartDivider(resolved: ResolvedPart, partIndex: number, firstProjectIndex: number): HTMLElement {
    const section = document.createElement("section");
    section.className = "portfolio-part";
    section.id = `part-${resolved.part.id}`;
    const items = resolved.projects
        .map((p, i) => `
            <li>
                <span class="portfolio-part-number">${String(firstProjectIndex + i + 1).padStart(2, "0")}</span>
                <span class="portfolio-part-text">
                    <strong>${escapeHtml(p.title)}</strong>
                    <span>${escapeHtml(p.summary)}</span>
                </span>
                <span class="toc-page" data-toc-target="${sectionId(p)}-anchor"></span>
            </li>`)
        .join("");
    section.innerHTML = `
        <p class="portfolio-part-kicker">Part ${ROMAN[partIndex] ?? partIndex + 1}</p>
        <h1>${escapeHtml(resolved.part.title)}</h1>
        ${resolved.part.description ? `<p class="portfolio-part-description">${escapeHtml(resolved.part.description)}</p>` : ""}
        <ol class="portfolio-part-projects">${items}</ol>
    `;
    return section;
}

function renderProjectHeader(project: Project, index: number): string {
    const projectUrl = `${PORTFOLIO_URL}/#/projects/${project.id}`;
    const stripScheme = (url: string) => escapeHtml(url.replace(/^https?:\/\//, ""));
    return `
        <header class="portfolio-project-header">
            <p class="portfolio-project-kicker">
                Project ${index + 1} of ${projects.length}${project.teamProject ? ` &nbsp;·&nbsp; Team Project` : ""}
            </p>
            <h1><span class="toc-anchor" id="${sectionId(project)}-anchor"></span>${escapeHtml(project.title)}</h1>
            <p class="portfolio-project-summary">${escapeHtml(project.summary)}</p>
            <table class="portfolio-project-meta">
                <tr><th>Technologies</th><td>${project.technologies.map(escapeHtml).join(", ")}</td></tr>
                ${project.githubUrl ? `<tr><th>Source</th><td><a href="${project.githubUrl}">${stripScheme(project.githubUrl)}</a></td></tr>` : ""}
                <tr><th>Online</th><td><a href="${projectUrl}">${stripScheme(projectUrl)}</a></td></tr>
            </table>
        </header>
    `;
}

// Wraps a block of markdown HTML in a titled card. If the markdown opens with
// its own heading, that heading is dropped (it repeats the card title) or,
// when no title is given, promoted to be the title.
function renderCard(html: string, title?: string, subtitle?: string): string {
    const holder = document.createElement("div");
    holder.innerHTML = html;
    const first = holder.firstElementChild;
    if (first && /^H[1-4]$/.test(first.tagName)) {
        title = title ?? first.textContent?.trim();
        first.remove();
    }
    return `
        <div class="portfolio-card">
            ${title ? `<div class="portfolio-card-title">${escapeHtml(title)}</div>` : ""}
            <div class="portfolio-card-body">
                ${subtitle ? `<p class="portfolio-card-subtitle">${escapeHtml(subtitle)}</p>` : ""}
                ${holder.innerHTML}
            </div>
        </div>
    `;
}

async function renderTechChoices(project: Project): Promise<string> {
    const items: string[] = [];
    for (const tech of project.technologies) {
        const html = await loadMarkdownHtml(resolveTechChoicePath(tech, project.id, project.markdownFile));
        if (html) {
            items.push(renderCard(html, `Why ${tech}`));
        }
    }
    return items.length ? `<div class="portfolio-tech-choices">${items.join("")}</div>` : "";
}

async function renderProcess(project: Project): Promise<string> {
    if (!project.processData?.length) return "";
    const steps: string[] = [];
    for (const [i, node] of project.processData.entries()) {
        const html = (await loadMarkdownHtml(node.markdownFile)) ?? "";
        steps.push(renderCard(html, `Step ${i + 1} · ${node.label}`));
    }
    return `<div class="portfolio-process">${steps.join("")}</div>`;
}

async function renderFutureAdditions(project: Project): Promise<string> {
    if (!project.futureAdditionsData?.length) return "";
    const items: string[] = [];
    for (const addition of project.futureAdditionsData) {
        const html = (await loadMarkdownHtml(addition.markdownFile)) ?? "";
        items.push(renderCard(html, addition.title, addition.summary));
    }
    return `<div class="portfolio-future-additions">${items.join("")}</div>`;
}

function renderMedia(project: Project, media: MediaItem[]): string {
    const projectUrl = `${PORTFOLIO_URL}/#/projects/${project.id}`;
    const figures = media.map(item => {
        const caption = [item.title ? `<strong>${escapeHtml(item.title)}</strong>` : "", item.caption ? escapeHtml(item.caption) : ""]
            .filter(Boolean)
            .join(" — ");
        let visual: string;
        if (!isVideo(item.src)) {
            visual = `<img src="${item.src}" alt="${escapeHtml(item.alt ?? item.title ?? "")}">`;
        } else if (item.poster) {
            visual = `<img src="${item.poster}" alt="${escapeHtml(item.alt ?? item.title ?? "")}">`;
        } else {
            visual = `<div class="portfolio-video-placeholder">Video — watch at <a href="${projectUrl}">${escapeHtml(projectUrl.replace(/^https?:\/\//, ""))}</a></div>`;
        }
        return `<figure class="portfolio-figure">${visual}${caption ? `<figcaption>${caption}</figcaption>` : ""}</figure>`;
    });
    return `<div class="portfolio-media">${figures.join("")}</div>`;
}

const INTERACTIVE_SELECTORS = {
    techStack: '.project-tech-stack, [id$="-tech-stack"]',
    process: '.project-process-diagram, #gompei-vision-process-diagram',
    futureAdditions: '.project-future-additions, #gompei-vision-future-additions',
    media: '.project-media-gallery, #gompei-vision-media-gallery',
};

function replaceWith(container: HTMLElement, selector: string, html: string) {
    container.querySelectorAll(selector).forEach((el, i) => {
        // Only the first placeholder gets content; duplicates are dropped.
        if (i === 0 && html) {
            const wrapper = document.createElement("div");
            wrapper.innerHTML = html;
            el.replaceWith(wrapper);
        } else {
            el.remove();
        }
    });
}

// Removes paragraphs like "Click on any of the technology circles below..."
// that only make sense next to the interactive widgets.
function removeInteractiveInstructions(container: HTMLElement) {
    container.querySelectorAll("p").forEach(p => {
        if (/^\s*(click|hover|select|tap)\b/i.test(p.textContent ?? "")) {
            p.remove();
        }
    });
}

// Embedded YouTube players and PDF viewers print as blank boxes, so swap
// them for a link to the same content.
function replaceEmbeds(body: HTMLElement) {
    body.querySelectorAll("iframe, embed, object").forEach(el => {
        const src = el.getAttribute("src") ?? el.getAttribute("data") ?? "";
        const youtube = src.match(/youtube\.com\/embed\/([\w-]+)/);
        let label: string;
        let url: string;
        if (youtube) {
            label = `Video${el.getAttribute("title") ? `: ${el.getAttribute("title")}` : ""}`;
            url = `https://www.youtube.com/watch?v=${youtube[1]}`;
        } else if (/\.pdf($|[?#])/i.test(src)) {
            label = "Report (PDF)";
            url = /^https?:\/\//.test(src) ? src : `${PORTFOLIO_URL}/${src.replace(/^\.?\//, "")}`;
        } else {
            label = "Embedded content";
            url = /^https?:\/\//.test(src) ? src : PORTFOLIO_URL;
        }
        const box = document.createElement("div");
        box.className = "portfolio-video-placeholder";
        box.innerHTML = `${escapeHtml(label)} — <a href="${url}">${escapeHtml(url.replace(/^https?:\/\//, ""))}</a>`;
        el.replaceWith(box);
    });
}

// Condensed variant: keep only the write-up's opening section (normally
// "## Summary", up to the next h2/hr) plus the first figure from the rest of
// the write-up, so each project fits in about a page.
function condenseBody(body: HTMLElement) {
    const children = Array.from(body.children);
    const firstH2 = children.findIndex(el => el.tagName === "H2");
    const start = firstH2 === -1 ? 0 : firstH2;
    let end = children.findIndex((el, i) => i > start && (el.tagName === "H2" || el.tagName === "HR"));
    if (end === -1) end = children.length;

    const kept = children.slice(start, end);
    const rest = children.slice(end);
    const figure = rest
        .map(el => el.matches(".project-hardware-image-wrapper") ? el : el.querySelector(".project-hardware-image-wrapper"))
        .find((el): el is Element => el !== null && !el.closest(Object.values(INTERACTIVE_SELECTORS).join(", ")));

    body.innerHTML = "";
    kept.forEach(el => body.appendChild(el));
    if (figure) body.appendChild(figure);
    body.querySelectorAll(Object.values(INTERACTIVE_SELECTORS).join(", ")).forEach(el => el.remove());
    body.querySelectorAll("details").forEach(d => d.remove());
}

// Full variant: each major (h2) section of a project starts on a new page,
// except the opening sections (Summary and Context share the project's first
// page) and short sections such as a single report link, which would
// otherwise leave a nearly empty page.
const KEEP_TOGETHER_LEADING_SECTIONS = 2;
const SHORT_SECTION_CHARS = 600;

function markSectionBreaks(body: HTMLElement) {
    const headings = Array.from(body.children).filter(el => el.tagName === "H2");
    headings.forEach((h2, i) => {
        if (i < KEEP_TOGETHER_LEADING_SECTIONS) return;
        let text = 0;
        let hasBlock = false;
        for (let el = h2.nextElementSibling; el && el.tagName !== "H2"; el = el.nextElementSibling) {
            text += (el.textContent ?? "").trim().length;
            if (el.matches("img, pre, table, .portfolio-card, .project-hardware-image-wrapper") ||
                el.querySelector("img, pre, table, .portfolio-card")) {
                hasBlock = true;
            }
        }
        if (hasBlock || text >= SHORT_SECTION_CHARS) {
            h2.classList.add("portfolio-break");
        }
    });
}

async function renderProjectSection(project: Project, index: number, variant: PortfolioVariant): Promise<HTMLElement> {
    const section = document.createElement("section");
    section.className = "portfolio-project";
    section.id = sectionId(project);
    section.innerHTML = renderProjectHeader(project, index);

    const body = document.createElement("div");
    body.className = "portfolio-project-body";
    body.innerHTML = (await loadMarkdownHtml(project.markdownFile)) ?? "";
    section.appendChild(body);

    removeInteractiveInstructions(body);
    // Videos can't play on paper.
    body.querySelectorAll("video").forEach(v => v.remove());
    replaceEmbeds(body);

    if (variant === "full") {
        replaceWith(body, INTERACTIVE_SELECTORS.techStack, await renderTechChoices(project));
        replaceWith(body, INTERACTIVE_SELECTORS.process, await renderProcess(project));
        replaceWith(body, INTERACTIVE_SELECTORS.futureAdditions, await renderFutureAdditions(project));
        replaceWith(body, INTERACTIVE_SELECTORS.media, project.mediaData?.length ? renderMedia(project, project.mediaData) : "");
        body.querySelectorAll("details").forEach(d => d.setAttribute("open", ""));
        markSectionBreaks(body);
    } else {
        condenseBody(body);
    }

    rewriteRelativeAssetUrls(section);
    section.querySelectorAll("pre code").forEach(block => hljs.highlightElement(block as HTMLElement));
    return section;
}

async function waitForImages(root: HTMLElement) {
    const images = Array.from(root.querySelectorAll("img"));
    await Promise.all(images.map(img => {
        if (img.complete) return Promise.resolve();
        return new Promise<void>(resolve => {
            img.addEventListener("load", () => resolve(), { once: true });
            img.addEventListener("error", () => resolve(), { once: true });
        });
    }));
}

async function typesetMath(root: HTMLElement) {
    const mathJax = (window as any).MathJax;
    if (!mathJax) return;
    // MathJax loads asynchronously from index.html; give it a bounded wait.
    for (let i = 0; i < 100 && typeof mathJax.typesetPromise !== "function"; i++) {
        await new Promise(r => setTimeout(r, 100));
    }
    if (typeof mathJax.typesetPromise === "function") {
        await mathJax.typesetPromise([root]);
    }
}

export interface TocEntry {
    level: 0 | 1 | 2 | 3; // part, project, section (h2), subsection (h3 / card)
    label: string;
    target: string;
}

// Gives an element a unique anchor (as an empty first child, so the anchor
// lands on the same page as the heading even when the heading starts a new
// page) and returns its id.
function ensureAnchor(el: Element, id: string): string {
    const existing = el.querySelector(":scope > .toc-anchor");
    if (existing?.id) return existing.id;
    const anchor = document.createElement("span");
    anchor.className = "toc-anchor";
    anchor.id = id;
    el.prepend(anchor);
    return id;
}

function headingText(el: Element): string {
    return (el.textContent ?? "").replace(/\s+/g, " ").trim();
}

// Walks the rendered document and collects every heading that belongs in the
// table of contents, in document order.
export function collectTocEntries(root: HTMLElement, variant: PortfolioVariant): TocEntry[] {
    const entries: TocEntry[] = [];
    let counter = 0;
    const nextId = () => `toc-${++counter}`;

    root.querySelectorAll(".portfolio-part, .portfolio-project").forEach(section => {
        if (section.classList.contains("portfolio-part")) {
            const h1 = section.querySelector("h1")!;
            entries.push({ level: 0, label: headingText(h1), target: ensureAnchor(h1, nextId()) });
            return;
        }

        const h1 = section.querySelector(".portfolio-project-header h1")!;
        entries.push({ level: 1, label: headingText(h1), target: ensureAnchor(h1, nextId()) });
        if (variant !== "full") return;

        const body = section.querySelector(".portfolio-project-body");
        body?.querySelectorAll("h2, h3, .portfolio-card-title").forEach(el => {
            // Headings inside a card belong to that card, not the TOC.
            if (el.tagName !== "DIV" && el.closest(".portfolio-card")) return;
            const label = headingText(el);
            if (!label) return;
            entries.push({ level: el.tagName === "H2" ? 2 : 3, label, target: ensureAnchor(el, nextId()) });
        });
    });
    return entries;
}

function renderToc(root: HTMLElement, variant: PortfolioVariant) {
    const list = root.querySelector(".portfolio-toc");
    if (!list) return;
    list.innerHTML = collectTocEntries(root, variant)
        .map(e => `
            <li class="toc-l${e.level}">
                <a href="#${e.target}">
                    <span class="toc-label">${escapeHtml(e.label)}</span>
                    <span class="toc-leader"></span>
                    <span class="toc-page" data-toc-target="${e.target}"></span>
                </a>
            </li>`)
        .join("");
}

// Called by scripts/build-resumes.js after a first PDF pass with the page each
// anchor landed on (read from the PDF's named destinations).
export function applyPageNumbers(root: ParentNode, pages: Record<string, number>): void {
    root.querySelectorAll<HTMLElement>(".toc-page[data-toc-target]").forEach(el => {
        const page = pages[el.dataset.tocTarget ?? ""];
        el.textContent = page ? String(page) : "";
    });
}

// waitForAssets: wait for MathJax typesetting and image loads before
// resolving, so the PDF capture sees final layout. Tests skip it since the
// DOM shim never loads images.
export async function populatePortfolio(root: HTMLElement, variant: PortfolioVariant, waitForAssets = true): Promise<void> {
    let projectIndex = 0;
    for (const [partIndex, resolved] of resolveParts().entries()) {
        root.appendChild(renderPartDivider(resolved, partIndex, projectIndex));
        for (const project of resolved.projects) {
            root.appendChild(await renderProjectSection(project, projectIndex++, variant));
        }
    }
    renderToc(root, variant);
    if (waitForAssets) {
        await typesetMath(root);
        await waitForImages(root);
    }
}

export function createPortfolioRoot(variant: PortfolioVariant): HTMLElement {
    const page = document.createElement("div");
    page.className = `portfolio-print portfolio-${variant}`;
    page.innerHTML = renderCover(variant);
    return page;
}

export function renderPortfolioPrint(queryParams: Record<string, string> = {}): HTMLElement {
    const variant = parseVariant(queryParams["variant"]);

    const page = createPortfolioRoot(variant);
    document.body.dataset.portfolioReady = "false";
    (window as any).__portfolioApplyPageNumbers = (pages: Record<string, number>) => applyPageNumbers(page, pages);

    populatePortfolio(page, variant)
        .catch(err => console.error("Failed to render portfolio:", err))
        .finally(() => {
            document.body.dataset.portfolioReady = "true";
        });

    return page;
}
