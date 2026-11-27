(function (root) {
	"use strict";

	const blogPath = "/blog/";
	const postUrl = (post) => blogPath + "posts/" + encodeURIComponent(post.slug) + "/";
	const coverUrl = (post) => postUrl(post) + encodeURIComponent(post.image);
	const latestFirst = (left, right) => right.isoDate.localeCompare(left.isoDate);
	const dateFormat = new Intl.DateTimeFormat("fa-IR", { dateStyle: "long", timeZone: "UTC" });
	const escapeHtml = (value) => String(value ?? "").replace(/[&<>"']/g, (char) =>
		({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]
	);

	function normalize(value) {
		return String(value ?? "").normalize("NFKC").toLowerCase()
			.replace(/[يى]/gu, "ی").replace(/ك/gu, "ک")
			.replace(/[٠-٩۰-۹]/gu, (digit) => String(digit.codePointAt(0) & 15))
			.replace(/[\u0640\u064b-\u065f\u0670\u200e\u200f\u061c]/gu, "")
			.replace(/[\u200c\u200d\s-]+/gu, " ").trim();
	}

	function search(posts, value) {
		const query = normalize(value).replace(/ /g, "");
		if (!query) return posts.slice().sort(latestFirst);
		return posts.map((post) => {
			const title = normalize(post.title).replace(/ /g, "");
			const secondary = [post.category, post.slug, post.excerpt]
				.map((field) => normalize(field).replace(/ /g, ""));
			const score = title === query ? 4 : title.startsWith(query) ? 3 :
				title.includes(query) ? 2 : secondary.some((field) => field.includes(query)) ? 1 : 0;
			return { post, score };
		}).filter(({ score }) => score).sort((left, right) =>
			right.score - left.score || latestFirst(left.post, right.post)
		).map(({ post }) => post);
	}

	function renderCard(post, index, heading = "h3") {
		const variant = ["green", "purple", "teal", "rose"][index % 4];
		const badge = index % 2 ? "purple" : "green";
		const date = dateFormat.format(new Date(post.isoDate));
		return [
			'<article class="post-card card--' + variant + '">',
			'<span class="post-card__color-bar" aria-hidden="true"></span>',
			post.image ? '<img class="post-card__image" src="' + escapeHtml(coverUrl(post)) +
				'" alt=""' + (index === 0 ? "" : ' loading="lazy"') + ' decoding="async">' : "",
			'<div class="post-card__body"><span class="badge badge--' + badge + '">' + escapeHtml(post.category) + '</span>',
			'<' + heading + ' class="post-card__title"><a href="' + escapeHtml(postUrl(post)) + '">' +
				escapeHtml(post.title) + '</a></' + heading + '>',
			'<p class="post-card__excerpt">' + escapeHtml(post.excerpt) + '</p></div>',
			'<footer class="post-card__footer"><time class="post-card__date" datetime="' + escapeHtml(post.isoDate) + '">' +
				escapeHtml(date) + '</time><span class="post-card__readtime">' + escapeHtml(post.readTime) + '</span></footer>',
			'</article>',
		].join("");
	}

	const api = { blogPath, postUrl, coverUrl, escapeHtml, latestFirst, normalize, search, renderCard };
	if (typeof module === "object" && module.exports) module.exports = api;
	else root.Blog = api;
})(typeof window === "undefined" ? null : window);
