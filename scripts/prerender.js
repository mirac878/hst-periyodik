// Her sayfanin basligini, aciklamasini ve metnini derleme sirasinda hazir HTML olarak yazar.
// Boylece Google ve yapay zeka tarayicilari JavaScript calistirmadan icerigi gorur.
// Tarayicida React acilinca bu icerigin yerini normal site alir.
import fs from 'node:fs';
import path from 'node:path';

const SITE = 'https://www.hstperiyodik.com';
const NAME = 'HST Periyodik Mühendislik Hizmetleri';
const TABLES = ['services', 'contact_info', 'faq_items', 'about_content', 'city_pages', 'city_service_pages', 'blogs'];

const esc = (v) => String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const paras = (v) => String(v ?? '').split(/\r?\n\s*\r?\n/).filter((p) => p.trim()).map((p) => `<p>${esc(p.trim())}</p>`).join('');
const plain = (v) => String(v ?? '').replace(/<(script|style)[\s\S]*?<\/\1>/gi, ' ').replace(/<\/(p|h[1-6]|li|div)>|<br\s*\/?>/gi, '\n\n').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&');
const link = (to, text) => `<a href="${esc(to)}">${esc(text)}</a>`;
const list = (items) => (items.length ? `<ul>${items.map((i) => `<li>${i}</li>`).join('')}</ul>` : '');

async function loadData(url, key) {
  const data = {};
  for (const table of TABLES) {
    const res = await fetch(`${url}/rest/v1/${table}?select=*`, { headers: { apikey: key, Authorization: `Bearer ${key}` } });
    if (!res.ok) throw new Error(`${table}: HTTP ${res.status}`);
    data[table] = (await res.json()).filter((r) => r.is_active !== false && r.published !== false)
      .sort((a, b) => (a.order_index ?? 0) - (b.order_index ?? 0));
  }
  return data;
}

