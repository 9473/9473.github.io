/* Opt-in translucent book-paper enhancement exclusively for Journal pages. */
(() => {
  function init() {
    const section = document.querySelector('article > section');
    if (!section) return;

    // 1. Add full-page subtle paper fiber grain overlay
    const grain = document.createElement('div');
    grain.className = 'journal-paper-grain';
    grain.setAttribute('aria-hidden', 'true');
    document.body.prepend(grain);

    // 2. Insert quiet Courier typewriter byline below the journal title if date meta exists
    const heading = section.querySelector(':scope > h2:first-child, :scope > h1:first-child');
    const dateMeta = document.querySelector('meta[name="date"]');
    if (heading && dateMeta && dateMeta.content) {
      const byline = document.createElement('p');
      byline.className = 'journal-byline';
      byline.textContent = `by: Zhiyan · ${dateMeta.content}`;
      heading.insertAdjacentElement('afterend', byline);
    }

    // 3. Convert Typst `----` (`—-`) separator paragraphs into classic centered short book rules,
    //    and remove first-line indent on short source/lead-in lines.
    const paragraphs = [...section.querySelectorAll(':scope > p')];
    for (const p of paragraphs) {
      if (p.classList.contains('journal-byline')) continue;
      const text = p.textContent.trim();
      if (/^[—–-]{2,}$/.test(text)) {
        const rule = document.createElement('div');
        rule.className = 'journal-rule';
        rule.setAttribute('aria-hidden', 'true');
        p.replaceWith(rule);
        continue;
      }
      if (/^(原文地址|他说[，,：:]?)/.test(text)) {
        p.classList.add('journal-no-indent');
      }
    }

    // 4. Build authentic mirrored verso bleed-through (纸背微透文字) from the essay's own prose
    const sourceTexts = [...section.querySelectorAll('p:not(.journal-byline), blockquote')]
      .map(el => el.textContent.replace(/\s+/g, ' ').trim())
      .filter(txt => txt.length > 24 && !/^https?:\/\//.test(txt) && !/^原文地址/.test(txt));

    if (sourceTexts.length > 0) {
      // Reverse order so the back of the sheet faintly echoes later paragraphs of the same essay
      const reversed = [...sourceTexts].reverse();
      const verso = document.createElement('div');
      verso.className = 'journal-verso-bleed';
      verso.setAttribute('aria-hidden', 'true');

      // Repeat enough blocks to fill the vertical height of long journal entries
      const repeatCount = Math.max(3, Math.ceil(28 / reversed.length));
      for (let r = 0; r < repeatCount; r++) {
        for (const txt of reversed) {
          const vp = document.createElement('p');
          vp.textContent = txt;
          verso.appendChild(vp);
        }
      }
      section.prepend(verso);
    }

    // 5. Add quiet centered book folio at the end
    const folio = document.createElement('div');
    folio.className = 'journal-folio';
    folio.setAttribute('aria-hidden', 'true');
    folio.textContent = '— 1 —';
    section.appendChild(folio);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init, { once: true });
  } else {
    init();
  }
})();
