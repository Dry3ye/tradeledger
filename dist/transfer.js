const columns = ['id','date','symbol','direction','account','session','setup','pnl','mistake','notes','entry','stop','target','riskUsd'];
const required = ['date','symbol','direction','account','session','setup','pnl'];
const sessions = ['London','New York','Asia','Other'];

function readCSV(source) {
  const text = source.replace(/^\uFEFF/, '');
  const rows = [];
  let row = [], field = '', quoted = false, closed = false;
  const endField = () => { row.push(field); field = ''; closed = false; };
  const endRow = () => { endField(); if (row.some(v => v.trim())) rows.push(row); row = []; };
  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    if (quoted) {
      if (char !== '"') field += char;
      else if (text[i + 1] === '"') { field += '"'; i++; }
      else { quoted = false; closed = true; }
    } else if (char === ',') endField();
    else if (char === '\n' || char === '\r') {
      if (char === '\r' && text[i+1] === '\n') i++;
      endRow();
    } else if (char === '"' && !field && !closed) quoted = true;
    else if (closed || char === '"') throw Error('Unexpected text or quotation mark near record '+(rows.length+1)+'.');
    else field += char;
  }
  if (quoted) throw Error('A quoted field is missing its closing quotation mark.');
  endRow();
  return rows;
}

function writeCSV(trades) {
  const field = (v, col) => {
    let s = String(v ?? '');
    if (col !== 'pnl' && (/^[\s]*[=+@-]/.test(s) || s.startsWith("'"))) s = "'" + s;
    return '"' + s.replaceAll('"','""') + '"';
  };
  return [columns.join(','),...trades.map(t => columns.map(col => field(t[col],col)).join(','))].join('\r\n');
}

function validateImport(text, existing) {
  const [head, ...records] = readCSV(text);
  if (!head || !records.length) throw Error('Add at least one trade below the header row.');
  const header = head.map(s => columns.find(k => k.toLowerCase() === s.trim().toLowerCase()) ?? s.trim());
  if (new Set(header).size !== header.length) throw Error('Column names must be unique.');
  const missing = required.filter(k => !header.includes(k));
  if (missing.length) throw Error('Missing columns: '+missing.join(', ')+'.');
  const unknown = header.filter(k=>!columns.includes(k));
  if (unknown.length) throw Error('Unrecognized columns: '+unknown.join(', ')+'. Use the template to map your export.');
  const ids = new Set(existing.map(t => t.id));
  const signature = t => JSON.stringify(columns.slice(1).map(k => String(t[k] ?? '')));
  const seen = new Set(existing.map(signature));
  const rows = [], errors = [];
  let duplicates = 0;
  for (const [i,values] of records.entries()) {
    try {
      if (values.length !== header.length) throw Error('Column count differs from the header.');
      const trade = {mistake:'', notes:''};
      header.forEach((k,j) => {
        const raw = k === 'notes' ? values[j] : values[j].trim();
        trade[k] = k !== 'pnl' && /^'(?:'|\s*[=+@-])/.test(raw) ? raw.slice(1) : raw;
      });
      if (required.some(k => !trade[k].trim())) throw Error('A required value is missing.');
      if (!/^\d{4}-\d{2}-\d{2}$/.test(trade.date) || new Date(trade.date+'T00:00:00Z').toJSON()?.slice(0,10) !== trade.date) throw Error('Date must be a valid YYYY-MM-DD.');
      if (!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(trade.pnl) || !Number.isFinite(Number(trade.pnl))) throw Error('P&L must be a finite number in USD.');
      trade.pnl = Number(trade.pnl);
      for (const field of ['entry','stop','target','riskUsd']) {
        if (!trade[field]) { delete trade[field]; continue; }
        if (!/^\d*\.?\d+$/.test(trade[field]) || !Number.isFinite(Number(trade[field])) || Number(trade[field]) <= 0) throw Error((field === 'riskUsd' ? 'Initial risk in USD' : field+' price')+' must be a positive number.');
        trade[field] = Number(trade[field]);
      }
      trade.direction = ['Long','Short'].find(s => s.toLowerCase() === trade.direction.toLowerCase());
      if (!trade.direction) throw Error('Direction must be Long or Short.');
      trade.session = sessions.find(s => s.toLowerCase() === trade.session.toLowerCase());
      if (!trade.session) throw Error('Session must be London, New York, Asia or Other.');
      const key = signature(trade);
      if (trade.id ? ids.has(trade.id) : seen.has(key)) {duplicates++;continue;}
      trade.id ||= crypto.randomUUID();
      ids.add(trade.id); seen.add(key); rows.push(trade);
    } catch (err) { errors.push('Record '+(i+2)+': '+err.message); }
  }
  return {rows,duplicates,errors};
}

