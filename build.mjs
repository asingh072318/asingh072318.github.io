// Builds dist/index.html from content/*.json and the blog RSS feeds. No dependencies: `node build.mjs`.
// If a feed cannot be fetched, the last good copy in content/posts.cache.json is used, so a build never loses posts.
import { readFile, writeFile, mkdir, cp } from 'node:fs/promises';

const read = async (p) => JSON.parse(await readFile(new URL(p, import.meta.url), 'utf8'));
const site = await read('./content/site.json');
const postCfg = await read('./content/posts.json');
const css = await readFile(new URL('./src/style.css', import.meta.url), 'utf8');
const demo = await readFile(new URL('./src/demo.js', import.meta.url), 'utf8');

const escHtml = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
// House style applies to every displayed string, including text that arrives from RSS.
const house = (s) => String(s ?? '').replace(/\bAERMES\b|\bAermes\b/g, 'aermes').replace(/\s*—\s*/g, ', ');
const esc = (s) => escHtml(house(s));
// Only http(s) and mailto links are rendered; anything else becomes "#".
const safeUrl = (u) => (/^(https?:\/\/|mailto:)/i.test(String(u ?? '').trim()) ? escHtml(String(u).trim()) : '#');
const decode = (s) => s
  .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
  .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(+d))
  .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&');
