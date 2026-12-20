/**
 * Draws the shareable "paper betting slip" ticket on a canvas.
 * Pure canvas code so it runs on any phone without extra libraries.
 */
const W = 1080;
const MONO = '"Courier New", Courier, monospace';
const HEAD = 'Impact, "Arial Black", "Helvetica Neue", Arial, sans-serif';

function ellipsis(ctx, text, maxWidth) {
  if (ctx.measureText(text).width <= maxWidth) return text;
  let t = text;
  while (t.length > 2 && ctx.measureText(t + '…').width > maxWidth) t = t.slice(0, -1);
  return t + '…';
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}

function codeBox(ctx, x, y, code, filled) {
  ctx.font = `bold 30px ${MONO}`;
  const w = Math.max(72, ctx.measureText(code).width + 28), h = 52;
  roundRect(ctx, x - w, y - h / 2, w, h, 8);
  ctx.lineWidth = 4; ctx.strokeStyle = '#111';
  if (filled) { ctx.fillStyle = '#111'; ctx.fill(); ctx.fillStyle = '#fffdf5'; } else { ctx.stroke(); ctx.fillStyle = '#111'; }
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(code, x - w / 2, y + 1);
  ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
}

/**
 * @param {object} data
 * @param {string} data.title        e.g. "Weekend Jackpot"
 * @param {string} data.subtitle     e.g. "20 December 2026 · 13 games · 16 lines"
 * @param {Array}  data.graded       [{ match, pickLabel, code, result, hit }] (may be empty)
 * @param {Array}  data.picks        [{ n, match, pickLabel, pct, code, hedged }]
 * @param {string} data.footer
 * @returns {HTMLCanvasElement}
 */
export function drawTicket(data, canvas = document.createElement('canvas')) {
  const rowH = 78, pad = 60, inner = W - pad * 2;
  const gradedH = data.graded.length ? 110 + data.graded.length * rowH + 60 : 0;
  const picksH = 110 + data.picks.length * rowH;
  const footerLines = wrap(data.footer, 60);
  const H = 230 + gradedH + picksH + 60 + footerLines.length * 34 + 80;
  canvas.width = W; canvas.height = H;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#d9d4c7'; ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = '#fffdf5'; ctx.fillRect(28, 28, W - 56, H - 56);
  ctx.setLineDash([10, 8]); ctx.lineWidth = 3; ctx.strokeStyle = '#8a8370'; ctx.strokeRect(28, 28, W - 56, H - 56); ctx.setLineDash([]);

  let y = 130;
  ctx.fillStyle = '#111'; ctx.font = `64px ${HEAD}`; ctx.fillText('MATCHQUANT', pad, y);
  y += 46; ctx.fillStyle = '#555'; ctx.font = `28px ${MONO}`; ctx.fillText(ellipsis(ctx, data.subtitle, inner), pad, y);

  const section = (label) => {
    y += 80; ctx.fillStyle = '#111'; ctx.font = `36px ${HEAD}`; ctx.fillText(label.toUpperCase(), pad, y);
    y += 14; ctx.fillRect(pad, y, inner, 4); y += 30;
  };
  const dotted = () => { ctx.setLineDash([3, 5]); ctx.strokeStyle = '#b5ae9c'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(pad, y + 22); ctx.lineTo(W - pad, y + 22); ctx.stroke(); ctx.setLineDash([]); };

  if (data.graded.length) {
    section(data.gradedLabel || 'What the model said vs what happened');
    for (const g of data.graded) {
      y += rowH - 40;
      ctx.font = `28px ${MONO}`; ctx.fillStyle = '#111'; ctx.fillText(ellipsis(ctx, g.match, 440), pad, y + 10);
      ctx.font = `bold 28px ${MONO}`; ctx.fillText(ellipsis(ctx, g.pickLabel, 220), pad + 460, y + 10);
      codeBox(ctx, pad + 740, y, g.code, false);
      ctx.font = `bold 30px ${MONO}`; ctx.fillStyle = '#111'; ctx.textAlign = 'center'; ctx.fillText(g.result, pad + 830, y + 10);
      ctx.fillStyle = g.hit ? '#0a7a2f' : '#b3261e'; ctx.font = `bold 36px ${MONO}`; ctx.fillText(g.hit ? '✔' : '✘', pad + 935, y + 12); ctx.textAlign = 'left';
      dotted(); y += 40;
    }
    const hits = data.graded.filter((g) => g.hit).length;
    y += 50; ctx.fillStyle = '#111'; ctx.font = `bold 30px ${MONO}`; ctx.fillText(`${hits} of ${data.graded.length} right`, pad, y);
  }

  section(data.picksLabel || 'Picks');
  for (const p of data.picks) {
    y += rowH - 40;
    ctx.font = `30px ${MONO}`; ctx.fillStyle = '#777'; ctx.fillText(String(p.n), pad, y + 10);
    ctx.fillStyle = '#111'; ctx.font = `28px ${MONO}`; ctx.fillText(ellipsis(ctx, p.match, 470), pad + 60, y + 10);
    ctx.font = `bold 28px ${MONO}`; ctx.fillText(ellipsis(ctx, p.pickLabel, 230), pad + 545, y + 10);
    ctx.fillStyle = '#555'; ctx.font = `30px ${MONO}`; ctx.textAlign = 'right'; ctx.fillText(`${p.pct}%`, pad + 860, y + 10); ctx.textAlign = 'left';
    codeBox(ctx, W - pad, y, p.code, p.hedged);
    dotted(); y += 40;
  }

  y += 60; ctx.fillStyle = '#555'; ctx.font = `24px ${MONO}`;
  for (const line of footerLines) { ctx.fillText(line, pad, y); y += 34; }
  return canvas;
}