function download(name,content) {
  const url = URL.createObjectURL(new Blob(['\uFEFF',content],{type:'text/csv;charset=utf-8'}));
  const link = document.createElement('a');
  link.href=url; link.download=name; document.body.append(link); link.click(); link.remove();
  setTimeout(()=>URL.revokeObjectURL(url),5000);
}

export function mountTransfer(container,trades,onImport) {
  container.innerHTML = `<details class="panel"><summary style="cursor:pointer;font-weight:600">Import or export trades</summary>
  <p>Use the CSV template for closed trades. Enter realized P&amp;L in USD after fees. Use a unique ID when two trades have identical details.</p>
  <div class="filters"><button type="button" data-template>Download template</button><button type="button" data-export>Export journal CSV</button></div>
  <label>Preview a CSV file <input type="file" accept=".csv,text/csv" data-file></label>
  <p role="status" data-status></p><div data-preview style="overflow:auto"></div><button type="button" class="primary" data-save hidden>Import trades</button></details>`;
  const get = selector => container.querySelector(selector);
  const status = get('[data-status]'), preview=get('[data-preview]'), save=get('[data-save]');
  let pending=[],revision=0;
  get('[data-template]').onclick = () => download('tradeledger-template.csv',columns.join(',')+'\r\n');
  get('[data-export]').onclick = () => download('tradeledger-journal.csv',writeCSV(trades));
  get('[data-file]').onchange = async event => {
    const version = ++revision;
    pending=[]; save.hidden=true; preview.replaceChildren(); status.textContent='';
    const file = event.target.files[0];
    if (!file) return;
    try {
      if (file.size>3*1024*1024) throw Error('Choose a CSV under 3 MB.');
      const text=await file.text();
      if (version!==revision) return;
      const {rows,duplicates,errors}=validateImport(text,trades);
      status.textContent=rows.length+' new · '+duplicates+' duplicate · '+errors.length+' invalid.';
      if (errors.length) {
        const list=document.createElement('ul');
        errors.slice(0,8).forEach(msg=>{const li=document.createElement('li'); li.textContent=msg; list.append(li);});
        preview.append(list);status.textContent+=' Fix the invalid records before importing.';
        return;
      }
      if (!rows.length) return;
      const table=document.createElement('table');
      const tr=table.createTHead().insertRow();
      ['Date','Market','Side','Account','P&L (USD)'].forEach(v=>{const th=document.createElement('th');th.textContent=v;tr.append(th);});
      const body=table.createTBody();
      rows.slice(0,8).forEach(t=>{const row=body.insertRow();[t.date,t.symbol,t.direction,t.account,t.pnl].forEach(v=>row.insertCell().textContent=v);});
      preview.append(table);if(rows.length>8)status.textContent+=' Showing the first 8.';
      pending=rows;save.textContent='Import '+rows.length+' trade'+(rows.length===1?'':'s');save.hidden=false;
    } catch (err) {if(version===revision)status.textContent=err.message;}
  };
  save.onclick=()=>{
    if (!pending.length) return;
    try {
      onImport(pending);
      const count=pending.length;pending=[];save.hidden=true;preview.replaceChildren();get('[data-file]').value='';
      status.textContent='Imported '+count+' trade'+(count===1?'':'s')+'.';
    } catch (err) {status.textContent='Import could not be saved. '+err.message;}
  };
}
