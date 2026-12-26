# فاهم

بيفهم المحاضرة، يشرحها بالمصري، ويمتحنك فيها. شغال بالكامل على جهازك، كبرنامج Desktop أو من المتصفح.

## للاستخدام

شغّل `Fahim-Setup-….exe` وافتح أيقونة «فاهم». السيرفر والداتابيز بيبدأوا ويقفلوا معاه لوحدهم.
وهو مفتوح، نفس التطبيق ونفس البيانات على http://localhost:4000 من المتصفح.

بياناتك في `%LOCALAPPDATA%\Fahim`، ومش بتتمسح لو شلت البرنامج.
لو اسم المستخدم في Windows بالعربي، هتلاقيها في `C:\ProgramData\Fahim`.

## للتطوير

محتاج [Git](https://git-scm.com) و[Node.js LTS](https://nodejs.org). من جوه فولدر `fahim`:

```bash
npm install
npm run doctor
npm run dev
```

| الأمر | بيعمل إيه |
| --- | --- |
| `npm run dev` | التطبيق في المتصفح، وبيتحدّث مع كل تعديل في الكود |
| `npm run dev:phone` | نفسه، ومعاه رابط للموبايل على نفس الـWi-Fi |
| `npm run desktop` | برنامج الـDesktop من الكود |
| `npm start` | النسخة النهائية في المتصفح |
| `npm run desktop:windows` | يبني مثبّت Windows في `apps/desktop/dist` |
| `npm run doctor` | يفحص الجهاز ويقول الناقص |
| `npm run setup` | يركّب فحص الأسرار قبل كل commit |
| `npm run check` | كل الفحوصات: lint والأنواع والاختبارات |

## الفولدرات

- `apps/web`: الواجهة الوحيدة (React). الـWeb والـDesktop بيعرضوها هي نفسها.
- `apps/api`: السيرفر (Fastify). `local.ts` بيشغّل كل حاجة على الجهاز، و`main.ts` بيشغّل السيرفر لوحده.
- `apps/desktop`: نافذة Electron. مفيهاش أي خاصية من خصائص المنتج.
- `packages/local-runtime`: الداتابيز والإعدادات ومكان البيانات على الجهاز.
- `packages/ingestion`: بيقرا الملف لسطور مرقمة وصورة لكل صفحة. صور PowerPoint وWord محتاجة Office أو LibreOffice على الجهاز.
- `packages/ai`: البوابة الوحيدة لأي موديل (Claude أو Gemini). `packages/voice`: بوابة الصوت.
- `packages/engines`: الفهم والشرح والحوار والامتحانات. كل محرك لوحده، وبيتقابلوا في خريطة المعرفة.
- `packages/database`: الجداول وتغييراتها. `packages/storage`: مكان الملفات.
- `packages/ui`: الـDesign System. الألوان والخطوط في `theme.css`، والمعاينة على `/design`.
- `packages/contracts`: أشكال البيانات المشتركة بين السيرفر والواجهة.

## الـAI

المفاتيح بتتضاف من شاشة الإعدادات، وبتتحفظ في `ai.json` في فولدر البيانات على جهازك. الواجهة بتعرف آخر 4 حروف بس.
للشغل على الكود من غير مفتاح ولا نت: حط `AI_PROVIDER=mock` في `.env`. ده بديل تجريبي، وكلامه مش للمذاكرة.

تعديل شكل الجداول: غيّر `packages/database/src/schema.ts`، وبعدها `npx drizzle-kit generate` من جوه `packages/database`.

المستودع ده Public: المفاتيح والمحاضرات والبيانات ممنوع تترفع، وفيه فحص بيوقف أي commit فيه حاجة منهم.
