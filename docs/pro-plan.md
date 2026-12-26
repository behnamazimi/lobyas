# Moving from credits to Free and Pro

Status: steps 1 to 3 of the [order of work](#order-of-work) are built. Written December 26, 2026.

People stop seeing credits. They are on **Free** or **Pro**, and Pro includes much
more AI. Credits stay as the hidden meter, because AI calls cost real money and
the ledger already handles charging, refunds, expiry and two requests at once.

Payment comes later. Pro works without it: at first people get Pro as a gift from an
admin. A free trial and paid Pro follow once there is a payment provider, which isn't
chosen yet.

## Decisions

Made by the owner on December 26, 2026.

| Question                     | Decision                                                                            |
| ---------------------------- | ----------------------------------------------------------------------------------- |
| Why pay                      | More AI, plus new non-AI features. Nothing people have today moves to Pro           |
| Free AI                      | Stays at 20 credits a month, about 4 short stories. The daily top-up ends at launch |
| Who can buy                  | Anyone. Invite-only is temporary and ends at launch                                 |
| iPhone app                   | Not public yet. Sell on the web first, add in-app purchase later                    |
| Who handles VAT and invoices | The provider, as merchant of record. Which provider is still open                   |
| Pro member runs out of AI    | Waits until next month. No packs                                                    |
| Current members              | A free Pro gift with an end date when Pro goes on sale                              |
| Price                        | €6.99 a month or €49.99 a year as the working price, until real costs are measured  |

Still open: the provider, the first new Pro feature, and how long the gift lasts (6
months suggested).

## The offer

|                                          | Free                                            | Pro                                                     |
| ---------------------------------------- | ----------------------------------------------- | ------------------------------------------------------- |
| Read, Review, simple quizzes, term audio | Unlimited                                       | Unlimited                                               |
| AI quizzes, Stories, story audio         | Today's 50 at the start and 20 a month (hidden) | 600 more a month (hidden)                               |
| What that buys                           | About 4 short stories a month                   | About 65 stories with audio, or 60 ten-question quizzes |
| Price                                    | Free                                            | €6.99 a month or €49.99 a year, VAT included            |

Never call Pro "unlimited". The pricing page says what it includes.

The numbers, using the cost per credit in [credits-foundation.md](credits-foundation.md)
(an estimate) at the Gemini rate that starts January 1, 2027:

| Per month                                      | Monthly plan | Yearly plan |
| ---------------------------------------------- | ------------ | ----------- |
| Left after 21% VAT and a 5% + 50¢ fee          | about €4.98  | about €3.20 |
| Cost if all 600 are used, expected ($0.0030)   | $1.80        | $1.80       |
| Cost if all 600 are used, worst case ($0.0056) | $3.36        | $3.36       |

The fee is Paddle's, as an example. Redo this table for the provider you choose.
The yearly plan roughly breaks even in the worst case. **Check the real cost per
credit first** with the last query in "Checking that it works" in
[ai-credits.md](ai-credits.md). `ai_credit_costs` now has measured data.
If it is above $0.004 at the January rate, lower 600 before launch.

## How it works

**Having Pro and paying for Pro are separate.** One table, `pro_access`, says who has
Pro, from when until when, and why. Everything in the app asks only "does this person
have Pro now?". Gifts, trials and payments each just write a row.

| Source         | Who writes the row                      | Ends                                   | AI allowance                    |
| -------------- | --------------------------------------- | -------------------------------------- | ------------------------------- |
| `gift`         | An admin, on the person's page          | On a date the admin picks, or never    | 600 a month                     |
| `trial`        | The person, with one button and no card | After 14 days                          | 150 once, lapses with the trial |
| `paid` (later) | The payment provider's webhook          | When the paid period ends, plus 7 days | 600 a month                     |

Rows can overlap: Pro is on while any row is current. So a gifted member who later pays, or
a cancelled gift during a paid period, needs no special case.

### Database

- `pro_access`: `user_id` (cascades), `source`, `starts_at`, `ends_at` (empty means no
  end), `note`, `created_by`. Only admins read it, because of the notes; members use
  `my_plan()`. The trial adds its source and a unique index for one per person.
- `_is_pro(user, at)`: true while any row is current.
- Allow `pro` and `trial` in the two `source` checks (ledger and
  `credit_grant_policies`), and add two policies: `pro` (600, monthly, ends at month
  end) and `trial` (150, once, on request, 14 days).
- `_ai_credit_due_grants`: skip the `pro` policy unless the person had a row this month
  that isn't a trial. Checking only for a current row would take back credits they
  hadn't used yet. No scheduled job is needed. `pro` must be its own source: the
  unique key is person + source + period, so reusing `monthly` would give nothing to
  someone who gets Pro mid-month.
- The trial has its own source for the same reason. If it used `pro`, someone who used
  up the trial and then paid in the same month would get nothing until the next.
- `my_credit_schedule`: it only reads the `monthly` source; add `pro`.
- `admin_reset_ai_credits`: include `pro`. Also write off old `reset` lots: today
  resetting someone twice stacks two allowances.

Pro credits follow the UTC calendar month, like the free refill, so gifts, monthly and
yearly plans all work the same way. The cost: one month of Pro usually touches two
calendar months, so it can get 600 twice, once per subscription.

### Free access for chosen people

On `/admin/people/[id]`: **Give Pro**, with an optional end date and a note, and **End
Pro**, which sets `ends_at` to now. Both go through `runAdminAction` and write an audit
row. The page shows the source and end date. Copy never says who gave it.

Current members get their gift from one migration at launch: a `gift` row for every
account created before sign-up opened, all with the same end date. Email them the date, and
again before it ends. After it they are on Free, with no automatic charge.

### Free trial

- `my_start_trial()` writes the `trial` row and its credits in one transaction. It
  refuses anyone who has, or ever had, Pro: a trial, a gift or a payment.
- No card and no automatic charge, so it needs no payment account. When it ends, the
  person is back on Free.
- Keep the button off until there is something to buy. A trial used up earlier is
  spent, and that person can't try Pro again at launch.
- Full use costs about $0.45 at the expected rate. With open sign-up, someone can make new
  accounts for more trials and starter credits (about $0.15 each). See
  [Opening sign-up](#opening-sign-up).

### Pro-only features that aren't AI

- `lib/plan/features.ts` lists the Pro features by name. A feature moves between
  Free and Pro by changing that list.
- `hasPro()` on the server decides. Hiding a button is only for looks: pages are cached
  and actions can be called directly. Where a rule must hold in the database (a limit on
  the number of collections, say), its function uses the same `_is_pro`.
- One shared "This is part of Pro" notice. Until people can buy or try Pro, a gated
  feature is hidden for Free members, so nobody meets a dead end.
- Losing Pro never deletes or locks what someone made. Over a limit, they keep
  everything and just can't add more.
- Only new features go in Pro. Nothing that is free today moves.
- **Don't gate** Read, Review, simple quizzes or export. The first three are the free
  promise on the landing page, and the privacy page promises export.

Nothing is gated at launch until you pick the features. Build the list and `hasPro()`
with the first one, not before.

### Payments, with any provider

The provider isn't chosen: Stripe, Mollie, Paddle or another all fit, because the rest
of the app only reads `pro_access`. The provider's code does four jobs, all in
`lib/billing/`:

| Job            | What it does                                                            |
| -------------- | ----------------------------------------------------------------------- |
| Start checkout | Sends a signed-in member to the provider with their user id attached    |
| Receive events | Checks the webhook is genuine, then calls the one function below        |
| Manage         | Opens the provider's page for cancelling, card and invoices, or our own |
| Cancel         | Stops the billing, for account deletion                                 |

The one function, `set_paid_access(user, provider, external id, ends_at, event time)`,
is the only way payments touch the app. It and three columns on `pro_access` (provider,
external id, last event time) are added together with the first provider. Don't write an
interface or a fake provider before then: nobody can know its right shape yet. In-app
purchases later call the same function.

True for every provider:

- Add the webhook path to `PUBLIC_PATH_PREFIXES` in `lib/supabase/proxy.ts`, or the
  proxy sends the provider to the login page.
- Deleting an account must stop the billing. Both paths (`delete_own_account` and
  `admin_delete_user`) first cancel at period end, and stop if that fails. The
  confirmation says the remaining paid time is lost.

| What happens              | What we do                                                                 |
| ------------------------- | -------------------------------------------------------------------------- |
| Paid or renewed           | `ends_at` = end of the paid period plus 7 days                             |
| Cancelled                 | `ends_at` = end of the paid period. That month's credits last to month end |
| Payment fails             | `ends_at` stays, so Pro stops 7 days later. They see "Update your payment" |
| Refund or withdrawal      | `ends_at` = now. Credits that are left lapse at month end                  |
| Two checkouts in two tabs | Two rows, one allowance, and an alert so you can refund one                |
| Late or repeated webhook  | Ignored unless it is newer than the last event on the row                  |
| Webhooks stop arriving    | Pro ends 7 days after the last paid period instead of lasting forever      |

### Choosing the provider

The real choice is who the seller is, because that decides how much work is left for you:

|                                   | Merchant of record (Paddle, or Stripe's Managed Payments) | Payment processor (Mollie, standard Stripe) |
| --------------------------------- | --------------------------------------------------------- | ------------------------------------------- |
| Who sells to the customer         | They do                                                   | You do                                      |
| VAT for buyers in other countries | They handle it                                            | You register and file it                    |
| Invoices and refunds              | Mostly theirs                                             | Yours                                       |
| EU withdrawal button              | Check that they provide it. Paddle does                   | You build it                                |
| Fee                               | Higher                                                    | Lower                                       |
| Extra work in the app             | Least                                                     | Invoices, withdrawal, maybe a cancel page   |

**Decided: a merchant of record.** The right-hand column is there in case that changes.

Before choosing, check: recurring payments, a page where customers cancel and change
their card, iDEAL if most buyers are Dutch, a test mode, whether they accept you without
a registered company, and the fee on a €6.99 sale. A fixed fee of 50¢ hurts at that price.

### What replaces each credit screen

One rule: people see **what they can still do**, never a number of credits. One helper
turns the hidden balance into words, "about 4 short stories or 20 quiz questions", and
every screen uses it. It isn't a percentage, because `ai_credit_balance.total` drops when a
lot is used up, so a bar would jump back towards full.

| Where                                   | Now                                     | Instead                                                                               |
| --------------------------------------- | --------------------------------------- | ------------------------------------------------------------------------------------- |
| Settings, "AI credits" panel            | Balance, bar, refills, free credits     | **Your plan**: Free or Pro, what is left, when more arrives. Link to `/pricing`       |
| Me, credits strip                       | "42 AI credits", Details                | "Free plan" or "Pro", what is left, Details                                           |
| Me, "AI credits" sheet                  | Big number, cost of a story, refills    | Remove. Details opens the plan panel in Settings                                      |
| Account menu line                       | "42 credits left"                       | "Free plan" or "Pro". No balance lookup                                               |
| Quiz setup, AI option                   | "Uses credits."                         | "Fresh questions written for you."                                                    |
| Quiz and Stories, line above the button | "Uses 10 credits · 42 left"             | Nothing, until it runs low: "Enough for about 1 more short story."                    |
| Quiz and Stories, not enough left       | "Needs 10 credits and you have 5"       | "Not enough AI left for 10 questions." Keep "Make it 5 questions" and the free option |
| Story audio, Listen button              | "Listen · 4 credits"                    | "Listen". If there isn't enough: "Not enough AI left to make this audio"              |
| Free top-up button and its emails       | "Get 30 free credits"                   | "Get more for free" until Pro is on sale, then "See Pro". Drop both emails            |
| Refusals from the server                | "This quiz needs 10 credits…"           | Same wording as the screens                                                           |
| Guided tour, Settings step              | "Run on AI credits. Check your balance" | "See your plan and what's left here."                                                 |
| Landing hero, AI section and final CTA  | "Monthly AI credits"                    | "Free to start, with some AI every month"                                             |
| Closing CTA, collection pages           | "You get AI credits when you join"      | "Free includes some AI every month"                                                   |
| `/features`, "AI and credits"           | Free credits, voices cost credits       | "Free and Pro". Keep the section id, it is an anchor                                  |
| Before you sign up, Terms, Privacy      | "Run on AI credits", "AI credit usage"  | "Each plan includes a monthly amount of AI", "How much AI you use"                    |
| Design kit examples (`/admin/kit`)      | "Uses credits."                         | Match the quiz option                                                                 |

Hiding the price has a cost: audio, which uses about as much as the story, would surprise
people. So the plan panel says "Making a story's audio counts too".

These stay as they are, because people never see them:

- The ledger, prices, refunds and the `lib/ai-credits/` name. Renaming would be a big
  change with nothing to show for it.
- Admin's credits pages, which gain the Pro and trial amounts. `/admin/ai/narration` says
  narration is never charged in credits. That is already wrong for story audio, so fix it.
- `reason: "credits"` in analytics and the 402 replies.
- The daily limit on story audio, which still applies on Pro.

When the top-up ends, the admin form **must** lose its top-up field first: it requires at
least 1, so the form could no longer be saved.

### Plans and pricing page

One small public page, `/pricing`, with two cards side by side (stacked on a phone):

```text
                     Plans
       Studying is free. Pro adds more AI.

  Free                       Pro
  €0                         (price, once on sale)
  Read, Review and           Everything in Free
    simple quizzes           Much more AI every month:
  Your own collections         about 65 stories with audio
  Hear any term                or 60 ten-question quizzes
  Some AI every month:       (Pro-only features, if any)
    about 4 short stories
  [Request access / Study]   [Not on sale yet]

  When does the AI renew?  What happens if I stop Pro?
```

- **Now:** both plans, no price, and "Not on sale yet" as plain text, not a dead button.
  Settings links here, and so does the footer.
- **When Pro is on sale:** the price, a monthly or yearly switch, VAT included, the
  renewal and cancel line, and a button that opens checkout or login. Then add it to the header.
- The amounts come from the same credit settings and wording helper as the app, so an admin
  change can't leave the page promising something else. Saving those settings refreshes it.
- It is a cached page in `app/(site)/`, so "your current plan" shows in Settings, not here.
- It needs an entry in `PUBLIC_PATH_PREFIXES` and `app/sitemap.ts`.
- No comparison table, no "most popular" badge.

### Opening sign-up

Anyone can join once Pro launches. That is its own piece of work, done before launch:

- Remove the invite step and its wording: the sign-up and request-access pages, the landing
  hero, the footer ("a private app, shared by invitation"), Terms and "Before you sign up".
- Limit abuse: a confirmed email before any AI, a limit on new accounts per address, and a
  daily ceiling on what all Free and trial accounts together can spend on AI, with an alert.
- Keep a spending cap at the AI provider as the last stop.

## Phone apps

The apps load the live site, so web purchase buttons would show up inside them.

- **Before payments**: nothing is sold anywhere, so there is nothing to hide. I found no
  Apple rule that covers gifted access; ask App Review if it comes up.
- **Android**: allowed as an app where nothing is sold. Hide every price, link and
  "See Pro" button. Hide the trial button in both apps too.
- **iOS, once Pro is sold** (decided: web first, so the app stays in testing until then): Apple lets an app honour a subscription bought on the web only if the
  same subscription is also sold as an in-app purchase. Hiding the buttons isn't
  enough. **Don't release an iOS build publicly with Pro working in it until in-app
  purchase exists.**
- Hide with `useNative()`, and with the `native-app:` variant on cached public pages. That
  covers the price and buttons on `/pricing`, which stays readable as a list of plans.

In-app purchase is its own project: a native plugin, Apple's server notifications
writing to the same `pro_access` table, a "Restore purchases" button and a store
release.

## Legal, before selling

- Terms: your legal name, plans, renewal, cancelling, refunds, what Pro includes, and a
  parent's permission for buyers under 18 (accounts start at 13).
- A refund policy, and the EU 14-day right to withdraw. Since June 19, 2026 an online
  withdrawal button is required where that right applies. The merchant of record should
  provide it; check before choosing.
- Privacy: add the payment provider and the subscription data we keep.
- Most providers review the site first. Paddle, for example, wants live pricing, terms, a
  refund policy and a privacy policy.
- KvK registration and tax on the income are questions for an accountant.

## Order of work

Steps 1 to 3 are built. The trial's database parts (its source, policy and
`my_start_trial()`) come in step 7.

**Now, without a merchant account:**

| Step | What                                                            | Result                                        |
| ---- | --------------------------------------------------------------- | --------------------------------------------- |
| 1    | `pro_access`, `_is_pro`, the `pro` grant, SQL tests             | Nothing changes for anyone: there are no rows |
| 2    | Give Pro and End Pro in admin                                   | You can give people Pro                       |
| 3    | Free and Pro wording everywhere, and `/pricing` without a price | Credits disappear from the app                |
| 4    | The first new Pro feature, once you pick it                     | Pro is more than AI                           |

**When you have chosen a provider and have an account:**

| Step | What                                                                                                       | Result                                            |
| ---- | ---------------------------------------------------------------------------------------------------------- | ------------------------------------------------- |
| 5    | Measure cost per credit and set the final price                                                            | No code                                           |
| 6    | The four provider jobs, in its test mode                                                                   | Only admins can reach checkout                    |
| 7    | The trial, prices on `/pricing`, legal text, hiding prices in the apps                                     | Trial button still off                            |
| 8    | Open sign-up, with the abuse limits                                                                        | Anyone can join                                   |
| 9    | Buy, cancel and refund once for real. Give members their gift, open checkout and the trial, end the top-up | Pro is on sale                                    |
| 10   | Drop the top-up functions                                                                                  | A later deploy; no running code calls them        |
| 11   | iOS in-app purchase                                                                                        | Needed before a public iOS release that sells Pro |

To stop selling, close checkout and reopen the top-up policy. Paying members keep Pro.

Existing accounts keep their balance and their own monthly refill. They only lose the
daily top-up in step 9, and get free Pro at the same time, so tell them first.

## Tests

- SQL: a gift with and without an end date, ended early, given mid-month, two overlapping
  rows, reset, next refill, and members can't write `pro_access`. With the trial: only one
  each, and paying after using it up gives the full 600.
- E2E: a gifted member can generate past the free limit; a Free member can't use a Pro
  feature by calling it directly.
- Unit: the wording helper (nothing left, less than one story, plenty). The existing
  `credits`, `settings` and `stories` e2e specs check the old wording and need updating.
- With payments: bad, old or changed signatures, events out of order, the app's user
  agent sees no price or purchase link, and account deletion cancels in the stub.
- Replace the top-up case in `e2e/tests/credits.spec.ts` when the top-up goes.

## To check in the provider's test mode

- Whether webhooks arrive late, twice or out of order, and how retries are signed.
- What the paid-until date does while a payment is failing.
- Whether the user id sent at checkout comes back on every renewal.

## Left out on purpose

Credit packs, team plans, coupons, several paid tiers, trials that ask for a card, and a
general payment layer with swappable providers. `pro_access` is where a provider plugs in.

## Sources

- [Apple App Review Guidelines](https://developer.apple.com/app-store/review/guidelines/), 3.1.1 and 3.1.3(b)
- [Google Play payments FAQ](https://support.google.com/googleplay/android-developer/answer/10281818?hl=en)
- Withdrawal button: [Hogan Lovells](https://www.hoganlovells.com/en/publications/eu-consumer-protection-law-update-new-mandatory-withdrawal-button-what-online-traders-need-to-know)
- VAT on digital services: [Belastingdienst](https://belastingdienst.nl/wps/wcm/connect/bldcontenten/belastingdienst/business/vat/vat_in_the_netherlands/digital_services),
  [KVK](https://www.kvk.nl/en/international/vat-rules-for-e-commerce-in-the-eu/)
- Providers: [Mollie recurring payments](https://docs.mollie.com/payments/recurring),
  [Paddle pricing](https://www.paddle.com/pricing),
  [Paddle refund policy](https://www.paddle.com/legal/refund-policy),
  [Paddle domain review](https://www.paddle.com/help/start/account-verification/what-is-domain-verification),
  [Stripe Managed Payments compared](https://tiun.io/blog/merchant-of-record-fees-2026) (third party)
