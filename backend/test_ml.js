const axios = require('axios');
const cheerio = require('cheerio');

async function testML() {
    try {
        const response = await axios.get('https://lista.mercadolivre.com.br/iphone-15', {
            headers: { 
                'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
                'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8',
                'Accept-Language': 'pt-BR,pt;q=0.9,en-US;q=0.8,en;q=0.7'
            }
        });
        const $ = cheerio.load(response.data);
        console.log("Status: OK, Lendo HTML...");
        
        let conteudos = [];
        // As classes do ML costumam ser ui-search-layout__item ou poly-card
        $('.ui-search-layout__item, .poly-card').slice(0, 3).each((i, el) => {
            const elHtml = $(el).html();
            // Procurar texto titulo
            const titulo = $(el).find('h2').text().trim() || $(el).find('a').attr('title');
            const link = $(el).find('a').attr('href');
            conteudos.push({ titulo, link });
        });
        
        console.log("Resultados:", JSON.stringify(conteudos, null, 2));

        if (conteudos.length === 0) {
            console.log("A amostragem de tags <body>: ", response.data.substring(0, 500));
        }
        
    } catch (e) {
        console.error("Erro", e.message);
    }
}
testML();
