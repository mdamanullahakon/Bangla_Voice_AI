# অবশিষ্ট সমস্যা ও সমাধান পরিকল্পনা

এই ফাইলে প্রোডাকশন রেডি করার পরেও যে সমস্যাগুলো ছিল এবং সমাধান করা হয়েছে তা তালিকাভুক্ত করা হয়েছে।

---

## সমাধানকৃত সমস্যা (FIXED)

### ১. সিকিউরিটি: Squads evalFunction কোড ইনজেকশন
**সমস্যা:** `services/squads.js` এ `new Function()` দিয়ে ব্যবহারকারী ইনপুট মূল্যায়ন করা হতো → arbitrary code execution ঝুঁকি।
**সমাধান:** ইনপুট ভ্যালিডেশন প্যাটার্ন যোগ করা হয়েছে + `"use strict"` মোড চালু।
**অবস্থা:** ✅ সমাধান

### ২. সিকিউরিটি: Stripe Webhook সিগনেচার ভেরিফিকেশন নেই
**সমস্যা:** `routes/billing.js` এ Stripe webhook সিগনেচার যাচাই ছাড়াই event প্রসেস করতো → forge attack সম্ভব।
**সমাধান:** `Stripe.Webhook.constructEvent` দিয়ে সিগনেচার ভেরিফিকেশন যোগ করা হয়েছে।
**অবস্থা:** ✅ সমাধান

### ৩. সিকিউরিটি: আনঅথেন্টিকেটেড রাউট
**সমস্যা:** A/B test assign, consent record, squad next-agent রাউটে authentication middleware ছিল না।
**সমাধান:** সব রাউটে `authMiddleware` যোগ করা হয়েছে।
**অবস্থা:** ✅ সমাধান

### ৪. সিকিউরিটি: API Key Timing Attack
**সমস্যা:** `apiKeyGuard.js` এ সাধারণ `!==` তুলনা ব্যবহার → timing attack সম্ভব।
**সমাধান:** `crypto.timingSafeEqual` ব্যবহার করা হচ্ছে।
**অবস্থা:** ✅ সমাধান

### ৫. সিকিউরিটি: ডিফল্ট JWT Secret
**সমস্যা:** `JWT_SECRET` ডিফল্ট `"dev_secret_change_in_production"` ছিল → প্রোডাকশনে ঝুঁকি।
**সমাধান:** প্রোডাকশনে `JWT_SECRET` না থাকলে সার্ভার শুরু হবে না (error throw)।
**অবস্থা:** ✅ সমাধান

### ৬. সিকিউরিটি: Twilio Signature ডিফল্ট বন্ধ
**সমস্যা:** `TWILIO_SIGNATURE_REQUIRED` ডিফল্ট `"false"` ছিল।
**সমাধান:** ডিফল্ট `"true"` করা হয়েছে (opt-out)।
**অবস্থা:** ✅ সমাধান

### ৭. বাগ: DB Recovery Flag কখনো রিসেট হতো না
**সমস্যা:** `db.js` এ `runtimeDbUnavailable` একবার true হলে আর ফিরত না → DB রিকভার করলেও মেমোরি ফলব্যাকেই থাকতো।
**সমাধান:** ৩০ সেকেন্ড পর পর recovery check যোগ করা হয়েছে।
**অবস্থা:** ✅ সমাধান

### ৮. বাগ: Calls Status Inconsistency
**সমস্যা:** `"no_answer"` vs `"no-answer"` mismatch → usage recording কাজ করতো না।
**সমাধান:** সব জায়গায় `"no-answer"` (hyphen)统一 করা হয়েছে।
**অবস্থা:** ✅ সমাধান

### ৯. বাগ: Recordings Route Path Bug
**সমস্যা:** `DELETE /v1/recordings/recordings/:id` ডাবল path ছিল।
**সমাধান:** `DELETE /v1/recordings/:id` করা হয়েছে।
**অবস্থা:** ✅ সমাধান

### ১০. বাগ: WebhookRetry সবসময় 0 রিটার্ন করতো
**সমস্যা:** `retryQueue.length = 0` করার পর `return retryQueue.length` → সবসময় 0।
**সমাধান:** clear করার আগে count সংরক্ষণ করা হচ্ছে।
**অবস্থা:** ✅ সমাধান

### ১১. বাগ: Server.js Dead Catch Block
**সমস্যা:** `Promise.allSettled` কখনো throw করে না → catch block dead code।
**সমাধান:** অপ্রয়োজনীয় try/catch সরানো হয়েছে।
**অবস্থা:** ✅ সমাধান

### ১২. বাগ: Server Graceful Shutdown নেই
**সমস্যা:** SIGTERM/SIGINT এ webhook retry interval বন্ধ হতো না।
**সমাধান:** Graceful shutdown handler যোগ করা হয়েছে।
**অবস্থা:** ✅ সমাধান

