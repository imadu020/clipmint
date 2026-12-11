/* ClipMint guide tools — pure planning/preview helpers, all on-device.
   Pure functions are exported for unit tests when run under Node. */
export function momentPlan(minutes, kind, wanted) {
  minutes = Math.max(1, Math.min(600, +minutes || 0));
  wanted = Math.max(1, Math.min(30, +wanted || 1));
  const ranges = {
    podcast: [35, 55], tutorial: [30, 50], gameplay: [20, 40],
    vlog: [25, 45], lecture: [40, 60], stream: [25, 45]
  };
  const [lo, hi] = ranges[kind] || [30, 50];
  const realistic = Math.max(1, Math.floor(minutes / 4));
  const runs = Math.ceil(wanted / 3);
  const spacing = wanted > 1 ? Math.max(1, Math.round(minutes / wanted)) : minutes;
  return { minutes, wanted, lo, hi, realistic, runs, spacing,
    overAsking: wanted > realistic };
}
export function postingSchedule(count, startISO, gapDays) {
  count = Math.max(1, Math.min(30, +count || 1));
  gapDays = Math.max(1, Math.min(14, +gapDays || 1));
  const start = new Date(startISO + 'T12:00:00');
  if (isNaN(start)) return [];
  return Array.from({ length: count }, (_, i) => {
    const d = new Date(start); d.setDate(d.getDate() + i * gapDays);
    return d.toISOString().slice(0, 10);
  });
}
export function captionChunks(text, maxWords) {
  maxWords = Math.max(1, Math.min(8, +maxWords || 3));
  const words = String(text || '').trim().split(/\s+/).filter(Boolean);
  const out = [];
  for (let i = 0; i < words.length; i += maxWords) out.push(words.slice(i, i + maxWords));
  return out;
}

if (typeof document !== 'undefined') {
  const $ = id => document.getElementById(id);
  const esc = s => s.replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

  if ($('planBtn')) $('planBtn').addEventListener('click', () => {
    const p = momentPlan($('planMinutes').value, $('planKind').value, $('planWanted').value);
    $('planOut').innerHTML = '<div class="planout"><strong>Your plan</strong><ul>' +
      `<li>Aim for moments of about <strong>${p.lo}–${p.hi} seconds</strong> for this kind of video (ClipMint scores 30–60s windows; trim tighter in Step 3).</li>` +
      `<li>From ${p.minutes} minutes, about <strong>${p.realistic} strong standalone moment${p.realistic===1?'':'s'}</strong> is a realistic expectation — not every minute contains one.</li>` +
      (p.overAsking ? `<li><strong>Honest warning:</strong> you asked for ${p.wanted}. That is more than this length usually supports; weaker clips can hurt more than posting fewer, stronger ones.</li>` : '') +
      `<li>ClipMint returns up to 3 moments per run, so ${p.wanted} Short${p.wanted===1?'':'s'} means about <strong>${p.runs} run${p.runs===1?'':'s'}</strong> (re-run, or pick your own moments with the sliders).</li>` +
      `<li>Space your picks roughly <strong>${p.spacing} minute${p.spacing===1?'':'s'} apart</strong> in the source so each Short is a different idea, not the same point twice.</li>` +
      '</ul><p class="fine">This is a planning heuristic, not a view prediction. No tool can promise a clip will perform.</p></div>';
  });

  if ($('capPreviewBtn')) {
    const render = () => {
      const chunks = captionChunks($('capText').value || 'Your captions will look like this', $('capWords').value);
      const first = chunks[0] || [];
      $('capPreview').className = 'cappreview ' + $('capStyleSel').value;
      $('capPreview').innerHTML = first.map((w,i)=> i===0?`<span class="hl">${esc(w)}</span>`:esc(w)).join(' ');
      $('capChunks').innerHTML = chunks.length
        ? '<div class="planout"><strong>' + chunks.length + ' caption chunk' + (chunks.length===1?'':'s') + ':</strong> ' +
          chunks.map(c=>esc(c.join(' '))).join(' · ') + '</div>' : '';
      const show = $('capSafe').checked;
      document.querySelectorAll('.safe-top,.safe-bottom,.safe-label').forEach(e=>e.style.display=show?'':'none');
    };
    ['capText','capWords','capStyleSel','capSafe'].forEach(id=>$(id).addEventListener('input',render));
    $('capPreviewBtn').addEventListener('click', render); render();
  }

  if ($('schedBtn')) $('schedBtn').addEventListener('click', () => {
    const dates = postingSchedule($('schedCount').value, $('schedStart').value, $('schedGap').value);
    $('schedOut').innerHTML = dates.length
      ? '<div class="planout"><strong>Posting schedule</strong><ol>' +
        dates.map((d,i)=>`<li>Short ${i+1} — ${new Date(d+'T12:00:00').toLocaleDateString(undefined,{weekday:'short',day:'numeric',month:'short',year:'numeric'})}</li>`).join('') +
        '</ol><p class="fine">Post the strongest moment first. Give each Short its own title and hook — five clips with the long video\'s title look like one idea repeated.</p></div>'
      : '<div class="planout">Pick a start date first.</div>';
  });
}
