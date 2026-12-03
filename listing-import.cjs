const PAGE_HOSTS = new Set(["www.bobaedream.co.kr", "bobaedream.co.kr"]);
const PHOTO_HOST = "file2.bobaedream.co.kr";
const MAX_HTML_BYTES = 4 * 1024 * 1024;
const MAX_IMAGE_BYTES = 20 * 1024 * 1024;
const MAX_TOTAL_IMAGE_BYTES = 60 * 1024 * 1024;
const MAX_PHOTOS = 30;
const MAKERS = [
  "메르세데스-벤츠", "랜드로버", "롤스로이스", "애스턴마틴", "람보르기니", "마세라티", "폭스바겐", "쉐보레", "제네시스", "르노코리아", "KG모빌리티", "알파로메오",
  "BMW", "벤츠", "아우디", "볼보", "렉서스", "토요타", "혼다", "닛산", "인피니티", "재규어", "캐딜락", "링컨", "포드", "지프", "푸조", "시트로엥", "스바루", "테슬라", "BYD", "현대", "기아", "쌍용", "대우", "미니"
].sort((a, b) => b.length - a.length);
const MODEL_PREFIXES = {
  "랜드로버": ["레인지로버 스포츠", "레인지로버 벨라", "레인지로버 이보크", "레인지로버", "디스커버리 스포츠", "디스커버리", "디펜더"],
  "람보르기니": ["우라칸 테크니카", "우라칸 에보", "우루스", "아벤타도르", "우라칸", "레부엘토"],
  "메르세데스-벤츠": ["마이바흐 S클래스", "마이바흐 GLS", "GLC 클래스", "GLE 클래스", "GLS 클래스", "G 클래스", "E 클래스", "S 클래스", "C 클래스", "A 클래스", "CLA 클래스", "CLS 클래스"],
  "벤츠": ["마이바흐 S클래스", "마이바흐 GLS", "GLC 클래스", "GLE 클래스", "GLS 클래스", "G 클래스", "E 클래스", "S 클래스", "C 클래스", "A 클래스", "CLA 클래스", "CLS 클래스"],
  "BMW": ["8시리즈", "7시리즈", "6시리즈", "5시리즈", "4시리즈", "3시리즈", "2시리즈", "1시리즈", "X7", "X6", "X5", "X4", "X3", "X2", "X1", "iX", "i5", "i4", "i7", "M3", "M4", "M5", "Z4"],
  "현대": ["그랜드 스타렉스", "아이오닉 6", "아이오닉 5", "아이오닉", "싼타페", "팰리세이드", "스타리아", "그랜저", "쏘나타", "아반떼", "투싼", "코나", "캐스퍼", "포터", "넥쏘"],
  "기아": ["모하비 더 마스터", "모하비", "스포티지", "쏘렌토", "카니발", "셀토스", "레이", "모닝", "K9", "K8", "K7", "K5", "K3", "EV9", "EV6", "EV3", "봉고"],
  "제네시스": ["GV80", "GV70", "GV60", "G90", "G80", "G70"],
  "아우디": ["e-tron GT", "Q8", "Q7", "Q5", "Q3", "A8", "A7", "A6", "A5", "A4", "A3"],
  "포르쉐": ["파나메라", "타이칸", "카이엔", "마칸", "911", "718"],
  "테슬라": ["Model X", "Model S", "Model 3", "Model Y", "모델 X", "모델 S", "모델 3", "모델 Y"],
  "폭스바겐": ["티구안 올스페이스", "아테온", "투아렉", "티구안", "골프", "폴로", "파사트"]
};