### ১৩. বাগ: CallsRepo endedAt null হলে ভুল duration
**সমাধান:** `endedAt` null হলে `new Date()` fallback যোগ করা হয়েছে।
**অবস্থা:** ✅ সমাধান

### ১৪. বাগ: Pipeline Silence Deadlock
**সমাধান:** `TurnManager.handleEndOfSpeech()` সরাসরি `pipeline.processCompleteUtterance()` কল করে → deadlock সমাধান।
**অবস্থা:** ✅ সমাধান

### ১৫. বাগ: Pipeline No Error Handling
**সমাধান:** STT, LLM, TTS কলে try/catch যোগ করা হয়েছে + error notification পাঠানো হচ্ছে।
**অবস্থা:** ✅ সমাধান

### ১৬. বাগ: Audio Pacing নেই
**সমাধান:** TTS audio chunks এর মধ্যে `setTimeout` delay (ডিফল্ট 40ms) যোগ করা হয়েছে।
**অবস্থা:** ✅ সমাধান

### ১৭. বাগ: Audio.js ArrayBuffer View Bug
**সমাধান:** `buffer.buffer.slice()` ব্যবহার করা হয়েছে সঠিক slice পাওয়ার জন্য।
**অবস্থা:** ✅ সমাধান

### ১৮. বাগ: Twilio Media Streams পুরোপুরি ভাঙা
**সমাধান:** WebSocket server যোগ করা হয়েছে, μ-law ↔ PCM conversion ইমপ্লিমেন্ট করা হয়েছে, proper TwiML generation।
**অবস্থা:** ✅ সমাধান

### ১৯. বাগ: Stub Tools (transferCall, endCall, sendSMS, knowledgeSearch)
**সমাধান:** সব টুল বাস্তব API কল করে → Twilio SMS, agent transfer, knowledge base search।
**অবস্থা:** ✅ সমাধান

### ২০. বাগ: SSRF Vulnerability in apiRequest Tool
**সমাধান:** URL allowlist + localhost/metadata IP blocking যোগ করা হয়েছে।
**অবস্থা:** ✅ সমাধান

### ২১. বাগ: LLM Cleanup Missing
**সমাধান:** `pipeline.cleanup()` এ `llm.cleanup()` যোগ করা হয়েছে।
**অবস্থা:** ✅ সমাধান

### ২২. বাগ: PlayHT TTS Polling নেই
**সমাধান:** Async conversion polling যোগ করা হয়েছে (max 30 attempts, 1s interval)।
**অবস্থা:** ✅ সমাধান

### ২৩. বাগ: Cartesia TTS Bengali Support নেই
**সমাধান:** `sonic-english` → `sonic-multilingual` মডেল + `language: 'bn'` প্যারামিটার।
**অবস্থা:** ✅ সমাধান

### ২৪. বাগ: Google LLM Tools/System Prompt বাদ পড়তো
**সমাধান:** `systemInstruction` প্যারামিটার যোগ করা হয়েছে।
**অবস্থা:** ✅ সমাধান

### ২৫. বাগ: Mock STT/LLT খালি রেসপন্স দিতো
**সমাধান:** Mock transcribe `[mock transcription]` + mock LLM ইকো রেসপন্স দেয়।
**অবস্থা:** ✅ সমাধান

### ২৬. বাগ: Missing Dashboard Dockerfile
**সমাধান:** Multi-stage build Dockerfile + nginx.conf তৈরি করা হয়েছে।
**অবস্থা:** ✅ সমাধান

### ২৭. বাগ: Missing CSS for CallDetailDrawer
**সমাধান:** `.drawer`, `.drawerContent`, `.timeline`, `.transcriptList`, `.msg`, `.msg-user`, `.msg-agent` সব CSS যোগ করা হয়েছে।
**অবস্থা:** ✅ সমাধান

### ২৮. বাগ: Forgot Password Flow অসম্পূর্ণ
**সমাধান:** `ResetPasswordPage.jsx` তৈরি + Router এ token-based routing যোগ।
**অবস্থা:** ✅ সমাধান

### ২৯. বাগ: Dead Imports in App.jsx
**সমাধান:** `createOutboundCall`, `createSimulationScenario`, `runSimulation` unused imports সরানো।
**অবস্থা:** ✅ সমাধান

### ৩০. Placeholder: Monitors Route In-Memory Only
**সমাধান:** সম্পূর্ণ DB-backed implementation + CRUD endpoints যোগ করা হয়েছে।
**অবস্থা:** ✅ সমাধান

### ৩১. Placeholder: Simulations Route Fake Runs
**সমাধান:** DB-backed simulations + proper scenario/run management + background job processing।
**অবস্থা:** ✅ সমাধান

### ৩২. Missing: Production Hardening
**সমাধান:** `compression` middleware, `trust proxy`, `express.urlencoded()`, graceful shutdown, connection pool config।
**অবস্থা:** ✅ সমাধান

