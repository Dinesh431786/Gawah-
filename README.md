<div align="center">

<img src="public/favicon.svg" width="88" alt="Gawah logo" />

# गवाह · Gawah

**आपकी आवाज़, आपका सबूत — Your voice, your proof**

A voice-first work and wage record for India's daily-wage construction workers.
One spoken sentence a day becomes a sealed, crew-witnessed record that a contractor cannot easily deny.

</div>

---

## Contents

- [The problem](#the-problem)
- [What Gawah does](#what-gawah-does)
- [Quick start](#quick-start)
- [Using the app](#using-the-app)
- [Configuration](#configuration)
- [How it works](#how-it-works)
- [Project structure](#project-structure)
- [Testing](#testing)
- [Third-party services](#third-party-services)
- [Privacy and security](#privacy-and-security)
- [Limitations and roadmap](#limitations-and-roadmap)
- [License](#license)

## The problem

On Indian construction sites, work is agreed by word of mouth. The *thekedar* (contractor) pays a small weekly allowance, holds back the rest, and later disputes the days worked or the rate. Workers have nothing on paper.

The same missing proof locks them out of welfare. Registration with a state construction-workers' welfare board — which carries accident insurance, pensions and scholarships — usually needs proof of 90 days of work. Most workers never get it.

Even when a worker reaches a helpline, the case often stalls on evidence. India Labourline's Kerala unit reported 1,227 wage-theft complaints over 18 months, of which 240 were fully resolved; in most of them, workers lacked evidence of employment or wage dues.

## What Gawah does

| | Capability | What it means for the worker |
|---|---|---|
| 🎙️ | **Talk, don't type** | Press one yellow button and speak in Hindi. Gawah asks for anything missing, reads the entry back (*"10 घंटे ढलाई, 600 रुपये तय, 0 मिला। सही है?"*) and saves it on *"हाँ"*. |
| 🔒 | **Sealed the same day** | Every entry is hashed (SHA-256), chained to the previous one, and anchored on the server, which returns a signed, timestamped receipt. Later edits are detectable. |
| 👥 | **Crew witnesses** | Co-workers who record at the same site on the same day back each other up. One worker's word becomes the crew's. |
| 🛡️ | **Proof meter** | Each day shows how strong its proof is: own voice, GPS, crew, server receipt, contractor confirmation. |
| 🤝 | **Contractor confirmation** | A WhatsApp link lets the thekedar tap *हाँ* or *नहीं*. The reply is sealed; silence is counted in days. |
| 📄 | **From proof to action** | By voice or button, Gawah produces the wage statement PDF, an unpaid-wages complaint, and the 90-day labour-card work record — all filled from sealed days. |
| ☎️ | **Help when unpaid** | One-tap call to India Labourline, a free helpline that registers wage disputes and mediates with contractors. |
| 🔊 | **Built for non-readers** | Every screen can be read aloud, the mic works from every screen, and Gawah greets the worker by voice on first use. |

## Quick start

**Try it online:** [gawah-eight.vercel.app](https://gawah-eight.vercel.app). Open it in Chrome and allow the microphone. With server keys it runs the live voice-to-voice agent; without them, the keyless mode below.

**Demo video (2:40):** [youtu.be/XqdDUR8KS-U](https://youtu.be/XqdDUR8KS-U)

### Prerequisites

- **Docker** with Docker Compose, **or** **Node.js 22+** and npm
- **Google Chrome** (desktop or Android) for voice input

### Option 1 — Docker (recommended)

```bash
git clone https://github.com/Dinesh431786/Gawah-.git
cd Gawah-
docker compose up --build
```

Open **http://localhost:3000**. No `.env` is needed; a copy of `.env.example` with its placeholders left in also runs without keys. If port 3000 is already in use, run `GAWAH_PORT=8080 docker compose up` (PowerShell: `$env:GAWAH_PORT=8080; docker compose up`) and open http://localhost:8080. To enable Azure voice, put your values in a `.env` file next to `docker-compose.yml` before starting; Compose picks them up automatically.

### Option 2 — Node.js

```bash
git clone https://github.com/Dinesh431786/Gawah-.git
cd Gawah-
npm install
npm run dev
```

Open **http://localhost:5173**.

To run the production build locally instead:

```bash
npm run build
npm start          # http://localhost:3000
```

> **No API keys or `.env` file are required.** Without keys, Gawah uses the browser's built-in speech recognition and voice. See [Configuration](#configuration) to enable full voice-to-voice conversation.

## Using the app

1. **Consent.** On first launch, read (or tap **पढ़कर सुनाओ** to hear) how Gawah handles data, then tap **मैं समझ गया, शुरू करें**.
2. **Load demo data.** Tap **मेनू → डेमो डेटा लोड करें** to load a crew of five workers at *Green Mall site, Sector 62*: two weeks of crew entries plus Raju's older history; pick **राजू** in the menu to see it. **मैं** (Me) is the phone's own worker: Gawah asks your name and site by voice when a record or form needs them.
3. **Record a day.** Tap the yellow mic and say, for example:

   > आज ग्रीन मॉल साइट पे ढलाई की, 10 घंटे, 600 तय थे, कुछ नहीं मिला

   Confirm with *"हाँ"*. The entry is sealed and the pending amount updates.
4. **Ask by voice** (with Voice Live enabled):

   | Say | Gawah |
   |---|---|
   | *"मेरा कितना बाकी है?"* | Tells the pending amount and days worked |
   | *"मेरा हिसाब PDF में चाहिए"* | Downloads the wage statement |
   | *"शिकायत का फ़ॉर्म भर दो"* | Asks mobile and district, then downloads the complaint |
   | *"लेबर कार्ड का फ़ॉर्म भर दो"* | Asks age, mobile and district, then downloads the 90-day record |
   | *"ठेकेदार पैसे नहीं दे रहा"* | Explains India Labourline and shows a call button |

5. **Hisaab.** The second tab shows totals, the 90-day labour-card progress, the proof meter for each day, and actions: read aloud, PDF, labour-card form, helpline, contractor confirmation, chain verification.

> The microphone needs a secure context: use `localhost` on the same machine, or serve over HTTPS when testing on a phone.

## Configuration

Copy `.env.example` to `.env` and fill in what you need. Every variable is optional.

| Variable | Purpose |
|---|---|
| `AZURE_SPEECH_KEY` | Key of your Azure AI Foundry / Speech resource |
| `AZURE_VOICELIVE_ENDPOINT` | Foundry resource endpoint, e.g. `https://<name>.services.ai.azure.com` — enables voice-to-voice |
| `AZURE_VOICELIVE_MODEL` | Conversation model (default `gpt-realtime-2.1`) |
| `AZURE_VOICELIVE_VOICE` | Hindi voice (default `hi-IN-KunalNeural`) |
| `AZURE_VOICELIVE_STT` | Speech recognition model inside Voice Live (default `mai-transcribe-2`) |
| `AZURE_SPEECH_REGION` | Region for one-shot speech when no endpoint is set (the Voice Live endpoint is used when present) |
| `AZURE_SPEECH_ENDPOINT` | Custom endpoint for the one-shot fallback (default derived from the region) |
| `AZURE_STT_MODEL` | One-shot transcription model (default `MAI-Transcribe-2`) |
| `AZURE_TTS_VOICE_HI` / `AZURE_TTS_VOICE_EN` | One-shot Hindi / English voices |
| `PORT` | Production server port (default `3000`) |
| `DATA_DIR` | Where the server ledger is stored (default `./data`; a named volume under Docker) |

| Mode | Requires | Experience |
|---|---|---|
| **Keyless** | Nothing | Browser speech recognition; a day's work goes to an on-screen confirmation, and requests (complaint, pending amount, PDF, labour card, help, contractor) are understood by keyword |
| **One-shot Azure** | `AZURE_SPEECH_KEY` + an endpoint or `AZURE_SPEECH_REGION` | MAI-Transcribe-2 listening (any browser) and the Azure Hindi voice for every read-aloud button |
| **Voice Live** | `AZURE_SPEECH_KEY` + `AZURE_VOICELIVE_ENDPOINT` | Full voice-to-voice conversation over a WebSocket; the agent fills forms and calls tools |

Keys are read only by the server. The browser talks to `/api/*` and never sees them.

## How it works

```
 Worker speaks (Hindi)
        │
        ▼
 Browser ──WebSocket──► /api/live relay ──► Azure Voice Live
   │                     (instructions + tools set server-side)
   │ ◄── voice reply, transcript, tool calls (save_entry, make_pdf, fill_complaint_form, ...)
   ▼
 App checks the record (read back, numbers in range) ─► SHA-256 hash chain (IndexedDB)
        │
        ▼
 /api/anchor ─► server re-hashes, stores, returns HMAC receipt + server time
        │
        ├─► /api/site      crew matching (worker, date, site, hours, location only)
        ├─► /api/requests  contractor confirmation via WhatsApp link
        └─► PDFs rendered in the browser (statement, complaint, labour-card record)
```

**Tech stack:** React 19, TypeScript, Vite, Tailwind CSS, IndexedDB (`idb-keyval`), Node.js (`ws`), Azure Voice Live, html2canvas + jsPDF, Vitest.

## Project structure

```
├── server.js              Production server: static files + /api/*
├── api/gawah.js           Vercel function: same /api, ledger in a private Vercel Blob
├── api/live.js            Vercel function holding the /api/live WebSocket
├── server/
│   ├── live.js            WebSocket relay to Azure Voice Live, agent tools
│   ├── ledger.js          Entry anchoring, receipts, crew data, contractor requests, erasure
│   └── azure.js           One-shot speech fallback and /api/health
├── src/
│   ├── App.tsx            Screens, navigation, back-button handling
│   ├── components/        Home, Hisaab, Talk, Menu, Consent, Policy, Contractor, PDF documents
│   ├── lib/               Parser, hash chain, proof meter, storage, sync, voice, PDF export
│   └── test/              Parser, hash-chain and ledger tests
├── Dockerfile
├── docker-compose.yml
└── .env.example
```

## Testing

```bash
npm test          # 20 tests: Hindi/Hinglish/English parser, hash chain, server ledger
npm run lint
npm run build
```

## Third-party services

| Service | Used for | If it becomes costly or unavailable |
|---|---|---|
| Azure Voice Live (gpt-realtime-2.1, MAI-Transcribe-2, Azure neural Hindi voice) | Voice conversation and form filling | Falls back to browser speech; records, PDFs and forms keep working |
| Browser Web Speech API | Keyless speech recognition and read-aloud | Text input with sample sentences |
| India Labourline (1800-833-9020) | Free mediation for unpaid wages | Complaint form also addresses the Labour Department |

## Privacy and security

- **On the phone:** the full record lives in IndexedDB.
- **On the server:** each sealed day is stored so the seal holds and the record can be restored on a new phone. Co-workers' devices receive only what crew matching needs — never amounts or words.
- **Consent and control:** consent is collected on first use, the full policy is available in the app, and **मेनू → मेरा सारा डेटा मिटाएँ** erases the worker's data from phone and server.
- **Speech processing:** with Azure enabled, audio is sent to Microsoft Azure; without it, Chrome uses Google's speech service.
- **Integrity:** SHA-256 chain on device, HMAC-signed receipts on the server, keys kept server-side.

## Limitations and roadmap

**Limitations**
- Gawah is the worker's own organised record for a helpline, union or labour officer — not an official certificate or court evidence on its own.
- Five demo workers in the menu show crew witnessing on one phone; in real use each worker has their own phone, and every phone keeps its own records on the server.
- Welfare amounts and labour-card rules differ by state; generated forms are drafts the worker signs and submits.

**Roadmap**
- Scheme and insurance assistant by voice: e-Shram registration, PM-SYM pension, PM Suraksha Bima Yojana and welfare-board claims, using the sealed record as proof of work
- Minimum-wage check against the state rate for the work, and referral letters for free legal aid (District Legal Services Authority)
- On-device AI: an open Hindi speech model (Whisper-tiny, 37.8M parameters) fine-tuned on construction-site speech, and a small open Hindi LLM (1.7B on the phone, 3B to 7B on a small server) quantized with llama.cpp, so Gawah works offline with no per-use cost
- A browser agent that fills scheme portals (e-Shram, PM-SYM, PMSBY) from the worker's voice, submitting only after a spoken yes and OTP
- Joint crew complaint: one case for every unpaid worker at a site, with each worker's consent
- Missed-call / IVR access for keypad phones
- Beyond construction: farm workers, small and marginal farmers (crop-loss records for insurance claims, PM-KISAN), MGNREGA workers, domestic workers and street vendors, on the same voice agent and sealed record
- More languages and voices (Bhojpuri, Bengali, Odia, Marathi and more)
- Partnerships with helplines and unions for case hand-off

## License

Released under the [MIT License](LICENSE).
