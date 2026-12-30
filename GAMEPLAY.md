# Gameplay guide

How The Corporation works: what you are trying to do, how the money and the factory behave, and what every action changes. All numbers are the current prototype values; they live in `src/industries/consumer-electronics.ts` and `src/data/initiatives.ts` and are expected to change with balancing.

## The goal

You are the CEO of a brand-new smartphone company with one home market. You start with **$4M, a finished phone, and nothing else**: nobody has heard of you and you have sold nothing. The game runs in monthly turns with **no time limit**. You win by taking the company public and then holding its share price at **$100 or more for 3 months in a row**.

You lose in one of four ways:

- **Out of cash**: you cannot pay your bills and the banks will lend no more.
- **Fired**: the board stays furious for 6 months (see Board sentiment). There is no deadline, but the board expects the share price to keep climbing, so coasting gets you fired.
- **Worthless shares**: the share price sits at its floor of $0.01 for 6 months in a row.
- **Squeezed out**: from year 5 on, rivals sell 90% or more of all phones sold by the three companies for 3 months in a row.

The start and end numbers live in `src/rules/game.json`.

### Local costs

Poorer regions pay lower prices for your phone, but it also costs less to operate there. Production cost, salaries, shift wages, advertising upkeep and office costs in a region are scaled by its wealth: North America 100%, Europe 93%, Asia 81%, South America 70%, Africa 63%. Product, as the company-wide team, is paid at home-region rates, and so is the head office ($75k a month in North America).

Selling in a region costs a fixed office ($25k a month at North American prices) plus $4 for every phone sold there.

### The first two years

**Organic demand.** Some sales arrive without spending anything:

- **Your web store** is open to everyone, so reach in a region you operate in is never below 5%.
- **Word of mouth.** Every buyer becomes an owner (owners fade over 36 months as phones are replaced). Each month owners add awareness: 0.1 points for every 1% of the region's monthly market that owns your phone, more for a well-liked phone, and multiplied by the Word of mouth track. It pushes awareness up to the same ceiling advertising sets, so it gets you there sooner rather than higher. The region panel shows the owners and what they added last month.

With nobody hired this is about $27k of revenue in month 1 and $150k–$300k a month after the first year. That does not cover the bare running costs: a company that hires nobody loses $50k–$100k a month and is fired by the board around month 32. Growth takes people, advertising and more factory.

Awareness and reach at home start at zero and creep up on their own, so the first months bring a trickle of sales and a loss that depends on who you hire: about $160k a month with nobody hired (the factory, its shift and the home office), plus $20k for each team of 5. The $4M is your runway: spend it on what makes sales (advertising, sales channels), not on everything at once. Expect to dip into the credit line before the first profitable month, usually around the end of year 1. The board is patient with a young company: losses and a weak share price count against you gradually, reaching full weight after 24 months.

Two rival companies (Orbix Kinetic and Zentara Labs) buy the same upgrades and enter the same regions. They are young companies too and grow at a measured pace: about one decision every two months, level 2 of any track from the middle of year 3 and level 3 from year 6, no new region before the middle of year 3, and then at most one a year. Expect each of them to hold roughly 5–10% of the world market in year 3 and 15–20% by year 7. The pace is set in `src/rules/rivals.json`.

## The world: five regions

| Region        | Demand at start (phones/month) | Buyers' price level | Type            | Regulated | Next door to                |
| ------------- | ------------------------------ | ------------------- | --------------- | --------- | --------------------------- |
| North America | 85,000                         | 1.20                | Wealthy, large  | No        | South America, Europe       |
| Europe        | 95,000                         | 1.10                | Wealthy, large  | No        | North America, Africa, Asia |
| Asia          | 150,000                        | 0.95                | Emerging, large | Yes       | Europe, Africa              |
| South America | 35,000                         | 0.80                | Emerging, small | No        | North America               |
| Africa        | 25,000                         | 0.70                | Emerging, small | Yes       | Europe, Asia                |

- **Price level** multiplies the $400 reference price: buyers in North America expect to pay about $480, in Africa about $280. Your unit cost is the same everywhere, so emerging markets have thinner margins.
- **Type** decides which upgrades work best there (see the trees below).
- **Regulated** regions cannot be entered until you hold Compliance level 2 **in your home region**. Every other region needs Compliance level 1 at home. Compliance in the regions you enter later never affects where you can go next.
- **Next door**: entering a region next to one you already sell in costs 25% less and starts with some awareness already built.
- Asia on the map also covers Russia, the Middle East and Oceania.
- You can start in North America or Europe.

## How a sale happens

Each month, every region has a pool of buyers. Your share of that pool depends on five things:

