// ==UserScript==
// @name         Books to Scrape - CSV Exporter
// @namespace    http://tampermonkey.net/
// @version      3.0
// @description  Extrai categorias e livros do books.toscrape.com e exporta como CSV com banner visual de progresso
// @author       Yan
// @match        https://books.toscrape.com/*
// @match        http://books.toscrape.com/*
// @match        https://www.books.toscrape.com/*
// @match        http://www.books.toscrape.com/*
// @include      *books.toscrape.com*
// @grant        GM_registerMenuCommand
// @run-at       document-idle
// ==/UserScript==

(function () {
    'use strict';

    // ========== BANNER VISUAL DE PROGRESSO ==========

    let bannerEl = null;

    function createBanner() {
        if (bannerEl) bannerEl.remove();

        bannerEl = document.createElement('div');
        bannerEl.id = 'scraper-banner';
        bannerEl.innerHTML = `
            <style>
                #scraper-banner {
                    position: fixed;
                    top: 0;
                    left: 0;
                    right: 0;
                    z-index: 99999;
                    background: linear-gradient(135deg, #1a1a2e 0%, #16213e 100%);
                    color: #fff;
                    font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
                    padding: 12px 20px;
                    display: flex;
                    align-items: center;
                    gap: 14px;
                    box-shadow: 0 4px 20px rgba(0,0,0,0.3);
                    font-size: 14px;
                    transition: all 0.3s ease;
                }
                #scraper-banner .spinner {
                    width: 20px;
                    height: 20px;
                    border: 3px solid rgba(255,255,255,0.2);
                    border-top-color: #00d4ff;
                    border-radius: 50%;
                    animation: spin 0.8s linear infinite;
                }
                @keyframes spin { to { transform: rotate(360deg); } }
                #scraper-banner .status { flex: 1; }
                #scraper-banner .status .title { font-weight: 600; margin-bottom: 2px; }
                #scraper-banner .status .detail { font-size: 12px; opacity: 0.7; }
                #scraper-banner .counter {
                    background: rgba(255,255,255,0.1);
                    padding: 6px 12px;
                    border-radius: 6px;
                    font-weight: 600;
                    font-size: 13px;
                    white-space: nowrap;
                }
                #scraper-banner .close-btn {
                    background: none;
                    border: none;
                    color: #fff;
                    font-size: 18px;
                    cursor: pointer;
                    opacity: 0.5;
                    padding: 4px 8px;
                    transition: opacity 0.2s;
                }
                #scraper-banner .close-btn:hover { opacity: 1; }
                #scraper-banner.success {
                    background: linear-gradient(135deg, #0f5132 0%, #198754 100%);
                }
                #scraper-banner.error {
                    background: linear-gradient(135deg, #842029 0%, #dc3545 100%);
                }
            </style>
            <div class="spinner"></div>
            <div class="status">
                <div class="title">Iniciando scraping...</div>
                <div class="detail"></div>
            </div>
            <div class="counter"></div>
            <button class="close-btn" title="Fechar">✕</button>
        `;
        document.body.prepend(bannerEl);

        bannerEl.querySelector('.close-btn').addEventListener('click', () => {
            bannerEl.remove();
            bannerEl = null;
        });
    }

    function updateBanner(title, detail, counter) {
        if (!bannerEl) return;
        if (title) bannerEl.querySelector('.status .title').textContent = title;
        if (detail !== undefined) bannerEl.querySelector('.status .detail').textContent = detail;
        if (counter !== undefined) bannerEl.querySelector('.counter').textContent = counter;
    }

    function setBannerSuccess(title, detail, counter) {
        if (!bannerEl) return;
        bannerEl.classList.add('success');
        bannerEl.querySelector('.spinner').style.display = 'none';
        updateBanner(title, detail, counter);
    }

    function setBannerError(title, detail) {
        if (!bannerEl) return;
        bannerEl.classList.add('error');
        bannerEl.querySelector('.spinner').style.display = 'none';
        updateBanner(title, detail, '');
    }

    // ========== UTILIDADES ==========

    function cleanText(text) {
        return (text || '').replace(/\s+/g, ' ').trim();
    }

    function toAbsoluteURL(href, base) {
        if (!href) return '';
        try {
            return new URL(href, base || window.location.href).href;
        } catch (e) {
            return href;
        }
    }

    const STAR_MAP = { one: 1, two: 2, three: 3, four: 4, five: 5 };

    function getRating(articleEl) {
        const p = articleEl.querySelector('p.star-rating');
        if (!p) return 0;
        for (const cls of p.classList) {
            const val = STAR_MAP[cls.toLowerCase()];
            if (val !== undefined) return val;
        }
        return 0;
    }

    function escapeCSV(value) {
        const str = String(value ?? '').trim();
        if (str.includes(',') || str.includes('"') || str.includes('\n')) {
            return '"' + str.replace(/"/g, '""') + '"';
        }
        return str;
    }

    function rowToCSV(fields) {
        return fields.map(escapeCSV).join(',');
    }

    function downloadCSV(filename, rows) {
        const BOM = '\uFEFF';
        const content = BOM + rows.join('\n');
        const blob = new Blob([content], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = filename;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
    }

    // ========== FETCH COM RETRY ==========

    async function fetchWithRetry(url, retries = 3, delay = 1000) {
        for (let attempt = 1; attempt <= retries; attempt++) {
            try {
                const response = await fetch(url);
                if (!response.ok) throw new Error(`HTTP ${response.status}`);
                return await response.text();
            } catch (error) {
                console.warn(`[Scraper] Tentativa ${attempt}/${retries} falhou para ${url}:`, error.message);
                if (attempt === retries) throw error;
                updateBanner(
                    `Tentativa ${attempt}/${retries} falhou, tentando novamente...`,
                    url, ''
                );
                await new Promise(r => setTimeout(r, delay * attempt));
            }
        }
    }

    // ========== EXTRAÇÃO DE CATEGORIAS ==========

    function scrapeCategories() {
        const currentUrl = window.location.href;
        const rows = [rowToCSV(['category_name', 'category_url', 'is_current_category'])];
        const categoryLinks = document.querySelectorAll('.side_categories > ul > li > ul > li > a');

        categoryLinks.forEach(link => {
            const name = cleanText(link.textContent);
            const url = toAbsoluteURL(link.getAttribute('href'));
            const isCurrent = currentUrl.startsWith(url) && !url.endsWith('/books_1/index.html')
                ? 'true'
                : 'false';
            rows.push(rowToCSV([name, url, isCurrent]));
        });

        return rows;
    }

    // ========== EXTRAÇÃO DE LIVROS ==========

    function extractBooksFromDoc(doc, categoryName, baseUrl) {
        const articles = doc.querySelectorAll('article.product_pod');
        const rows = [];

        articles.forEach(article => {
            const titleEl = article.querySelector('h3 a');
            const title = titleEl ? cleanText(titleEl.getAttribute('title') || titleEl.textContent) : '';
            const priceRaw = cleanText(article.querySelector('.price_color')?.textContent || '');
            const currencySymbol = priceRaw.replace(/[0-9.,]/g, '').trim() || '£';
            const CURRENCY_MAP = { '£': 'GBP', '$': 'USD', '€': 'EUR', '¥': 'JPY', 'R$': 'BRL' };
            const currency = CURRENCY_MAP[currencySymbol] || currencySymbol;
            const price = priceRaw.replace(/[^0-9.,]/g, '').trim();
            const availability = cleanText(article.querySelector('.availability')?.textContent || '');
            const rating = getRating(article);
            const bookUrl = toAbsoluteURL(titleEl?.getAttribute('href') || '', baseUrl);
            const imageUrl = toAbsoluteURL(article.querySelector('img')?.getAttribute('src') || '', baseUrl);

            rows.push(rowToCSV([
                categoryName, title, price, currency,
                availability, rating, bookUrl, imageUrl
            ]));
        });

        return rows;
    }

    function getNextPageUrl(doc, currentUrl) {
        const nextBtn = doc.querySelector('li.next a');
        if (!nextBtn) return null;
        return toAbsoluteURL(nextBtn.getAttribute('href'), currentUrl);
    }

    // ========== EXECUÇÃO PRINCIPAL ==========

    async function runScraper() {
        try {
            createBanner();
            updateBanner('Extraindo categorias...', 'Lendo sidebar', '');

            // 1. Categorias
            const categoryRows = scrapeCategories();
            const totalCats = categoryRows.length - 1;
            updateBanner('Categorias extraídas', '', `${totalCats} categorias`);

            // 2. Nome da categoria atual
            const categoryName = cleanText(
                document.querySelector('.page-header.action h1')?.textContent || 'All products'
            );

            // 3. Livros — página atual
            const header = rowToCSV([
                'category_name', 'book_title', 'price', 'currency',
                'availability', 'rating', 'book_url', 'image_url'
            ]);
            const allBookRows = [header];

            let currentUrl = window.location.href;
            let pageNum = 1;
            allBookRows.push(...extractBooksFromDoc(document, categoryName, currentUrl));
            updateBanner(
                `Extraindo livros de "${categoryName}"...`,
                `Página ${pageNum} concluída`,
                `${allBookRows.length - 1} livros`
            );

            // 4. Paginação com retry
            let nextUrl = getNextPageUrl(document, currentUrl);

            while (nextUrl) {
                pageNum++;
                updateBanner(
                    `Extraindo livros de "${categoryName}"...`,
                    `Carregando página ${pageNum}...`,
                    `${allBookRows.length - 1} livros`
                );

                const html = await fetchWithRetry(nextUrl);
                const doc = new DOMParser().parseFromString(html, 'text/html');
                allBookRows.push(...extractBooksFromDoc(doc, categoryName, nextUrl));

                updateBanner(
                    `Extraindo livros de "${categoryName}"...`,
                    `Página ${pageNum} concluída`,
                    `${allBookRows.length - 1} livros`
                );

                currentUrl = nextUrl;
                nextUrl = getNextPageUrl(doc, currentUrl);
            }

            // 5. Downloads
            const totalBooks = allBookRows.length - 1;

            updateBanner('Gerando CSVs...', 'Preparando downloads', `${totalBooks} livros`);
            downloadCSV('categories.csv', categoryRows);
            await new Promise(r => setTimeout(r, 600));
            downloadCSV('books.csv', allBookRows);

            // 6. Sucesso
            setBannerSuccess(
                '✅ Scraping concluído!',
                `${categoryName} • ${pageNum} página${pageNum > 1 ? 's' : ''} processada${pageNum > 1 ? 's' : ''}`,
                `${totalCats} categorias • ${totalBooks} livros`
            );

            console.log(`[Scraper] Concluído: ${totalCats} categorias, ${totalBooks} livros de "${categoryName}" (${pageNum} páginas)`);

        } catch (error) {
            setBannerError('❌ Erro no scraping', error.message);
            console.error('[Scraper] Erro:', error);
        }
    }

    // ========== REGISTRO NO MENU DO TAMPERMONKEY ==========

    GM_registerMenuCommand('📥 Exportar dados para CSV', runScraper);

    // ========== EXECUÇÃO AUTOMÁTICA ==========

    console.log('[Scraper] Script carregado em:', window.location.href);
    runScraper();

})();
