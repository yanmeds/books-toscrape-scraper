# 📚 Books to Scrape — TamperMonkey CSV Exporter

UserScript para TamperMonkey que extrai dados do site [books.toscrape.com](https://books.toscrape.com/) e gera dois arquivos CSV: **categories.csv** e **books.csv**.

## Como usar

1. Instale a extensão [TamperMonkey](https://www.tampermonkey.net/) no seu navegador
2. Clique em **"Criar novo script"** no TamperMonkey
3. Substitua o conteúdo pelo arquivo [`books-toscrape-scraper.user.js`](./books-toscrape-scraper.user.js)
4. Salve (`Ctrl+S`)
5. Acesse qualquer **página de categoria** em books.toscrape.com — por exemplo: [Mystery](https://books.toscrape.com/catalogue/category/books/mystery_3/index.html)

O script executa automaticamente ao carregar a página. Também pode ser executado manualmente pelo menu do TamperMonkey: **📥 Exportar dados para CSV**.

## Output

### categories.csv

Lista todas as 50 categorias da sidebar.

| Coluna | Descrição |
|---|---|
| `category_name` | Nome da categoria |
| `category_url` | URL completa (absoluta) |
| `is_current_category` | `true` se for a categoria aberta, `false` caso contrário |

### books.csv

Lista todos os livros da categoria atualmente aberta, incluindo paginação.

| Coluna | Descrição |
|---|---|
| `category_name` | Nome da categoria |
| `book_title` | Título completo do livro |
| `price` | Preço numérico (sem símbolo) |
| `currency` | Símbolo da moeda (ex: `£`) |
| `availability` | Status de disponibilidade |
| `rating` | Nota de 1 a 5 |
| `book_url` | URL completa do livro |
| `image_url` | URL completa da imagem |

## Funcionalidades

- **Execução automática** ao carregar qualquer página de categoria
- **Execução manual** via menu do TamperMonkey
- **Paginação automática** — coleta livros de todas as páginas da categoria (ex: Mystery = 32 livros em 2 páginas)
- **Banner visual de progresso** — mostra status em tempo real com spinner animado
- **Retry com backoff progressivo** — 3 tentativas por requisição em caso de falha
- **URLs absolutas** — todas as URLs são completas, nunca relativas
- **Dados limpos** — whitespace normalizado, CSV com escape correto
- **BOM UTF-8** — compatibilidade com Excel

## Screenshot

![Script funcionando](./screenshot.png)

## Arquivos

| Arquivo | Descrição |
|---|---|
| `books-toscrape-scraper.user.js` | UserScript TamperMonkey (v3.0) |
| `categories.csv` | Exemplo de output — 50 categorias |
| `books.csv` | Exemplo de output — 32 livros (Mystery, 2 páginas) |

## Stack

- JavaScript vanilla (ES6+)
- TamperMonkey API (`GM_registerMenuCommand`)
- Fetch API + DOMParser para paginação
- Blob API para download de CSV