| Lever         | What it is                                                  | How you move it                                           |
| ------------- | ----------------------------------------------------------- | --------------------------------------------------------- |
| **Awareness** | Share of buyers who know your brand                         | Online ads, Mass media, Word of mouth                     |
| **Reach**     | Share of buyers who can find your phone in a shop or online | Retail partners, Distributors, Direct store               |
| **Appeal**    | How good the phone looks next to the alternatives           | Engineering, Performance, Next generation                 |
| **Price**     | Your price against what local buyers expect                 | Global price positioning; the price slider in each region |
| **Loyalty**   | Extra pull in markets you have been in for a year           | Ecosystem                                                 |

These multiply together, so a zero anywhere means no sales, and the weakest one is usually the best thing to fix. Appeal and price count for more than the others: appeal is squared, and a price 10% under expectations lifts your pull by roughly 30% (capped at 2.5×).

Local brands and people who do not buy at all always keep a slice of every market, so no upgrade guarantees share.

**Awareness and reach grow on their own.** After you enter a region, awareness drifts toward a ceiling and reach climbs an S-curve (slow, fast, then flat) toward a cap. Your Marketing upgrades raise the ceiling and the cap, or speed up the climb. A region moves through four phases as reach fills up: Entering, Growing, Established, Saturated.

- Awareness ceiling with no upgrades: 35%.
- Reach cap with no upgrades: 55%.
- Both top out at 95%.

## Supply: factories, shifts and shipping

Demand is what buyers want. **Capacity** is how many phones a region's factories can build a month. You can only sell what you have built. The numbers in this section live in `src/rules/supply.json`.

**Capacity = lines × shifts × output per line.** You do not buy capacity; you build and staff it, region by region, from the top of the Operations menu.

| Lever            | What it is                                       | Cost                                                                                                                                     | Speed     |
| ---------------- | ------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------- | --------- |
| **Factory**      | A plant with 2 production lines and room for 4   | $1.6M, and 25% more for each one already in the region; $20k a month upkeep                                                              | 6 months  |
| **Line**         | One more line in a factory with room             | $450k; $5k a month upkeep                                                                                                                | 3 months  |
| **Shifts**       | 1, 2 or 3 shifts on every line in the region     | 10 workers a line per shift, at $1,500, $1,800 and $2,200 a month each for the first, second and third shift; $2,000 a worker to recruit | Immediate |
| **Productivity** | Output per line per shift, 1,250 phones to start | Automation +15% a level; a Seasoned Operations team +5%, Veteran +10%                                                                    | As built  |

- You start with one factory at home: 1 line on 1 shift, 1,250 phones a month. That is plenty at first; demand passes it within the first year, and adding shifts is the quick fix. A region you enter starts with **no factory**.
- **Shifts are the fast lever.** A third shift adds capacity at once with no capital, but its workers are the dearest. Dropping a shift pays a month of their wages in severance and costs a point of board confidence.
- **Shift workers are on the Operations payroll**, paid from the Operations fund with the teams.
- **Automation** also cuts the workers a shift needs by 15% a level, so it pays twice in a region that runs three shifts.
- Each month a region's factories build enough to cover the demand they expect plus 10%, up to capacity. Expected demand is a running average, so it lags a sudden jump. Unsold phones stay in that region's stock.
- **Shipping from home.** Demand a region cannot meet itself is filled from your home region's spare stock, at $30 a phone in freight. The home region always serves its own buyers first, and plans its production for what the others asked for. If it cannot cover every request, each region gets the same share. Each region's panel has a switch to turn shipping off.
- **Where a phone is made decides what it costs.** Cost engineering, Emerging-market operations and Supply resilience apply to the phones made in that region, wherever they are sold.

