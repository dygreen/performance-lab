# ⚡ PERF.LAB — 프로젝트 성능 분석 대시보드

Node.js + Lighthouse 기반의 실시간 웹 성능 분석 도구입니다.  
**외부 URL**과 **localhost** 모두 분석 가능합니다.

---

## 🚀 빠른 시작

### 1. 사전 요구사항
- **Node.js** 18 이상
- **Google Chrome** (헤드리스 모드로 사용)

### 2. 설치

```bash
npm install
```

### 3. 서버 실행

```bash
# 프로덕션
npm start

# 개발 모드 (파일 변경 시 자동 재시작)
npm run dev
```

### 4. 대시보드 접속

브라우저에서 http://localhost:3001 을 열거나,  
`public/index.html` 파일을 직접 열어 사용하세요.

---

## 🔍 분석 항목

| 항목 | 설명 |
|------|------|
| **LCP** | Largest Contentful Paint — 최대 콘텐츠 렌더링 시간 |
| **INP** | Interaction to Next Paint — 인터랙션 응답성 |
| **CLS** | Cumulative Layout Shift — 레이아웃 누적 이동 |
| **TTFB** | Time to First Byte — 서버 응답 속도 |
| **TBT** | Total Blocking Time — 메인 스레드 차단 시간 |
| **번들 크기** | 리소스별 전송 크기 및 원본 크기 |
| **네트워크 워터폴** | 리소스 로딩 순서 및 소요 시간 시각화 |
| **개선 제안** | Lighthouse 기반 최적화 권고 목록 |

---

## 🌐 분석 가능한 대상

```
# 외부 URL
https://your-service.com
https://staging.your-service.com

# 로컬 개발 서버
http://localhost:3000
http://localhost:8080
http://127.0.0.1:5173

# 내부 네트워크
http://192.168.1.100:3000
http://10.0.0.1:8080
```

---

## 📡 API 엔드포인트

### POST `/api/analyze`
```json
{
  "url": "https://example.com",
  "device": "desktop",       // "desktop" | "mobile"
  "throttle": "none",        // "none" | "4g" | "fast3g" | "slow3g"
  "categories": ["performance", "accessibility", "best-practices", "seo"],
  "clientId": "ws-client-id" // WebSocket 클라이언트 ID (선택)
}
```

### GET `/api/health`
서버 상태 확인

### GET `/api/history`
최근 분석 기록 조회

### POST `/api/history/save`
분석 결과 저장

---

## 🔧 환경변수

`.env.example`을 `.env`로 복사 후 수정:

```bash
cp .env.example .env
```

| 변수 | 기본값 | 설명 |
|------|--------|------|
| `PORT` | 3001 | 서버 포트 |
| `ALLOWED_ORIGINS` | * (모두) | CORS 허용 출처 |

---

## 🗂 프로젝트 구조

```
perf-lab/
├── server/
│   ├── index.js        # Express 서버 + WebSocket
│   ├── lighthouse.js   # Lighthouse 실행 및 결과 파싱
│   └── utils.js        # URL 유효성 검사
├── public/
│   └── index.html      # 대시보드 프론트엔드
├── .env.example
├── package.json
└── README.md
```

---

## ⚠️ 주의사항

- Chrome이 설치되어 있어야 합니다
- `localhost` 분석 시 분석 서버와 대상 서버가 **같은 머신**에서 실행 중이어야 합니다
- 분석에 30초~2분 소요될 수 있습니다 (네트워크 상태에 따라 다름)
- 인증이 필요한 페이지는 분석이 제한될 수 있습니다