function decodeEntities(value) {
  return String(value || "")
    .replace(/&nbsp;|&#160;/gi, " ")
    .replace(/&amp;/gi, "&").replace(/&quot;/gi, '"').replace(/&#39;|&apos;/gi, "'")
    .replace(/&lt;/gi, "<").replace(/&gt;/gi, ">")
    .replace(/&#(\d+);?/g, (_, n) => { try { return String.fromCodePoint(Number(n)); } catch { return ""; } })
    .replace(/&#x([\da-f]+);?/gi, (_, n) => { try { return String.fromCodePoint(parseInt(n, 16)); } catch { return ""; } });
}
function htmlText(value) {
  return decodeEntities(String(value || "").replace(/<!--[\s\S]*?-->/g, " ").replace(/<(script|style|noscript)\b[^>]*>[\s\S]*?<\/\1>/gi, " ").replace(/<br\s*\/?>/gi, "\n").replace(/<\/(p|div|li|tr|dd|dt|h[1-6])\s*>/gi, "\n").replace(/<[^>]*>/g, " ")).replace(/[\t\f\v ]+/g, " ").replace(/ *\n */g, "\n").replace(/\n{2,}/g, "\n").trim();
}
function attributes(tag) {
  const out = {};
  for (const match of tag.matchAll(/([\w:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/g)) out[match[1].toLowerCase()] = decodeEntities(match[2] ?? match[3] ?? match[4] ?? "");
  return out;
}
function metaContent(html, key) {
  for (const tag of html.matchAll(/<meta\b[^>]*>/gi)) {
    const a = attributes(tag[0]);
    if (a.property?.toLowerCase() === key.toLowerCase() || a.name?.toLowerCase() === key.toLowerCase()) return a.content || "";
  }
  return "";
}
function tableValues(html) {
  const values = new Map();
  for (const row of html.matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi)) {
    const cells = [...row[1].matchAll(/<(th|td)\b[^>]*>([\s\S]*?)<\/\1>/gi)].map(m => htmlText(m[2]));
    for (let i = 0; i + 1 < cells.length; i += 2) if (cells[i]) values.set(cells[i], cells[i + 1]);
  }
  return values;
}
function definitionValue(html, label) {
  const safe = label.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const match = html.match(new RegExp(`<dt\\b[^>]*>\\s*${safe}\\s*<\\/dt>\\s*<dd\\b[^>]*>([\\s\\S]*?)<\\/dd>`, "i"));
  return match ? htmlText(match[1]) : "";
}
function specValue(html, label) {
  const safe = label.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const pattern = new RegExp(`<span\\b(?=[^>]*\\bclass\\s*=\\s*(["'])[^"']*\\btit\\b[^"']*\\1)[^>]*>\\s*${safe}\\s*<\\/span>\\s*<strong\\b[^>]*>([\\s\\S]*?)<\\/strong>`, "i");
  return html.match(pattern)?.[2] ? htmlText(html.match(pattern)[2]) : definitionValue(html, label);
}
function classText(html, tagName, className) {
  const safe = className.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const start = new RegExp(`<${tagName}\\b(?=[^>]*\\bclass\\s*=\\s*(["'])[^"']*\\b${safe}\\b[^"']*\\1)[^>]*>`, "i").exec(html);
  if (!start) return "";
  const open = new RegExp(`<${tagName}\\b[^>]*>|<\\/${tagName}\\s*>`, "gi");
  open.lastIndex = start.index + start[0].length;
  let depth = 1, token;
  while ((token = open.exec(html))) {
    if (token[0].startsWith("</")) depth--;
    else if (!/\/\s*>$/.test(token[0])) depth++;
    if (depth === 0) return htmlText(html.slice(start.index + start[0].length, token.index));
  }
  return "";
}
function numeric(value) {
  const m = String(value || "").match(/[0-9][0-9,]*(?:\.\d+)?/);
  return m ? m[0].replace(/,/g, "") : "";
}
function parsePrice(value) {
  const text = htmlText(value);
  if (!text || /상담|문의|협의|비공개/.test(text)) return "";
  const m = text.match(/([\d,]+(?:\.\d+)?)\s*(억|만원|만|원)/);
  if (!m) return "";
  const n = Number(m[1].replace(/,/g, ""));
  if (!Number.isFinite(n)) return "";
  return String(Math.round(m[2] === "억" ? n * 10000 : (m[2] === "원" ? n / 10000 : n)));
}
function parseMakeModel(fullName) {
  const name = htmlText(fullName).replace(/\s*[-–—]\s*$/, "").trim();
  const make = MAKERS.find(item => name.toLowerCase().startsWith(item.toLowerCase() + " ")) || MAKERS.find(item => name.toLowerCase() === item.toLowerCase());
  if (!make) throw new Error("매물 페이지에서 제조사를 확인하지 못했습니다.");
  const remainder = name.slice(make.length).trim();
  const known = MODEL_PREFIXES[make]?.find(model => remainder.toLowerCase().startsWith(model.toLowerCase() + " ") || remainder.toLowerCase() === model.toLowerCase());
  const model = known || remainder.split(/\s+/)[0] || "";
  const trim = remainder.slice(model.length).trim();
  if (!model) throw new Error("매물 페이지에서 모델명을 확인하지 못했습니다.");
  return { make, model, trim };
}
function getPhotoUrls(html, listingId) {
  const pattern = /(?:https?:)?\/\/?file2\.bobaedream\.co\.kr\/pds\/CyberCar\/\d\/(\d{6})\/img_\1_(\d+)\.jpg/gi;
  const photos = new Map();
  for (const match of html.matchAll(pattern)) {
    if (match[1] !== listingId) continue;
    const url = (match[0].startsWith("//") ? "https:" + match[0] : match[0]).replaceAll("\\/", "/");
    photos.set(Number(match[2]), url);
  }
  return [...photos.entries()].sort((a, b) => a[0] - b[0]).slice(0, MAX_PHOTOS).map(([n, url]) => ({ url, name: `매물 사진 ${String(n).padStart(2, "0")}.jpg` }));
}
function parseBobaedreamListing(html, sourceUrl) {
  const source = new URL(sourceUrl);
  if (!PAGE_HOSTS.has(source.hostname) || source.pathname !== "/cyber/CyberCar_view.php") throw new Error("현재는 보배드림 사이버매장 매물 주소만 가져올 수 있습니다.");
  const listingId = source.searchParams.get("no") || "";
  if (!/^\d{6}$/.test(listingId)) throw new Error("매물 주소에서 등록 번호를 찾지 못했습니다.");
  if (/captcha|자동입력 방지|비정상적인 접근|접근이 제한/i.test(html)) throw new Error("매물 사이트가 자동 요청을 제한했습니다. 잠시 후 다시 시도하거나 직접 입력해 주세요.");
  const pageTitle = metaContent(html, "og:title");
  const described = metaContent(html, "og:description");
  if (!pageTitle || !described) throw new Error("보배드림이 매물 정보를 반환하지 않았습니다. 주소를 확인하거나 잠시 후 다시 시도해 주세요.");
  const identity = described || pageTitle.replace(/\s*중고차\s*\|.*$/i, "").replace(/^\d{2,4}\s*/, "");
  const { make, model, trim } = parseMakeModel(identity);
  const values = tableValues(html);
  const yearSource = pageTitle.match(/^\s*(\d{2,4})\b/)?.[1] || values.get("연식")?.match(/\d{2,4}/)?.[0] || "";
  const year = yearSource.length === 2 ? String(Number(yearSource) < 40 ? 2000 + Number(yearSource) : 1900 + Number(yearSource)) : yearSource;
  const topTitle = classText(html, "div", "title-area");
  const topPrice = classText(html, "span", "price");
  const engine = numeric(values.get("배기량"));
  const mileage = numeric(values.get("주행거리"));
  const power = numeric(specValue(html, "최고출력"));
  const torque = numeric(specValue(html, "최대토크"));
  const drive = specValue(html, "구동방식");
  const photos = getPhotoUrls(html, listingId);
  const description = classText(html, "div", "explanation-box").slice(0, 4000);
  const featureText = description.match(/본 차량상태[\s\S]*?(?=▶|$)/)?.[0] || "";
  const highlights = [...featureText.matchAll(/(?:^|\n)\s*[-》]\s*([^\n]{2,80})/g)].map(m => m[1].trim()).filter(Boolean).slice(0, 5);
  const sellerData = classText(html, "div", "seller-data");
  const dealer = sellerData.split(/판매중|판매완료/)[0].replace(/인증딜러|\s+/g, " ").trim();
  if (!pageTitle || !year || !photos.length) throw new Error("페이지에서 연식 또는 등록 사진을 확인하지 못했습니다.");
  return {
    sourceUrl: new URL(sourceUrl).href,
    vehicle: {
      listingType: "중고차", make, model, trim, year,
      price: parsePrice(topPrice), currency: "KRW", saleMethod: "협의",
      mileage, engine, power, torque,
      color: values.get("색상") || "", transmission: values.get("변속기") || "", fuel: values.get("연료") || "",
      drive,
      dealer, businessName: definitionValue(html, "소속").replace(/\s*\([^)]*\)\s*$/, ""),
      phone: definitionValue(html, "휴대폰"), address: definitionValue(html, "주소").replace(/\s*지도 보기\s*$/, ""),
      description
    },
    highlights,
    photos
  };
}

async function readLimited(response, limit, label) {
  const size = Number(response.headers.get("content-length"));
  if (Number.isFinite(size) && size > limit) throw new Error(`${label}이 허용 크기를 초과했습니다.`);
  const reader = response.body?.getReader();
  if (!reader) return Buffer.from(await response.arrayBuffer());
  const chunks = []; let total = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > limit) { await reader.cancel(); throw new Error(`${label}이 허용 크기를 초과했습니다.`); }
    chunks.push(Buffer.from(value));
  }
  return Buffer.concat(chunks, total);
}
async function fetchPage(url) {
  let current = new URL(url);
  for (let i = 0; i < 4; i++) {
    if (!PAGE_HOSTS.has(current.hostname) || current.pathname !== "/cyber/CyberCar_view.php") throw new Error("보배드림 매물 주소로 이동하지 않아 가져오기를 중단했습니다.");
    const response = await fetch(current, { redirect: "manual", signal: AbortSignal.timeout(18000), headers: { "User-Agent": "Mozilla/5.0 (compatible; BobaeCarImporter/1.0)", "Accept": "text/html,application/xhtml+xml", "Accept-Language": "ko-KR,ko;q=0.9,en;q=0.5", "Referer": "https://www.bobaedream.co.kr/" } });
    if (response.status >= 300 && response.status < 400) {
      const location = response.headers.get("location");
      if (!location) throw new Error("매물 페이지 주소가 다른 곳으로 이동했습니다.");
      current = new URL(location, current); continue;
    }
    if (!response.ok) throw new Error(`매물 사이트 응답 오류 (${response.status})`);
    const html = (await readLimited(response, MAX_HTML_BYTES, "매물 페이지")).toString("utf8");
    return html;
  }
  throw new Error("매물 페이지의 이동이 너무 많습니다.");
}
async function fetchPhoto(photo) {
  const url = new URL(photo.url);
  if (url.protocol !== "https:" || url.hostname !== PHOTO_HOST || !/^\/pds\/CyberCar\/\d\/\d{6}\/img_\d{6}_\d+\.jpg$/.test(url.pathname)) throw new Error("허용되지 않은 매물 사진 주소입니다.");
  const response = await fetch(url, { redirect: "manual", signal: AbortSignal.timeout(20000), headers: { "User-Agent": "Mozilla/5.0 (compatible; BobaeCarImporter/1.0)", "Referer": "https://www.bobaedream.co.kr/" } });
  if (response.status >= 300 && response.status < 400) throw new Error("매물 사진 주소가 다른 곳으로 이동했습니다.");
  if (!response.ok) throw new Error(`매물 사진을 받지 못했습니다 (${response.status}).`);
  const type = (response.headers.get("content-type") || "").split(";")[0].toLowerCase();
  if (type !== "image/jpeg") throw new Error("매물 사진 형식이 JPG가 아닙니다.");
  const bytes = await readLimited(response, MAX_IMAGE_BYTES, "매물 사진");
  return { dataUrl: `data:image/jpeg;base64,${bytes.toString("base64")}`, name: photo.name, byteLength: bytes.length };
}
async function importBobaedreamListing(sourceUrl) {
  const html = await fetchPage(sourceUrl);
  const parsed = parseBobaedreamListing(html, sourceUrl);
  let totalBytes = 0;
  const photos = [];
  for (let i = 0; i < parsed.photos.length; i += 3) {
    const batch = await Promise.all(parsed.photos.slice(i, i + 3).map(fetchPhoto));
    for (const photo of batch) {
      totalBytes += photo.byteLength;
      if (totalBytes > MAX_TOTAL_IMAGE_BYTES) throw new Error("매물 사진 전체 용량이 너무 커서 가져오기를 중단했습니다.");
      photos.push({ dataUrl: photo.dataUrl, name: photo.name });
    }
  }
  if (!photos.length) throw new Error("매물 페이지에서 사진을 가져오지 못했습니다.");
  return { ...parsed, photos };
}

module.exports = { parseBobaedreamListing, importBobaedreamListing };
