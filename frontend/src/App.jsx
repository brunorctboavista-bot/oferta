import { useState, useEffect } from 'react'
import './App.css'

function App() {
  const [tab, setTab] = useState('radar'); // radar | link | config
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(false);
  
  const [offersSaved, setOffersSaved] = useState([]); // Banco de Dados Local
  const [radarResults, setRadarResults] = useState([]); // Resultados temporarios pesquisa
  
  const [errorMsg, setErrorMsg] = useState('');
  
  // Configs
  const [configs, setConfigs] = useState({
    MELI_AFFILIATE_ID: '',
    AMAZON_AFFILIATE_TAG: ''
  });

  useEffect(() => {
    fetchSavedOffers();
    fetchConfigs();
  }, []);

  const fetchConfigs = async () => {
    const res = await fetch('http://localhost:3000/api/config');
    setConfigs(await res.json());
  };

  const saveConfig = async (chave, valor) => {
    await fetch('http://localhost:3000/api/config', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ chave, valor })
    });
    setConfigs(prev => ({...prev, [chave]: valor}));
  };

  const fetchSavedOffers = async () => {
    const res = await fetch('http://localhost:3000/api/ofertas');
    if (res.ok) setOffersSaved(await res.json());
  };

  const handleRadarSearch = async (e) => {
    e.preventDefault();
    if (!query) return;
    setLoading(true); setErrorMsg(''); setRadarResults([]);
    
    try {
      const res = await fetch(`http://localhost:3000/api/ofertas/pesquisar?termo=${encodeURIComponent(query)}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      setRadarResults(data);
    } catch (err) {
      setErrorMsg(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleExtractLink = async (e) => {
    e.preventDefault();
    if (!query) return;
    setLoading(true); setErrorMsg('');
    try {
      const res = await fetch('http://localhost:3000/api/ofertas/extrair', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ url: query })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);

      // Save it direct to DB
      await fetch('http://localhost:3000/api/ofertas', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data)
      });
      setQuery(''); fetchSavedOffers(); setTab('radar'); // Volta pra dashboard
    } catch (err) {
      setErrorMsg(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleSaveToDashboard = async (oferta) => {
    await fetch('http://localhost:3000/api/ofertas', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(oferta)
    });
    fetchSavedOffers();
    alert('Oferta salva no seu Painel!');
  };

  const handleCopy = (linkText) => {
    navigator.clipboard.writeText(linkText);
    alert('Link de Afiliado copiado com sucesso!');
  };

  // RENDER HELPERS
  const renderCard = (oferta, isRadarResult = false) => (
    <div className="offer-card" key={Math.random()}>
      <div className="card-header">
        <img src={oferta.imagem} alt="produto" className="product-image" onError={(e)=>e.target.src="https://via.placeholder.com/80"} />
        <div className="product-info">
          <span className="platform-badge">{oferta.plataforma}</span>
          <h3 title={oferta.titulo}>{oferta.titulo}</h3>
          <div className="product-price">{oferta.preco}</div>
        </div>
      </div>
      
      <div className="card-actions">
        {isRadarResult ? (
          <button className="btn-action btn-primary-action" onClick={() => handleSaveToDashboard(oferta)}>
            Salvar e Extrair Afiliado
          </button>
        ) : (
          <>
            <button className="btn-action" onClick={() => handleCopy(oferta.link_afiliado)}>Copiar Afiliado</button>
            <button className="btn-action btn-primary-action">Disparar Grupo</button>
          </>
        )}
      </div>
    </div>
  );

  return (
    <div className="app-container">
      {/* HEADER */}
      <header className="header">
        <div className="logo-container">
          <div className="logo-icon">🔥</div>
          <div className="logo-text">Ofertas Hub</div>
        </div>
        <div style={{ color: 'var(--text-muted)' }}>Pro Dashboard</div>
      </header>

      {/* TABS */}
      <div className="tabs">
        <button className={`tab-btn ${tab==='radar'?'active':''}`} onClick={()=>setTab('radar')}>Radar de Preços (ML)</button>
        <button className={`tab-btn ${tab==='link'?'active':''}`} onClick={()=>setTab('link')}>Colar Link (Amazon)</button>
        <button className={`tab-btn ${tab==='config'?'active':''}`} onClick={()=>setTab('config')}>⚙️ Configurar Contas</button>
      </div>

      {/* TAB CONTENT: RADAR */}
      {tab === 'radar' && (
        <>
          <section className="search-section">
            <h1 className="search-title">Buscador de <span>Ofertas</span></h1>
            <p style={{ color: 'var(--text-muted)' }}>Pesquise um produto para compararmos os preços em tempo real no Mercado Livre.</p>
            <form className="search-bar-wrapper" onSubmit={handleRadarSearch}>
              <input type="text" className="search-input" placeholder="Ex: iPhone 15 Pro Max..." value={query} onChange={(e) => setQuery(e.target.value)} required />
              <button type="submit" className="btn-extract" disabled={loading}>{loading ? <div className="loader"/> : 'Procurar'}</button>
            </form>
            {errorMsg && <div style={{ color: '#ef4444' }}>{errorMsg}</div>}
          </section>

          {radarResults.length > 0 && (
            <section className="offers-dashboard">
              <h2 className="dashboard-title">
                Resultados da Busca
                <button className="btn-action" onClick={() => setRadarResults([])} style={{padding: '0.4rem 1rem'}}>Limpar Busca</button>
              </h2>
              <div className="offers-grid">
                {radarResults.map(o => renderCard(o, true))}
              </div>
            </section>
          )}

          {offersSaved.length > 0 && radarResults.length === 0 && (
            <section className="offers-dashboard">
              <h2 className="dashboard-title" style={{marginTop: '3rem'}}>Destaques Salvos (Seu Painel)</h2>
              <div className="offers-grid">
                {offersSaved.map(o => renderCard(o, false))}
              </div>
            </section>
          )}
        </>
      )}

      {/* TAB CONTENT: LINK */}
      {tab === 'link' && (
        <section className="search-section">
          <h1 className="search-title">Modo <span>Extrator</span></h1>
          <p style={{ color: 'var(--text-muted)' }}>Tem um link promocional? Cole aqui que transformamos ele com sua Tag.</p>
          <form className="search-bar-wrapper" onSubmit={handleExtractLink}>
            <input type="url" className="search-input" placeholder="Cole a URL do produto..." value={query} onChange={(e) => setQuery(e.target.value)} required />
            <button type="submit" className="btn-extract" disabled={loading}>{loading ? <div className="loader"/> : 'Extrair Tag'}</button>
          </form>
          {errorMsg && <div style={{ color: '#ef4444' }}>{errorMsg}</div>}
        </section>
      )}

      {/* TAB CONTENT: CONFIG */}
      {tab === 'config' && (
        <section className="search-section">
          <h1 className="search-title">Suas <span>Contas</span></h1>
          <p style={{ color: 'var(--text-muted)' }}>Configure seus IDs de afiliado para o sistema injetar automaticamente.</p>
          
          <div className="config-panel">
            <div className="config-group">
              <label>Tag de Afiliado Mercado Livre</label>
              <input type="text" placeholder="Ex: meuid-mercadolivre" 
                value={configs.MELI_AFFILIATE_ID || ''} 
                onChange={(e) => setConfigs({...configs, MELI_AFFILIATE_ID: e.target.value})}
                onBlur={(e) => saveConfig('MELI_AFFILIATE_ID', e.target.value)}
              />
            </div>
            
            <div className="config-group">
                <label>Tag de Afiliado Amazon (Associates)</label>
                <input type="text" placeholder="Ex: joao0c-20" 
                  value={configs.AMAZON_AFFILIATE_TAG || ''} 
                  onChange={(e) => setConfigs({...configs, AMAZON_AFFILIATE_TAG: e.target.value})}
                  onBlur={(e) => saveConfig('AMAZON_AFFILIATE_TAG', e.target.value)}
                />
            </div>

            <p style={{color: 'var(--text-muted)', fontSize: '0.8rem', marginTop: '1rem', textAlign: 'center'}}>
              Salvo automaticamente ao clicar fora. Os cookies gerados pelo backend já injetarão nessas TAGs ao extrair links.
            </p>
          </div>
        </section>
      )}
    </div>
  )
}

export default App
