"use strict";

const toggle = document.getElementById("nav-toggle");
const menu = document.getElementById("nav-menu");

if (toggle && menu) {
	const mobile = window.matchMedia("(max-width: 767px)");
	const isOpen = () => toggle.getAttribute("aria-expanded") === "true";
	function setOpen(open) {
		toggle.setAttribute("aria-expanded", String(open));
		toggle.setAttribute("aria-label", open ? "بستن منوی ناوبری" : "باز کردن منوی ناوبری");
		toggle.classList.toggle("nav-toggle--open", open);
		menu.classList.toggle("nav__menu--open", open);
	}
	toggle.closest(".site-header").classList.add("site-header--interactive");
	toggle.addEventListener("click", () => setOpen(!isOpen()));
	document.addEventListener("click", (event) => {
		if (isOpen() && !toggle.contains(event.target) && !menu.contains(event.target)) setOpen(false);
	});
	document.addEventListener("keydown", (event) => {
		if (event.key === "Escape" && isOpen() && (menu.contains(event.target) || toggle === event.target)) {
			setOpen(false);
			toggle.focus();
		}
	});
	mobile.addEventListener("change", () => {
		if (mobile.matches && menu.contains(document.activeElement)) toggle.focus();
		setOpen(false);
	});
}
