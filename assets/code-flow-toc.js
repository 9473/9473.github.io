/* Minimalist top-left outline TOC bar for opt-in code-flow posts. */
(() => {
  function init() {
    const content = document.querySelector('.code-flow-content');
    if (!content) return;

    const firstHeading = content.querySelector(':scope > h2:first-child, :scope > h1:first-child');
    const headings = [...content.querySelectorAll('h2, h3, h4, h5')].filter(h => h !== firstHeading);
    if (headings.length < 2) return;

    // Ensure every heading has a stable anchor id
    const usedIds = new Set();
    headings.forEach((h, idx) => {
      if (!h.id) {
        let base = h.textContent
          .trim()
          .toLowerCase()
          .replace(/[^\p{L}\p{N}]+/gu, '-')
          .replace(/^-+|-+$/g, '')
          .slice(0, 42);
        if (!base) base = `section-${idx + 1}`;
        let id = base;
        let n = 2;
        while (usedIds.has(id) || document.getElementById(id)) {
          id = `${base}-${n++}`;
        }
        h.id = id;
      }
      usedIds.add(h.id);
    });

    // Build top-left outline container (use div[role="navigation"] to avoid openai.css bare aside/nav rules)
    const aside = document.createElement('div');
    aside.className = 'code-flow-toc';
    aside.setAttribute('role', 'navigation');
    aside.setAttribute('aria-label', '文章大纲');

    const header = document.createElement('div');
    header.className = 'code-flow-toc-head';

    const titleBtn = document.createElement('button');
    titleBtn.type = 'button';
    titleBtn.className = 'code-flow-toc-title';
    titleBtn.textContent = 'OUTLINE';
    titleBtn.title = '回到顶部';
    titleBtn.addEventListener('click', () => {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });

    const metaWrap = document.createElement('div');
    metaWrap.className = 'code-flow-toc-meta';

    const progressEl = document.createElement('span');
    progressEl.className = 'code-flow-toc-progress';
    progressEl.textContent = '0%';

    const toggleBtn = document.createElement('button');
    toggleBtn.type = 'button';
    toggleBtn.className = 'code-flow-toc-toggle';
    toggleBtn.setAttribute('aria-expanded', 'true');
    toggleBtn.setAttribute('aria-label', '收起或展开目录');
    toggleBtn.textContent = '−';

    metaWrap.append(progressEl, toggleBtn);
    header.append(titleBtn, metaWrap);

    const listWrap = document.createElement('div');
    listWrap.className = 'code-flow-toc-body';

    const indicator = document.createElement('span');
    indicator.className = 'code-flow-toc-indicator';
    indicator.setAttribute('aria-hidden', 'true');

    const ul = document.createElement('ul');
    ul.className = 'code-flow-toc-list';

    const links = [];
    headings.forEach(h => {
      const li = document.createElement('li');
      const level = h.tagName === 'H3' || h.tagName === 'H2' ? 1 : 2;
      li.className = `code-flow-toc-item level-${level}`;

      const a = document.createElement('a');
      a.href = `#${h.id}`;
      a.textContent = h.textContent.trim();
      a.addEventListener('click', e => {
        e.preventDefault();
        h.scrollIntoView({ behavior: 'smooth', block: 'start' });
        if (history.replaceState) history.replaceState(null, '', `#${h.id}`);
        if (window.innerWidth < 1160) setCollapsed(true);
      });

      li.appendChild(a);
      ul.appendChild(li);
      links.push({ heading: h, link: a, item: li });
    });

    listWrap.append(indicator, ul);
    aside.append(header, listWrap);
    document.body.appendChild(aside);

    let collapsed = window.innerWidth < 1160;
    function setCollapsed(next) {
      collapsed = next;
      aside.classList.toggle('is-collapsed', collapsed);
      toggleBtn.setAttribute('aria-expanded', String(!collapsed));
      toggleBtn.textContent = collapsed ? '+' : '−';
      // Notify layout observers (e.g., code-flow.js clearance)
      window.dispatchEvent(new Event('resize'));
    }
    setCollapsed(collapsed);

    toggleBtn.addEventListener('click', () => setCollapsed(!collapsed));

    // Active heading tracking & reading progress
    let activeIdx = -1;
    let rafId = 0;

    function syncActive() {
      rafId = 0;
      const scrollTop = window.scrollY || document.documentElement.scrollTop || 0;
      const docRange = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
      const pct = Math.min(100, Math.max(0, Math.round((scrollTop / docRange) * 100)));
      progressEl.textContent = `${pct}%`;

      // Find the last heading that has scrolled above the reading threshold (130px from top)
      let current = 0;
      const threshold = 132;
      for (let i = 0; i < links.length; i++) {
        const top = links[i].heading.getBoundingClientRect().top;
        if (top <= threshold) current = i;
        else break;
      }

      if (current !== activeIdx) {
        if (activeIdx >= 0) links[activeIdx].link.classList.remove('is-active');
        activeIdx = current;
        const active = links[activeIdx];
        active.link.classList.add('is-active');

        // Move cobalt indicator smoothly to active item
        const itemTop = active.item.offsetTop;
        const itemHeight = active.item.offsetHeight;
        indicator.style.transform = `translateY(${itemTop + 4}px)`;
        indicator.style.height = `${Math.max(12, itemHeight - 8)}px`;
        indicator.style.opacity = '1';

        // Keep active item visible inside scrollable TOC if long
        if (!collapsed) {
          const wrapTop = listWrap.scrollTop;
          const wrapBottom = wrapTop + listWrap.clientHeight;
          if (itemTop < wrapTop + 16) {
            listWrap.scrollTo({ top: Math.max(0, itemTop - 24), behavior: 'smooth' });
          } else if (itemTop + itemHeight > wrapBottom - 16) {
            listWrap.scrollTo({ top: itemTop + itemHeight - listWrap.clientHeight + 24, behavior: 'smooth' });
          }
        }
      }
    }

    function scheduleSync() {
      if (!rafId) rafId = requestAnimationFrame(syncActive);
    }

    window.addEventListener('scroll', scheduleSync, { passive: true });
    window.addEventListener('resize', () => {
      activeIdx = -1;
      scheduleSync();
    }, { passive: true });

    // Initial sync after layout settles
    requestAnimationFrame(syncActive);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init, { once: true });
  } else {
    init();
  }
})();
