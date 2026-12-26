# AI in Lobyas

One map of every AI feature: what it does, who provides it, who may use it, and
what it costs. The list of features lives in [lib/ai/registry.ts](../lib/ai/registry.ts);
this page explains how the pieces fit. Credits and their ledger are covered in
[ai-credits.md](ai-credits.md); the scoring engine is in [trace.md](trace.md).

## Features

| Feature           | What it does                    | Vendor                     | Billing | Unit             |
| ----------------- | ------------------------------- | -------------------------- | ------- | ---------------- |
| `quiz`            | Writes quiz questions           | Google or Anthropic        | Credits | question         |
| `story`           | Writes a story around due terms | Google or Anthropic        | Credits | term             |
| `narration_term`  | Spoken clip for a term          | Google, Murf or ElevenLabs | None    | clip             |
| `narration_story` | Spoken clip for a story         | Google, Murf or ElevenLabs | Credits | 1,000 characters |

`billing: none` means the feature never touches credits or the ledger.
Story narration is billed, but the charge is passed into `lib/ai/speech/` from
the story route, so that code stays free of credits. Term narration and the bulk
sync never touch credits, and `lib/ai/narration-isolation.test.ts` fails if
narration code mentions them.

## Who may use a feature

Every feature has a row in `ai_feature_settings`:

- `enabled`: the switch. Off means off for everyone.
- `access_mode`: `everyone`, `allowlist` (rows in `ai_feature_allowlist`) or
  `admin`.
- `daily_cap`: per person, rolling 24 hours. Blank means no cap.
- `billable`: whether the feature may spend credits. Its price is in `credit_prices`.