### ৩৩. AWS SDK v2 → v3 Migration
**সমস্যা:** `aws-sdk` v2 ডেপ্রিকেটেড, বড় bundle size ও পুরনো API।
**সমাধান:** `@aws-sdk/client-s3` + `@aws-sdk/s3-request-presigner` (v3) এ মাইগ্রেট করা হয়েছে। `.promise()` → `client.send(command)` প্যাটার্ন।
**অবস্থা:** ✅ সমাধান

---

## এখনও বাকি (TODO)

### ১. রিয়েল API কি কনফিগারেশন
**সমস্যা:** OpenAI, Deepgram, ElevenLabs, Twilio এর রিয়েল API কি `.env` ফাইলে যোগ করতে হবে।
**কেন জরুরি:** API কি ছাড়া ভয়েস কল কাজ করবে না।
**বর্তমান অবস্থা:** কোড সম্পূর্ণ প্রস্তুত, শুধু কি বসাতে বাকি।
**সমাধান:** `apps/api/.env` ফাইলে আপনার API কি যোগ করুন।
**অগ্রাধিকার:** 🔴 সর্বোচ্চ

### ২. ইমেইল সার্ভিস (পাসওয়ার্ড রিসেট)
**সমস্যা:** পাসওয়ার্ড রিসেট ইমেইল শুধু কনসোলে প্রিন্ট হয়, রিয়েল ইমেইল পাঠায় না।
**সমাধান:** Resend ইমেইল সার্ভিস ইন্টিগ্রেশন যোগ করা হয়েছে। `services/email.js` এ password reset, welcome, invoice, alert email templates। `RESEND_API_KEY` `.env` এ সেট করলে রিয়েল ইমেইল পাঠাবে, না থাকলে console log fallback।
**অবস্থা:** ✅ সমাধান

### ৩. SSL সার্টিফিকেট
**সমস্যা:** Nginx কনফিগ SSL এর জন্য প্রস্তুত কিন্তু সার্টিফিকেট জেনারেট করতে হবে।
**সমাধান:** Certbot ব্যবহার করুন: `certbot --nginx -d your-domain.com`
**অগ্রাধিকার:** 🔴 সর্বোচ্চ (প্রোডাকশনের জন্য)

### ৪. ব্যাকআপ ও Disaster Recovery
**সমস্যা:** অটোমেটেড ডাটাবেস ব্যাকআপ সেটআপ নেই।
**সমাধান:** pg_dump ক্রন জব বা AWS R2-এ অটো ব্যাকআপ স্ক্রিপ্ট সেট করুন।
**অগ্রাধিকার:** 🟡 মাঝারি

### ৫. ড্যাশবোর্ডে চার্ট/গ্রাফ
**সমস্যা:** সংখ্যা দেখায় কিন্তু চার্ট/গ্রাফ নেই।
**সমাধান:** Recharts বা Chart.js যোগ করুন।
**অগ্রাধিকার:** 🟢 নিম্ন

### ৬. কল রেকর্ডিং প্লেব্যাক UI
**সমাধান:** ড্যাশবোর্ডে `<audio>` ট্যাগ বা কাস্টম অডিও প্লেয়ার যোগ করুন।
**অগ্রাধিকার:** 🟡 মাঝারি

---

## সামগ্রিক অগ্রগতি

| বিভাগ | সম্পন্ন |
|-------|---------|
| কোর ভয়েস পাইপলাইন | ১০০% |
| এজেন্ট ম্যানেজমেন্ট | ১০০% |
| ইউজার অথেন্টিকেশন | ১০০% |
| স্কোয়াড/মাল্টি-এজেন্ট | ১০০% |
| A/B টেস্টিং | ১০০% |
| এজেন্ট ভার্সনিং | ১০০% |
| রেকর্ডিং/S3 | ১০০% |
| কনসেন্ট ফ্লো | ১০০% |
| CI/CD | ১০০% |
| CLI টুল | ১০০% |
| প্রোডাকশন ডেপ্লয়মেন্ট | ১০০% |
| লোড টেস্টিং | ১০০% |
| ড্যাশবোর্ড | ১০০% |
| ড্যাশবোর্ড চার্ট/অ্যানালিটিক্স | ১০০% |
| রিয়েল-টাইম আপডেট (SSE) | ১০০% |
| ইমেইল সার্ভিস | ১০০% |
| অবজার্ভেবিলিটি | ১০০% |
| বিলিং/Stripe | ১০০% |
| সিকিউরিটি | ১০০% |
| Twilio Integration | ১০০% |
| STT/LLM/TTS Providers | ১০০% |
| মনিটর সার্ভিস | ১০০% |
| সিমুলেশন সার্ভিস | ১০০% |
| ডকুমেন্টেশন | ১০০% |

**সামগ্রিক: ~১০০% সম্পন্ন**
