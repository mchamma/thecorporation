# Gameplay guide

How The Corporation works: what you are trying to do, how the money and the factory behave, and what every action changes. All numbers are the current prototype values; they live in `src/industries/consumer-electronics.ts` and `src/data/initiatives.ts` and are expected to change with balancing.

## The goal

You are the CEO of a young smartphone company with one home market. The game runs for 10 years in monthly turns (120 months). You win by taking the company public and then holding its share price at **$100 or more for 3 months in a row**.

You lose if you go bankrupt, if the board fires you (see Board sentiment), or if 10 years pass without getting there.

Two rival companies (Orbix Kinetic and Zentara Labs) play by the same rules, buy the same upgrades and enter the same regions.

## The world: five regions

| Region | Demand at start (phones/month) | Buyers' price level | Type | Regulated | Next door to |
| --- | --- | --- | --- | --- | --- |
| North America | 85,000 | 1.20 | Wealthy, large | No | South America, Europe |
| Europe | 95,000 | 1.10 | Wealthy, large | No | North America, Africa, Asia |
| Asia | 150,000 | 0.95 | Emerging, large | Yes | Europe, Africa |
| South America | 35,000 | 0.80 | Emerging, small | No | North America |
| Africa | 25,000 | 0.70 | Emerging, small | Yes | Europe, Asia |

- **Price level** multiplies the $400 reference price: buyers in North America expect to pay about $480, in Africa about $280. Your unit cost is the same everywhere, so emerging markets have thinner margins.
- **Type** decides which upgrades work best there (see the trees below).
- **Regulated** regions cannot be entered until you hold Compliance level 2. Every other region needs Compliance level 1.
- **Next door**: entering a region next to one you already sell in costs 25% less and starts with some awareness already built.
- Asia on the map also covers Russia, the Middle East and Oceania.
- You can start in North America or Europe.

## How a sale happens

Each month, every region has a pool of buyers. Your share of that pool depends on five things:

| Lever | What it is | How you move it |
| --- | --- | --- |
| **Awareness** | Share of buyers who know your brand | Online ads, Mass media, Word of mouth |
| **Reach** | Share of buyers who can find your phone in a shop or online | Retail partners, Distributors, Direct store |
| **Appeal** | How good the phone looks next to the alternatives | Engineering, Performance, Next generation |
| **Price** | Your price against what local buyers expect | Global price positioning; the price slider in each region |
| **Loyalty** | Extra pull in markets you have been in for a year | Ecosystem |

These multiply together, so a zero anywhere means no sales, and the weakest one is usually the best thing to fix. Appeal and price count for more than the others: appeal is squared, and a price 10% under expectations lifts your pull by roughly 30% (capped at 2.5×).

Local brands and people who do not buy at all always keep a slice of every market, so no upgrade guarantees share.

**Awareness and reach grow on their own.** After you enter a region, awareness drifts toward a ceiling and reach climbs an S-curve (slow, fast, then flat) toward a cap. Your Growth upgrades raise the ceiling and the cap, or speed up the climb. A region moves through four phases as reach fills up: Entering, Growing, Established, Saturated.

- Awareness ceiling with no upgrades: 35%.
- Reach cap with no upgrades: 55%.
- Both top out at 95%.

## Supply: regional factories and shipping

Demand is what buyers want. **Capacity** is how many phones a factory can build a month. You can only sell what you have built. The numbers in this section live in `src/rules/supply.json`.

- **Every region has its own factory and its own stock.** A region sells what its own factory makes.
- You start with one factory, at home, making 5,000 phones a month. Home demand is already well above that, so you are sold out from day one. A region you enter starts with **no factory**.
- Each month a factory builds enough to cover the demand it expects plus 10%, up to its capacity. Expected demand is a running average, so it lags a sudden jump. Unsold phones stay in that region's stock.
- **Shipping from home.** Demand a region cannot meet itself is filled from your home region's spare stock, at $30 a phone in freight. The home region always serves its own buyers first, and plans its production for what the others asked for. If it cannot cover every request, each region gets the same share. Each region's panel has a switch to turn shipping off.
- **Capacity expansion** (Operations, bought for one region) adds 50% to that region's factory, and at least 4,000 phones a month, which is also the size of a first factory. It costs $220 per added phone of monthly capacity and takes 5 months. It is repeatable.
- Every phone of capacity costs $15 a month in upkeep whether you use it or not.
- **Where a phone is made decides what it costs.** Cost engineering, Emerging-market operations and Supply resilience apply to the phones made in that region's factory, wherever they are sold.

