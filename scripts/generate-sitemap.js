"use strict";

const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { spawnSync } = require("node:child_process");
const { blogPath, postUrl, coverUrl, escapeHtml, latestFirst, renderCard } = require("../blog");
const root = path.resolve(__dirname, "..");
const origin = "https://doctor-laser.ir";
const read = (file) => fs.readFileSync(path.join(root, file), "utf8");
const context = { window: {} };
vm.runInNewContext(read("posts/registry.js"), context);
const posts = context.window.POSTS.slice().sort(latestFirst);
const groups = [
	{ id: "clinic", label: "مدیریت و رشد کلینیک" },
	{ id: "product", label: "خبرها و امکانات دکتر لیزر",
		slugs: "first-major-update update-1405-04-04 windows-version-1405-08-30 doctor-laser-user-features black-friday-1405 laser-satisfaction-guarantee" },
	{ id: "care", label: "مراقبت پوست و لیزر",
		slugs: "pre-laser-care post-laser-care laser-sensitive-skin skin-types-and-care therapeutic-botox laser-package-vs-pay-per-session" },
];
const category = (post) => groups.find((group) => group.slugs?.split(" ").includes(post.slug)) || groups[0];
const validDate = (date) => /^\d{4}-\d\d-\d\d$/.test(date ?? "") &&
	!Number.isNaN(Date.parse(date)) && new Date(date).toISOString().slice(0, 10) === date;
