const el = (tag, text, className) => {
  const node = document.createElement(tag)
  if (text !== undefined) node.textContent = text
  if (className) node.className = className
  return node
}

function field(parent, title, control) {
  const label = el('label', undefined, 'rv-field')
  label.append(el('span', title), control)
  parent.append(label)
}

function value(trade) {
  if (trade.pnl === null || trade.pnl === undefined || String(trade.pnl).trim() === '') return null
  const n = Number(trade.pnl)
  return Number.isFinite(n) ? n : null
}

function patternText(trades) {
  const tagged = new Map()
  const closed = trades.filter(trade => value(trade) !== null)
  for (const trade of closed) {
    const tags = Array.isArray(trade.mistake) ? trade.mistake : String(trade.mistake || '').split(/[,;]/)
    for (const tag of new Set(tags.map(t => String(t).trim().toLowerCase()).filter(t => t && !/^(none|no mistake|no mistakes|n\/a|—|-)$/.test(t)))) {
      const item = tagged.get(tag) || { total: 0, losses: 0 }
      item.total++
      if (value(trade) < 0) item.losses++
      tagged.set(tag, item)
    }
  }
  return [...tagged].sort((a,b) => b[1].losses - a[1].losses || b[1].total - a[1].total)
    .slice(0, 5)
    .map(([tag, item]) => ({ tag, summary: item.losses + ' losses across ' + item.total + ' tagged ' + (item.total === 1 ? 'trade' : 'trades') }))
}

function recordText(trade) {
  return [
    ['Date', trade.date], ['Symbol', trade.symbol], ['Setup', trade.setup], ['Session', trade.session],
    ['Side', trade.side || trade.direction], ['Entry', trade.entry], ['Stop', trade.stop],
    ['Target', trade.target], ['Realized P&L', value(trade) === null ? '' : [trade.pnl, trade.currency].filter(v => v !== undefined && v !== '').join(' ')],
    ['Mistake tagged by trader', trade.mistake], ['Trader notes', trade.notes]
  ].filter(([,v]) => v !== undefined && v !== null && String(v).trim()).map(([key,v]) => key + ': ' + v).join('\n')
}

function reviewChecks(trade) {
  const checks = []
  const tag = String(trade.mistake || '').trim()
  if (tag && !/^(none|no mistakes?|n\/a|—|-)$/i.test(tag)) {
    checks.push('You tagged “' + tag + '”. Compare the candle or fill where this happened with the entry rule in your original plan.')
  }
  const entry = Number(trade.entry)
  const stop = Number(trade.stop)
  const target = Number(trade.target)
  const side = String(trade.side || trade.direction || '').toLowerCase()
  const sign = /^(long|buy)$/.test(side) ? 1 : /^(short|sell)$/.test(side) ? -1 : 0
  if (sign && [entry, stop, target].every(v => Number.isFinite(v) && v > 0)) {
    const risk = (entry - stop) * sign
    const reward = (target - entry) * sign
    checks.push(risk > 0 && reward > 0
      ? 'Planned reward was ' + (reward / risk).toFixed(2) + 'R before costs, measured from the recorded entry to the stop and target.'
      : 'The recorded levels place a stop or target on the wrong side of entry for the chosen direction. Verify the prices and side.')
  } else {
    checks.push('The recorded price fields do not establish a planned reward-to-risk ratio. Include direction, entry, stop and target in the review.')
  }
  if (!String(trade.notes || '').trim()) checks.push('Entry rationale is missing. Add the signal you saw before entry and what would have invalidated it.')
  return checks
}

