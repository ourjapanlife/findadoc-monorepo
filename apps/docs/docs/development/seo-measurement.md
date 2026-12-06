# Measuring Search

Find a Doc's search performance is in [Google Search Console](https://search.google.com/search-console), on the property for `https://www.findadoc.jp`. Ask a maintainer for access. Do not share exports outside the team: they can hold search queries.

## Before a Search Change Ships

Record a baseline first, so the change can be measured:

1. **Performance → Search results**, last 3 months. Export the queries and pages.
2. **Indexing → Pages**. Note the indexed count for the whole site. The report cannot filter by path, so for each of `/clinic/`, `/doctor/`, and `/tokyo/`, filter **Performance** with **Page → URLs containing** and note how many pages had impressions. Check a few of those pages with **URL inspection**.
3. **Sitemaps**. Note discovered URLs for `/sitemap.xml`.

Keep the numbers with the pull request or issue that ships the change, with the date. Compare the same views four and eight weeks later. Search results move slowly, and one week says little.

## Target Queries

Filter **Performance** by these queries, one at a time or with a regex filter, and note clicks, impressions, and average position:

- english speaking doctor tokyo
- english speaking dentist tokyo
- english speaking psychiatrist japan
- english speaking therapist tokyo
- english speaking pediatrician tokyo
- english speaking gynecologist tokyo
- english speaking dermatologist tokyo
- english speaking doctor osaka
- english speaking doctor yokohama
- english speaking doctor kyoto
- english speaking doctor fukuoka
- english speaking clinic japan
- foreign friendly clinic tokyo
- female doctor tokyo english
- chinese speaking doctor tokyo
- korean speaking doctor tokyo
- vietnamese speaking doctor japan
- japanese health insurance clinic english
- bringing medicine to japan
- 外国人対応 クリニック

Add a query when a new page targets it, and keep the list here so everyone measures the same thing.

## What the Site Does for Search

The directory pages, facets, sitemap, hreflang, and structured data are described in `AGENTS.md` in the repository root (sections Directory HTML, Search filters, and Insurance). Read those before changing a page's title, URL, or locales.