So a new region can be served two ways: ship from home (no investment, $30 a phone, and only if home has spare capacity) or build a factory there ($1.6M and wages, but no freight and that region's own cost savings).

Watch **Demand here last month: wanted vs sold** in each region's Operations tab. A gap means buyers were turned away. Close it with capacity, there or at home, or raise prices to take more margin from the phones you do have.

## Cash

Profit and cash are different things, and you go bankrupt on cash.

### What comes in

- **Revenue** is booked when phones sell, but customers pay over time. Each month you collect 60% of everything customers still owe you. The rest carries over.

### What goes out every month

| Cost                | Amount                                                                                 |
| ------------------- | -------------------------------------------------------------------------------------- |
| Building phones     | Unit cost ($240 at start) × phones built, paid when built, not when sold               |
| Head office         | 5% of revenue                                                                          |
| Payroll             | $4,000 a month for every employee (see Headcount)                                      |
| Selling costs       | 12% of revenue                                                                         |
| Running each region | $25k plus $1.20 per phone of that region's base demand (about $127k for North America) |
| Factory upkeep      | $15 per phone of capacity                                                              |
| Advertising upkeep  | See Marketing below                                                                    |
| Interest            | 15% a year on debt for a new company, less as it matures (see Debt)                    |

Projects and fines are paid in full the moment they start or land.

### Gross margin

Gross margin is revenue minus the cost of the phones sold. It is the number department budgets are based on. At the start it is about half of revenue.

### Debt

- You can borrow in $1M steps from the Treasury section of the Governance menu.
- **Borrow and buy.** When a purchase is allowed (a factory or line always is; anything else must fit its department's fund) but you are short of cash, the Buy button is joined by "Borrow $X and buy": it shows the amount (rounded up to $100k), the rate and the interest it adds each month, then borrows and buys in one tap. It does not appear if the loan would pass your credit limit.
- **Interest is 15% a year for a new company.** It falls by 1 point for each Compliance level and 1.5 points for each Audit level (Compliance is the average across your regions, rounded down; Audit is company-wide), and by 1 point for each full year in business up to 4 years, to a floor of 5%. Auditors' scrutiny at Penalty or worse adds 3 points. Treasury shows how your rate is made up.
- The credit limit is the larger of $3M or five months of revenue.
- If cash goes negative at month end, the bank lends the shortfall automatically, as long as you are under the limit. If you are at the limit, you are bankrupt.

## Department budgets

You do not spend from one pot. On day one you give each of the four departments a **share of gross margin**. Every month that share is paid into the department's fund, and the department can only spend what is in its fund.

- Defaults: Marketing 30%, Product 10%, Operations 12%, Governance 5%.
- Each department is capped at 50%, and the four cannot total more than 100%.
- Nothing has been sold on day one, so you fund the departments out of the **$4M itself**, in dollars (defaults: Marketing $1.2M, Product $500k, Operations $600k, Governance $300k). The funds cannot add up to more than your cash; what you do not hand out is the reserve that pays for production and running costs.
- Until sales arrive the monthly share is small. From **Budget** you can raise any fund by $100k at a time whenever you have that much cash in the bank, or lower it again. The budget is your own rule, so you may override it; a purchase still needs the cash. This is also how borrowed money reaches a department.
- Budget shows each department's **run rate** (salaries, wages and advertising upkeep) and how many months its fund covers at that rate. Every hire and every advertising level adds to it.
- Unspent money carries over. Shares can be changed at any time for free; the change applies from the next month.
- A fund is an allowance, not cash set aside. A project needs both room in the fund and cash in the bank.
- Whatever you do not hand to departments is what pays running costs and becomes profit.

Funds pay for payroll, recruiting, training, track levels, market entry and advertising upkeep. They do not pay for production, running costs, interest, fines or event costs.

**Factories and production lines are capital expenditure**: they are paid for from cash, or from a loan, and never count against the Operations fund. Tapping Build factory or Add line opens a **how to pay** step that shows your cash and your credit line. With enough cash you choose between "Pay from cash" (it shows what is left in the bank) and financing the whole price with a loan. If you are short, it asks whether to finance the rest, showing how much comes from cash, how much is borrowed, the rate and the interest it adds each month. Nothing is built until you choose; Cancel backs out.

## Headcount

People work in **teams**, and a team belongs to one department in one place.

- **One company-wide team**: Product.
- **Three teams in every region you sell in**: Marketing, Operations and Governance. Entering a region opens all three empty: you hire them. The Operations team runs that region's factory projects too.

You start with **nobody on the payroll** except the 10 workers on the factory's one shift. Hire each team from its department's screen (Headcount). New teams are Entry Level. Hire or lay off in steps of 5, or by the exact number a project or the team's upkeep is short, up to 5,000 per team.

### Chief officers

Every department is opened by hiring its chief: a **CMO** for Marketing, a **CTO** for Product, a **COO** for Operations and a **CFO** for Governance. Until the seat is filled you cannot hire into the department, train its teams or start anything in it. Prices, shifts and shipping are settings, so they stay available.

**The shortlist.** An empty seat has three candidates, with names from the region your headquarters is in: a rising talent, an experienced hand and an industry star. Each brings one strength, at 6%, 10% or 15%, and is paid 80%, 100% or 135% of the going rate. Hiring costs a signing fee of three months' salary from the department's fund.

| Role | Strengths on offer                                                                                       |
| ---- | -------------------------------------------------------------------------------------------------------- |
| CMO  | Awareness builds faster · reach grows faster · advertising costs less to run                             |
| CTO  | New generations launch with more appeal · Product projects are smaller jobs · the phone ages more slowly |
| COO  | Phones cost less to make · factories and lines cost less to build · shipping between regions costs less  |
| CFO  | Lower interest and a bigger credit line · lower scrutiny pressure · a higher share price                 |

**Pay.** The going rate for a chief officer is $15k a month for a new company and rises with revenue: double at $60M a year, about $37k at $100M. Each officer is paid **below market** (80%), **at market** or **above market** (125%) of their rate; you choose on their card and can change it at any time. The salary comes out of the department's fund with the rest of its payroll.

**Loyalty** runs from 0 to 100 and starts at 60. Each month it moves with pay (−2 below market, +0.5 at market, +2 above) and results (+0.5 in a profitable month, −1 in a losing one), and falls by 1 while the department's fund is overdrawn or the board is unhappy. Cutting pay costs 10 points at once, and each round of lay-offs in the department costs 4. The card shows the mood: Committed (75+), Content (50+), Restless (30+) or Looking around.

**They come to you.** From the second year, and at most once a year across the whole team, the game pauses with one of two requests:

- **"Wants to renegotiate"**, after six profitable months in a row or when paid below market. Agree (pay moves up a level, loyalty +15), offer a one-off bonus of three months' salary (loyalty +8), or refuse (loyalty −15).
- **"Has another offer"**, when an officer is Restless or worse. Match it (pay goes above market, loyalty +25), counter with a bonus (it works with a chance shown on the button, higher the more loyal they are, and is paid only if they stay), or let them go.

**When someone leaves.** An officer whose loyalty sits at 5 or below for three months resigns. Either way the seat is empty: the department keeps running, but nothing new starts there until you hire from a fresh shortlist, the board loses 3 points of confidence, and a replacement's strength takes two months to start working. An officer who left for another offer joins a named rival, which sells 5% better for two years.

### What people are for

Headcount does two things, and nothing else: it sets **how fast a team's projects get done**, and it **keeps what the team has built running**. Selling phones and running the factory do not need office staff (the factory has its own shift workers).

Both grow with **sales**. A team's size factor is last month's revenue in its region divided by a reference figure, and never less than 1. Product is company-wide, so it uses the whole company's revenue.

| Team                    | Size factor                       |
| ----------------------- | --------------------------------- |
| Marketing (per region)  | Region's monthly revenue ÷ $1.5M  |
| Operations (per region) | Region's monthly revenue ÷ $2.5M  |
| Governance (per region) | Region's monthly revenue ÷ $2.5M  |
| Product (company-wide)  | Company's monthly revenue ÷ $2.5M |

**Keeping levels running.** Every level a team has built needs half a person, times the size factor, rounded up. A Marketing team with 6 levels in a region selling $6M a month (factor 4) needs 12 people. The Headcount tile shows `have/needed` when the team is short.

**Seeing it coming.** Every department screen has a **Team capacity** bar at the bottom: people on the team against the number its built levels need. It turns orange with no one to spare and red when short, and then names the level that will go and in how many months; the tile for that level pulses red with a "Lost in N mo" tag. Tapping the bar opens Headcount. The clock also stops, with a message, the first month a team falls short, a scrutiny meter crosses into action or crisis, an officer is about to resign or the board turns furious.

**Losing levels.** A team smaller than that is warned in the news and on its department screen, with a one-tap "Hire N to keep it". After 3 month closes still short, it loses its highest level, and another every 3 months until it can support what is left. A lost level has to be built again at the normal price. Sales growth raises the number, so a team can fall short without anyone being laid off. A phone generation is never lost, and factories and lines are not part of this.

- A region with **no Marketing people at all** sells only through your web store: reach stays at 5%.
- Nothing stops you laying a team off below what its levels need; the levels are what you lose.

A company selling $100M a year with everything built needs roughly 50 people in Marketing, 25 in Operations and about 15 each in Governance and Product, on top of its factory workers.

A team has two properties, and they do different jobs: **skill** decides which levels it can build, and **headcount** decides how fast. All the numbers below live in `src/rules/staff.json` and `src/rules/actions.json` and can be edited there (see `src/rules/README.md`).

### Skill

| Skill         | Builds                                                       | Salary per person | Training to reach it         |
| ------------- | ------------------------------------------------------------ | ----------------- | ---------------------------- |
| ★ Entry Level | Level 1, next generations, factories and lines, market entry | $4,000 a month    | —                            |
| ★★ Seasoned   | Level 2                                                      | $6,000 a month    | $15,000 per person, 3 months |
| ★★★ Veteran   | Level 3                                                      | $9,000 a month    | $30,000 per person, 4 months |

- **Training** is bought from the team strip in the department menu and paid from the department's fund. The team keeps working while it trains; the new skill, and the higher salary, start when the training ends.
- **Skill belongs to one team.** Europe's Marketing team being Seasoned unlocks level 2 on the Marketing tracks in Europe, and nowhere else.
- **Skill is permanent, and so is the salary.** A Veteran team of 10 costs $90k a month for the rest of the game; a team cannot be trained down.
- **Hiring into a trained team** costs the recruiting fee plus that team's training per person, so train while the team is small.

### Headcount

Every project has a listed crew and time: 5 people for 2 months at level 1, 10 people for 3 and 4 months at levels 2 and 3, 6 months for a new generation.

- **A bigger region is a bigger job.** The listed crew is multiplied by the team's size factor (above). Level 2 of a Marketing track needs 10 people in a small region and 40 in one selling $6M a month. The size is fixed when the project starts.
- **Fewer people, more time.** A project is never blocked for lack of people: it runs at the speed of the people it gets. With half the full-speed crew it takes twice as long; the only thing a project needs to start is at least one person on its team. With nobody, Buy is greyed out and a one-tap hire button sits beside it. A running project whose team is laid off to nothing stalls, and its progress bar says so. More than the full-speed crew does not make it faster than its listed time.
- **Parallel projects share the team.** A team splits its people equally between what it is running, up to three projects.
- **The screen tells you before you buy.** A slow project shows "Full speed needs 40 people. This team has 10: about 12 mo instead of 3", with a "Hire 30 for full speed" button. The time left on running projects updates as soon as you hire.
- **Construction and market entry are not scaled.** Factories (6 months) and lines (3 months) are built on their own schedule whatever the size of the Operations team. Market entry is 10 people for 5 months, run by the Marketing team of your home region.

### Paying for it

- **Payroll** is the team's size × its skill's salary. Every team is paid from its department's fund first, before projects and advertising, and it is real cash every month.
- **Hiring** costs $10,000 per person in recruiting, from the fund. Ten more Entry Level people is $100k now and $40k a month from then on.
- **Overdrawn funds.** If a department's share of gross margin does not cover the payroll of all its teams, the fund goes negative. Salaries are still paid from cash, but the department can buy nothing, in any region, until the fund recovers.
- **Layoffs** cost two months of salary per person in cash and one point of board confidence per round.
- **Rivals** do not make hiring decisions: their teams have the skill their levels need, their projects always take the planned time, and they pay the same salaries.

Veteran teams of 10 everywhere is 160 people and $1.4M a month, before anyone hired for speed, so decide which regions deserve the higher levels.

## The four trees

Each department has **tracks** with three levels. Levels are bought in order, are permanent, and take 2, 3 and 4 months to build. Each team can run up to three projects at a time, sharing its people between them.

**Regional and company-wide.** Marketing, Operations and Compliance are built **region by region**: a level bought in Europe works only in Europe and has to be bought again in Asia. Product, Legal and Audit are bought once for the whole company. The department menus on the left act on the region selected on the map (your home region if none, or if you do not sell there yet), and each department screen has region chips at the top. The department menu stays on screen while a department is open, so you switch departments from it. With nothing selected, the Product screen shows your current phone: its generation, appeal, age and life-cycle phase. Product is run from headquarters, so its menu is hidden while another region is selected.

**Prices.** Level 2 costs 1.8× level 1, and level 3 costs 3×. The level 1 costs in the tables below are list prices.

- A **regional** level costs the list price × (0.3 + 0.5 × the region's base demand ÷ 60,000): about 1.0× in North America, 1.1× in Europe, 1.55× in Asia, 0.6× in South America and 0.5× in Africa.
- A **company-wide** level costs the list price plus 30% for each region you sell in beyond the first.

### Marketing (advertising and sales)

| Track           | Level 1 cost | Each level does                                                                                      |
| --------------- | ------------ | ---------------------------------------------------------------------------------------------------- |
| Online ads      | $400k        | Awareness ceiling +10 points in wealthy regions, +5 elsewhere                                        |
| Mass media      | $500k        | Awareness ceiling +10 points in large regions, +5 elsewhere                                          |
| Word of mouth   | $350k        | Awareness builds 30% faster in this region; regions next door that you enter later open better known |
| Retail partners | $450k        | Reach cap +10 points in wealthy regions, +4 elsewhere                                                |
| Distributors    | $450k        | Reach cap +10 points in emerging regions, +4 elsewhere                                               |
| Direct store    | $400k        | Reach grows 25% faster and the cap rises 3 points everywhere                                         |

**Advertising upkeep.** Each Online ads level costs $0.50 a month per phone of base demand in its region; each Mass media level costs $0.70. In North America that is about $43k and $60k a month per level. It is paid from the Marketing fund. If the fund cannot cover it, advertising goes on hold and awareness fades back toward 35% until the fund recovers.

**Global price positioning** (also in the Marketing menu, free and instant): Budget is 15% under what buyers expect, Standard is at par, Premium is 15% over.

### Product (company-wide)

| Track                                         | Level 1 cost | Each level does                                                                                                                                                                                     |
| --------------------------------------------- | ------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Engineering                                   | $450k        | Appeal +5 in wealthy regions, +2 elsewhere                                                                                                                                                          |
| Performance                                   | $450k        | Appeal +5 in emerging regions, +2 elsewhere                                                                                                                                                         |
| Ecosystem (SDK, developer program, app store) | $500k        | Your offer pulls 6% harder in regions you have sold in for a year or more                                                                                                                           |
| Next generation                               | $1.2M        | Launches a new phone: higher appeal and a fresh lifecycle. Takes 6 months. Half of the old stock is written off. There is no last generation: from the fourth on, each costs the same as the fourth |

**What a new generation keeps.** Engineering and Performance are built for the current phone, so each drops one level when a new generation launches (which can switch off Premium brand until it is back). Re-fitting a dropped level to the new phone costs half the usual price and takes half the usual time. Ecosystem belongs to the company and carries over in full. The Next generation tile says what a launch would set back before you buy it.

**Falling behind.** Appeal is also judged against what else is on sale. For each generation your phone is behind the newest one any other company sells, it loses 4 appeal, up to 12. The same applies to rivals when you are ahead. So new generations keep mattering after base appeal reaches its ceiling of 97: launching keeps you level, and skipping one lets rivals date your phone. Rival phones on the Product screen shows where you stand.

**Product lifecycle.** A phone starts at 85% of its appeal, reaches full appeal at 6 months, holds it until 24 months, then fades: down 15% by 48 months and falling further after that. Next generation is how you reset the clock.

### Operations

| Track                      | Level 1 cost | Each level does                                                           |
| -------------------------- | ------------ | ------------------------------------------------------------------------- |
| Cost engineering           | $450k        | Unit cost −6% on phones made in this region                               |
| Emerging-market operations | $400k        | Unit cost −7% on phones made in this region. Emerging regions only        |
| Regional hubs              | $450k        | Running cost of this region −10%                                          |
| Automation                 | $450k        | Every line in this region makes 15% more; a shift needs 15% fewer workers |
| Supply resilience          | $400k        | Halves the impact of component shortages on phones made in this region    |

### Governance

Only **Compliance** is bought region by region. **Legal** and **Audit** are bought once for the whole company, from the Governance screen of your home region, and are built by the home Governance team. Treasury is on the home screen too.

- **Where you can expand** depends on Compliance **in your home region** only.
- **Regulator scrutiny and your interest rate** use your **average Compliance across the regions you sell in**: Compliance 2 at home and 0 in a new region is an average of 1. Each level of the average cuts regulator pressure by 25%, with no rounding (see Scrutiny).
- **Legal and Audit** apply everywhere at the level you hold.

| Track              | Level 1                                                   | Level 2                                                     | Level 3                                       |
| ------------------ | --------------------------------------------------------- | ----------------------------------------------------------- | --------------------------------------------- |
| Compliance ($300k) | Unlocks entry into unregulated regions; entry 15% cheaper | Unlocks Asia and Africa                                     | Market entry one month faster                 |
| Legal ($350k)      | Rivals' product projects take 25% longer                  | Recalls cost half; rival price wars last half as long       | Rivals' reach grows 20% slower where you sell |
| Audit ($300k)      | ERP system: interest −1.5 points per Audit level          | Internal controls: collections rise from 60% to 80% a month | Big-firm external audit: credit limit +50%    |

### Combos

Holding two tracks at level 2 or higher unlocks a bonus. Regional tracks must both be at level 2 in the same region.

| Combo             | Needs                                              | Bonus                                                      |
| ----------------- | -------------------------------------------------- | ---------------------------------------------------------- |
| Viral launch      | Online ads 2 + Direct store 2 in any one region    | New regions open with double the starting reach            |
| Premium brand     | Engineering 2 + Retail partners 2 in the region    | Buyers in that region, if wealthy, accept prices 5% higher |
| Lean supply chain | Cost engineering 2 + Regional hubs 2 in the region | Factories and lines in that region cost 30% less           |

## Regions: entry, departments and price

Click a region on the map to open its panel. It shows your position there, the region's supply (its factory, its stock, what was shipped in, the shipping switch, and a month-by-month chart of supply against demand), and the price slider. With the region selected, the Marketing, Operations and Governance menus open on that region.

A new region is a second company to build: entry, then its own Marketing levels to be known and stocked, its own Operations levels to be cheap to serve, its own Governance levels to keep your average up, and three teams on the payroll from the day you arrive.

**Entering a region** costs $700k × (1 + base demand ÷ 50,000) and takes 5 months. That is about $1.9M for North America, $2.0M for Europe, $2.8M for Asia, $1.2M for South America and $1.05M for Africa, before the next-door and Compliance discounts. You start with 10% reach and at least 5% awareness, and both grow from there.

**Price.** Each region's panel has a price slider, from 20% below to 20% above your global price in 5% steps. Changing it is free and instant, and is the quickest lever you have.

## Scrutiny

Three outside groups watch you more closely as you grow. Each has a meter from 0 to 100 that drifts every month toward a pressure level.

| Source     | Pressure comes from                                                     | Held down by | At 60+                           | At 90+                                    |
| ---------- | ----------------------------------------------------------------------- | ------------ | -------------------------------- | ----------------------------------------- |
| Regulators | Global share (maximum at 30% share)                                     | Compliance   | New market entries frozen        | Also reach cap 15 points lower everywhere |
| Law firms  | 10 per region you sell in, 8 per Ecosystem level, 6 per new generation  | Legal        | Product projects take 50% longer | Also appeal −6 everywhere                 |
| Auditors   | 10 per region you sell in, plus up to 50 for debt near your credit line | Audit        | Interest +3 points               | Also credit limit halved                  |

- **From 30**, cases become possible: lawsuits from law firms and disputes with auditors. The monthly chance is 0.4% for each point above 20 (4% at 30, 16% at 60). Each case pauses the game and asks you to settle or contest.
- **Regulators bring their cases region by region.** Each region you sell in has its own regulator pressure: 100 at a 30% share of that region's sales, cut by 25% for each Compliance level **in that region**. From 30 the region can open an investigation, with the same monthly chance as above, a settlement scaled to that region's sales, and odds in court set by that region's Compliance. A region brings at most one case every 12 months. Compliance 3 in a region keeps its pressure at 25 or below, so it never brings one; a region with no Compliance and a strong share will. The Compliance tile on each region's Governance screen shows the pressure there. The company-wide regulator meter still sets the standing penalties in the table.
    - **Settle**: pay the amount, at least $100k, scaling with monthly revenue and with how high the meter is.
    - **Contest**: the case goes to court and the ruling comes 6 months later. The chance of winning is 40%, plus 15 points for each level of the matching Governance track you hold when the ruling comes, so levels built while the case runs still count. Win and you pay nothing and the meter drops 10. Lose and you pay 2.2 times the settlement and the meter rises 10. The game pauses to tell you the ruling.
    - A case in court sits on the warnings list (see Reading the screen), and the same group brings no new case until it is decided.
- Each level of the matching Governance track cuts the pressure by 25%, so level 3 leaves a quarter of it.
- Rivals are not scrutinised.

The top bar shows the worst of the three meters. The Governance menu shows all three, where each is heading and what it is currently costing you.

## Events

From month 4, there is a 10% chance each month of a random event.

| Event                         | Effect                                                                                  |
| ----------------------------- | --------------------------------------------------------------------------------------- |
| Component shortage            | Unit cost +16% for 6 months (halved by each Supply resilience level)                    |
| Recession / consumer boom     | Demand in one region −22% or +22% for 8 months                                          |
| Currency slide                | Buyers in one region tolerate 15% lower prices for 6 months                             |
| Viral review                  | Awareness +10 points in one of your regions                                             |
| Price war                     | A rival cuts prices 15% in a shared region for 6 months                                 |
| Battery defect (decision)     | Pay for a recall, or deny it and lose 6 appeal and a tenth of your awareness everywhere |
| Retail chain offer (decision) | Pay a listing fee for +15 reach in one region, or decline                               |
| Mobile expo (decision)        | Pay for the keynote for +5 awareness everywhere you sell, or skip                       |

Decisions pause the game until you answer.

## Share price, IPO and dividends

The share price is the score that decides the game. It starts at $0.25 with 16 million shares: the $4M you were given. While you burn that cash the price falls, and it recovers with revenue and profit.

**What the company is worth** = annual profit × a multiple + half of annual revenue + cash − debt. Each month the price closes a quarter of the gap to that value.

| The multiple   | Effect                                                                                 |
| -------------- | -------------------------------------------------------------------------------------- |
| Base           | 10× annual profit                                                                      |
| Revenue growth | Last six months against the six before: +4 for every 10% of growth, between −8 and +20 |
| Scrutiny       | −2 for each band of your worst meter                                                   |
| Listed         | +3 once the company is public                                                          |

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

| Factor        | Effect                                                                                                                                                         |
| ------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Profit        | +15 after a profitable month; −20 after a loss, −30 once losses have run 6 months                                                                              |
| Share price   | Compared with steady compound growth from $0.25 that passes $100 at the ten-year mark and keeps rising after it: up to +20 when ahead, down to −35 when behind |
| Falling stock | Down to −15 when the price has lost 30% or more in six months                                                                                                  |
| Idle cash     | Down to −20 when cash is twice what the board accepts (see Dividends)                                                                                          |
| Scrutiny      | −10 for each band of your worst meter (watch, action, crisis)                                                                                                  |
| Debt          | Up to −15 as debt approaches the credit limit                                                                                                                  |

| Mood         | Confidence   |
| ------------ | ------------ |
| 😄 Delighted | 85 and above |
| 🙂 Happy     | 65–84        |
| 😐 Neutral   | 45–64        |
| 😒 Annoyed   | 30–44        |
| 😠 Angry     | 15–29        |
| 🤬 Furious   | Below 15     |

**If the board stays furious for 6 months in a row, it fires you and the game ends.** The news feed announces every change of mood, and the dashboard counts down the months you have left.

## Board warnings

When a problem has been ignored for a long time, the board interrupts with a pop-up that pauses the game. There are at most three per game, and never two about the same thing, so each one is worth acting on. The first six months are quiet.

| Warning             | Triggers when                                                                                     |
| ------------------- | ------------------------------------------------------------------------------------------------- |
| Losing money        | 6 months of losses in a row                                                                       |
| Scrutiny            | A meter at 60 or above for 4 months, with the matching track below level 3 and not being upgraded |
| Capacity            | Buyers wanted at least 25% more phones than you sold for 6 months, with no expansion under way    |
| Ageing phone        | The phone is 30 months old with no next generation under way                                      |
| Advertising on hold | Advertising has been paused for 4 months                                                          |

If several are due in the same month, the one highest in this list is shown. Each pop-up has a button that opens the screen where you fix it.

## Reading the screen

- **Top bar**: the year and month, cash, the worst scrutiny meter, the board's mood, the share price against the $100 goal, and global share.
- **Warnings list** (bottom left, above the projects in progress; on a phone, above the map buttons): everything going wrong that you can still act on. Orange is building up, red is about to cost you. Each row says what happens and when, with a bar showing how far along it is, and tapping it opens the screen that deals with it. It lists: cases in court and the months to the ruling (red in the last month); teams too small for the levels they hold and the level they are about to lose (red in the last month); a chief officer about to resign; scrutiny meters at 60 or above (red from 90) with the standing penalty; problems the board will warn you about and how long until it does (red once it has); and the board itself when it is furious.
- **Map modes**: Share, Awareness, Profit, Rivals (who leads each region) and Supply (red where a region is short of phones, blue where it has capacity to spare, with the percentage on the label).
- **Dashboard**: where you stand today (cash, share price, global share, profitable months, factory use, advertising), the board's mood and what drives it, the IPO checklist and dividend buttons, results for the last closed quarter and the last fiscal year against the period before, charts of the share price, cash, revenue, profit and market share, the three scrutiny meters, the department budget table, and last month in detail. The fiscal year is the calendar year.
- **Region panel**: tap a region to open it. It shows one view at a time, the same one the map is coloured by, and its tabs switch both together. Share: your share, units sold, **Demand here, and why**, who is winning and the region's news. Awareness: awareness, reach and word of mouth. Profit: profit, revenue, selling cost and the regional price. Rivals: everyone's share and price, and your price. Supply: the factory, stock, shipping and the supply and demand chart. A region you have not entered shows the entry decision instead.
- **Demand here, and why** (region panel, Share view): the number of phones buyers wanted from you last month, how much that moved, and the main reason in one line. Below it, every driver with its value now, its value before, and the phones a month its change gained or lost: buyers in the region, awareness, reach, phone appeal, your price against what buyers expect, rivals (with each rival's price, so undercutting shows), and loyalty or Marketing staffing when they matter. Compare with last month, 6 months or a year ago.
- **News**: everything that has happened, newest first. Each region's Share view shows its own news.
- **Speed**: pause, 1× (10 seconds a month), 2× and 4×.

## A reasonable opening

1. Split the $4M and hire your chief officers: at least a CMO and a COO on day one. Hire 5 people into Marketing, then buy Online ads 1 and a first sales channel at home. Hire the other teams only when you have something for them to do. Leave the rest of the $4M in the bank: it has to carry about a year of losses.
1. When the factory sells out, add a shift first (quick and cheap), then hire Operations up to 10 and add a line.
1. Buy Compliance 1 at home before your first entry, then enter the region next door.
1. In the new region build awareness and reach. Compliance there is worth buying once regulators start paying attention.
1. Keep adding shifts, lines and factories ahead of demand. Being sold out wastes every Marketing upgrade.
1. Asia and Africa need Compliance 2 at home.
1. Launch a new generation before the current phone is 24 months old.
1. Do not enter a region you cannot afford to staff and build: each team of 5 is $20k a month, and you need all three there eventually.
1. The IPO needs Audit 3 in every region you sell in. Each region you add is another Audit track and another Veteran team.
1. Add Legal and Audit as you spread; scrutiny from law firms and auditors rises with every region.
