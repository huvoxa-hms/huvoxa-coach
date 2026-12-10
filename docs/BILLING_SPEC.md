# Billings (requested 10 Dec 2026, to build next session)

Debri's request, kept as he wrote it in substance:

1. **Billable** column on the Sessions table (per coachee). Ticking it creates an item under a new **Billings** menu.
2. **Billings** menu shows all billable sessions, viewable per coachee, with date and session number.
3. **Statements**: coach creates a session statement for a period (monthly, or date from/to). For billable sessions the coach can mark one or more as **paid**; the statement reflects paid and outstanding.
4. **Invoices** created in the system. Invoice setup (once): bank details, currency, extra fixed fields (VAT number etc.), coach can add more fields. Fields marked "ask every time" (e.g. Purchase order nr) are requested when an invoice is generated; everything else stays the same.
5. **Coachee details** gain optional invoice details (skip if the coach uses their own billing system): Invoice to (company name and details, can be the coachee), email, VAT/tax nr. These feed the invoice.
6. **Credits invoices**: once PayPal credit purchase is built (not built yet), offer an invoice for credits bought, if the buyer wants one.

Design notes (my proposal, not yet agreed):
- Sessions get billable, amount (defaults to a coach rate), paidAt, invoiceId.
- Per-coach billing profile (currency, default rate, from-details, bank details encrypted, fixed fields, ask-each-time fields, invoice prefix and next number).
- Invoices are immutable encrypted snapshots; printable page (print or save as PDF). Statements are generated on demand and printable.
- Coachee invoice-to details stored encrypted.
- New menu item: Billings (under Menu on phones).

## Decisions (10 Dec 2026, later)
- The coach sets their own price per session. There is no default rate from us. The coach runs their own business.
- Invoices are always emailed (PDF attached or inline), never printed. Build "send invoice by email" to the invoice-to address, with a copy to the coach. Statements can be emailed the same way.
- Huvoxa itself only sets credit costs.

## Huvoxa pricing plan to design (separate from coach billing)
- Subscription per coachee seat, with volume discounts (more seats, lower price per seat).
- Credits are an extra fee, topped up any time, and are used for AI features only.
- Credit purchases come with an emailed invoice if the buyer wants one.
- Prices not yet set by Debri.

## Seat pricing (agreed direction, 10 Dec 2026)
Follow the CoachAccountable per-seat tiers, each $1 per seat lower. Credits are priced separately for AI use.
Draft per-seat price by plan size (competitor implied per-seat minus $1): 2 seats $9, 5 seats $7, 10 seats $6, 20 seats $5, 35 seats about $4.70, 50 seats $4, 100 seats $3.
Confirm exact tiers before building.

## Credit pricing method
1. Test every AI function with realistic inputs and record real tokens and audio minutes (briefing, debrief, coachee feedback, insight, resource search, plan, transcription, voice practice).
2. Cost per use from current provider price lists.
3. Credit price so that margin is 60% (price = cost / 0.4).
4. Add usage logging for voice practice, which is not recorded today.

## Confirmed (10 Dec 2026)
- Margin: credit price = 2.5 x measured cost (60% of the price is margin).
- Costing must include voice practice (OpenAI realtime plus transcription) and report generation, as well as every other AI function, and transcription of recorded sessions.