function buildPages(d) {
  const contact = d.contact_info[0] || {};
  const business = {
    '@context': 'https://schema.org', '@type': 'LocalBusiness', '@id': `${SITE}/#isletme`, name: NAME, url: SITE,
    logo: `${SITE}/favicon.png`, image: `${SITE}/logo.png`, telephone: contact.phone, email: contact.email,
    address: { '@type': 'PostalAddress', streetAddress: contact.address, addressLocality: 'Kastamonu', addressCountry: 'TR' },
    areaServed: { '@type': 'Country', name: 'Türkiye' }
  };
  const crumbs = (items) => ({
    '@context': 'https://schema.org', '@type': 'BreadcrumbList',
    itemListElement: [['Ana Sayfa', '/'], ...items].map(([name, to], i) => ({ '@type': 'ListItem', position: i + 1, name, item: SITE + (to === '/' ? '' : to) }))
  });
  const service = (name, description, city, type) => ({
    '@context': 'https://schema.org', '@type': 'Service', name, description, serviceType: type,
    areaServed: { '@type': 'City', name: city }, provider: { '@id': `${SITE}/#isletme`, '@type': 'LocalBusiness', name: NAME, url: SITE }
  });
  const contactHtml = `<h2>İletişim</h2><p>${[contact.phone, contact.email, contact.address].filter(Boolean).map(esc).join('<br>')}</p>`;
  const servicesHtml = d.services.map((s) => `<h3>${esc(s.title)}</h3><p>${esc(s.description)}</p>`).join('');
  const about = d.about_content.find((a) => a.key === 'main_text')?.value;
  const cityLinks = d.city_pages.map((c) => link(`/periyodik-kontrol/${c.slug}`, c.hero_title || `${c.city_name} Periyodik Kontrol`));
  const blogLinks = d.blogs.map((b) => link(`/blog/${b.slug}`, b.title));

  const pages = [
    { path: '/', title: 'Periyodik Kontrol ve Raf Statik Analizi | HST Periyodik Kastamonu',
      description: 'HST Periyodik Mühendislik Hizmetleri; periyodik kontrol, patlamadan korunma dokümanı, endüstriyel raf statik analizi ve ortam ölçümleri alanlarında Kastamonu merkezli olarak Türkiye genelinde hizmet verir.',
      schema: [business, ...(d.faq_items.length ? [{ '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: d.faq_items.map((f) => ({ '@type': 'Question', name: f.question, acceptedAnswer: { '@type': 'Answer', text: f.answer } })) }] : [])],
      body: `<h1>Periyodik Kontrol ve Mühendislik Hizmetleri</h1><h2>Sunduğumuz Hizmetler</h2>${servicesHtml}<h2>Güncel Makaleler</h2>${list(blogLinks)}<h2>Hizmet Verdiğimiz İller</h2>${list(cityLinks)}<h2>Sıkça Sorulan Sorular</h2>${d.faq_items.map((f) => `<h3>${esc(f.question)}</h3><p>${esc(f.answer)}</p>`).join('')}` },
    { path: '/hizmetler', title: 'Hizmetlerimiz | HST Periyodik', description: 'Periyodik kontrol, patlamadan korunma dokümanı, endüstriyel raf statik analizi, ortam ölçümleri ve diğer mühendislik hizmetlerimizi inceleyin.', body: `<h1>Tüm Hizmetlerimiz</h1>${servicesHtml}` },
    { path: '/hizmet-bolgeleri', title: 'Hizmet Bölgeleri | HST Periyodik', description: 'Türkiye genelinde hizmet verdiğimiz illere özel periyodik kontrol sayfalarını inceleyin.', body: `<h1>İllere Özel Hizmet Sayfaları</h1>${list(cityLinks)}<h2>İl ve hizmet sayfaları</h2>${list(d.city_service_pages.map((p) => link(`/hizmet-bolgeleri/${p.city_slug}/${p.service_key}`, p.hero_title)))}` },
    { path: '/hakkimizda', title: 'Hakkımızda | HST Periyodik', description: "HST Periyodik Mühendislik Hizmetleri'nin tecrübesi, yaklaşımı ve Türkiye genelindeki hizmet ağı hakkında bilgi alın.", body: `<h1>Firmamız</h1>${paras(about)}` },
    { path: '/referanslar', title: 'Referanslarımız | HST Periyodik', description: "HST Periyodik'in hizmet verdiği firmaları ve referanslarını inceleyin.", body: '<h1>Hizmet Verdiğimiz Firmalar</h1>' },
    { path: '/blog', title: 'Blog | HST Periyodik', description: 'Periyodik kontrol, raf analizi, patlamadan korunma ve ortam ölçümleri hakkında güncel makalelerimizi okuyun.', body: `<h1>Blog</h1>${list(blogLinks)}` },
    { path: '/teklif-hesapla', title: 'Teklif Hesapla | HST Periyodik', description: 'Online teklif sihirbazı ile ihtiyaç duyduğunuz periyodik kontrol ve mühendislik hizmetleri için hızlı fiyat aralığı görün.', body: '<h1>Online Teklif Sihirbazı</h1><p>Hizmetleri seçin, anında tahmini fiyat aralığı görün.</p>' },
    { path: '/iletisim', title: 'İletişim | HST Periyodik', description: 'HST Periyodik Mühendislik Hizmetleri ile telefon, e-posta veya WhatsApp üzerinden iletişime geçin.', schema: [business], body: '<h1>Bize Ulaşın</h1>' }
  ];

  for (const c of d.city_pages) {
    const to = `/periyodik-kontrol/${c.slug}`;
    const own = d.city_service_pages.filter((p) => p.city_slug === c.slug);
    pages.push({ path: to, title: c.meta_title || `${c.city_name} Periyodik Kontrol Hizmetleri | HST Periyodik`, description: c.meta_description || c.hero_subtitle, image: c.image_url,
      schema: [service(c.hero_title, c.meta_description, c.city_name, 'Periyodik kontrol, endüstriyel raf statik analizi, ortam ölçümleri ve patlamadan korunma dokümanı'), crumbs([['Hizmet Bölgeleri', '/hizmet-bolgeleri'], [c.city_name, to]])],
      body: `<h1>${esc(c.hero_title)}</h1><p>${esc(c.hero_subtitle)}</p>${paras(c.content)}${own.length ? `<h2>${esc(c.services_intro || `${c.city_name} hizmetlerimiz`)}</h2>${list(own.map((p) => link(`/hizmet-bolgeleri/${p.city_slug}/${p.service_key}`, p.hero_title)))}` : ''}` });
  }
  for (const p of d.city_service_pages) {
    const to = `/hizmet-bolgeleri/${p.city_slug}/${p.service_key}`;
    pages.push({ path: to, title: p.meta_title || `${p.hero_title} | HST Periyodik`, description: p.meta_description || p.hero_subtitle, image: p.image_url,
      schema: [service(p.hero_title, p.meta_description, p.city_name, p.service_name), crumbs([['Hizmet Bölgeleri', '/hizmet-bolgeleri'], [p.city_name, `/periyodik-kontrol/${p.city_slug}`], [p.service_name, to]])],
      body: `<h1>${esc(p.hero_title)}</h1><p>${esc(p.hero_subtitle)}</p>${paras(p.content)}<p>${link(`/periyodik-kontrol/${p.city_slug}`, `${p.city_name} periyodik kontrol hizmetleri`)}</p>` });
  }
  for (const b of d.blogs) {
    pages.push({ path: `/blog/${b.slug}`, title: `${b.title} | HST Periyodik`, description: b.excerpt, image: b.cover_image, type: 'article',
      schema: [{ '@context': 'https://schema.org', '@type': 'Article', headline: b.title, description: b.excerpt, image: b.cover_image || `${SITE}/logo.png`, datePublished: b.created_at, dateModified: b.updated_at || b.created_at, author: { '@type': 'Organization', name: 'HST Periyodik' }, publisher: { '@type': 'Organization', name: 'HST Periyodik', logo: { '@type': 'ImageObject', url: `${SITE}/favicon.png` } }, mainEntityOfPage: `${SITE}/blog/${b.slug}` }],
      body: `<h1>${esc(b.title)}</h1><p>${esc(b.excerpt)}</p>${paras(plain(b.content))}` });
  }
  const nav = [['/', 'Ana Sayfa'], ['/hizmetler', 'Hizmetler'], ['/hizmet-bolgeleri', 'İller'], ['/hakkimizda', 'Hakkımızda'], ['/referanslar', 'Referanslar'], ['/blog', 'Blog'], ['/teklif-hesapla', 'Teklif Al'], ['/iletisim', 'İletişim']].map(([to, t]) => link(to, t)).join(' · ');
  for (const p of pages) {
    p.html = `<div style="max-width:900px;margin:0 auto;padding:24px 20px;font-family:'Source Sans 3',system-ui,sans-serif;line-height:1.8;color:#1a2332"><nav>${nav}</nav><main>${p.body}</main><footer>${contactHtml}</footer></div>`;
  }
  return pages;
}

function render(shell, p) {
  const url = SITE + p.path;
  const image = p.image ? new URL(p.image, SITE).href : `${SITE}/logo.png`;
  const set = (html, re, value) => {
    if (!re.test(html)) throw new Error(`Sablonda bulunamadi: ${re}`);
    return html.replace(re, (_, a, b) => a + value + b);
  };
  let h = shell;
  h = set(h, /(<title>)[^<]*(<\/title>)/, esc(p.title));
  h = set(h, /(<meta name="description" content=")[^"]*(")/, esc(p.description));
  for (const k of ['property="og', 'name="twitter']) {
    h = set(h, new RegExp(`(<meta ${k}:title" content=")[^"]*(")`), esc(p.title));
    h = set(h, new RegExp(`(<meta ${k}:description" content=")[^"]*(")`), esc(p.description));
    h = set(h, new RegExp(`(<meta ${k}:image" content=")[^"]*(")`), esc(image));
  }
  h = set(h, /(<meta property="og:url" content=")[^"]*(")/, esc(url));
  const json = p.schema ? `<script type="application/ld+json" id="seo-schema">${JSON.stringify(p.schema).replace(/</g, '\\u003c')}</script>` : '';
  h = set(h, /()(<\/head>)/, `<link rel="canonical" href="${esc(url)}" />${json}`);
  return set(h, /(<div id="root">)(<\/div>)/, p.html);
}

export default function prerender(env) {
  let outDir = 'dist';
  return {
    name: 'hst-prerender',
    apply: 'build',
    configResolved(c) { outDir = path.resolve(c.root, c.build.outDir); },
    async closeBundle() {
      const shell = fs.readFileSync(path.join(outDir, 'index.html'), 'utf8');
      // Hazir sayfasi olmayan adresler (admin, yeni eklenen iller) bu bos sablonu kullanir.
      fs.writeFileSync(path.join(outDir, 'app.html'), shell);
      try {
        const pages = buildPages(await loadData(env.VITE_SUPABASE_URL, env.VITE_SUPABASE_ANON_KEY));
        const files = pages.map((p) => {
          if (!/^\/[a-z0-9\-/]*$/.test(p.path)) throw new Error(`Gecersiz adres: ${p.path}`);
          return [path.join(outDir, p.path, 'index.html'), render(shell, p)];
        });
        for (const [file, html] of files) { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, html); }
        console.log(`[prerender] ${files.length} sayfa hazirlandi`);
      } catch (e) {
        console.warn(`[prerender] atlandi, site normal calisir: ${e.message}`);
      }
    }
  };
}
