import http from 'http';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import puppeteer from 'puppeteer';
import archiver from 'archiver';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = 8089;

const PORTFOLIO_VARIANTS = [
    { name: 'full', pdfName: 'Portfolio_Full.pdf' },
    { name: 'condensed', pdfName: 'Portfolio_Condensed.pdf' },
];

const PORTFOLIO_FOOTER = `
    <div style="width: 100%; font-size: 8px; color: #55606a; padding: 0 0.65in; display: flex; justify-content: space-between; font-family: Helvetica, Arial, sans-serif;">
        <span>Elliot Scher · elliotscher.net</span>
        <span><span class="pageNumber"></span> / <span class="totalPages"></span></span>
    </div>`;

// Recursively finds every .yml config file under a directory.
function findConfigFiles(dir) {
    const results = [];
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const fullPath = path.join(dir, entry.name);
        if (entry.isDirectory()) {
            results.push(...findConfigFiles(fullPath));
        } else if (entry.isFile() && entry.name.endsWith('.yml')) {
            results.push(fullPath);
        }
    }
    return results;
}

// Derives the `?config=` name for a config file, mirroring src/pages/resume.ts,
// e.g. "configs/config_full.yml" -> "full"
// "configs/bostondynamics/config_fleet_operations.yml" -> "bostondynamics/fleet_operations"
function configNameFromFile(configsDir, filePath) {
    const relative = path.relative(configsDir, filePath).split(path.sep).join('/');
    const segments = relative.replace(/\.yml$/, '').split('/');
    segments[segments.length - 1] = segments[segments.length - 1].replace(/^config_/, '');
    return segments.join('/');
}

// Turns a config name into a PDF-friendly PascalCase filename segment,
// e.g. "bostondynamics/fleet_operations" -> "Bostondynamics_FleetOperations"
function configNameToPdfName(configName) {
    const pascalCase = (segment) => segment
        .split('_')
        .filter(Boolean)
        .map(word => word.charAt(0).toUpperCase() + word.slice(1))
        .join('');
    return configName.split('/').map(pascalCase).join('_');
}

// The subdirectory a config lives in under configs/, if any, e.g.
// "bostondynamics/fleet_operations" -> "bostondynamics"; "full" -> null.
function configGroup(configName) {
    const slashIndex = configName.indexOf('/');
    return slashIndex === -1 ? null : configName.slice(0, slashIndex);
}

// Zips a set of entries into outputPath. Each entry's `archivePath` controls
// where it lands inside the archive, so callers can nest files into
// subdirectories (e.g. "bostondynamics/Resume_Bostondynamics_Foo.pdf")
// instead of flattening everything to the root.
function zipFiles(entries, outputPath) {
    return new Promise((resolve, reject) => {
        const output = fs.createWriteStream(outputPath);
        const archive = archiver('zip', { zlib: { level: 9 } });
        output.on('close', resolve);
        archive.on('error', reject);
        archive.pipe(output);
        for (const { filePath, archivePath } of entries) {
            archive.file(filePath, { name: archivePath });
        }
        archive.finalize();
    });
}

