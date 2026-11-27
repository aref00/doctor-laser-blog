(function () {
	"use strict";

	const input = document.getElementById("search-input");
	const clear = document.getElementById("search-clear");
	const grid = document.getElementById("posts-grid");
	const status = document.getElementById("search-status");
	const number = new Intl.NumberFormat("fa-IR");
	let timer;

	function render() {
		const query = window.Blog?.normalize(input.value);
		clear.hidden = input.value === "";
		grid.replaceChildren();
		if (!window.Blog || !Array.isArray(window.POSTS)) {
			status.textContent = "جستجو فعلاً در دسترس نیست. از پیوند پایین برای مرور مقالات استفاده کنید.";
			return;
		}
		const posts = window.Blog.search(window.POSTS, input.value);
		status.textContent = posts.length
			? number.format(posts.length) + (query ? " نتیجه" : " مقاله")
			: query ? "مقاله‌ای پیدا نشد. عبارت کوتاه‌تر یا املای دیگری را امتحان کنید."
				: "هنوز مقاله‌ای برای نمایش وجود ندارد.";
		grid.innerHTML = posts.map((post, index) => window.Blog.renderCard(post, index)).join("");
	}

	function update() {
		const url = new URL(window.location.href);
		const query = input.value.trim();
		if (query) url.searchParams.set("search", query);
		else url.searchParams.delete("search");
		window.history.replaceState(null, "", url);
		render();
	}

	function restore() {
		clearTimeout(timer);
		input.value = new URLSearchParams(window.location.search).get("search") ?? "";
		render();
	}

	input.addEventListener("input", () => {
		clearTimeout(timer);
		timer = setTimeout(update, 160);
	});
	clear.addEventListener("click", () => {
		clearTimeout(timer);
		input.value = "";
		input.focus();
		update();
	});
	window.addEventListener("popstate", restore);
	restore();
})();
