const element = (tag, text, className) => {
  const node = document.createElement(tag)
  if (text !== undefined) node.textContent = text
  if (className) node.className = className
  return node
}
const money = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' })
function summarize(rows) {
  let total = 0, peak = 0, maxDrawdown = 0, wins = 0, losses = 0
  for (const row of rows) {
    const pnl = Number(row.pnl)
    total += pnl
    peak = Math.max(peak, total)
    maxDrawdown = Math.max(maxDrawdown, peak - total)
    if (pnl > 0) wins++
    if (pnl < 0) losses++
  }
  return { total, maxDrawdown, wins, losses, count: rows.length, average: rows.length ? total / rows.length : null }
}
function categories(row, key) {
  if (key !== 'mistake') return [String(row[key] || 'Unspecified').trim() || 'Unspecified']
  const tags = Array.isArray(row.mistake) ? row.mistake : String(row.mistake || '').split(/[,;]/)
  const clean = [...new Set(tags.map(t => String(t).trim().toLowerCase()).filter(t => t && !/^(none|no mistakes?|n\/a|—|-)$/.test(t)))]
  return clean.length ? clean : ['No mistake tag']
}
export function renderReports(container, trades = []) {
  const closed = trades.filter(t => t.pnl != null && String(t.pnl).trim() !== '' && Number.isFinite(Number(t.pnl)))
    .slice().sort((a,b) => String(a.date || '').localeCompare(String(b.date || '')))
  const totals = summarize(closed)
  const cards = element('div', undefined, 'cards')
  function metric(label, value, detail) {
    const card = element('div', undefined, 'card')
    card.append(element('span', label), element('strong', value), element('small', detail))
    cards.append(card)
  }
  metric('Expectancy', totals.count ? money.format(totals.average) : '—', 'Mean realized P&L per trade')
  metric('Maximum drawdown', totals.count ? money.format(totals.maxDrawdown) : '—', 'Largest peak-to-trough decline in cumulative closed P&L')
  metric('Win rate', totals.count ? (100 * totals.wins / totals.count).toFixed(1) + '%' : '—', totals.wins + ' wins · ' + totals.losses + ' losses')
  metric('Sample size', String(totals.count), 'Includes ' + (totals.count - totals.wins - totals.losses) + ' break-even trades')
  const panel = element('section', undefined, 'panel')
  const header = element('div', undefined, 'bar')
  const select = element('select')
  select.setAttribute('aria-label', 'Break down performance by')
  const labels = { setup: 'Setup', session: 'Session', symbol: 'Symbol', mistake: 'Mistake tag' }
  Object.entries(labels).forEach(([key, label]) => select.append(new Option(label, key)))
  header.append(element('h2','Performance breakdown'), select)
  const results = element('div')
  results.style.overflowX = 'auto'
  const detail = element('p')
  panel.append(header, results, detail)
  container.replaceChildren(cards, panel)
  function refresh() {
    const key = select.value
    const groups = new Map()
    for (const row of closed) {
      for (const category of categories(row, key)) {
        if (!groups.has(category)) groups.set(category, [])
        groups.get(category).push(row)
      }
    }
    const ordered = [...groups].map(([name, rows]) => ({name, ...summarize(rows)})).sort((a,b) => b.total - a.total || b.count - a.count)
    results.replaceChildren()
    if (!ordered.length) {
      results.append(element('p','Log a closed trade with its realized P&L to see a breakdown.'))
      detail.textContent = ''
      return
    }
    const table = element('table'), head = table.createTHead().insertRow()
    ;[labels[key], 'Trades', 'Win rate', 'Net P&L', 'Expectancy', 'Max drawdown'].forEach(h => {
      const th = element('th',h)
      th.scope = 'col'
      head.append(th)
    })
    const body = table.createTBody()
    for (const group of ordered) {
      const tr = body.insertRow()
      const name = element('th',group.name)
      name.scope = 'row'
      tr.append(name)
      for (const val of [group.count,(100 * group.wins / group.count).toFixed(1) + '%',money.format(group.total),money.format(group.average),money.format(group.maxDrawdown)]) tr.insertCell().textContent = val
    }
    results.append(table)
    detail.textContent = key === 'mistake' ? 'Each row counts trades carrying that tag. A trade can appear under several tags. Losses associated with a tag alone cannot establish their cause.' : 'Each row uses only trades in that group. Drawdown follows journal date order, using entry order for ties. Small samples can change substantially after one trade.'
  }
  select.onchange = refresh
  refresh()
}
