/**
 * lighthouse.js
 * Lighthouse 실행 및 결과 파싱 모듈
 */

const THROTTLE_PRESETS = {
  none:   { rttMs: 0,   throughputKbps: 0,      cpuSlowdownMultiplier: 1,   requestLatencyMs: 0,     downloadThroughputKbps: 0,       uploadThroughputKbps: 0,   offline: false },
  fast3g: { rttMs: 150, throughputKbps: 1638.4,  cpuSlowdownMultiplier: 4,   requestLatencyMs: 562.5, downloadThroughputKbps: 1474.56, uploadThroughputKbps: 675, offline: false },
  slow3g: { rttMs: 300, throughputKbps: 400,     cpuSlowdownMultiplier: 6,   requestLatencyMs: 562.5, downloadThroughputKbps: 400,     uploadThroughputKbps: 400, offline: false },
  '4g':   { rttMs: 20,  throughputKbps: 9216,    cpuSlowdownMultiplier: 1.5, requestLatencyMs: 20,    downloadThroughputKbps: 9216,    uploadThroughputKbps: 9216, offline: false },
};

export async function runLighthouse({ url, device, throttle, categories, onProgress }) {
  let chromeLauncher = null;
  let chromeProcess = null;

  try {
    // ── 1. chrome-launcher import ────────────────────────────
    onProgress('launch', 'Chrome 브라우저 실행 중...');
    chromeLauncher = await import('chrome-launcher');

    // chrome-launcher 버전에 따라 export 구조가 다름
    const launchFn = chromeLauncher.launch
      || chromeLauncher.default?.launch
      || chromeLauncher.ChromeLauncher?.launch;

    if (!launchFn) throw new Error('chrome-launcher에서 launch 함수를 찾을 수 없습니다.');

    chromeProcess = await launchFn({
      chromeFlags: [
        '--headless=new',
        '--no-sandbox',
        '--disable-gpu',
        '--disable-dev-shm-usage',
        '--disable-setuid-sandbox',
        '--allow-insecure-localhost',
        '--ignore-certificate-errors',
      ],
    });

    console.log(`[Chrome] launched on port ${chromeProcess.port}`);

    // ── 2. Lighthouse import ─────────────────────────────────
    onProgress('configure', '분석 설정 구성 중...');
    const lighthouseModule = await import('lighthouse');
    const lighthouseFn = lighthouseModule.default || lighthouseModule.lighthouse;

    if (!lighthouseFn) throw new Error('lighthouse 모듈을 불러올 수 없습니다.');

    const config = buildConfig({ device, throttle, categories });

    // ── 3. 분석 실행 ─────────────────────────────────────────
    onProgress('analyze', `${url} 분석 중... (30초~2분 소요)`);
    const runnerResult = await lighthouseFn(
      url,
      { port: chromeProcess.port, output: 'json', logLevel: 'error' },
      config
    );

    if (!runnerResult?.lhr) throw new Error('Lighthouse 분석 결과를 받지 못했습니다.');

    // ── 4. 결과 파싱 ─────────────────────────────────────────
    onProgress('parse', '결과 데이터 처리 중...');
    const result = parseResults(runnerResult.lhr);

    onProgress('done', '분석 완료!');
    return result;

  } finally {
    // Chrome 프로세스 안전하게 종료
    if (chromeProcess) {
      try {
        if (typeof chromeProcess.kill === 'function') {
          await chromeProcess.kill();
        } else if (typeof chromeProcess.process?.kill === 'function') {
          chromeProcess.process.kill();
        }
      } catch (e) {
        console.warn('[Chrome] kill error (무시):', e.message);
      }
    }
  }
}

// ── Config ───────────────────────────────────────────────
function buildConfig({ device, throttle, categories }) {
  const isMobile = device === 'mobile';
  const useThrottle = throttle !== 'none';
  return {
    extends: 'lighthouse:default',
    settings: {
      onlyCategories: categories,
      formFactor: isMobile ? 'mobile' : 'desktop',
      screenEmulation: isMobile
        ? { mobile: true,  width: 390,  height: 844, deviceScaleFactor: 3, disabled: false }
        : { mobile: false, width: 1350, height: 940, deviceScaleFactor: 1, disabled: false },
      throttlingMethod: useThrottle ? 'simulate' : 'provided',
      throttling: THROTTLE_PRESETS[throttle] || THROTTLE_PRESETS.none,
    },
  };
}

