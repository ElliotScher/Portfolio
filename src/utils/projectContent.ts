// Shared helpers for resolving and post-processing project content, used by
// both the interactive project pages and the printable portfolio.

const FRC_CODEBASE_IDS = new Set(["FRC1902024Codebase", "FRC1902025Codebase", "FRC1902026Codebase"]);

// Converts a technology name into its tech-choice markdown file name,
// e.g. "C++" -> "cpp", "ROS 2" -> "ros-2".
export function getTechFileName(tech: string): string {
    return tech
        .toLowerCase()
        .replace(/\+\+/g, 'pp')
        .replace(/#/g, 'sharp')
        .replace(/\s+/g, '-')
        .replace(/[^a-z0-9\-]/g, '');
}

// Resolves the markdown path (as keyed by import.meta.glob from a src/<dir>/
// module) explaining why a technology was chosen for a project.
export function resolveTechChoicePath(techName: string, projectId?: string, markdownFile?: string): string {
    const techFileName = getTechFileName(techName);

    if (projectId && FRC_CODEBASE_IDS.has(projectId)) {
        // Shared FRC 190 codebase technical choices
        return `../data/projects/frc190-common/tech-choices/${techFileName}.md`;
    }
    if (markdownFile) {
        // Resolve path relative to the project's markdown file directory
        const lastSlash = markdownFile.lastIndexOf("/");
        const dir = lastSlash !== -1 ? markdownFile.substring(0, lastSlash) : "..";
        return `${dir}/tech-choices/${techFileName}.md`;
    }
    if (projectId) {
        // Fallback project-specific choice
        return `../data/projects/tech-choices/${projectId}/${techFileName}.md`;
    }
    // Global skill details (About Me)
    return `../data/projects/technologies/${techFileName}.md`;
}

// Prepends the site's base URL to relative image, iframe, embed paths and
// pdf links inside rendered markdown.
export function rewriteRelativeAssetUrls(container: ParentNode, baseUrl: string = import.meta.env.BASE_URL): void {
    container.querySelectorAll("img, iframe, embed, a").forEach(el => {
        const attr = el.tagName.toLowerCase() === "a" ? "href" : "src";
        const url = el.getAttribute(attr);
        if (url && !url.startsWith("http://") && !url.startsWith("https://") && !url.startsWith("/") && !url.startsWith("#")) {
            const targetUrl = `${baseUrl}${url}`;
            if (el.tagName.toLowerCase() === "a") {
                if (url.toLowerCase().endsWith(".pdf")) {
                    el.setAttribute("href", targetUrl);
                }
            } else if (el instanceof HTMLImageElement) {
                el.src = targetUrl;
            } else {
                el.setAttribute(attr, targetUrl);
            }
        }
    });
}