const unique = (set, value, message) => {
	if (set.has(value)) throw new Error(message + ": " + value);
	set.add(value);
};
const attrs = (tag) => Object.fromEntries([...tag.matchAll(/([\w:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)]
	.map((match) => [match[1], match[2] ?? match[3]]));
const clean = (value) => value.replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim()
	.replace(/&(amp|quot|apos|lt|gt|nbsp|#39);/g, (match) =>
		({ "&amp;": "&", "&quot;": '"', "&apos;": "'", "&lt;": "<", "&gt;": ">", "&nbsp;": " ", "&#39;": "'" })[match]);
const htmlFiles = new Map();
const slugs = new Set(), titles = new Set(), descriptions = new Set();

function managed(html, id, markup, anchor) {
	const start = "<!-- " + id + ":START -->";
	const end = "<!-- " + id + ":END -->";
	const block = start + "\n" + markup + "\n" + end;
	if (html.includes(start)) {
		const first = html.indexOf(start);
		const last = html.indexOf(end, first);
		if (last === -1) throw new Error("Missing end marker: " + id);
		return html.slice(0, first) + block + html.slice(last + end.length);
	}
	if (!anchor.test(html)) throw new Error("Missing anchor for " + id);
	return html.replace(anchor, (match) => block + "\n" + match);
}

function seo(html, { url, title, description, image, type, schema }) {
	html = html.replace(/^[\t ]*<(?:meta|link)\b[^>]*>\r?\n?/gm, (tag) => {
		const props = attrs(tag);
		return props.rel === "canonical" || /^(?:og:|twitter:)/.test(props.property || props.name || "") ? "" : tag;
	});
	const tags = [
		'<link rel="canonical" href="' + escapeHtml(url) + '">',
		...Object.entries({ type, title, description, image, url, site_name: "دکتر لیزر" })
			.map(([key, value]) => '<meta property="og:' + key + '" content="' + escapeHtml(value) + '">'),
		'<meta name="twitter:card" content="summary_large_image">',
	];
	if (schema) tags.push('<script type="application/ld+json">' +
		JSON.stringify(schema).replace(/</g, "\\u003c") + '</script>');
	return managed(html, "SEO", tags.map((tag) => "\t" + tag).join("\n"), /^[ \t]*<\/head>/m);
}

function checkAssets(html, file) {
	for (const tag of html.matchAll(/<(?:img|script|link|source)\b[^>]*>/gi)) {
		const props = attrs(tag[0]);
		const asset = props.src ?? (props.rel === "stylesheet" ? props.href : "");
		if (!asset || /^(?:https?:|data:|\/\/)/.test(asset)) continue;
		const pathname = decodeURIComponent(new URL(asset, origin + blogPath + file).pathname);
		if (!pathname.startsWith(blogPath) || !fs.statSync(path.join(root, pathname.slice(blogPath.length)), { throwIfNoEntry: false })?.isFile()) {
			throw new Error(file + ": missing asset " + asset);
		}
	}
}

async function minifyExport(output) {
	const esbuild = require("esbuild");
	const { minify: minifyHtml } = require("html-minifier-terser");
	const files = [];
	const visit = (directory) => {
		for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
			const file = path.join(directory, entry.name);
			if (entry.isDirectory()) visit(file);
			else if (/\.(?:html|js|css)$/i.test(entry.name)) files.push(file);
		}
	};
	visit(output);
	let before = 0;
	let after = 0;
	for (const file of files) {
		const source = fs.readFileSync(file, "utf8");
		let result;
		if (/\.html$/i.test(file)) {
			result = await minifyHtml(source, {
				collapseWhitespace: true,
				conservativeCollapse: true,
				removeComments: true,
				minifyCSS: true,
				minifyJS: true,
			});
		} else {
			const transformed = await esbuild.transform(source, {
				loader: /\.css$/i.test(file) ? "css" : "js",
				minify: true,
			});
			result = transformed.code;
		}
		const outputText = Buffer.byteLength(result) < Buffer.byteLength(source) ? result : source;
		before += Buffer.byteLength(source);
		after += Buffer.byteLength(outputText);
		if (outputText !== source) fs.writeFileSync(file, outputText);
	}
	return { files: files.length, saved: before - after };
}

for (const post of posts) {
	if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(post.slug) || !validDate(post.isoDate) ||
		(post.lastModified != null && (!validDate(post.lastModified) || post.lastModified < post.isoDate))) {
		throw new Error("Invalid slug or date: " + post.slug);
	}
	for (const key of ["title", "excerpt", "category", "readTime", "image"]) {
		if (typeof post[key] !== "string" || !post[key].trim()) throw new Error(post.slug + ": missing " + key);
	}
	if (path.basename(post.image) !== post.image || !/\.(avif|webp|jpe?g|png|svg)$/i.test(post.image) ||
		!fs.statSync(path.join(root, "posts", post.slug, post.image), { throwIfNoEntry: false })?.isFile()) {
		throw new Error(post.slug + ": missing or invalid cover " + post.image);
	}
	unique(slugs, post.slug, "Duplicate slug");
	const file = "posts/" + post.slug + "/index.html";
	let html = read(file);
	const title = post.title.trim() + " | وبلاگ دکتر لیزر";
	const titleTag = /<title\b[^>]*>[\s\S]*?<\/title>/gi;
	if ([...html.matchAll(titleTag)].length !== 1) throw new Error(file + ": expected one title");
	html = html.replace(titleTag, () => '<title>' + escapeHtml(title) + '</title>');
	const description = post.excerpt.trim();
	const descriptionTag = /<meta\b[^>]*\bname="description"[^>]*>/gi;
	if ([...html.matchAll(descriptionTag)].length !== 1) throw new Error(file + ": expected one description");
	html = html.replace(descriptionTag, () => '<meta name="description" content="' + escapeHtml(description) + '">');
	const headline = clean(html.match(/<h1\b[^>]*>([\s\S]*?)<\/h1>/i)?.[1] || "");
	if (!title || !description || !headline || /<meta\b[^>]*name="robots"[^>]*content="[^"]*noindex/i.test(html)) {
		throw new Error(file + ": missing metadata or marked noindex");
	}
	unique(titles, title, "Duplicate page title");
	unique(descriptions, description, "Duplicate description");
	const url = origin + postUrl(post);
	const image = origin + coverUrl(post);
	const published = [...html.matchAll(/<time\b[^>]+>/gi)].map((tag) => attrs(tag[0]))
		.find((time) => time.itemprop === "datePublished")?.datetime;
	if (published !== post.isoDate) throw new Error(file + ": publication date differs from registry");
	const breadcrumb = html.match(/<nav class="breadcrumb"[\s\S]*?<\/nav>/)?.[0] || "";
	const current = clean(breadcrumb.match(/aria-current="page"[^>]*>([\s\S]*?)<\/span>/)?.[1] || headline);
	const schema = breadcrumb ? { "@context": "https://schema.org", "@type": "BreadcrumbList", itemListElement: [
		{ "@type": "ListItem", position: 1, name: "خانه", item: origin },
		{ "@type": "ListItem", position: 2, name: "وبلاگ", item: origin + blogPath },
		{ "@type": "ListItem", position: 3, name: current, item: url },
	] } : undefined;
	const header = html.match(/<header class="post-header">[\s\S]*?<\/header>/)?.[0] || "";
	const byline = clean(header).match(/تیم[\s\S]{0,50}?دکتر\s*لیزر/)?.[0];
	html = managed(html, "ARTICLE", [
		'<link itemprop="mainEntityOfPage" href="' + escapeHtml(url) + '">',
		'<link itemprop="image" href="' + escapeHtml(image) + '">',
		'<meta itemprop="description" content="' + escapeHtml(description) + '">',
		...(byline ? ['<span itemprop="author" itemscope itemtype="https://schema.org/Organization"><meta itemprop="name" content="' +
			escapeHtml(byline) + '"></span>'] : []),
		...(post.lastModified ? ['<meta itemprop="dateModified" content="' + post.lastModified + '">'] : []),
	].join("\n"), /^[ \t]*<header class="post-header">/m);
	html = seo(html, { url, title, description, image, type: "article", schema });
	const topic = category(post);
	const related = posts.filter((candidate) => candidate !== post && category(candidate) === topic)
		.sort((left, right) => Number(right.category === post.category) - Number(left.category === post.category))
		.slice(0, 3);
	html = managed(html, "NEXT", '<aside class="post-next" aria-labelledby="post-next-heading">' +
		'<h2 id="post-next-heading">مطالب مرتبط</h2><ul>' +
		related.map((candidate) => '<li><a href="' + postUrl(candidate) + '">' +
			escapeHtml(candidate.title) + '</a></li>').join("") +
		'</ul><p><a href="' + blogPath + '#' + topic.id + '">همه مطالب ' + topic.label + '</a></p></aside>',
		/^[ \t]*<\/article>/m);
	checkAssets(html, file);
	htmlFiles.set(file, html);
}