// ── Result Parsing ────────────────────────────────────────
function parseResults(lhr) {
  const audits = lhr.audits;
  const cats   = lhr.categories;

  const scores = {
    perf: Math.round((cats.performance?.score    || 0) * 100),
    seo:  Math.round((cats.seo?.score            || 0) * 100),
    a11y: Math.round((cats.accessibility?.score  || 0) * 100),
    bp:   Math.round((cats['best-practices']?.score || 0) * 100),
  };

  const vitals = {
    lcp:  fmtMetric(audits['largest-contentful-paint']),
    fid:  fmtMetric(audits['interaction-to-next-paint'] || audits['max-potential-fid']),
    cls:  fmtMetric(audits['cumulative-layout-shift']),
    ttfb: fmtMetric(audits['server-response-time']),
    tbt:  fmtMetric(audits['total-blocking-time']),
    fcp:  fmtMetric(audits['first-contentful-paint']),
    si:   fmtMetric(audits['speed-index']),
    tti:  fmtMetric(audits['interactive']),
  };

  const networkRequests = parseNetworkRequests(audits);
  const files           = parseFileAnalysis(networkRequests);
  const waterfall       = parseWaterfall(networkRequests);
  const recommendations = parseRecommendations(audits);

  return {
    scores,
    vitals,
    files,
    waterfall,
    recommendations,
    systemInfo: {
      bundle:   fmtBytes(files.reduce((a, f) => a + (f.transferSize || 0), 0)),
      requests: networkRequests.length,
      jsExec:   fmtMetric(audits['bootup-time']),
      domNodes: audits['dom-size']?.numericValue
        ? Math.round(audits['dom-size'].numericValue).toLocaleString()
        : '--',
    },
    timestamp: new Date().toISOString(),
    url: lhr.finalDisplayedUrl,
  };
}

function fmtMetric(audit) {
  if (!audit) return { value: null, displayValue: '--', score: null };
  return {
    value:        audit.numericValue != null ? Math.round(audit.numericValue) : null,
    displayValue: audit.displayValue || '--',
    score:        audit.score != null ? Math.round(audit.score * 100) : null,
  };
}

function fmtBytes(bytes) {
  if (!bytes) return '--';
  if (bytes < 1024)             return `${bytes}B`;
  if (bytes < 1024 * 1024)      return `${(bytes / 1024).toFixed(1)}KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)}MB`;
}

function normalizeType(type) {
  const map = { Script: 'JS', Stylesheet: 'CSS', Image: 'IMG', Font: 'FONT',
    Document: 'HTML', XHR: 'XHR', Fetch: 'FETCH', Media: 'MEDIA' };
  return map[type] || 'OTHER';
}

function parseNetworkRequests(audits) {
  const items = audits['network-requests']?.details?.items || [];
  return items.map(item => ({
    url:          item.url || '',
    resourceType: item.resourceType || 'Other',
    transferSize: item.transferSize || 0,
    resourceSize: item.resourceSize || 0,
    startTime:    item.startTime    || 0,
    endTime:      item.endTime      || 0,
    duration:     (item.endTime || 0) - (item.startTime || 0),
    statusCode:   item.statusCode   || 0,
  }));
}

function parseFileAnalysis(networkRequests) {
  const map = {};
  networkRequests.forEach(req => {
    const name = req.url.split('/').pop().split('?')[0] || req.url;
    if (!map[name]) {
      map[name] = {
        name,
        type: normalizeType(req.resourceType),
        size: 0, transferSize: 0,
        cached: req.statusCode === 304 || req.transferSize === 0,
        url: req.url,
      };
    }
    map[name].size         += req.resourceSize;
    map[name].transferSize += req.transferSize;
  });
  return Object.values(map)
    .sort((a, b) => b.size - a.size)
    .slice(0, 20)
    .map(f => ({ ...f, sizeFormatted: fmtBytes(f.size), transferFormatted: fmtBytes(f.transferSize) }));
}

function parseWaterfall(networkRequests) {
  if (!networkRequests.length) return [];
  const minStart = Math.min(...networkRequests.map(r => r.startTime));
  return networkRequests.slice(0, 20).map(req => ({
    name:         req.url.split('/').pop().split('?')[0] || req.url,
    url:          req.url,
    type:         normalizeType(req.resourceType),
    startMs:      Math.round((req.startTime - minStart) * 1000),
    durationMs:   Math.round(req.duration * 1000),
    transferSize: req.transferSize,
  }));
}

function parseRecommendations(audits) {
  const checks = [
    { id: 'render-blocking-resources',     icon: '🚫', title: '렌더 블로킹 리소스 제거',        impact: 'high' },
    { id: 'unused-javascript',             icon: '⚙️', title: '사용하지 않는 JavaScript 제거',  impact: 'high' },
    { id: 'uses-optimized-images',         icon: '🖼️', title: '이미지 최적화',                  impact: 'high' },
    { id: 'unused-css-rules',              icon: '🎨', title: '사용하지 않는 CSS 제거',          impact: 'med'  },
    { id: 'uses-webp-images',              icon: '📸', title: 'WebP/AVIF 포맷 사용',            impact: 'med'  },
    { id: 'uses-text-compression',         icon: '🗜️', title: '텍스트 압축 (Gzip/Brotli)',      impact: 'med'  },
    { id: 'duplicated-javascript-modules', icon: '♻️', title: '중복 JavaScript 모듈 제거',      impact: 'med'  },
    { id: 'uses-long-cache-ttl',           icon: '📦', title: '캐시 정책 개선',                  impact: 'low'  },
    { id: 'uses-rel-preload',              icon: '⚡', title: '중요 리소스 Preload',             impact: 'low'  },
  ];
  return checks
    .filter(c => { const a = audits[c.id]; return a && a.score !== null && a.score < 0.9; })
    .map(c => ({
      ...c,
      desc:         audits[c.id].description  || '',
      displayValue: audits[c.id].displayValue || '',
      score:        Math.round((audits[c.id].score || 0) * 100),
    }))
    .sort((a, b) => a.score - b.score);
}