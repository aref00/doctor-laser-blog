# Doctor Laser blog: UI/UX and SEO release checklist

The repository changes below are implemented. Keep the release checks open until they have been verified on the target host or with the relevant browser tools.

- [x] **Mobile navigation and 404 recovery:** One shared menu controller manages visibility, keyboard dismissal and focus recovery. The 404 search form submits directly to the blog search page.
- [x] **Publishing and indexing rules:** Export only the 25 articles in the published registry. Keep the unlisted clinic screens article and the draft translation out of the export; the template and reference copies are also excluded. Internal search is marked `noindex` and omitted from the sitemap.
- [x] **Static article discovery:** Generate the homepage and sitemap from one registry. The index works without JavaScript and links to each published article.
- [x] **Article metadata:** Generate canonical URLs, unique title and description tags, social metadata, and breadcrumb schema. Validate publication dates and covers. Emit `lastmod` only when a content modification date is provided.
- [x] **Persian search:** Match Arabic and Persian letter and digit variants and half-spaces. Search excerpts, prioritize title matches, keep shareable URLs, and announce result counts and empty states.
- [x] **Keyboard and reading improvements:** Add skip links, focus styles and a single link per card. Group the index by reader intent, add related reading to each article and add a contents list to the software selection guide.
- [x] **Image layout and loading:** Reserve cover space on cards, add dimensions to article images where detected, and allow the first image on each article to load without lazy loading.
- [x] **Publishing workflow:** Document the allowlisted export and add a preflight for missing assets, metadata drift, and sitemap drift. See [Readme.md](Readme.md).

## Remaining release checks

- [ ] **Host:** Deploy `dist/blog/` under `/blog/`. Configure a real HTTP 404 response with the recovery page and verify it on a nested missing URL. Check that all sitemap URLs return 200, canonical URL variants redirect as intended, and root robots rules allow crawlers to read the search page's `noindex`.
- [ ] **Accessibility:** Complete a screen reader and contrast pass on home, search, 404 and representative articles; confirm 320 CSS px reflow and keyboard operation through the responsive menu.
- [ ] **Images and performance:** Compare mobile Lighthouse measurements on equivalent pre-change and current pages. Verify which image is LCP and add smaller responsive variants where transfer size affects the result.
- [ ] **Indexing and previews:** Run Rich Results and social preview checks on deployed pages; confirm sitemap discovery and sample indexing in Search Console.
- [ ] **Editorial:** Confirm publication rights and review status before admitting the draft translation or unlisted article. Verify health-content bylines and review dates with the editorial team.