let index = read("index.html");
const homeTitle = clean(index.match(/<title>([^<]+)<\/title>/)?.[1] || "");
const homeDescription = [...index.matchAll(/<meta\b[^>]+>/gi)].map((tag) => attrs(tag[0]))
	.find((meta) => meta.name === "description").content;
index = seo(index, { url: origin + blogPath, title: homeTitle, description: homeDescription,
	image: origin + coverUrl(posts[0]), type: "website" });
const featured = posts.find((post) => post.slug === "best-aesthetic-clinic-software-guide") || posts[0];
const featureMarkup = '<article class="hero-feature" aria-labelledby="hero-feature-title">' +
	'<a class="hero-feature__image-link" href="' + postUrl(featured) + '" tabindex="-1" aria-hidden="true">' +
	'<img class="hero-feature__image" src="' + escapeHtml(coverUrl(featured)) + '" alt="" width="1200" height="675" fetchpriority="high" decoding="async"></a>' +
	'<div class="hero-feature__body"><span class="hero-feature__label"><span aria-hidden="true">✦</span> راهنمای منتخب</span>' +
	'<p class="hero-feature__category">' + escapeHtml(featured.category) + '</p>' +
	'<h2 id="hero-feature-title"><a href="' + postUrl(featured) + '">' + escapeHtml(featured.title) + '</a></h2>' +
	'<p class="hero-feature__excerpt">' + escapeHtml(featured.excerpt) + '</p>' +
	'<a class="hero-feature__link" href="' + postUrl(featured) + '">خواندن راهنما <span aria-hidden="true">←</span></a></div></article>';
index = managed(index, "FEATURED", featureMarkup, /^[ \t]*<\/div>\r?\n[ \t]*<\/section>/m);
let cardIndex = 0;
index = managed(index, "LISTING", '<nav class="topic-links" aria-label="موضوعات وبلاگ"><ul>' +
	groups.map((group) => '<li><a href="#' + group.id + '">' + group.label + '</a></li>').join("") + '</ul></nav>\n' +
	groups.map((group) => '<section class="topic-section" id="' + group.id + '"><h2>' + group.label +
		'</h2><div class="posts-grid">\n' + posts.filter((post) => category(post) === group && post.slug !== featured.slug)
			.map((post) => renderCard(post, cardIndex++)).join("\n") + '\n</div></section>').join("\n"),
	/^[ \t]*<\/main>/m);