A shared signup code can add people to the narration allowlist when they take a
seat (see Shared codes in [admin.md](admin.md#shared-codes)).

`has_feature_access(user, feature)` answers access in SQL, and
`lib/ai/feature-settings.ts` reads the row in the app. Narration access is
checked in the routes and the Read, Review and Collection actions.

## Quiz and Stories: whose key pays

`lib/llm/access.ts` (`resolveAiAccess`) uses the app's key
(`CENTRAL_LLM_API_KEY`), paid with the person's credits. Nobody brings their
own key. Credits are charged before the
model call and refunded on any failure (`lib/ai-credits/`). A run guard
(`begin_ai_run`, `lib/ai/run-guard.ts`) allows one run per person and feature at
a time.

## Narration

Audio is made by Google WaveNet, Gemini, Murf or ElevenLabs, and kept in the
storage bucket. Which provider is tried first depends on what is narrated,
a route set by the admin in `narration_routes`: `vocab_term` (words and
phrases of a vocabulary collection), `term` (other terms) and `story`. The
others are fallbacks. The shared code is `lib/ai/speech/`:

- `routes.ts` names the routes; a subject carries its `route` (terms by their
  collection's kind). `switches.ts` reads the route's provider and the Murf and
  ElevenLabs switches (`murf_enabled`, `elevenlabs_enabled`).
- `provider.ts` is the router. It tries the route's provider, then the others
  (Murf, ElevenLabs, Google, Gemini), skipping a provider that is switched off
  or has no API key or no voice for the language. Any error from one provider
  moves on to the next. The adapters are in `providers/` and are the only
  files that know a vendor.
- Every provider call is recorded in `ai_usage_events` with its provider, so a
  fallback counts as two calls. The job stores the provider that made the clip.
  Rows older than 90 days are deleted daily by `prune_operational_rows()`.
- `providers/google.ts` is the `google` adapter: Cloud Text-to-Speech over REST
  (`GOOGLE_TTS_API_KEY`) with WaveNet voices and SSML pauses; no style prompt.
  A request is limited to 5,000 bytes, so `google-chunks.ts` splits a long
  script at pauses and paragraphs (counted in bytes) and the MP3 parts are joined.
- `providers/gemini.ts` is the `gemini` adapter: `gemini-3.8-flash-lite-tts` through
  `generateContent` on `aiplatform.googleapis.com` (`GEMINI_TTS_API_KEY`, sent in a
  header). Its text is read verbatim, so it has no tone
  instruction (the endpoint has no style field, and a line of instruction is read
  aloud). Pauses are `<long pause>` tags. Gemini often ends a clip with a short burst
  of noise, so `gemini-trim.ts` drops a final sound under 0.4 s that follows a pause
  (per request, before the parts are joined) and fades the end. The reply is headerless 24 kHz PCM, which the adapter
  encodes to MP3 (`@breezystack/lamejs`, pure JS) so storage and serving stay
  MP3-only. Cloud Text-to-Speech cannot reach this model. It is a preview model,
  so the fallbacks matter.
- The provider is not part of a clip's content hash: changing a route affects
  new clips only. "Regenerate" on `/admin/collections/[id]` remakes one clip, or
  every clip not made by the collection's route provider (a normal sync job:
  its terms are always made again). A fallback still applies to those.
- `pause.ts` is the one place that knows about pauses: the marker term scripts
  carry (`NARRATION_PAUSE`), the pause length, and how each provider writes it.
  Adapters call `renderPauses`; to change a pause, change it there.

- `getOrCreateAudio` claims a job in `audio_jobs` (`claim_audio_job`), writes the
  file path on the job, uploads to a never-reused key
  (`terms/<id>/<hash version>/<hash>/<job id>.mp3`, or `stories/…`) and marks the job
  ready. A job that is replaced is `superseded`, never rewritten.
- Clips are played from their public address, not through the app. The bucket
  is public and a clip's key ends in its job id, which is never reused, so the
  address never changes meaning. `uploadAudio` sets
  `Cache-Control: public, max-age=2592000, immutable` and `publicAudioUrl`
  (`storage.ts`) builds the address, so Supabase's CDN serves repeat plays
  without a function call. Access is the address itself: anyone holding a clip's
  URL can play it, and a deleted or replaced clip can stay in the CDN for up to
  30 days. Clips made before this need
  `pnpm narration:backfill-cache` once per environment (it needs the `SUPABASE_S3_*`
  values, including the bucket, in the environment, and prints the target first).
- `serveAudio` streams the current clip through the app (ETag is the job id,
  Range works, `private, no-cache`). It never generates; the player prepares a
  clip with an explicit POST. It is the player's one fallback when the public
  address fails, and it retires a job whose file is gone, so the next prepare
  makes a new one. POST returns `{ ready, url }`.
- Players learn the address without asking per play: `loadNarrationUrls` /
  `attachNarrationUrls` (`lib/narration/urls.ts`) give the current clip's public
  URL for a batch of terms (null when none). It is attached to Read, Review and
  Triage terms and to the Library's `/api/terms/details` batches as
  `narrationUrl`. Simple quizzes look it up for vocabulary terms in `term`
  mode (`lib/quiz/dictation-clips.ts`), and a dictation question plays only
  that clip, never asking for a new one. With `null` the player prepares on the
  first tap instead of a request that would 404; with nothing it asks the app
  route as before. Stories always prepare first and play the URL the POST returns.
- `sweepSupersededAudio` removes the files of superseded jobs, at least an hour
  after they were replaced, and then the jobs themselves. It runs after each
  sync tick.
- A term's clip is current while its hash matches. What is spoken depends on
  the collection's narration mode (`lib/narration/mode.ts`), which only admins
  can see or change (`collection_narration_settings`; no row means `term`):
  - `term` speaks the name only. Its version 2 hash covers the template
    version, the language and the term name, so editing a definition doesn't
    remake a clip. It accepts no version 1 clip.
  - `full` speaks the term, definition and details. Its version 2 hash covers
    all the narrated fields, the language and the template version. Older
    version 1 clips stay valid while their own hash matches.
    Changing a collection's mode makes its clips stale; nothing is regenerated
    until an admin runs the collection's sync. Story clips don't use modes.

Terms use `/api/narration/[termId]`, stories `/api/stories/[storyId]/narration`.
Bulk generation per collection is the narration sync job
(`narration_sync_jobs`, `lib/narration/sync*.ts`), started from
the collection's page (`/admin/collections/[id]`) and continued by a cron job; see
[supabase/narration-sync-cron.md](supabase/narration-sync-cron.md).

## Cost levers

- Credits: what Free and Pro get each month, the top-up, and per-feature prices (`/admin/ai/credits`).
- Per-feature switch, access mode and daily cap (admin pages).
- Narration caps are counted in provider calls (`ai_usage_events`), and a clip
  that already exists costs nothing. A story clip also costs credits to the
  person who starts it.

## Environment

| Variable                                                   | Used for                           |
| ---------------------------------------------------------- | ---------------------------------- |
| `CENTRAL_LLM_PROVIDER`, `CENTRAL_LLM_API_KEY`              | The app's key for Quiz and Stories |
| `GOOGLE_TTS_API_KEY`, `MURF_API_KEY`, `ELEVENLABS_API_KEY` | Narration providers                |
| `SUPABASE_S3_*`                                            | Narration audio storage            |
| `AI_INTERNAL_SECRET`                                       | Narration sync route               |