const unxml = (s) => decode(s.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
const tag = (xml, name) => { const m = xml.match(new RegExp(`<${name}[^>]*>([\\s\\S]*?)</${name}>`)); return m ? unxml(m[1]) : ''; };

// Feed posts are merged with the committed cache by URL, so a feed outage or a shortened feed never drops a post.
async function fetchFeeds() {
  const cacheUrl = new URL('./content/posts.cache.json', import.meta.url);
  let cache = [];
  try { cache = JSON.parse(await readFile(cacheUrl, 'utf8')); } catch {}
  const byUrl = new Map(cache.map((p) => [p.url, p]));
  for (const feed of site.feeds) {
    try {
      const res = await fetch(feed, { signal: AbortSignal.timeout(10000) });
      if (!res.ok) throw new Error(res.status);
      const xml = await res.text();
      for (const item of xml.match(/<item>[\s\S]*?<\/item>/g) ?? []) {
        const url = tag(item, 'link'), title = tag(item, 'title'), d = new Date(tag(item, 'pubDate'));
        if (!url || !title || Number.isNaN(d.getTime())) { console.warn(`skipped a feed item without url, title or date: ${title || url}`); continue; }
        byUrl.set(url, { title, url, date: d.toISOString(), summary: tag(item, 'description') });
      }
    } catch (e) { console.warn(`feed failed, using cache: ${feed} (${e.message})`); }
  }
  const posts = [...byUrl.values()];
  if (!posts.length) throw new Error('no posts from feeds or cache; refusing to build an empty writing list');
  await writeFile(cacheUrl, JSON.stringify(posts, null, 2) + '\n');
  return posts;
}


function chartSvg(c) {
  const rowH = 34, labelW = 150, barW = 330, top = 8;
  const h = top + c.bars.length * rowH;
  const rows = c.bars.map((b, i) => {
    const y = top + i * rowH, w = Math.round((b.value / c.max) * barW);
    return `<text x="0" y="${y + 17}" class="cl">${esc(b.label)}</text><rect x="${labelW}" y="${y + 4}" width="${w}" height="20" rx="3" class="${b.muted ? 'cb muted' : 'cb'}"></rect><text x="${labelW + w + 8}" y="${y + 19}" class="cv">${esc(b.value)}</text>`;
  }).join('');
  return `<figure class="chart"><figcaption class="meta">${esc(c.title)}</figcaption><svg viewBox="0 0 ${labelW + barW + 40} ${h}" role="img" aria-label="${esc(c.title)}: ${c.bars.map((b) => `${esc(b.label)} ${esc(b.value)}`).join(', ')}">${rows}</svg>${c.note ? `<p class="meta">${esc(c.note)}</p>` : ''}</figure>`;
}
const figure = (m, cap) => `<figure class="fig${m.light ? ' light' : ''}"><img src="${escHtml(m.src)}" alt="${esc(m.alt)}" width="${m.width}" height="${m.height}" loading="lazy" decoding="async">${cap ? `<figcaption class="meta">${esc(cap)}</figcaption>` : ''}</figure>`;

const fmtDate = (iso) => new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
const posts = [...(await fetchFeeds()), ...postCfg.extra]
  .map((p) => ({ ...p, title: postCfg.titles?.[p.url] ?? p.title, summary: postCfg.summaries[p.url] ?? p.summary }))
  .sort((a, b) => b.date.localeCompare(a.date));
const featured = posts.find((p) => p.url === postCfg.featured) ?? posts[0];
const rest = posts.filter((p) => p !== featured);

const body = `
<main>
  <header>
    <span class="meta">${esc(site.url.replace('https://', ''))}</span>
    <nav aria-label="Sections"><a href="#writing">Writing</a><a href="#work">Work</a><a href="#contact">Contact</a></nav>
  </header>

  <section class="intro" id="top">
    <div class="who">${site.photo ? `<img src="${escHtml(site.photo)}" alt="${esc(site.name)}" width="72" height="72">` : ''}<h1>${esc(site.name)}</h1></div>
    <p class="lede">${esc(site.lede)}</p>
    ${site.introLinks?.length ? `<p class="links">${site.introLinks.map((l) => `<a href="${safeUrl(l.href)}">${esc(l.text)}</a>`).join('')}</p>` : ''}
    ${site.currently ? `<p class="now"><b>Currently:</b> ${esc(site.currently.text)} <span class="meta">(${esc(site.currently.updated)})</span></p>` : ''}
  </section>

  <section aria-labelledby="stories-h">
    <h2 id="stories-h">Three stories</h2>
    <div class="stories">
      ${site.stories.map((s) => `<article class="story"><h3>${esc(s.title)}</h3><p>${esc(s.body)}</p>${s.chart ? chartSvg(s.chart) : ''}${s.media ? figure(s.media, s.media.caption) : ''}${s.link ? `<a href="${safeUrl(s.link)}">Read more</a>` : ''}</article>`).join('\n      ')}
    </div>
  </section>

  <section aria-labelledby="demo-h">
    <h2 id="demo-h">How 34 photos become 3 trips</h2>
    <div class="exhibit">
      <div id="demo"><p class="rule">This worked example needs JavaScript. The rules: drop screenshots and near-duplicates, drop photos within 60 km of home, start a new trip after more than 2 days or a 200 km jump, and drop groups with fewer than 3 photos.</p></div>
      <p class="fine">A simplified example with labelled photos. In the app, CLIP runs on the phone to spot screenshots and near-duplicates. <a href="https://blog.aermes.ai/blog/on-device-clip-camera-roll-trips/">The full pipeline</a></p>
    </div>
  </section>

  <section id="writing" aria-labelledby="writing-h">
    <h2 id="writing-h">Writing</h2>
    ${featured ? `<div class="featured"><a href="${safeUrl(featured.url)}">${esc(featured.title)}</a><span class="meta">${fmtDate(featured.date)}</span>${featured.summary ? `<p>${esc(featured.summary)}</p>` : ''}</div>` : ''}
    <ul class="posts">
      ${rest.map((p) => `<li><a href="${safeUrl(p.url)}">${esc(p.title)}</a><div class="meta">${fmtDate(p.date)}</div>${p.summary ? `<p>${esc(p.summary)}</p>` : ''}</li>`).join('\n      ')}
    </ul>
    <p class="meta">Follow by ${site.feeds.map((f) => `<a href="${safeUrl(f)}">RSS</a>`).join(', ')}.</p>
  </section>

  <section id="work" aria-labelledby="work-h">
    <h2 id="work-h">Work</h2>
    <div class="jobs">
      ${site.work.map((j) => `<div class="job">
        <h3>${j.href ? `<a class="org" href="${safeUrl(j.href)}">${esc(j.org)}</a>` : esc(j.org)} <span class="meta">${esc(j.when)}</span></h3>
        <p class="role">${esc(j.role)}</p>
        <p>${esc(j.summary)}${j.link ? ` <a href="${safeUrl(j.link.href)}">${esc(j.link.text)}</a>.` : ''}</p>
        ${j.media?.length ? `<div class="shots">${j.media.map((m) => `<img src="${escHtml(m.src)}" alt="${esc(m.alt)}" width="${m.width}" height="${m.height}" loading="lazy" decoding="async">`).join('')}</div>${j.mediaCaption ? `<p class="meta">${esc(j.mediaCaption)}</p>` : ''}` : ''}
        <ul>${j.points.map((p) => `<li>${esc(p)}</li>`).join('')}</ul>
        ${j.links?.length ? `<p class="links small">${j.links.map((l) => `<a href="${safeUrl(l.href)}">${esc(l.text)}</a>`).join('')}</p>` : ''}
      </div>`).join('\n      ')}
      <p class="meta">${esc(site.education)}</p>
    </div>
  </section>

  <section aria-labelledby="build-h">
    <h2 id="build-h">Building on the side</h2>
    <ul class="build">
      ${site.building.map((b) => `<li><b>${b.href ? `<a href="${safeUrl(b.href)}">${esc(b.title)}</a>` : esc(b.title)}</b>. ${esc(b.note)}</li>`).join('\n      ')}
    </ul>
  </section>

  <section aria-labelledby="life-h">
    <h2 id="life-h">Off the clock</h2>
    <p>${esc(site.life)}</p>
  </section>

  <section id="contact" class="contact" aria-labelledby="contact-h">
    <h2 id="contact-h">Contact</h2>
    <p>${esc(site.contact.line)}</p>
    <div class="emails">${site.contact.emails.map((e) => `<p>${esc(e.label)}: <a class="addr" href="${safeUrl('mailto:' + e.address)}">${esc(e.address)}</a></p>`).join('')}</div>
    <p class="links">${site.contact.links.map((l) => `<a href="${safeUrl(l.href)}">${esc(l.text)}</a>`).join('')}</p>
  </section>

  <footer>Last built ${fmtDate(new Date().toISOString())}.</footer>
</main>`;

const head = `<title>${esc(site.name)}</title>
<meta name="description" content="${esc(site.description)}">
<meta property="og:title" content="${esc(site.name)}">
<meta property="og:description" content="${esc(site.description)}">
<meta property="og:url" content="${esc(site.url)}">
<meta property="og:type" content="website">
<meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="/favicon.ico" sizes="32x32">
<link rel="icon" type="image/png" href="/favicon-32.png">
<link rel="apple-touch-icon" href="/apple-touch-icon.png">
<link rel="manifest" href="/site.webmanifest">
<meta name="theme-color" content="#18241F">
<meta property="og:image" content="${esc(site.url)}/og.jpg">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="${esc(site.name)}, with his name and a one-line description">
<link rel="canonical" href="${safeUrl(site.url)}">
${site.feeds.map((f) => `<link rel="alternate" type="application/rss+xml" title="Writing" href="${safeUrl(f)}">`).join('\n')}
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Schibsted+Grotesk:wght@400;500;600;700&display=swap">
<style>
${css}</style>`;

const jsonLd = `<script type="application/ld+json">${JSON.stringify({ '@context': 'https://schema.org', '@type': 'Person', name: site.name, url: site.url, jobTitle: 'Software Engineer', sameAs: site.contact.links.map((l) => l.href) }).replace(/</g, '\\u003c')}</script>`;

await mkdir(new URL('./dist/', import.meta.url), { recursive: true });
// Images, icons and the manifest are served from the site root.
await cp(new URL('./assets/', import.meta.url), new URL('./dist/', import.meta.url), { recursive: true });
await writeFile(new URL('./dist/index.html', import.meta.url),
  `<!doctype html>\n<html lang="en">\n<head>\n<meta charset="utf-8">\n<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">\n${head}\n${jsonLd}\n</head>\n<body>${body}\n<script>\n${demo}</script>\n</body>\n</html>\n`);
// Fragment for previewing as a Claude artifact (the host adds doctype, head and body).
await writeFile(new URL('./dist/preview.html', import.meta.url),
  `${head.replace('<title>', '<meta name="claude:viewport-fit-sides" content="cover">\n<title>')}\n${body}\n<script>\n${demo}</script>\n`);
console.log(`built: ${posts.length} posts, featured "${featured?.title}"`);