htmlFiles.set("index.html", index);

const latestMod = posts.reduce((max, post) => {
	const mod = post.lastModified || post.isoDate;
	return mod > max ? mod : max;
}, "");

const sitemap = ['<?xml version="1.0" encoding="UTF-8"?>',
	'<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
	'  <url><loc>' + origin + blogPath + '</loc>' + (latestMod ? '<lastmod>' + latestMod + '</lastmod>' : '') + '</url>',
	...posts.map((post) => '  <url><loc>' + origin + postUrl(post) + '</loc><lastmod>' +
		(post.lastModified || post.isoDate) + '</lastmod></url>'),
	'</urlset>', '',
].join("\n");
htmlFiles.set("sitemap.xml", sitemap);

for (const file of ["404.html", "search.html"]) checkAssets(read(file), file);

const mode = process.argv[2];
if (mode && mode !== "--check" && mode !== "--export") throw new Error("Use --check or --export");
if (mode) {
	const stale = [...htmlFiles].filter(([file, markup]) => read(file) !== markup).map(([file]) => file);
	if (stale.length) throw new Error("Regenerate before publishing: " + stale.join(", "));
} else {
	for (const [file, markup] of htmlFiles) {
		if (read(file) !== markup) fs.writeFileSync(path.join(root, file), markup);
	}
}

if (mode === "--export") {
	async function exportSite() {
		const output = path.join(root, "dist", "blog");
		fs.mkdirSync(output, { recursive: true });
		if (fs.readdirSync(output).length) throw new Error("dist/blog must be empty before export");
		for (const file of ["index.html", "search.html", "404.html", "sitemap.xml", "_redirects", "nav.js", "blog.js",
			"search.js", "style.css", "assets", "fonts", "posts/registry.js", ...posts.map((post) => "posts/" + post.slug)]) {
			fs.cpSync(path.join(root, file), path.join(output, file), { recursive: true });
		}
		const cwebp = spawnSync("cwebp", ["-version"], { stdio: "ignore" });
		if (cwebp.error?.code === "ENOENT") {
			console.log("PNG optimization skipped (install cwebp to enable lossless PNG-to-WebP conversion)");
		} else if (cwebp.status !== 0) {
			throw new Error("Unable to check cwebp; PNG optimization was not completed");
		} else {
			const pngs = [];
			const visit = (directory) => {
				for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
					const file = path.join(directory, entry.name);
					if (entry.isDirectory()) visit(file);
					else if (/\.png$/i.test(entry.name)) pngs.push(file);
				}
			};
			visit(output);
			const replacements = new Map();
			let saved = 0;
			for (const png of pngs) {
				const webp = png.replace(/\.png$/i, ".webp");
				const result = spawnSync("cwebp", ["-quiet", "-lossless", "-z", "9", png, "-o", webp], { stdio: "inherit" });
				if (result.error || result.status !== 0) throw new Error("PNG optimization failed: " + path.relative(output, png));
				const originalSize = fs.statSync(png).size;
				const webpSize = fs.statSync(webp).size;
				if (webpSize < originalSize) {
					const relative = path.relative(output, png).split(path.sep).join("/");
					replacements.set(relative, relative.replace(/\.png$/i, ".webp"));
					saved += originalSize - webpSize;
					fs.rmSync(png);
				} else {
					fs.rmSync(webp);
				}
			}
			if (replacements.size) {
				for (const file of ["index.html", "posts/registry.js", ...posts.map((post) => "posts/" + post.slug + "/index.html")]) {
					const target = path.join(output, file);
					let html = fs.readFileSync(target, "utf8");
					for (const [from, to] of replacements) html = html.replaceAll(from, to);
					fs.writeFileSync(target, html);
				}
			}
			console.log("Lossless WebP conversion saved " + saved + " bytes across " + replacements.size + " PNG image(s)");
		}
		const minified = await minifyExport(output);
		console.log("Minified " + minified.files + " HTML, CSS, and JavaScript files; saved " + minified.saved + " bytes");
		console.log(posts.length + " published articles exported to dist/blog");
	}
	exportSite().catch((error) => {
		console.error(error.stack || error);
		process.exitCode = 1;
	});
} else {
	console.log(posts.length + " published articles validated");
}
