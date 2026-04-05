const express = require('express');
const sqlite3 = require('sqlite3').verbose();
const cors = require('cors');
const axios = require('axios');
const cheerio = require('cheerio');

const app = express();
app.use(cors());
app.use(express.json());

// Banco de Dados em arquivo
const db = new sqlite3.Database('./database.sqlite', (err) => {
    if (err) console.error('Erro ao conectar ao SQLite:', err.message);
    else {
        console.log('Conectado ao SQLite local.');
        
        db.run(`CREATE TABLE IF NOT EXISTS ofertas (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            titulo TEXT,
            imagem TEXT,
            preco TEXT,
            link_original TEXT,
            link_afiliado TEXT,
            plataforma TEXT,
            disparado INTEGER DEFAULT 0
        )`);
        
        db.run(`CREATE TABLE IF NOT EXISTS config (
            chave TEXT PRIMARY KEY,
            valor TEXT
        )`);
    }
});

// ==========================================
// ROTAS DE CONFIGURAÇÃO (LOGIN / CONTAS)
// ==========================================
app.get('/api/config', (req, res) => {
    db.all(`SELECT * FROM config`, [], (err, rows) => {
        if (err) return res.status(500).json({ error: err.message });
        const configMap = {};
        rows.forEach(r => configMap[r.chave] = r.valor);
        res.json(configMap);
    });
});

app.post('/api/config', (req, res) => {
    const { chave, valor } = req.body;
    db.run(`INSERT INTO config (chave, valor) VALUES (?, ?) ON CONFLICT(chave) DO UPDATE SET valor=excluded.valor`, [chave, valor], (err) => {
        if (err) return res.status(500).json({ error: err.message });
        res.json({ message: 'Configuração salva' });
    });
});

// Função auxiliar genérica para buscar configurações
const getConfig = (chave) => new Promise((resolve) => {
    db.get(`SELECT valor FROM config WHERE chave = ?`, [chave], (err, row) => resolve(row ? row.valor : null));
});


// ==========================================
// ROTA 1: BUSCADOR ATIVO (MERCADO LIVRE)
// ==========================================
app.get('/api/ofertas/pesquisar', async (req, res) => {
    const termo = req.query.termo;
    if (!termo) return res.status(400).json({ error: 'Termo de busca obrigatório' });

    try {
        const url = `https://lista.mercadolivre.com.br/${encodeURIComponent(termo)}`;
        const response = await axios.get(url, {
            headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)' }
        });
        
        const $ = cheerio.load(response.data);
        const resultados = [];
        
        // Pega a tag de afiliado se existir
        const mlTag = await getConfig('MELI_AFFILIATE_ID') || '';

        // O Mercado Livre usa a classe ui-search-layout__item para os cards
        $('.ui-search-layout__item, .poly-card').slice(0, 10).each((i, el) => {
            const tituloHtml = $(el).find('h2').first().text().trim();
            const titulo = tituloHtml || "Produto Encontrado";
            
            const precoEl = $(el).find('.andes-money-amount__fraction').first().text().trim();
            const preco = precoEl || "N/A";
            
            let link = $(el).find('a').first().attr('href');
            
            let imagem = $(el).find('img').attr('data-src') || $(el).find('img').attr('src');
            
            if (!link) return; 

            // Lógica de afiliado ML
            let link_afiliado = link;
            if (mlTag) {
                // Remove parametros de tracking do ML original
                link_afiliado = link.split('?')[0]; 
                link_afiliado += `?afiliado=${mlTag}`; // Exemplo ilustrativo de parâmetro
            }
            
            resultados.push({
                titulo,
                preco: preco ? `R$ ${preco}` : 'N/A',
                imagem,
                link_original: link,
                link_afiliado,
                plataforma: 'Mercado Livre'
            });
        });
        
        res.json(resultados);
    } catch (error) {
        console.error("Erro na busca do ML:", error.message);
        res.status(500).json({ error: 'Falha ao pesquisar ofertas. O site pode ter recusado a conexão.' });
    }
});


// ==========================================
// ROTAS DE EXTRAÇÃO DIRETA (O que já tínhamos)
// ==========================================
app.post('/api/ofertas/extrair', async (req, res) => {
    const { url } = req.body;
    if (!url) return res.status(400).json({ error: 'URL é obrigatória' });

    try {
        const response = await axios.get(url, {
            headers: { 'User-Agent': 'Mozilla/5.0' }
        });
        const $ = cheerio.load(response.data);
        
        const titulo = $('#productTitle').text().trim() || $("meta[name='title']").attr("content") || "Produto Desconhecido";
        const precoInt = $('.a-price-whole').first().text().replace(/[^0-9]/g, '') || "0";
        const precoFrac = $('.a-price-fraction').first().text().replace(/[^0-9]/g, '') || "00";
        const preco = `R$ ${precoInt},${precoFrac}`;
        const imagem = $('#landingImage').attr('src') || '';

        const amzTag = await getConfig('AMAZON_AFFILIATE_TAG') || 'meuafiliado-20';
        let link_afiliado = url;
        const asinMatch = url.match(/\/dp\/([A-Z0-9]{10})/);
        if (asinMatch && asinMatch[1]) {
            link_afiliado = `https://www.amazon.com.br/dp/${asinMatch[1]}?tag=${amzTag}`;
        } else {
            const separador = url.includes('?') ? '&' : '?';
            link_afiliado = `${url}${separador}tag=${amzTag}`;
        }

        res.json({
            titulo,
            preco: preco === "R$ 0,00" ? "Preço não encontrado" : preco,
            imagem,
            plataforma: 'Amazon',
            link_original: url,
            link_afiliado
        });
    } catch (error) {
        res.status(500).json({ error: 'Erro ao extrair pacote direto.' });
    }
});

// ==========================================
// CRUD ROTAS DAS OFERTAS SALVAS
// ==========================================
app.post('/api/ofertas', (req, res) => {
    const { titulo, imagem, preco, link_original, link_afiliado, plataforma } = req.body;
    db.run(
        `INSERT INTO ofertas (titulo, imagem, preco, link_original, link_afiliado, plataforma) VALUES (?, ?, ?, ?, ?, ?)`,
        [titulo, imagem, preco, link_original, link_afiliado, plataforma],
        function(err) {
            if (err) return res.status(500).json({ error: err.message });
            res.json({ id: this.lastID, message: 'Oferta salva com sucesso!' });
        }
    );
});

app.get('/api/ofertas', (req, res) => {
    db.all(`SELECT * FROM ofertas ORDER BY id DESC`, [], (err, rows) => {
        if (err) return res.status(500).json({ error: err.message });
        res.json(rows);
    });
});

const PORT = 3000;
app.listen(PORT, () => {
    console.log(`🚀 Hub de Ofertas Backend rodando na porta ${PORT}`);
});