function wrap(text, maxChars) {
  const out = [];
  for (const para of String(text || '').split('\n')) {
    let line = '';
    for (const word of para.split(' ')) {
      if ((line + ' ' + word).trim().length > maxChars) { out.push(line.trim()); line = word; } else line += ' ' + word;
    }
    if (line.trim()) out.push(line.trim());
  }
  return out;
}

// The code box already says 1X / X2, so the label just names the side being backed.
const CODE_LABEL = { '1': (h) => h, X: () => 'Draw', '2': (h, a) => a, '1X': (h) => h, X2: (h, a) => a, '12': () => 'Either side' };
const SHORT = [[/^Manchester /, 'Man '], [/^Tottenham Hotspur$/, 'Tottenham'], [/^Paris Saint-Germain$/, 'PSG'], [/^Borussia Dortmund$/, 'Dortmund'], [/^Borussia M.nchengladbach$/, 'Gladbach'],
  [/^Atletico Madrid$/, 'Atletico'], [/^Mamelodi Sundowns$/, 'Sundowns'], [/^Bayer Leverkusen$/, 'Leverkusen'], [/^Eintracht Frankfurt$/, 'Frankfurt'], [/^Athletic Bilbao$/, 'Athletic'],
  [/^Real Sociedad$/, 'Sociedad'], [/^Sporting CP$/, 'Sporting'], [/^Vitoria Guimaraes$/, 'Guimaraes'], [/^Nottingham Forest$/, 'Forest'], [/^Wolverhampton.*$/, 'Wolves'], [/^Universitatea Cluj$/, 'U Cluj'], [/^(AFC|FC|SC|VfL|RB|US|KAA|KVC|AC|SSC|CA|CF|RCD) /, '']];

/** Builds the ticket data from the live slate and (optionally) the last graded slate in the results log. */
export function ticketData({ title, analyses, picks, graded, lines, date = new Date() }) {
  const short = (name) => { let n = String(name || '').trim(); for (const [re, to] of SHORT) n = n.replace(re, to); return n.slice(0, 20); };
  const pickRows = analyses.map((a, i) => {
    const code = picks[i]?.code || a.pick;
    return { n: i + 1, match: `${short(a.home.name)} v ${short(a.away.name)}`, pickLabel: (CODE_LABEL[code] || (() => code))(short(a.home.name), short(a.away.name)), pct: Math.round((picks[i]?.p || a.pickProb) * 100), code, hedged: Boolean(picks[i]?.hedged) };
  });
  const gradedRows = (graded || []).map((g) => ({ match: `${short(g.home)} v ${short(g.away)}`, pickLabel: (CODE_LABEL[g.pick] || (() => g.pick))(short(g.home), short(g.away)), code: g.pick, result: g.result, hit: g.pick === g.result }));
  const hedgedN = pickRows.filter((p) => p.hedged).length;
  const when = date.toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' });
  return {
    title,
    subtitle: `${title} · ${when} · ${pickRows.length} games${lines > 1 ? ` · ${lines.toLocaleString()} lines` : ''}`,
    graded: gradedRows,
    gradedLabel: 'Last slate: what the model said vs what happened',
    picksLabel: 'This slate',
    picks: pickRows,
    footer: `${hedgedN ? `Filled codes are the ${hedgedN} tightest game${hedgedN === 1 ? '' : 's'}, covered both ways. ` : ''}Percentages are the model's chance for that pick after live team news and bookmaker odds.\nPredictions, not guarantees. Bet only what you can afford to lose.`,
  };
}

/** Shares the ticket through the phone's share sheet when possible, else downloads it. */
export async function shareTicket(canvas, filename = 'matchquant-ticket.png') {
  const blob = await new Promise((res) => canvas.toBlob(res, 'image/png'));
  if (!blob) throw new Error('Could not render the ticket');
  const file = new File([blob], filename, { type: 'image/png' });
  if (navigator.share && navigator.canShare && navigator.canShare({ files: [file] })) {
    try { await navigator.share({ files: [file], title: 'MatchQuant ticket' }); return 'shared'; } catch (e) { if (e?.name === 'AbortError') return 'cancelled'; }
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a'); a.href = url; a.download = filename; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
  return 'downloaded';
}
