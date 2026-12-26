# Free and Pro

Members are on **Free** or **Pro**. Studying is free. Pro is for people who need to know
their terms by a certain date, and it includes more AI.

This page covers what works today, what Pro will offer when it goes on sale, and the
work left before then. How AI is metered is in [ai-credits.md](ai-credits.md).

## What works today

- **Pro is a gift from an admin.** There is no trial and nothing is sold yet.
- **Pro adds more AI and one feature.** Free gets 40 credits a month and Pro gets 640. Pro
  members can also pick a date to have a collection mastered by, and their daily goals adjust
  to it.
- **`/pricing` shows the planned price**, and members can ask to hear when Pro is ready.
- **Members never see credits.** `lib/plan/ai-allowance.ts` turns the balance into words,
  such as "about 4 short stories or 20 quiz questions".
- **Sign-up is by invitation**, and a free daily top-up is open to anyone who runs low.

| Part                                      | Where                                                                  |
| ----------------------------------------- | ---------------------------------------------------------------------- |
| Who has Pro, from when until when         | `pro_access`, read by members through `my_plan()` (`lib/plan/plan.ts`) |
| Giving and ending Pro                     | `/admin/people/[id]`                                                   |
| Monthly amounts and prices in credits     | `/admin/ai/credits`                                                    |
| A member's plan and what is left          | Settings, **Your plan** (`components/settings/plan-panel.tsx`)         |
| Be ready by a date                        | `/app/goals`; see [goals.md](goals.md#being-ready-by-a-date)           |
| Public comparison and the interest button | `/pricing` (`components/pricing/`)                                     |

**Having Pro and paying for Pro are separate.** The app only asks "does this person have
Pro now?", and they do while any `pro_access` row is current. Gifts, trials and payments
each write a row. Rows can overlap, so a gifted member who later pays needs no special case.

Pro credits follow the UTC calendar month. Someone who gets Pro mid-month gets the full
amount at once, and keeps it until the month ends even if Pro stops first.

## Decisions

| Question                     | Decision                                                                           |
| ---------------------------- | ---------------------------------------------------------------------------------- |
| Why pay                      | Be ready by a date, plus more AI. Nothing that is free today moves to Pro          |
| Free AI                      | 40 credits a month. The daily top-up ends at launch                                |
| Pro AI                       | 300 credits a month in total, set before anything is sold                          |
| Price                        | €6.99 a month or €49.99 a year as the working price, until real costs are measured |
| Trial                        | 14 days, no card, offered when someone runs out of AI                              |
| Current members              | 2 months of Pro as a gift from launch, then a lower founder price they keep        |
| Before building payments     | Show the planned price and measure interest                                        |
| Who can buy                  | Anyone. Invitations end at launch                                                  |
| Who handles VAT and invoices | The provider, as merchant of record                                                |
| Pro member runs out of AI    | Waits until next month. No packs                                                   |
| iPhone app                   | Not public yet. Sell on the web first, add in-app purchase later                   |

Still open: the provider and the founder price.

## The offer

|                                          | Free                          | Pro                                                           |
| ---------------------------------------- | ----------------------------- | ------------------------------------------------------------- |
| Read, Review, simple quizzes, term audio | Unlimited                     | Unlimited                                                     |
| Daily goals and the mastery forecast     | Yes                           | Yes                                                           |
| Be ready by a date                       | No                            | Yes                                                           |
| AI quizzes, Stories, story audio         | About 8 short stories a month | About 33 short stories with audio, or 30 ten-question quizzes |
| Price                                    | Free                          | €6.99 a month or €49.99 a year, VAT included                  |

Never call Pro "unlimited". Lead with the date, then the AI.

### Why 300 credits

It is enough for about one story or quiz a day. The amount can go up later, but lowering
it breaks a promise to people who already paid.

These numbers use the estimated cost per credit at the Gemini rate that starts January 1,
2027: $0.0030 expected, $0.0056 at worst. The fee is Paddle's 5% + 50¢, as an example.

| Per month                             | Monthly plan | Yearly plan |
| ------------------------------------- | ------------ | ----------- |
| Left after 21% VAT and the fee        | about €4.98  | about €3.20 |
| AI cost if all 300 are used, expected | $0.90        | $0.90       |
| AI cost if all 300 are used, at worst | $1.68        | $1.68       |

One month of Pro usually touches two calendar months, so it can grant 300 twice. That
costs $3.36 at worst, which one monthly payment still covers. A Free member who uses all
40 costs about $0.12 a month, or $0.22 at worst.

Check the real cost per credit with the last query in "Checking that it works" in
[ai-credits.md](ai-credits.md) before setting the final amount and price. Redo the table
for the provider you choose.

The amount is a setting at `/admin/ai/credits`, so changing it needs no deploy. A change
never touches a month that was already granted, and `/pricing` follows the setting.

## Pro features

**Be ready by a date** is the one Pro feature. How it works is in
[goals.md](goals.md#being-ready-by-a-date).

- It is hidden for Free members until they can buy or try Pro, so nobody meets a dead end.
  Then show it to them with a "This is part of Pro" notice that links to `/pricing`.
- `getMyPlan` (`lib/plan/plan.ts`) decides on the server, and the database function that
  writes the data checks `_is_pro` too. Hiding a card is only for looks, because actions can
  be called directly.
- Losing Pro never deletes or locks what someone made.
- Don't gate Read, Review, simple quizzes or export. The first three are the free promise on
  the landing page, and the privacy page promises export.

## Measuring interest

This comes before choosing a provider, because checkout, webhooks, refunds and in-app
purchase cost a lot to build.

- **Tell me when it's ready** on `/pricing` saves `user_settings.pro_interest_at`. It is used
  for one email at launch. Visitors get a login link instead.
- Ask five to ten active members whether they have a date to study for, and whether they
  would pay this price. A "yes" to the price matters more than liking the idea.
- If few people would pay, change the offer before building payments. More AI alone is a
  weak reason to pay.

Count the members who asked, leaving out people who already have Pro:

```sql
select count(*) from public.user_settings
where pro_interest_at is not null and not public._is_pro(user_id, now());
```

## Free trial

- **When it is offered:** in the notice people see when they run out of AI
  (`CreditGateNotice`), in place of the free top-up. By then they have used AI and want
  more. It isn't offered at sign-up, where it could run out before they need it.
- **What it gives:** Pro for 14 days, with 150 credits once. They lapse with the trial.
- **No card and no automatic charge.** When it ends, the person is back on Free.
- **Who can take it:** anyone under 10 credits, the same limit as the top-up, who has never
  had Pro as a trial, a gift or a payment.
- **Not before launch.** A trial used up earlier can't be used again when Pro is on sale.

`my_start_trial()` checks these rules and writes the `pro_access` row and the credits in one
transaction. In the database it needs:

- `trial` allowed as a source in `pro_access`, the ledger and `credit_grant_policies`.
- A unique index, so each person gets one trial.
- A `trial` policy: 150, once, on request, 14 days.
- `_had_pro_this_month` to ignore trials, or a trial would also grant the monthly Pro amount.

The trial's credits need their own source because a grant happens once per person, source
and month. If they used `pro`, someone who finished the trial and then paid would get
nothing until the next month.

Full use costs about $0.45 at the expected rate. Someone can make new accounts for more
trials, which the limits in [Opening sign-up](#opening-sign-up) keep small.

## Current members

- One migration at launch writes a `gift` row for every account created before sign-up
  opened, ending 2 months later. It skips anyone whose gift has no end date.
- Email them the end date at launch, and again before it ends. There is no automatic charge.
- Then they can buy Pro at a founder price, and keep that price for as long as they stay
  subscribed. The provider handles it as a separate price that only these accounts can reach.
- **Suggested founder price: €39.99 a year.** That leaves about €2.55 a month after VAT and
  the example fee, against $1.68 of AI at worst.

Two months is long enough to form a habit, and short enough to learn whether the most
active members will pay.

## Payments

The rest of the app only reads `pro_access`, so any provider fits. Its code does four jobs,
all in `lib/billing/`:

| Job            | What it does                                                            |
| -------------- | ----------------------------------------------------------------------- |
| Start checkout | Sends a signed-in member to the provider with their user id attached    |
| Receive events | Checks the webhook is genuine, then calls the one function below        |
| Manage         | Opens the provider's page for cancelling, card and invoices, or our own |
| Cancel         | Stops the billing, for account deletion                                 |

`set_paid_access(user, provider, external id, ends_at, event time)` is the only way payments
touch the app. Add it with the first provider, together with a `paid` source and three
columns on `pro_access` (provider, external id, last event time). Don't write an interface
or a fake provider before then. In-app purchases later call the same function.

| What happens              | What we do                                                                 |
| ------------------------- | -------------------------------------------------------------------------- |
| Paid or renewed           | `ends_at` = end of the paid period plus 7 days                             |
| Cancelled                 | `ends_at` = end of the paid period. That month's credits last to month end |
| Payment fails             | `ends_at` stays, so Pro stops 7 days later. They see "Update your payment" |
| Refund or withdrawal      | `ends_at` = now. Credits that are left lapse at month end                  |
| Two checkouts in two tabs | Two rows, one allowance, and an alert so you can refund one                |
| Late or repeated webhook  | Ignored unless it is newer than the last event on the row                  |
| Webhooks stop arriving    | Pro ends 7 days after the last paid period instead of lasting forever      |

- Add the webhook path to `PUBLIC_PATH_PREFIXES` in `lib/supabase/proxy.ts`, or the proxy
  sends the provider to the login page.
- Deleting an account must stop the billing. Both paths (`delete_own_account` and
  `admin_delete_user`) first cancel at period end, and stop if that fails. The confirmation
  says the remaining paid time is lost.

### Choosing the provider

It must be a merchant of record, such as Paddle or Stripe's Managed Payments: they are the
seller, so they handle VAT in other countries, invoices and most refunds. The fee is higher
than a plain payment processor's.

Check before choosing:

- Recurring payments, and a page where customers cancel and change their card.
- The EU withdrawal button. Paddle provides one.
- iDEAL, if most buyers are Dutch.
- A second price for founders.
- A test mode, and whether they accept you without a registered company.
- The fee on a €6.99 sale. A fixed 50¢ hurts at that price.

Then check in its test mode:

- Whether webhooks arrive late, twice or out of order, and how retries are signed.
- What the paid-until date does while a payment is failing.
- Whether the user id sent at checkout comes back on every renewal.

## The pricing page at launch

`/pricing` is a cached public page, so a member's own plan shows in Settings instead. When
Pro goes on sale it gets:

- The final price, a monthly or yearly switch, "VAT included", and how renewal and cancelling work.
- A button that opens checkout or login, in place of "Tell me when it's ready".
- A link in the site header.

No comparison table and no "most popular" badge.

## Opening sign-up

Anyone can join once Pro launches. This is its own piece of work, done before launch:

- Remove the invite step and its wording: the sign-up and request-access pages, the landing
  page, the footer, Terms, Privacy, About and "Before you sign up".
- Limit abuse: a confirmed email before any AI, a limit on new accounts per address, and a
  daily ceiling on what all Free and trial accounts together can spend on AI, with an alert.
- Keep a spending cap at the AI provider as the last stop.

## Ending the top-up

The top-up closes when Pro goes on sale, by setting `effective_to` on its policy. The admin
credits form must lose its top-up field first: it requires at least 1, so the form could no
longer be saved. Remove the top-up functions in a later deploy, when no running code calls
them.

## Phone apps

The apps load the live site, so purchase buttons on the web show up inside them.

- **Both apps:** hide every price, purchase link, interest button and trial button. Use
  `useNative()`, and the `native-app:` variant on cached public pages. The list of plans on
  `/pricing` can stay.
- **Android** is allowed as an app where nothing is sold.
- **iOS:** Apple lets an app honour a subscription bought on the web only if the same
  subscription is also sold as an in-app purchase. Hiding the buttons isn't enough. **Once
  Pro is sold, don't release an iOS build publicly until in-app purchase exists.**

In-app purchase is its own project: a native plugin, Apple's server notifications writing to
`pro_access`, a "Restore purchases" button and a store release.

## Legal, before selling

- Terms: your legal name, plans, renewal, cancelling, refunds, what Pro includes, and a
  parent's permission for buyers under 18 (accounts start at 13).
- A refund policy, and the EU 14-day right to withdraw. Where that right applies, an online
  withdrawal button is required.
- Privacy: the payment provider and the subscription data we keep.
- Most providers review the site first. Paddle, for example, wants live pricing, terms, a
  refund policy and a privacy policy.
- KvK registration and tax on the income are questions for an accountant.

## Order of work

**Before choosing a provider:**

| Step | What                                                      | Result                                  |
| ---- | --------------------------------------------------------- | --------------------------------------- |
| 1    | Measure the cost per credit, then set Pro to 300 in admin | No code. The smaller amount is in place |
| 2    | Talk to members and watch how many ask about Pro          | You know whether people would pay       |

**With a provider and an account:**

| Step | What                                                                                                       | Result                         |
| ---- | ---------------------------------------------------------------------------------------------------------- | ------------------------------ |
| 3    | The four provider jobs, in its test mode                                                                   | Only admins can reach checkout |
| 4    | The trial, the final `/pricing`, legal text, and hiding prices in the apps                                 | Trial still off                |
| 5    | Open sign-up, with the abuse limits                                                                        | Anyone can join                |
| 6    | Buy, cancel and refund once for real. Give members their gift, open checkout and the trial, end the top-up | Pro is on sale                 |
| 7    | Remove the top-up functions                                                                                | A later deploy                 |
| 8    | iOS in-app purchase                                                                                        | The iOS app can go public      |

Tell members about the gift and the end of the top-up before step 6. To stop selling, close
checkout and reopen the top-up policy. Paying members keep Pro.

## Tests to add

- **Trial (SQL):** one per person, refused after a gift, refused with 10 credits or more, no
  monthly Pro amount on top, and paying after using it up gives the full Pro amount.
- **Payments:** bad, old or changed signatures, events out of order, no price or purchase
  link in the phone apps, and account deletion cancels in the stub.
- Replace the top-up case in `e2e/tests/credits.spec.ts` when the top-up goes.

## Left out on purpose

Credit packs, team plans, coupons, several paid tiers, trials that ask for a card, and a
general payment layer with swappable providers.

## Sources

- [Apple App Review Guidelines](https://developer.apple.com/app-store/review/guidelines/), 3.1.1 and 3.1.3(b)
- [Google Play payments FAQ](https://support.google.com/googleplay/android-developer/answer/10281818?hl=en)
- Withdrawal button: [Hogan Lovells](https://www.hoganlovells.com/en/publications/eu-consumer-protection-law-update-new-mandatory-withdrawal-button-what-online-traders-need-to-know)
- VAT on digital services: [Belastingdienst](https://belastingdienst.nl/wps/wcm/connect/bldcontenten/belastingdienst/business/vat/vat_in_the_netherlands/digital_services),
  [KVK](https://www.kvk.nl/en/international/vat-rules-for-e-commerce-in-the-eu/)
- Providers: [Paddle pricing](https://www.paddle.com/pricing),
  [Paddle refund policy](https://www.paddle.com/legal/refund-policy),
  [Paddle domain review](https://www.paddle.com/help/start/account-verification/what-is-domain-verification),
  [Stripe Managed Payments compared](https://tiun.io/blog/merchant-of-record-fees-2026) (third party)
