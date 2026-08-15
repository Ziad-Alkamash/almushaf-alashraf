// المصحف الأشرف — طبقة الاتصال بمصادر بيانات القرآن الكريم
// المصدر الرئيسي: alquran.cloud (نص مصحف حفص «quran-uthmani»، تفسير الميسر «ar.muyassar»، صوت الشيخ العفاسي «ar.alafasy»)
// المصدر الثانوي لمعاني الكلمات: quran.com API v4
const QuranAPI = (() => {
  const BASE = 'https://api.alquran.cloud/v1';
  const QCOM = 'https://api.quran.com/api/v4';
  const CACHE_PREFIX = 'almus-hraf-cache:';

  async function cachedFetchJSON(url, ttlHours = 24 * 30) {
    const key = CACHE_PREFIX + url;
    try {
      const raw = localStorage.getItem(key);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Date.now() - parsed.t < ttlHours * 3600 * 1000) {
          return parsed.d;
        }
      }
    } catch (e) { /* تجاهل أخطاء القراءة من التخزين المحلي */ }

    const res = await fetch(url);
    if (!res.ok) throw new Error('تعذر الاتصال بالخادم: ' + res.status);
    const data = await res.json();
    try {
      localStorage.setItem(key, JSON.stringify({ t: Date.now(), d: data }));
    } catch (e) { /* قد تمتلئ مساحة التخزين، لا بأس بتجاهل ذلك */ }
    return data;
  }

  // قائمة السور الـ 114 (رقم، الاسم العربي، الاسم بالإنجليزية، نوع النزول، عدد الآيات)
  async function getSurahList() {
    const data = await cachedFetchJSON(`${BASE}/meta`);
    return data.data.surahs.references.map((s) => ({
      number: s.number,
      nameAr: s.name,
      nameEn: s.englishName,
      nameTranslation: s.englishNameTranslation,
      ayahCount: s.numberOfAyahs,
      revelationType: s.revelationType === 'Meccan' ? 'مكية' : 'مدنية'
    }));
  }

  // آيات سورة كاملة برسم مصحف حفص (quran-uthmani)
  async function getSurahAyahs(surahNumber) {
    const data = await cachedFetchJSON(`${BASE}/surah/${surahNumber}/quran-uthmani`);
    const s = data.data;
    return {
      number: s.number,
      nameAr: s.name,
      englishName: s.englishName,
      revelationType: s.revelationType === 'Meccan' ? 'مكية' : 'مدنية',
      ayahs: s.ayahs.map((a) => ({
        number: a.number,
        numberInSurah: a.numberInSurah,
        text: a.text,
        juz: a.juz,
        page: a.page
      }))
    };
  }

  // تفسير الميسر لآية محددة
  async function getTafsir(surah, ayah) {
    const data = await cachedFetchJSON(`${BASE}/ayah/${surah}:${ayah}/ar.muyassar`);
    return {
      text: data.data.text,
      source: 'التفسير الميسّر — مجمع الملك فهد لطباعة المصحف الشريف'
    };
  }

  // رابط تلاوة صوتية للآية (الشيخ مشاري العفاسي)
  async function getAyahAudio(surah, ayah) {
    const data = await cachedFetchJSON(`${BASE}/ayah/${surah}:${ayah}/ar.alafasy`, 24 * 365);
    return data.data.audio;
  }

  // معاني الكلمات (تحليل كلمة كلمة) عبر quran.com — مع رجوع آمن عند الفشل
  async function getWordMeanings(surah, ayah) {
    const url = `${QCOM}/verses/by_key/${surah}:${ayah}?language=ar&words=true&word_fields=text_uthmani,translation&word_translation_language=ar`;
    const data = await cachedFetchJSON(url);
    const words = (data.verse && data.verse.words) || [];
    return words
      .filter((w) => w.char_type_name === 'word')
      .map((w) => ({
        text: w.text_uthmani || w.text,
        meaning: (w.translation && w.translation.text) || ''
      }));
  }

  return { getSurahList, getSurahAyahs, getTafsir, getAyahAudio, getWordMeanings };
})();
