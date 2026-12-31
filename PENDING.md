# Pending

Ideas that came up and were parked before building. Nothing here is built. Each entry says what it is, why it came up, and what it would need. Move an entry out when it is built or dropped.

Last updated: 2026-12-31

## Supply and forecasting

### Planned line on the supply chart

- **What:** a dashed "Planned" line on the region's supply chart, showing what the factory set out to build each month.
- **Why:** the gap between Planned and Demand is the shortage the warning talks about, so the chart would explain it without text.
- **Needs:** one new figure saved per region each month. Months played before the change would have no line.

### Planner as a third COO speciality

- **What:** a COO speciality beside Scaler and Logistics. The factory follows demand more closely: the 25% cap on how far the plan moves in a month widens with the COO's strength (for example 40%, then 60% or more).
- **Why:** makes forecasting part of a hire the player already makes, and would largely remove the launch-month shortages.
- **Needs:** a line on the COO's card stating the effect. Works best together with the Planned line.
- **Alternative considered:** tie accuracy to every COO's tier. Simpler, but gives no choice and makes a cheap COO a hidden penalty.

### Clean launch months

- **What:** let the forecast cap be the larger of 25% or a fixed number of phones (say 500).
- **Why:** in the first four months of a launch demand grows 40–160% a month, faster than the 25% cap, so the factory sells 56 of 102, 113 of 269, 370 of 476, 655 of 731 with capacity to spare.

### Stock policy lever

- **What:** a three-way choice with a clear price: Lean (little stock, risk of selling out on a spike), Standard, Safe (a month of cover, more cash tied up and more to write off at a launch).
- **Why:** the one real trade-off in production planning. Hold until testing shows supply feels too automatic.

## Marketing

### Revenue-based advertising cost

- **What:** charge each ad level as the larger of a small floor and a share of the region's revenue, for example 0.5% per Online ads level and 0.75% per Mass media level (all six levels about 3.75% of regional revenue).
- **Why:** ad cost follows market size only. One Online ads level in South America is $18k a month whatever the company's size: heavy for a startup with no revenue, nearly free for a $100M company. Real ad budgets grow with the business.
- **Needs:** test games. Ads get cheaper early and dearer late, which shifts balance.

### Ceiling tick on Awareness and Reach

- **What:** a tick on each bar at the current ceiling, with the figure reading "12% of 45%".
- **Why:** once an action finishes, the ceiling disappears from the bar, so the player sees the level and the speed but not how far there is left to climb.

## Engineering

### An effect of its own for Performance

- **What:** each Performance level cuts the appeal lost per generation behind by 1.
- **Why:** Design now slows ageing and refreshes the phone; Performance only adds appeal.

### "Generations behind" bar

- **What:** a status bar showing how many generations behind the rivals the phone is.

## Operations

### Automation on the factory picture

- **What:** show the Automation level on the picture, for example robot arms in the bays and fewer worker figures.
- **Why:** its effect shows only on the Capacity and Running cost bars.

### Block Cost engineering where there is no factory

- **What:** do not offer Cost engineering in a region that has no factory.

## Status bars and layout

### Rescale the bars that do not start at zero

- **What:** Appeal (starts at 58 of 100), Phone age (starts at 6 months of 48) and Team capacity were left as they are when the Operations bars were changed to start empty.

### Six-column status bar on desktop

- **What:** with a badge, the desktop bar has six columns and long figures truncate, for example "1,250/mo · 0% use…" on Capacity while a preview shows.

### Rivals pill on a phone

- **What:** on the Rivals map, the pill of shares under a region is wider than a narrow region at the default zoom and can run off the screen edge until the player pans.

### Stronger selected style on board icons

- **What:** board icons still use the thin selection ring; the right pane's icons carry the selected state on the whole button.

### Phone layout pass for the department screen

- **What:** the inspector is short on a phone, so pictures and buttons fall below the fold. Most layouts have only been checked on desktop.

## Difficulty and balance

### Balance runs owed

- **What:** these went in without scripted balance games: Design slowing ageing and refreshing age, the phone class (Essential, Signature, Flagship), spare skill shortening projects, and the trend-following forecast.

### Retune for free and assigned people

- **What:** people now keep what is built running first and only the rest build. Every team with upkeep builds more slowly than before, so project durations, hiring cost and the starting team size may need retuning.
- **Needs:** scripted balance games; none were run when the rule went in.

### Re-measure the expected share price

- **What:** the reference table in `src/rules/expectations.json` was measured before the changes above.

### Hard difficulty does not bite

- **What:** on Hard the scripted player survives every game while below expectation most months. The board's weight on share price is too weak.

### Difficulty picker

- **What:** the game takes a difficulty (`easy`, `normal`, `hard`) but there is nowhere to choose it.

### South America and Africa starts

- **What:** scripted games: South America survives 3 of 4 with an equity raise; Africa 0 of 4.

### Realistic valuation

- **What:** the earlier discussion on making the share price follow real-world valuation more closely.

## The CEO

### Balance the CEO lessons

- **What:** four lessons are built (public speaking, executive training, media training, leadership coaching) with first-guess numbers in `src/rules/ceo.json`. None of the costs, waits or effect sizes have been tested in play.
- **Ideas not built:** more lessons (negotiation, investor relations); lessons taking the CEO away from other decisions while studied.