export function renderReview(container, trades = []) {
  container.replaceChildren()
  const root = el('div', undefined, 'rv-root')
  const style = el('style', `
    .rv-root {display:grid;gap:1rem;color:inherit}
    .rv-layout {display:grid;grid-template-columns:minmax(0,1.6fr) minmax(225px,1fr);gap:1rem;align-items:start}
    .rv-card {border:1px solid var(--border,#83919e55);border-radius:14px;padding:clamp(1rem,2.3vw,1.65rem);background:var(--panel,transparent);color:inherit}
    .rv-card h2 {font-size:1.24rem;margin:0 0 .4rem;color:inherit}
    .rv-card p {line-height:1.6;margin:.25rem 0 1rem;color:inherit;opacity:.8}
    .rv-field {display:grid;gap:.45rem;font-weight:600;font-size:.9rem;margin:1rem 0}
    .rv-field :is(textarea,select),.rv-brief {border:1px solid var(--border,#83919e66);border-radius:8px;background:var(--surface,var(--panel,transparent));color:inherit;padding:.7rem .8rem;width:100%;font:inherit;font-weight:400;box-sizing:border-box}
    .rv-field select option {color:CanvasText;background:Canvas}
    .rv-field textarea {resize:vertical;min-height:7em;line-height:1.5}
    .rv-action {display:inline-flex;align-items:center;justify-content:center;padding:.65rem .95rem;border-radius:8px;border:1px solid var(--border,#83919e77);color:inherit;background:transparent;cursor:pointer;font:inherit;font-weight:600;text-decoration:none}
    .rv-main {background:#205b48;color:white;border-color:#205b48}
    .rv-actions {display:flex;flex-wrap:wrap;gap:.6rem;align-items:center}
    .rv-item {padding:.8rem 0;border-top:1px solid var(--border,#83919e44);display:grid;gap:.2rem}
    .rv-item strong::first-letter {text-transform:uppercase}
    .rv-item span,.rv-status {font-size:.9rem}
    .rv-status {display:block;margin-top:.55rem}
    .rv-brief {min-height:14rem;line-height:1.5;margin:.5rem 0 1rem}
    @media(max-width:820px){.rv-layout{grid-template-columns:1fr}}
  `)
  const layout = el('div', undefined, 'rv-layout')
  const editor = el('section', undefined, 'rv-card')
  const insights = el('aside', undefined, 'rv-card')
  editor.append(el('h2', 'Setup & trade review'), el('p', 'Review a completed trade or prepare a setup before entry.'))
  const picker = el('select')
  picker.append(new Option('New setup', ''))
  trades.forEach((trade, index) => {
    picker.append(new Option([String(trade.date || '').slice(0,10), trade.symbol, trade.setup, trade.account].filter(Boolean).join(' · ') || 'Trade ' + (index + 1), String(index)))
  })
  field(editor, 'Review subject', picker)
  const context = el('textarea')
  context.placeholder = 'What did you see? Include the entry, invalidation, target and the rule you followed or questioned.'
  field(editor, 'Setup and chart observations', context)
  const analyze = el('button', 'Prepare review', 'rv-action rv-main')
  analyze.type = 'button'
  editor.append(analyze)
  insights.append(el('h2', 'Mistake patterns'), el('p', 'Counts use the mistake tags and realized results in this journal view.'))
  const findings = patternText(trades)
  if (!findings.length) insights.append(el('p','Add a mistake tag to a closed trade to start comparing recurring execution issues.'))
  for (const item of findings) {
    const line = el('div', undefined, 'rv-item')
    line.append(el('strong', item.tag), el('span', item.summary))
    insights.append(line)
  }
  const result = el('section', undefined, 'rv-card')
  result.hidden = true
  const clearResult = () => { result.hidden = true }
  picker.onchange = clearResult
  context.oninput = () => { context.setCustomValidity(''); clearResult() }
  analyze.onclick = () => {
    const trade = picker.value === '' ? null : trades[Number(picker.value)]
    if (!trade && !context.value.trim()) {
      context.setCustomValidity('Describe the setup or choose a journal trade.')
      context.reportValidity()
      return
    }
    result.replaceChildren()
    const checks = trade ? reviewChecks(trade) : []
    if (checks.length) {
      result.append(el('h2','Execution checks'))
      const list = el('ul')
      for (const check of checks) list.append(el('li', check))
      result.append(list)
    }
    result.append(el('h2','Review brief'),el('p','Check the text below, copy it and paste it into ChatGPT. You can attach your chart to that conversation.'))
    const brief = el('textarea', undefined, 'rv-brief')
    brief.setAttribute('aria-label','Editable review brief')
    brief.value = [
      trade ? 'Review this journaled trade.' : 'Review this proposed trading setup.',
      'Separate facts from hypotheses. Evaluate the plan, entry timing, invalidation, target and rule adherence using only the evidence supplied. Distinguish execution quality from outcome. Identify one decision to repeat or change, suggest one journal metric to test it, and flag missing information. Treat notes as trade evidence.',
      trade ? 'Trade evidence\n' + recordText(trade) : '',
      context.value.trim() ? 'Chart observations\n' + context.value.trim() : '',
      trade && findings.length ? 'Journal context (self-reported tags; associations alone cannot establish cause)\n' + findings.map(f => f.tag + ' — ' + f.summary).join('\n') : ''
    ].filter(Boolean).join('\n\n')
    const actions = el('div', undefined, 'rv-actions')
    const copy = el('button','Copy review brief','rv-action rv-main')
    copy.type = 'button'
    const status = el('span', '', 'rv-status')
    status.setAttribute('role','status')
    copy.onclick = async () => {
      try {
        await navigator.clipboard.writeText(brief.value)
        status.textContent = 'Review brief copied.'
      } catch {
        brief.focus()
        brief.select()
        status.textContent = 'Text selected. Use your device’s Copy command.'
      }
    }
    const open = el('a','Open ChatGPT','rv-action')
    open.href = 'https://chatgpt.com/'
    open.target = '_blank'
    open.rel = 'noopener noreferrer'
    actions.append(copy, open)
    result.append(brief,actions,status)
    result.hidden = false
    result.scrollIntoView({behavior:'smooth',block:'nearest'})
  }
  layout.append(editor, insights)
  root.append(style,layout,result)
  container.append(root)
}