So a new region can be served two ways: ship from home (no investment, $30 a phone, and only if home has spare capacity) or build a factory there (about $880k for the first 4,000 a month, plus upkeep, but no freight and that region's own cost savings).

Watch **Demand here last month: wanted vs sold** in each region's Operations tab. A gap means buyers were turned away. Close it with capacity, there or at home, or raise prices to take more margin from the phones you do have.

## Cash

Profit and cash are different things, and you go bankrupt on cash.

### What comes in

- **Revenue** is booked when phones sell, but customers pay over time. Each month you collect 60% of everything customers still owe you. The rest carries over.

### What goes out every month

| Cost | Amount |
| --- | --- |
| Building phones | Unit cost ($240 at start) × phones built, paid when built, not when sold |
| Head office | 5% of revenue |
| Payroll | $4,000 a month for every employee (see Headcount) |
| Selling costs | 12% of revenue |
| Running each region | $25k plus $1.20 per phone of that region's base demand (about $127k for North America) |
| Factory upkeep | $15 per phone of capacity |
| Advertising upkeep | See Growth below |
| Interest | 9% a year on debt |

Projects and fines are paid in full the moment they start or land.

### Gross margin

Gross margin is revenue minus the cost of the phones sold. It is the number department budgets are based on. At the start it is about half of revenue.

### Debt

- You can borrow in $1M steps from the Treasury section of the Governance menu.
- The credit limit is the larger of $3M or five months of revenue.
- If cash goes negative at month end, the bank lends the shortfall automatically, as long as you are under the limit. If you are at the limit, you are bankrupt.

## Department budgets

You do not spend from one pot. On day one you give each of the four departments a **share of gross margin**. Every month that share is paid into the department's fund, and the department can only spend what is in its fund.

- Defaults: Growth 30%, Product 10%, Operations 12%, Governance 5%.
- Each department is capped at 50%, and the four cannot total more than 100%.
- Nothing has been sold on day one, so each fund starts at $8M × its share.
- Unspent money carries over. Shares can be changed at any time for free; the change applies from the next month.
- A fund is an allowance, not cash set aside. A project needs both room in the fund and cash in the bank.
- Whatever you do not hand to departments is what pays running costs and becomes profit.

Funds pay for payroll, recruiting, track levels, capacity, market entry and advertising upkeep. They do not pay for production, running costs, interest, fines or event costs.

## Headcount

People work in **teams**, and a team belongs to one department in one place.

- **One company-wide team**: Product.
- **Three teams in every region you sell in**: Growth, Operations and Governance. Entering a region opens all three with 10 people each. The Operations team runs that region's factory projects too.

You start with four teams of 10 (40 people), all Entry Level. All five regions is 16 teams and 160 people before a single hire. Hire or lay off in steps of 10 from the department's menu, up to 100 per team.

A team has two properties, and they do different jobs: **skill** decides which levels it can build, and **headcount** decides how fast. All the numbers below live in `src/rules/staff.json` and `src/rules/actions.json` and can be edited there (see `src/rules/README.md`).

### Skill

| Skill | Builds | Salary per person | Training to reach it |
| --- | --- | --- | --- |
| ★ Entry Level | Level 1, next generations, capacity, market entry | $4,000 a month | — |
| ★★ Seasoned | Level 2 | $6,000 a month | $15,000 per person, 3 months |
| ★★★ Veteran | Level 3 | $9,000 a month | $30,000 per person, 4 months |

- **Training** is bought from the team strip in the department menu and paid from the department's fund. The team keeps working while it trains; the new skill, and the higher salary, start when the training ends.
- **Skill belongs to one team.** Europe's Growth team being Seasoned unlocks level 2 on the Growth tracks in Europe, and nowhere else.
- **Skill is permanent, and so is the salary.** A Veteran team of 10 costs $90k a month for the rest of the game; a team cannot be trained down.
- **Hiring into a trained team** costs the recruiting fee plus that team's training per person, so train while the team is small.

### Headcount

Every action is planned for a crew of 10 and a time: 2, 3 and 4 months for levels 1, 2 and 3, 6 months for a new generation, 5 months for a capacity expansion or a market entry.

- **The team must be at least as big as the crew** to start the action, and cannot be laid off below it. Market entry is run by the Growth team of your home region.
- **More people, less time.** The work is crew × time: level 1 is 20 person-months. A team of 10 takes 2 months; a team of 20 takes 1. A project cannot go more than twice as fast as planned.
- **Parallel projects share the team.** A team splits its people equally between what it is running, up to three projects. A team of 20 runs two projects at their planned pace; a team of 10 doing the same takes twice as long on both. The department menu shows the time each action would take with the team as it is, and the project list updates as soon as you hire.

### Paying for it

- **Payroll** is the team's size × its skill's salary. Every team is paid from its department's fund first, before projects and advertising, and it is real cash every month.
- **Hiring** costs $10,000 per person in recruiting, from the fund. Ten more Entry Level people is $100k now and $40k a month from then on.
- **Overdrawn funds.** If a department's share of gross margin does not cover the payroll of all its teams, the fund goes negative. Salaries are still paid from cash, but the department can buy nothing, in any region, until the fund recovers.
- **Layoffs** cost two months of salary per person in cash and one point of board confidence per round.
- **Rivals** do not make hiring decisions: their teams have the skill their levels need, their projects always take the planned time, and they pay the same salaries.

Veteran teams of 10 everywhere is 160 people and $1.4M a month, before anyone hired for speed, so decide which regions deserve the higher levels.

## The four trees

Each department has **tracks** with three levels. Levels are bought in order, are permanent, and take 2, 3 and 4 months to build. Each team can run up to three projects at a time, sharing its people between them.

**Regional and company-wide.** Growth, Operations and Governance are built **region by region**: a level bought in Europe works only in Europe and has to be bought again in Asia. Product is bought once for the whole company. The department menus on the left act on the region selected on the map (your home region if none, or if you do not sell there yet), and each menu has region tabs at the top. Product is run from headquarters, so its menu is hidden while another region is selected.

**Prices.** Level 2 costs 1.8× level 1, and level 3 costs 3×. The level 1 costs in the tables below are list prices.

- A **regional** level costs the list price × (0.3 + 0.5 × the region's base demand ÷ 60,000): about 1.0× in North America, 1.1× in Europe, 1.55× in Asia, 0.6× in South America and 0.5× in Africa.
- A **company-wide** level costs the list price plus 30% for each region you sell in beyond the first.

### Growth (marketing and sales)

| Track | Level 1 cost | Each level does |
| --- | --- | --- |
| Online ads | $400k | Awareness ceiling +10 points in wealthy regions, +5 elsewhere |
| Mass media | $500k | Awareness ceiling +10 points in large regions, +5 elsewhere |
| Word of mouth | $350k | Awareness builds 30% faster in this region; regions next door that you enter later open better known |
| Retail partners | $450k | Reach cap +10 points in wealthy regions, +4 elsewhere |
| Distributors | $450k | Reach cap +10 points in emerging regions, +4 elsewhere |
| Direct store | $400k | Reach grows 25% faster and the cap rises 3 points everywhere |

**Advertising upkeep.** Each Online ads level costs $0.50 a month per phone of base demand in its region; each Mass media level costs $0.70. In North America that is about $43k and $60k a month per level. It is paid from the Growth fund. If the fund cannot cover it, advertising goes on hold and awareness fades back toward 35% until the fund recovers.

**Global price positioning** (also in the Growth menu, free and instant): Budget is 15% under what buyers expect, Standard is at par, Premium is 15% over.

### Product (company-wide)

| Track | Level 1 cost | Each level does |
| --- | --- | --- |
| Engineering | $450k | Appeal +5 in wealthy regions, +2 elsewhere |
| Performance | $450k | Appeal +5 in emerging regions, +2 elsewhere |
| Ecosystem (SDK, developer program, app store) | $500k | Your offer pulls 6% harder in regions you have sold in for a year or more |
| Next generation | $1.2M | Launches a new phone (generations 2, 3 and 4): higher appeal and a fresh lifecycle. Takes 6 months. Half of the old stock is written off |

**Product lifecycle.** A phone starts at 85% of its appeal, reaches full appeal at 6 months, holds it until 24 months, then fades: down 15% by 48 months and falling further after that. Next generation is how you reset the clock.

### Operations

| Track | Level 1 cost | Each level does |
| --- | --- | --- |
| Cost engineering | $450k | Unit cost −6% on phones made in this region |
| Emerging-market operations | $400k | Unit cost −7% on phones made in this region. Emerging regions only |
| Regional hubs | $450k | Running cost of this region −10% |
| Automation | $450k | This region's factory upkeep −20%; its capacity expansions 10% cheaper |
| Supply resilience | $400k | Halves the impact of component shortages on phones made in this region |
| Capacity expansion | $220 per phone | +50% capacity for this region's factory. Repeatable, not a three-level track |

### Governance

Governance is bought region by region, but its effects apply to the whole company. What counts is your **average level across the regions you sell in**, rounded down: Compliance 2 at home and 0 in a new region is an average of 1. Entering a region therefore lowers your Governance until that region catches up. Each level of the average also cuts the matching scrutiny pressure by 25%, with no rounding (see Scrutiny).

Legal 3 is the exception: it slows rivals' reach only in the regions where you hold it.

| Track | Level 1 | Level 2 | Level 3 |
| --- | --- | --- | --- |
| Compliance ($300k) | Unlocks entry into unregulated regions; entry 15% cheaper | Unlocks Asia and Africa | Market entry one month faster |
| Legal ($350k) | Rivals' product projects take 25% longer | Recalls cost half; rival price wars last half as long | Rivals' reach grows 20% slower where you sell |
| Audit ($300k) | ERP system: interest falls from 9% to 6% | Internal controls: collections rise from 60% to 80% a month | Big-firm external audit: credit limit +50% |

### Combos

Holding two tracks at level 2 or higher unlocks a bonus. Regional tracks must both be at level 2 in the same region.

| Combo | Needs | Bonus |
| --- | --- | --- |
| Viral launch | Online ads 2 + Direct store 2 in any one region | New regions open with double the starting reach |
| Premium brand | Engineering 2 + Retail partners 2 in the region | Buyers in that region, if wealthy, accept prices 5% higher |
| Lean supply chain | Cost engineering 2 + Regional hubs 2 in the region | Capacity expansions in that region cost 30% less |

## Regions: entry, departments and price

Click a region on the map to open its panel. It shows your position there, the region's supply (its factory, its stock, what was shipped in, and the shipping switch), and the price slider. With the region selected, the Growth, Operations and Governance menus open on that region.

A new region is a second company to build: entry, then its own Growth levels to be known and stocked, its own Operations levels to be cheap to serve, its own Governance levels to keep your average up, and three teams on the payroll from the day you arrive.

**Entering a region** costs $700k × (1 + base demand ÷ 50,000) and takes 5 months. That is about $1.9M for North America, $2.0M for Europe, $2.8M for Asia, $1.2M for South America and $1.05M for Africa, before the next-door and Compliance discounts. You start with 10% reach and at least 5% awareness, and both grow from there.

**Price.** Each region's panel has a price slider, from 20% below to 20% above your global price in 5% steps. Changing it is free and instant, and is the quickest lever you have.

## Scrutiny

Three outside groups watch you more closely as you grow. Each has a meter from 0 to 100 that drifts every month toward a pressure level.

| Source | Pressure comes from | Held down by | At 60+ | At 90+ |
| --- | --- | --- | --- | --- |
| Regulators | Global share (maximum at 30% share) | Compliance | New market entries frozen | Also reach cap 15 points lower everywhere |
| Law firms | 10 per region you sell in, 8 per Ecosystem level, 6 per new generation | Legal | Product projects take 50% longer | Also appeal −6 everywhere |
| Auditors | 10 per region you sell in, plus up to 50 for debt near your credit line | Audit | Interest +3 points | Also credit limit halved |

- **From 30**, cases become possible: lawsuits from law firms, investigations from regulators, disputes with auditors. The monthly chance is 0.4% for each point above 20 (4% at 30, 16% at 60). Each case pauses the game and asks you to settle or contest.
  - **Settle**: pay the amount, at least $100k, scaling with monthly revenue and with how high the meter is.
  - **Contest**: 40% chance of winning, plus 15 points for each level of the matching Governance track. Win and you pay nothing and the meter drops 10. Lose and you pay 2.2 times the settlement and the meter rises 10.
- Each level of the matching Governance track cuts the pressure by 25%, so level 3 leaves a quarter of it.
- Rivals are not scrutinised.

The top bar shows the worst of the three meters. The Governance menu shows all three, where each is heading and what it is currently costing you.

## Events

From month 4, there is a 10% chance each month of a random event.

| Event | Effect |
| --- | --- |
| Component shortage | Unit cost +16% for 6 months (halved by each Supply resilience level) |
| Recession / consumer boom | Demand in one region −22% or +22% for 8 months |
| Currency slide | Buyers in one region tolerate 15% lower prices for 6 months |
| Viral review | Awareness +10 points in one of your regions |
| Price war | A rival cuts prices 15% in a shared region for 6 months |
| Battery defect (decision) | Pay for a recall, or deny it and lose 6 appeal and a tenth of your awareness everywhere |
| Retail chain offer (decision) | Pay a listing fee for +15 reach in one region, or decline |
| Mobile expo (decision) | Pay for the keynote for +5 awareness everywhere you sell, or skip |

Decisions pause the game until you answer.

## Share price, IPO and dividends

The share price is the score that decides the game. It starts at $1 with 15 million shares.

**What the company is worth** = annual profit × a multiple + half of annual revenue + cash − debt. Each month the price closes a quarter of the gap to that value.

| The multiple | Effect |
| --- | --- |
| Base | 10× annual profit |
| Revenue growth | Last six months against the six before: +4 for every 10% of growth, between −8 and +20 |
| Scrutiny | −2 for each band of your worst meter |
| Listed | +3 once the company is public |

The multiple stays between 5 and 30. Projects are paid out of profit, so heavy investment holds the price down today and lifts it later through growth.

**The IPO.** The company starts private, and you cannot win until it is listed. The dashboard shows the checklist and the Launch button:

- Valued at $20 a share or more
- Profitable for 6 months in a row
- Selling in 2 regions or more
- Audit at level 3 (Big-firm external audit) in every region you sell in
- No scrutiny meter at 60 or above

Listing sells 20% new shares at the current price, less 5% in fees, and the cash arrives at once. The board's confidence jumps 10 points. A listed stock wobbles by up to 3% a month.

**Dividends.** The board accepts cash of up to three months of revenue (at least $5M). Anything beyond that is idle cash, and it pulls the board's mood down until you pay it out from the dashboard. A dividend lifts confidence by up to 10 points, but the cash leaves the company's value, so the share price dips.

## Board sentiment

The board's confidence in you is a score from 0 to 100, shown as a face in the top bar and explained on the dashboard. It starts at 65 and moves a tenth of the way each month toward 60 plus these factors:

| Factor | Effect |
| --- | --- |
| Profit | +15 after a profitable month; −20 after a loss, −30 once losses have run 6 months |
| Share price | Compared with steady compound growth from $1 to $100 over the ten years: up to +20 when ahead, down to −35 when behind |
| Falling stock | Down to −15 when the price has lost 30% or more in six months |
| Idle cash | Down to −20 when cash is twice what the board accepts (see Dividends) |
| Scrutiny | −10 for each band of your worst meter (watch, action, crisis) |
| Debt | Up to −15 as debt approaches the credit limit |

| Mood | Confidence |
| --- | --- |
| 😄 Delighted | 85 and above |
| 🙂 Happy | 65–84 |
| 😐 Neutral | 45–64 |
| 😒 Annoyed | 30–44 |
| 😠 Angry | 15–29 |
| 🤬 Furious | Below 15 |

**If the board stays furious for 6 months in a row, it fires you and the game ends.** The news feed announces every change of mood, and the dashboard counts down the months you have left.

## Board warnings

When a problem has been ignored for a long time, the board interrupts with a pop-up that pauses the game. There are at most three per game, and never two about the same thing, so each one is worth acting on. The first six months are quiet.

| Warning | Triggers when |
| --- | --- |
| Losing money | 6 months of losses in a row |
| Scrutiny | A meter at 60 or above for 4 months, with the matching track below level 3 and not being upgraded |
| Capacity | Buyers wanted at least 25% more phones than you sold for 6 months, with no expansion under way |
| Ageing phone | The phone is 30 months old with no next generation under way |
| Advertising on hold | Advertising has been paused for 4 months |

If several are due in the same month, the one highest in this list is shown. Each pop-up has a button that opens the screen where you fix it.

## Reading the screen

- **Top bar**: the date and months left, cash, the worst scrutiny meter, the board's mood, the share price against the $100 goal, and global share.
- **Map modes**: Share, Awareness, Profit, Rivals (who leads each region) and Phase.
- **Dashboard**: where you stand today (cash, share price, global share, profitable months, factory use, advertising), the board's mood and what drives it, the IPO checklist and dividend buttons, results for the last closed quarter and the last fiscal year against the period before, charts of the share price, cash, revenue, profit and market share, the three scrutiny meters, the department budget table, and last month in detail. The fiscal year is the calendar year.
- **News**: everything that has happened, newest first. Each region's panel shows its own news.
- **Speed**: pause, 1× (10 seconds a month), 2× and 4×.

## A reasonable opening

1. Set budgets, then buy Online ads 1 at home and a capacity expansion straight away; you are sold out at home from the first month.
2. Buy Compliance 1 at home before your first entry, then enter the region next door.
3. In the new region buy Compliance 1 first, or your average drops to 0 and the next entry is locked. Then build awareness and reach there.
4. Keep expanding capacity ahead of demand. Being sold out wastes every Growth upgrade.
5. Asia and Africa need an average of Compliance 2, so raise every region you are in before going there.
6. Launch a new generation before the current phone is 24 months old.
7. Do not enter a region you cannot afford to staff and build: three teams cost $120k a month from the first day.
8. The IPO needs Audit 3 in every region you sell in. Each region you add is another Audit track and another Veteran team.
9. Add Legal and Audit as you spread; scrutiny from law firms and auditors rises with every region.
