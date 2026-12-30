// Cloudflare Pages Function: the blog, at /blog and below.
//   /blog, /blog/tag/:tag   published posts, 20 to a page (?page=2)
//   /blog/:slug             one post
//   /blog/rss.xml           the latest 20 posts
// Posts are written in the admin panel, which stores each one as clean HTML, so little is left to do here (the free
// plan allows 10 ms of CPU time). Every query asks for published posts only.
interface Statement {
    bind(...values: unknown[]): Statement;
    all<T>(): Promise<{ results: T[] }>;
    first<T>(): Promise<T | null>;
}
interface Env {
    BLOG_DB: { prepare(sql: string): Statement };
    ASSETS: { fetch(url: URL): Promise<Response> };
}
interface Item { slug: string; title: string; summary: string; published_at: number; updated_at: number; tags: string | null }
interface Element {
    setAttribute(name: string, value: string): void;
    setInnerContent(content: string, options?: { html: boolean }): void;
    append(content: string, options?: { html: boolean }): void;
}
declare class HTMLRewriter {
    on(selector: string, handlers: { element(e: Element): void }): HTMLRewriter;
    transform(response: Response): Response;
}

const SITE = "https://safalkarki7.com.np";
const MEDIA = "https://media.safalkarki7.com.np";
const PER_PAGE = 20;
const ABOUT = "Notes by Safal Karki, AI security engineer in Nepal.";
const COLUMNS =
    "slug, title, summary, published_at, updated_at, (SELECT group_concat(tag) FROM post_tags t WHERE t.post_id = p.id) tags";

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
// XML does not allow most control characters, even escaped
// eslint-disable-next-line no-control-regex
const xml = (s: string) => esc(s.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, ""));
const iso = (t: number) => new Date(t * 1000).toISOString();
const day = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Kathmandu", day: "numeric", month: "long", year: "numeric" });

const meta = (p: Item) => `<p class="meta"><time datetime="${iso(p.published_at)}">${day.format(p.published_at * 1000)}</time>${(p.tags ?? "")
    .split(",").filter(Boolean).sort().map((t) => `<a href="/blog/tag/${esc(t)}">${esc(t)}</a>`).join("")}</p>`;

interface Page { title: string; description: string; path: string; body: string; status?: number; article?: Item }

async function render(url: URL, env: Env, page: Page): Promise<Response> {
    const nonce = crypto.randomUUID();
    const status = page.status ?? 200;
    const { article } = page;
    // Built by Vite from blog/shell.html, so the links to styles and scripts are current
    const shell = await env.ASSETS.fetch(new URL("/blog/shell", url));
    if (!shell.ok) throw new Error(`blog shell: ${shell.status}`);
    const property = (name: string, value: string) => `<meta property="${name}" content="${esc(value)}">`;
    const head = status !== 200 ? '<meta name="robots" content="noindex">' : `<link rel="canonical" href="${SITE}${esc(page.path)}">`
        + property("og:url", SITE + page.path) + property("og:type", article ? "article" : "website")
        + property("og:title", page.title) + property("og:description", page.description)
        + '<meta name="twitter:card" content="summary_large_image">'
        + (article ? property("article:published_time", iso(article.published_at)) + property("article:modified_time", iso(article.updated_at)) : "");
    const filled = new HTMLRewriter()
        .on("title", { element: (e) => e.setInnerContent(`${page.title}, Safal Karki`) })
        .on('meta[name="description"]', { element: (e) => e.setAttribute("content", page.description) })
        .on("head", { element: (e) => e.append(head, { html: true }) })
        .on("script", { element: (e) => e.setAttribute("nonce", nonce) })
        .on("main", { element: (e) => e.setInnerContent(page.body, { html: true }) })
        .transform(new Response(shell.body));
    return new Response(filled.body, {
        status,
        headers: {
            "Content-Type": "text/html; charset=utf-8",
            "Cache-Control": status === 200 ? "public, max-age=60" : "no-store",
            "Content-Security-Policy": [
                "default-src 'none'", `script-src 'self' 'nonce-${nonce}'`, "style-src 'self' https://fonts.googleapis.com",
                "font-src https://fonts.gstatic.com", `img-src 'self' ${MEDIA}`, "connect-src 'self'",
                "base-uri 'none'", "form-action 'none'", "frame-ancestors 'none'",
            ].join("; "),
            "X-Content-Type-Options": "nosniff",
            "Referrer-Policy": "strict-origin-when-cross-origin",
        },
    });
}

const missing = (url: URL, env: Env) => render(url, env, {
    title: "Page not found", description: ABOUT, path: "/blog", status: 404,
    body: '<h1>Page not found</h1><p class="lead">There is no post at this address. <a href="/blog">See all posts</a></p>',
});

