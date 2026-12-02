(() => {
  'use strict';
  const accounts = new Map();
  const escapeHTML = v => String(v ?? '').replace(/[&<>"']/g, ch => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
  let feed;
  const style = document.createElement('style');
  style.textContent = `
    .tp {line-height:1.5}.tp h2,.tp h3,.tp p {margin:0 0 .75rem}.tp .tp-box{border:1px solid #858c962e;border-radius:14px;padding:clamp(16px,2.6vw,28px);margin-bottom:16px}
    .tp .tp-form,.tp .tp-widgets{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,225px),1fr));gap:16px}
    .tp label{display:grid;gap:5px;font-size:14px}.tp input,.tp select,.tp button{font:inherit;padding:.58rem .8rem;border:1px solid #858c9655;border-radius:7px;color:inherit;background:transparent}
    .tp select option{color:#20272c;background:#fff}.tp button{cursor:pointer}.tp summary{cursor:pointer;font-weight:650}.tp form{margin-top:14px}.tp small{display:block;margin:.7rem 0;opacity:.78}
    .tp .tp-account{margin-top:14px;border-top:1px solid #858c9633;padding:15px 0}.tp .tp-row{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap}
    .tp table{border-collapse:collapse;width:100%;text-align:left}.tp th,.tp td{padding:8px 10px;font-size:14px;white-space:nowrap;border-bottom:1px solid #858c9622}
    .tp iframe{display:block;width:100%;height:470px;border:0;border-radius:6px;background:#fff}.tp a{color:inherit;text-underline-offset:3px}.tp [hidden]{display:none!important}
  `;
  document.head.append(style);
  async function get(url, headers, signal) {
    const res = await fetch(url,{headers,signal,cache:'no-store',referrerPolicy:'no-referrer',credentials:'omit',redirect:'error'});
    if (!res.ok) throw new Error('Broker returned HTTP ' + res.status + '. Verify the account, environment and credentials.');
    return res.json();
  }
  async function refresh(a) {
    if (a.busy) return;
    a.busy = true;
    const timer = setTimeout(() => a.controller.abort(), 12000);
    try {
      const signal = a.controller.signal;
      if (a.broker === 'OANDA') {
        const base = 'https://api-' + (a.env === 'live' ? 'fxtrade' : 'fxpractice') + '.oanda.com/v3/accounts/' + encodeURIComponent(a.id);
        const headers = {Authorization:'Bearer ' + a.secret};
        if (!a.currency) a.currency = (await get(base + '/summary',headers,signal)).account.currency;
        const payload = await get(base + '/openTrades',headers,signal);
        a.rows = payload.trades.map(t => [t.instrument, Number(t.currentUnits) < 0 ? 'Short':'Long', Math.abs(Number(t.currentUnits)), t.price, t.unrealizedPL]);
      } else {
        const base = a.env === 'live' ? 'https://api.alpaca.markets' : 'https://paper-api.alpaca.markets';
        const headers = {'APCA-API-KEY-ID':a.id,'APCA-API-SECRET-KEY':a.secret};
        if (!a.currency) a.currency = (await get(base + '/v2/account',headers,signal)).currency;
        const positions = await get(base + '/v2/positions',headers,signal);
        a.rows = positions.map(t => [t.symbol,t.side === 'short' ? 'Short':'Long', Math.abs(Number(t.qty)), t.avg_entry_price, t.unrealized_pl]);
      }
      a.updated = new Date();
      a.error = '';
    } catch (err) {
      a.error = err.message?.startsWith('Broker returned') ? err.message : 'Unable to read broker data. Check network access, credentials, and whether your browser permits this broker connection.';
    } finally {
      clearTimeout(timer);
      a.controller = new AbortController();
      a.busy = false;
      renderAccounts();
    }
  }
  function renderAccounts() {
    if (!feed?.isConnected) return;
    const list = feed.querySelector('[data-accounts]');
    if (!list) return;
    list.innerHTML = '';
    if (!accounts.size) {list.textContent = 'Connect an account to see its open positions.';return;}
    for (const [key,a] of accounts) {
      const section = document.createElement('section');
      section.className = 'tp-account';
      const table = a.rows?.length ? '<div style="overflow:auto"><table><thead><tr>' + ['Symbol','Side','Size','Entry','Open P&L (' + a.currency + ')'].map(s=>'<th>'+escapeHTML(s)+'</th>').join('') + '</tr></thead><tbody>' + a.rows.map(row => '<tr>'+row.map(cell=>'<td>'+escapeHTML(cell)+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>' : (a.updated ? '<p>No open positions in the last snapshot.</p>':'');
      section.innerHTML = '<div class="tp-row"><strong>'+escapeHTML(a.name)+' · '+a.broker+' · '+a.env+'</strong><button type="button">Disconnect</button></div><small>'+escapeHTML([a.error || (a.busy?'Connecting…':''),a.updated?'Last snapshot '+a.updated.toLocaleTimeString():null].filter(Boolean).join(' · '))+'</small>'+table;
      section.querySelector('button').onclick = () => {accounts.delete(key); a.controller.abort(); a.secret='';renderAccounts();};
      list.append(section);
    }
  }
  function mountFeed(el) {
    feed = el;
    el.innerHTML = `<div class="tp"><details class="tp-box" open><summary>Connect a broker account</summary><form><div class="tp-form">
    <label>Broker<select name="broker"><option>OANDA</option><option>Alpaca</option></select></label>
    <label>Environment<select name="env"><option value="practice">Practice / paper</option><option value="live">Live</option></select></label>
    <label>Account nickname<input name="nickname" placeholder="e.g. London practice" required maxlength="80"></label>
    <label><span data-id-label>Account ID</span><input name="id" required autocomplete="off" spellcheck="false"></label>
    <label><span data-secret-label>Personal access token</span><input name="secret" required type="password" autocomplete="off" spellcheck="false"></label></div>
    <small>Connections last until this page reloads. Credentials go directly to the selected broker. The dashboard requests account and position data only.</small>
    <button type="submit">Connect account</button><small role="status" data-status></small></form></details>
    <div class="tp-box"><div class="tp-row"><h3>Open positions</h3><button type="button" data-refresh>Refresh</button></div>
    <small>Updates every 15 seconds while this feed is visible. Alpaca groups positions by instrument.</small><div data-accounts></div></div></div>`;
    const form = el.querySelector('form');
    form.elements.broker.onchange = () => {
      const alpaca = form.elements.broker.value === 'Alpaca';
      form.querySelector('[data-id-label]').textContent=alpaca?'API key ID':'Account ID';
      form.querySelector('[data-secret-label]').textContent=alpaca?'API secret key':'Personal access token';
      form.elements.id.value='';form.elements.secret.value='';
    };
    form.onsubmit = e => {
      e.preventDefault();
      const values = Object.fromEntries(new FormData(form));
      const {broker,env} = values, id = values.id.trim(), secret = values.secret.trim(), name=values.nickname.trim();
      const status=form.querySelector('[data-status]');
      if(!id || !secret || !name){status.textContent='Enter an account nickname, ID and credential.';return;}
      const key = [broker,env,id].join('|');
      if (accounts.has(key)) {status.textContent='This account is already listed. Disconnect it first to change credentials.';return;}
      const a = {broker,env,id,secret,name,controller:new AbortController()};
      accounts.set(key,a);form.elements.secret.value='';status.textContent='';refresh(a);renderAccounts();
    };
    el.querySelector('[data-refresh]').onclick=()=>accounts.forEach(refresh);
    renderAccounts();accounts.forEach(refresh);
  }
  setInterval(()=>{if (!document.hidden && feed?.isConnected && feed.querySelector('[data-accounts]')) accounts.forEach(refresh);},15000);
  function mountNews(el) {
    el.innerHTML='<div class="tp tp-widgets"></div>';
    const wrap=el.firstElementChild;wrap.classList.add('tp-widgets');wrap.style.display='grid';wrap.style.gridTemplateColumns='repeat(auto-fit,minmax(min(100%,340px),1fr))';wrap.style.gap='14px';
    for (const [title,script,config,link,label] of [
      ['Economic calendar','events',{importanceFilter:'-1,0,1'} ,'https://www.tradingview.com/economic-calendar/','Economic calendar on TradingView'],
      ['Market headlines','timeline',{feedMode:'all_symbols',displayMode:'regular'},'https://www.tradingview.com/news/','Market news on TradingView']
    ]) {
      const section = document.createElement('section');section.className='tp-box';
      section.innerHTML='<h3>'+title+'</h3><iframe title="'+title+'" sandbox="allow-scripts allow-popups allow-popups-to-escape-sandbox" loading="lazy"></iframe><small><a target="_blank" rel="noopener noreferrer" href="'+link+'">'+label+'</a></small>';
      if(script==='events')section.insertAdjacentHTML('beforeend','<small><a href="https://www.myfxbook.com/forex-economic-calendar" target="_blank" rel="noopener noreferrer">Open Myfxbook calendar</a></small>');
      const options=JSON.stringify({...config,width:'100%',height:460,colorTheme:'light',isTransparent:false,locale:'en'});
      section.querySelector('iframe').srcdoc='<!doctype html><meta name="referrer" content="no-referrer"><style>body{margin:0}</style><div class="tradingview-widget-container"><div class="tradingview-widget-container__widget"></div><script async src="https://s3.tradingview.com/external-embedding/embed-widget-'+script+'.js">'+options+'</script></div>';
      wrap.append(section);
    }
  }
  window.TradingProviders = Object.freeze({mountFeed,mountNews});
})();
