// المصحف الأشرف — منطق التطبيق الرئيسي
(() => {
  'use strict';

  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

  const state = {
    surahList: [],
    currentSurah: 1,
    currentAyahs: null,
    activeAyah: null, // {surah, ayah, text}
    audioEl: null
  };

  /* ---------------------------------------------------------------- */
  /* أدوات مساعدة عامة                                                 */
  /* ---------------------------------------------------------------- */
  const ARABIC_DIGITS = ['٠', '١', '٢', '٣', '٤', '٥', '٦', '٧', '٨', '٩'];
  function toArabicDigits(n) {
    return String(n).split('').map((d) => (ARABIC_DIGITS[d] !== undefined ? ARABIC_DIGITS[d] : d)).join('');
  }

  let toastTimer = null;
  function showToast(msg) {
    const el = $('#toast');
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('show'), 2200);
  }

  function openOverlay(id) { $(id).classList.add('open'); document.body.classList.add('no-scroll'); }
  function closeOverlay(id) { $(id).classList.remove('open'); document.body.classList.remove('no-scroll'); }

  /* ---------------------------------------------------------------- */
  /* التبويبات السفلية                                                 */
  /* ---------------------------------------------------------------- */
  function initTabs() {
    $$('.tab-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        $$('.tab-btn').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        const tab = btn.dataset.tab;
        $$('.view').forEach((v) => v.classList.remove('active'));
        $(`#view-${tab}`).classList.add('active');
        $('#header-context').textContent =
          tab === 'quran' ? 'المصحف الأشرف' : tab === 'azkar' ? 'الأذكار' : 'الأدعية الصحيحة';
      });
    });
  }

  /* ---------------------------------------------------------------- */
  /* فهرس السور                                                        */
  /* ---------------------------------------------------------------- */
  async function loadSurahIndex() {
    try {
      state.surahList = await QuranAPI.getSurahList();
      renderSurahList(state.surahList);
    } catch (e) {
      $('#surah-list').innerHTML = `<p class="error-text">تعذر تحميل فهرس السور. تأكد من اتصال جهاز راسبيري باي بالإنترنت ثم أعد المحاولة.</p>`;
    }
  }

  function renderSurahList(list) {
    const wrap = $('#surah-list');
    wrap.innerHTML = list
      .map(
        (s) => `
      <button class="surah-item" data-num="${s.number}">
        <span class="surah-item-num">${toArabicDigits(s.number)}</span>
        <span class="surah-item-info">
          <span class="surah-item-name">سورة ${s.nameAr.replace('سورة ', '')}</span>
          <span class="surah-item-sub">${s.revelationType} · ${toArabicDigits(s.ayahCount)} آية</span>
        </span>
      </button>`
      )
      .join('');
    $$('.surah-item', wrap).forEach((btn) => {
      btn.addEventListener('click', () => {
        loadSurah(Number(btn.dataset.num));
        closeOverlay('#index-overlay');
        switchToQuranTab();
      });
    });
  }

  function switchToQuranTab() {
    $$('.tab-btn').forEach((b) => b.classList.toggle('active', b.dataset.tab === 'quran'));
    $$('.view').forEach((v) => v.classList.toggle('active', v.id === 'view-quran'));
    $('#header-context').textContent = 'المصحف الأشرف';
  }

  function initIndexOverlay() {
    $('#btn-index').addEventListener('click', () => openOverlay('#index-overlay'));
    $('#btn-close-index').addEventListener('click', () => closeOverlay('#index-overlay'));
    $('#surah-search').addEventListener('input', (e) => {
      const q = e.target.value.trim();
      if (!q) return renderSurahList(state.surahList);
      const filtered = state.surahList.filter(
        (s) => s.nameAr.includes(q) || s.nameEn.toLowerCase().includes(q.toLowerCase())
      );
      renderSurahList(filtered);
    });
  }

  /* ---------------------------------------------------------------- */
  /* عرض المصحف                                                        */
  /* ---------------------------------------------------------------- */
  async function loadSurah(number) {
    const container = $('#ayat-container');
    container.innerHTML = `<p class="loading-text">جارٍ تحميل السورة...</p>`;
    try {
      const surah = await QuranAPI.getSurahAyahs(number);
      state.currentSurah = number;
      state.currentAyahs = surah;
      localStorage.setItem('almus-hraf:currentSurah', String(number));

      $('#surah-name-ar').textContent = surah.nameAr.replace('سورة ', '');
      $('#surah-meta').textContent = `${surah.revelationType} · ${toArabicDigits(surah.ayahs.length)} آية`;

      // البسملة: تُعرض في مقدمة كل سورة عدا التوبة (٩)، والفاتحة تحتوي البسملة كآيتها الأولى أصلاً
      const bismillahEl = $('#bismillah');
      bismillahEl.style.display = number === 9 || number === 1 ? 'none' : 'block';

      renderAyahs(surah);
      $('#surah-progress').textContent = `${toArabicDigits(number)} / ١١٤`;
      $('#mushaf-wrap').scrollTo({ top: 0, behavior: 'instant' in window ? 'instant' : 'auto' });
    } catch (e) {
      container.innerHTML = `<p class="error-text">تعذّر تحميل السورة. تحقّق من اتصال الإنترنت وحاول مجددًا.<br><button class="chip-btn" id="retry-surah">إعادة المحاولة</button></p>`;
      const retry = $('#retry-surah');
      if (retry) retry.addEventListener('click', () => loadSurah(number));
    }
  }

  function renderAyahs(surah) {
    const container = $('#ayat-container');
    const frag = document.createDocumentFragment();
    surah.ayahs.forEach((a) => {
      const span = document.createElement('span');
      span.className = 'ayah';
      span.dataset.surah = surah.number;
      span.dataset.ayah = a.numberInSurah;

      // في الفاتحة، الآية الأولى تحتوي البسملة ضمن نصها من مصدر البيانات
      span.textContent = a.text + ' ';

      const marker = document.createElement('span');
      marker.className = 'ayah-marker';
      marker.textContent = toArabicDigits(a.numberInSurah);
      span.appendChild(marker);

      span.addEventListener('click', () => openAyahModal(surah.number, a.numberInSurah, a.text, surah.nameAr));
      frag.appendChild(span);
    });
    container.innerHTML = '';
    container.appendChild(frag);
  }

  function initSurahNav() {
    $('#btn-prev-surah').addEventListener('click', () => {
      const n = state.currentSurah > 1 ? state.currentSurah - 1 : 114;
      loadSurah(n);
    });
    $('#btn-next-surah').addEventListener('click', () => {
      const n = state.currentSurah < 114 ? state.currentSurah + 1 : 1;
      loadSurah(n);
    });
  }

  /* ---------------------------------------------------------------- */
  /* نافذة خيارات الآية (تفسير / سبب النزول / معاني الكلمات / استماع)   */
  /* ---------------------------------------------------------------- */
  function openAyahModal(surah, ayah, text, surahNameAr) {
    state.activeAyah = { surah, ayah, text, surahNameAr };
    $('#ayah-modal-title').textContent = `سورة ${surahNameAr.replace('سورة ', '')} — الآية ${toArabicDigits(ayah)}`;
    $('#ayah-modal-text').textContent = text;
    $('#ayah-panel-content').innerHTML = '';
    $('#ayah-panel-content').classList.remove('open');
    $$('.option-btn').forEach((b) => b.classList.remove('active'));

    // تحديث حالة زر الاستماع/الحفظ
    const audioBtn = $('#btn-ayah-audio');
    audioBtn.querySelector('.opt-icon').innerHTML = '<svg><use href="#icon-play"></use></svg>';
    if (state.audioEl) { state.audioEl.pause(); state.audioEl = null; }

    openOverlay('#ayah-overlay');
  }

  function initAyahModal() {
    $('#btn-close-ayah').addEventListener('click', () => closeOverlay('#ayah-overlay'));

    $$('.option-btn').forEach((btn) => {
      btn.addEventListener('click', () => handleAyahOption(btn.dataset.panel, btn));
    });
  }

  async function handleAyahOption(panel, btnEl) {
    const { surah, ayah, text, surahNameAr } = state.activeAyah;
    const panelEl = $('#ayah-panel-content');

    if (panel === 'audio') {
      return toggleAyahAudio(btnEl);
    }
    if (panel === 'bookmark') {
      localStorage.setItem(
        'almus-hraf:bookmark',
        JSON.stringify({ surah, ayah, surahNameAr, savedAt: Date.now() })
      );
      showToast(`تم حفظ آخر قراءة: سورة ${surahNameAr.replace('سورة ', '')} — آية ${toArabicDigits(ayah)}`);
      return;
    }

    $$('.option-btn').forEach((b) => b.classList.toggle('active', b === btnEl));
    panelEl.classList.add('open');
    panelEl.innerHTML = `<p class="loading-text">جارٍ التحميل...</p>`;

    try {
      if (panel === 'tafsir') {
        const t = await QuranAPI.getTafsir(surah, ayah);
        panelEl.innerHTML = `<p class="panel-text">${escapeHTML(t.text)}</p><p class="panel-source">${escapeHTML(t.source)}</p>`;
      } else if (panel === 'asbab') {
        const key = `${surah}:${ayah}`;
        const found = ASBAB_DATA[key];
        panelEl.innerHTML = found
          ? `<p class="panel-text">${escapeHTML(found)}</p>`
          : `<p class="panel-text muted">${escapeHTML(ASBAB_FALLBACK)}</p>`;
      } else if (panel === 'gharib') {
        const words = await QuranAPI.getWordMeanings(surah, ayah);
        if (!words.length) throw new Error('no-data');
        panelEl.innerHTML = `<div class="gharib-list">${words
          .map(
            (w) => `<div class="gharib-item"><span class="gharib-word">${escapeHTML(w.text)}</span><span class="gharib-meaning">${escapeHTML(w.meaning || '—')}</span></div>`
          )
          .join('')}</div>`;
      }
    } catch (e) {
      panelEl.innerHTML = `<p class="error-text">تعذّر تحميل هذا المحتوى الآن. تأكد من الاتصال بالإنترنت وحاول مرة أخرى.</p>`;
    }
  }

  function escapeHTML(str) {
    return String(str)
      .replaceAll('&', '&amp;')
      .replaceAll('<', '&lt;')
      .replaceAll('>', '&gt;');
  }

  async function toggleAyahAudio(btnEl) {
    const iconWrap = btnEl.querySelector('.opt-icon');
    if (state.audioEl && !state.audioEl.paused) {
      state.audioEl.pause();
      iconWrap.innerHTML = '<svg><use href="#icon-play"></use></svg>';
      return;
    }
    try {
      if (!state.audioEl) {
        iconWrap.innerHTML = '⏳';
        const { surah, ayah } = state.activeAyah;
        const url = await QuranAPI.getAyahAudio(surah, ayah);
        state.audioEl = new Audio(url);
        state.audioEl.addEventListener('ended', () => {
          iconWrap.innerHTML = '<svg><use href="#icon-play"></use></svg>';
        });
      }
      await state.audioEl.play();
      iconWrap.innerHTML = '<svg><use href="#icon-pause"></use></svg>';
    } catch (e) {
      iconWrap.innerHTML = '<svg><use href="#icon-play"></use></svg>';
      showToast('تعذّر تشغيل الصوت، تحقّق من الاتصال بالإنترنت');
    }
  }

  /* ---------------------------------------------------------------- */
  /* الأذكار والأدعية                                                  */
  /* ---------------------------------------------------------------- */
  function renderAccordion(containerId, dataset) {
    const wrap = $(containerId);
    wrap.innerHTML = dataset
      .map(
        (section, i) => `
      <div class="accordion-section" data-idx="${i}">
        <button class="accordion-head">
          <span class="acc-icon">${section.icon}</span>
          <span class="acc-title">${escapeHTML(section.title)}</span>
          <span class="acc-count">${toArabicDigits(section.items.length)}</span>
        </button>
        <div class="accordion-body">
          ${section.items
            .map(
              (it) => `
            <div class="dhikr-card">
              <p class="dhikr-text">${escapeHTML(it.text)}</p>
              <div class="dhikr-foot">
                ${it.note ? `<span class="dhikr-note">${escapeHTML(it.note)}</span>` : ''}
                ${it.count && it.count > 1 ? `<span class="dhikr-count">×${toArabicDigits(it.count)}</span>` : ''}
                ${it.source ? `<span class="dhikr-source">${escapeHTML(it.source)}</span>` : ''}
              </div>
            </div>`
            )
            .join('')}
        </div>
      </div>`
      )
      .join('');

    $$('.accordion-head', wrap).forEach((head) => {
      head.addEventListener('click', () => {
        head.parentElement.classList.toggle('open');
      });
    });
  }

  /* ---------------------------------------------------------------- */
  /* الإعدادات                                                         */
  /* ---------------------------------------------------------------- */
  function initSettings() {
    $('#btn-settings').addEventListener('click', () => openOverlay('#settings-overlay'));
    $('#btn-close-settings').addEventListener('click', () => closeOverlay('#settings-overlay'));

    const root = document.documentElement;
    let fontStep = Number(localStorage.getItem('almus-hraf:fontStep') || 0);
    applyFontStep();

    function applyFontStep() {
      root.style.setProperty('--ayah-font-scale', (1 + fontStep * 0.08).toFixed(2));
    }
    $('#font-inc').addEventListener('click', () => {
      fontStep = Math.min(fontStep + 1, 5);
      applyFontStep();
      localStorage.setItem('almus-hraf:fontStep', String(fontStep));
    });
    $('#font-dec').addEventListener('click', () => {
      fontStep = Math.max(fontStep - 1, -3);
      applyFontStep();
      localStorage.setItem('almus-hraf:fontStep', String(fontStep));
    });

    const savedTheme = localStorage.getItem('almus-hraf:theme') || 'paper';
    document.body.classList.toggle('theme-night', savedTheme === 'night');
    $$('.theme-choice').forEach((b) => {
      b.classList.toggle('active', b.dataset.theme === savedTheme);
      b.addEventListener('click', () => {
        document.body.classList.toggle('theme-night', b.dataset.theme === 'night');
        localStorage.setItem('almus-hraf:theme', b.dataset.theme);
        $$('.theme-choice').forEach((x) => x.classList.remove('active'));
        b.classList.add('active');
      });
    });

    $('#btn-goto-lastread').addEventListener('click', async () => {
      const raw = localStorage.getItem('almus-hraf:bookmark');
      if (!raw) return showToast('لا توجد علامة محفوظة بعد');
      const bm = JSON.parse(raw);
      closeOverlay('#settings-overlay');
      switchToQuranTab();
      await loadSurah(bm.surah);
      setTimeout(() => {
        const target = $(`.ayah[data-ayah="${bm.ayah}"]`);
        if (target) {
          target.scrollIntoView({ behavior: 'smooth', block: 'center' });
          target.classList.add('ayah-highlight');
          setTimeout(() => target.classList.remove('ayah-highlight'), 2500);
        }
      }, 300);
    });
  }

  /* ---------------------------------------------------------------- */
  /* التسجيل والتشغيل                                                  */
  /* ---------------------------------------------------------------- */
  function registerServiceWorker() {
    if ('serviceWorker' in navigator) {
      window.addEventListener('load', () => {
        navigator.serviceWorker.register('sw.js').catch(() => {});
      });
    }
  }

  function initOverlayBackdrops() {
    $$('.overlay').forEach((ov) => {
      ov.addEventListener('click', (e) => {
        if (e.target === ov) ov.classList.remove('open');
      });
    });
  }

  async function init() {
    initTabs();
    initIndexOverlay();
    initSurahNav();
    initAyahModal();
    initSettings();
    initOverlayBackdrops();
    registerServiceWorker();

    renderAccordion('#azkar-accordion', AZKAR_DATA);
    renderAccordion('#duas-accordion', DUAS_DATA);

    loadSurahIndex();
    const savedSurah = Number(localStorage.getItem('almus-hraf:currentSurah') || 1);
    await loadSurah(savedSurah);

    setTimeout(() => {
      const splash = $('#splash');
      if (splash) {
        splash.classList.add('fade-out');
        setTimeout(() => splash.remove(), 600);
      }
    }, 500);
  }

  document.addEventListener('DOMContentLoaded', init);
})();