async function list(url: URL, env: Env, tag: string | null): Promise<Response> {
    const asked = url.searchParams.get("page") ?? "1";
    const n = /^[1-9]\d{0,3}$/.test(asked) ? Number(asked) : 0;
    if (!n) return missing(url, env);
    // One more than fits, to know whether there is a next page
    const where = tag === null ? "" : "AND id IN (SELECT post_id FROM post_tags WHERE tag = ?)";
    const { results } = await env.BLOG_DB
        .prepare(`SELECT ${COLUMNS} FROM posts p WHERE status = 'published' ${where} ORDER BY published_at DESC, id DESC LIMIT ? OFFSET ?`)
        .bind(...(tag === null ? [] : [tag]), PER_PAGE + 1, (n - 1) * PER_PAGE).all<Item>();
    if (!results.length && (tag !== null || n > 1)) return missing(url, env);
    const base = tag === null ? "/blog" : `/blog/tag/${tag}`;
    const at = (i: number) => (i === 1 ? base : `${base}?page=${i}`);
    const items = results.slice(0, PER_PAGE).map((p) => `<li><h2><a href="/blog/${esc(p.slug)}">${esc(p.title)}</a></h2>${p.summary ? `<p>${esc(p.summary)}</p>` : ""}${meta(p)}</li>`);
    const links = (n > 1 ? `<a href="${at(n - 1)}" rel="prev">Newer posts</a>` : "<span></span>")
        + (results.length > PER_PAGE ? `<a href="${at(n + 1)}" rel="next">Older posts</a>` : "");
    return render(url, env, {
        title: tag === null ? "Blog" : `Posts about ${tag}`, description: ABOUT, path: at(n),
        body: `<h1>${tag === null ? "Blog" : `Posts about ${esc(tag)}`}</h1><p class="lead">${tag === null ? ABOUT : '<a href="/blog">See all posts</a>'}</p>`
            + (items.length ? `<ol class="posts">${items.join("")}</ol>` : '<p class="posts">Nothing published yet.</p>')
            + (n > 1 || results.length > PER_PAGE ? `<nav class="pages" aria-label="Pages">${links}</nav>` : ""),
    });
}

async function post(url: URL, env: Env, slug: string): Promise<Response> {
    const p = await env.BLOG_DB.prepare(`SELECT ${COLUMNS}, html FROM posts p WHERE slug = ? AND status = 'published'`).bind(slug).first<Item & { html: string }>();
    if (!p) return missing(url, env);
    return render(url, env, {
        title: p.title, description: p.summary || ABOUT, path: `/blog/${p.slug}`, article: p,
        body: `<article><h1>${esc(p.title)}</h1>${p.summary ? `<p class="lead">${esc(p.summary)}</p>` : ""}${meta(p)}<div class="prose">${p.html}</div></article>`,
    });
}

async function rss(env: Env): Promise<Response> {
    const { results } = await env.BLOG_DB.prepare(`SELECT ${COLUMNS} FROM posts p WHERE status = 'published' ORDER BY published_at DESC, id DESC LIMIT ?`).bind(PER_PAGE).all<Item>();
    const items = results.map((p) => {
        const link = `${SITE}/blog/${p.slug}`;
        return `<item><title>${xml(p.title)}</title><link>${link}</link><guid>${link}</guid><pubDate>${new Date(p.published_at * 1000).toUTCString()}</pubDate><description>${xml(p.summary)}</description></item>`;
    });
    return new Response(
        `<?xml version="1.0" encoding="UTF-8"?>\n<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom"><channel><title>Safal Karki, blog</title><link>${SITE}/blog</link><description>${ABOUT}</description><language>en</language><atom:link href="${SITE}/blog/rss.xml" rel="self" type="application/rss+xml"/>${items.join("")}</channel></rss>`,
        { headers: { "Content-Type": "application/rss+xml; charset=utf-8", "Cache-Control": "public, max-age=600", "X-Content-Type-Options": "nosniff" } },
    );
}

export const onRequest = async ({ request, env }: { request: Request; env: Env }): Promise<Response> => {
    if (request.method !== "GET" && request.method !== "HEAD") return new Response("Method not allowed", { status: 405, headers: { Allow: "GET, HEAD" } });
    const url = new URL(request.url);
    const path = url.pathname;
    if (path.length > 1 && path.endsWith("/")) return new Response(null, { status: 301, headers: { Location: path.replace(/\/+$/, "") + url.search } });
    try {
        if (path === "/blog") return await list(url, env, null);
        if (path === "/blog/rss.xml") return await rss(env);
        const m = /^\/blog\/(tag\/)?([a-z0-9-]{1,80})$/.exec(path);
        if (!m) return await missing(url, env);
        return m[1] ? await list(url, env, m[2]) : await post(url, env, m[2]);
    } catch (e) {
        // Most likely the daily free limit of the database, which resets at 00:00 UTC
        console.error("blog", (e as Error).stack ?? e);
        return new Response("The blog is not available right now. Please try again later.", {
            status: 503, headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store", "Retry-After": "3600" },
        });
    }
};