// Maps each named destination in a Chrome/Skia-generated PDF to its 1-based
// page number. Chrome writes a named destination for every in-document link
// target (our TOC anchors), and Skia stores objects uncompressed, so this
// can read the catalog's /Dests dictionary and page tree directly.
function readNamedDestinationPages(pdfBuffer) {
    const text = pdfBuffer.toString('latin1');
    const objectBody = (num) => {
        const match = new RegExp(`(?:^|\\s)${num} 0 obj\\s*([\\s\\S]*?)endobj`).exec(text);
        if (!match) throw new Error(`PDF object ${num} not found`);
        return match[1];
    };

    const catalog = /\/Type \/Catalog[\s\S]*?\/Pages (\d+) 0 R[\s\S]*?\/Dests (\d+) 0 R/.exec(text)
        || /\/Type \/Catalog[\s\S]*?\/Dests (\d+) 0 R[\s\S]*?\/Pages (\d+) 0 R/.exec(text);
    if (!catalog) return {};
    const [pagesRoot, destsObj] = catalog[0].indexOf('/Pages') < catalog[0].indexOf('/Dests')
        ? [catalog[1], catalog[2]] : [catalog[2], catalog[1]];

    // Flatten the page tree into page object numbers, in order.
    const pageOrder = [];
    const walk = (num) => {
        const body = objectBody(num);
        if (/\/Type \/Pages\b/.test(body)) {
            const kids = /\/Kids \[([^\]]*)\]/.exec(body)[1];
            for (const kid of kids.matchAll(/(\d+) 0 R/g)) walk(kid[1]);
        } else {
            pageOrder.push(num);
        }
    };
    walk(pagesRoot);
    const pageIndex = new Map(pageOrder.map((num, i) => [num, i + 1]));

    const pages = {};
    for (const dest of objectBody(destsObj).matchAll(/\/([^\s\/\[]+) \[(\d+) 0 R/g)) {
        const name = dest[1].replace(/#([0-9a-fA-F]{2})/g, (_, hex) => String.fromCharCode(parseInt(hex, 16)));
        if (pageIndex.has(dest[2])) pages[name] = pageIndex.get(dest[2]);
    }
    return pages;
}

// Simple static server for dist directory
function createServer(port) {
    const distDir = path.join(__dirname, '..', 'dist');
    return http.createServer((req, res) => {
        // Safe path resolution
        let filePath = path.join(distDir, req.url === '/' ? 'index.html' : req.url.split('?')[0]);
        
        // Simple MIME type map
        const ext = path.extname(filePath);
        let contentType = 'text/html';
        if (ext === '.js') contentType = 'application/javascript';
        else if (ext === '.css') contentType = 'text/css';
        else if (ext === '.svg') contentType = 'image/svg+xml';
        else if (ext === '.png') contentType = 'image/png';
        else if (ext === '.jpg') contentType = 'image/jpeg';
        else if (ext === '.json') contentType = 'application/json';
        else if (ext === '.webp') contentType = 'image/webp';
        else if (ext === '.gif') contentType = 'image/gif';
        else if (ext === '.mp4') contentType = 'video/mp4';
        else if (ext === '.pdf') contentType = 'application/pdf';
        else if (ext === '.woff2') contentType = 'font/woff2';

        fs.readFile(filePath, (err, content) => {
            if (err) {
                if (err.code === 'ENOENT') {
                    // Fallback to index.html for SPA router
                    fs.readFile(path.join(distDir, 'index.html'), (err2, indexContent) => {
                        if (err2) {
                            res.writeHead(500);
                            res.end('Error loading index.html');
                        } else {
                            res.writeHead(200, { 'Content-Type': 'text/html' });
                            res.end(indexContent);
                        }
                    });
                } else {
                    res.writeHead(500);
                    res.end(`Server Error: ${err.code}`);
                }
            } else {
                res.writeHead(200, { 'Content-Type': contentType });
                res.end(content);
            }
        });
    });
}

async function run() {
    console.log('Starting static server to serve dist/ ...');
    const server = createServer(PORT);
    
    await new Promise((resolve) => server.listen(PORT, resolve));
    console.log(`Server running at http://localhost:${PORT}`);

    const outputDir = path.join(__dirname, '../src/data/resume/generated');
    if (!fs.existsSync(outputDir)) {
        fs.mkdirSync(outputDir, { recursive: true });
    }

    const publicResumesDir = path.join(__dirname, '../public/resumes');
    if (!fs.existsSync(publicResumesDir)) {
        fs.mkdirSync(publicResumesDir, { recursive: true });
    }

    // Assets staged here are what actually gets attached to the GitHub
    // Release. Every generated resume is bundled into a single
    // resumes.zip, organized into subdirectories that mirror the
    // configs/<company>/ layout; top-level configs (full, redacted) sit at
    // the zip's root.
    const releaseAssetsDir = path.join(__dirname, '../release-assets');
    fs.rmSync(releaseAssetsDir, { recursive: true, force: true });
    fs.mkdirSync(releaseAssetsDir, { recursive: true });

    let browser;
    try {
        console.log('Launching headless browser...');
        browser = await puppeteer.launch({
            headless: true,
            args: ['--no-sandbox', '--disable-setuid-sandbox']
        });
        const page = await browser.newPage();
        page.on('console', msg => console.log('PAGE LOG:', msg.text()));

        // Match the print media type up front so layout measurements below
        // (and the eventual page.pdf() call) see the same @media print rules.
        await page.emulateMediaType('print');

        const configsDir = path.join(__dirname, '../src/data/resume/configs');
        const configFiles = findConfigFiles(configsDir);
        const configs = configFiles.map(filePath => configNameFromFile(configsDir, filePath));
        console.log(`Discovered configs: ${configs.join(', ')}`);

        // Every generated PDF's path within the final resumes.zip, so they
        // can all be packaged together into one archive afterward.
        const zipEntries = [];

        for (const config of configs) {
            const url = `http://localhost:${PORT}/#/resume?config=${encodeURIComponent(config)}`;
            console.log(`Navigating to: ${url}`);

            // Go to page and wait for network to be idle
            await page.goto(url, { waitUntil: 'networkidle0' });

            // Give QR codes a moment to render
            await new Promise(r => setTimeout(r, 1000));

            // The one-page auto-fit logic in resume.ts only runs on the
            // browser's `beforeprint` event, which page.pdf() never fires
            // on its own. Dispatch it manually so the same binary-search
            // spacing/font compression that keeps the resume on one page
            // during a manual "Print / Save PDF" also applies here.
            console.log(`Applying print pagination fit for ${config}...`);
            await page.evaluate(() => window.dispatchEvent(new Event('beforeprint')));

            const pdfName = `Resume_${configNameToPdfName(config)}.pdf`;
            const outputPath = path.join(outputDir, pdfName);
            const publicPath = path.join(publicResumesDir, pdfName);

            console.log(`Generating PDF for ${config}...`);
            await page.pdf({
                path: outputPath,
                format: 'letter',
                printBackground: true,
                margin: {
                    top: '0px',
                    bottom: '0px',
                    left: '0px',
                    right: '0px'
                }
            });

            console.log(`Saved PDF to ${outputPath}`);

            // Copy to public/resumes/
            fs.copyFileSync(outputPath, publicPath);
            console.log(`Copied PDF to ${publicPath}`);

            // Top-level configs (e.g. full, redacted) sit at the zip's root;
            // configs/<company>/ configs nest under a matching subdirectory.
            const group = configGroup(config);
            const archivePath = group === null ? pdfName : `${group}/${pdfName}`;
            zipEntries.push({ filePath: outputPath, archivePath });
        }

        // Printable portfolio PDFs, rendered from the #/portfolio-print route
        // in a fixed order straight from the repo's project data.
        for (const variant of PORTFOLIO_VARIANTS) {
            const url = `http://localhost:${PORT}/#/portfolio-print?variant=${variant.name}`;
            console.log(`Navigating to: ${url}`);
            await page.goto(url, { waitUntil: 'networkidle0' });
            await page.waitForSelector('body[data-portfolio-ready="true"]', { timeout: 120000 });

            // The table of contents needs page numbers, which only exist once
            // the PDF is laid out. Render, read where each TOC anchor landed
            // from the PDF's named destinations, write those numbers into the
            // page, and render again until the numbers stop changing (page
            // numbers have a fixed-width slot, so normally one extra pass).
            const pdfOptions = {
                format: 'letter',
                printBackground: true,
                displayHeaderFooter: true,
                headerTemplate: '<span></span>',
                footerTemplate: PORTFOLIO_FOOTER,
                outline: true,
            };
            let pdf;
            let pageNumbers = {};
            for (let pass = 1; pass <= 3; pass++) {
                console.log(`Generating PDF for portfolio (${variant.name}), pass ${pass}...`);
                pdf = Buffer.from(await page.pdf(pdfOptions));
                const found = readNamedDestinationPages(pdf);
                if (pass > 1 && JSON.stringify(found) === JSON.stringify(pageNumbers)) {
                    break;
                }
                pageNumbers = found;
                await page.evaluate(pages => window.__portfolioApplyPageNumbers(pages), pageNumbers);
            }
            const missing = await page.evaluate(() =>
                Array.from(document.querySelectorAll('.toc-page[data-toc-target]')).filter(el => !el.textContent).length);
            if (missing > 0) {
                throw new Error(`Portfolio (${variant.name}): ${missing} table of contents entries have no page number`);
            }

            const outputPath = path.join(outputDir, variant.pdfName);
            fs.writeFileSync(outputPath, pdf);
            console.log(`Saved PDF to ${outputPath}`);

            fs.copyFileSync(outputPath, path.join(publicResumesDir, variant.pdfName));
            zipEntries.push({ filePath: outputPath, archivePath: variant.pdfName });
        }

        const zipPath = path.join(releaseAssetsDir, 'resumes.zip');
        console.log(`Packaging ${zipEntries.length} resume(s) into ${zipPath}...`);
        await zipFiles(zipEntries, zipPath);

    } catch (err) {
        console.error('Error during PDF generation:', err);
        process.exitCode = 1;
    } finally {
        if (browser) {
            await browser.close();
        }
        server.close(() => {
            console.log('Server stopped.');
        });
    }
}

run();
