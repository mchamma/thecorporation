# Gameplay guide

How The Corporation works: what you are trying to do, how the money and the factory behave, and what every action changes. All numbers are the current prototype values; they live in `src/industries/consumer-electronics.ts` and `src/data/initiatives.ts` and are expected to change with balancing.

## The goal

You are the CEO of a brand-new smartphone company with one home market. You start with **$10M, a finished phone, and nothing else** ($4M on hard, the same as each rival): nobody has heard of you and you have sold nothing. The game runs in monthly turns with **no time limit**. The goal is to take the company public and then hold its share price at **$100 or more for 3 months in a row**. That is the first milestone, not the end: the game marks it and carries on toward $250, $500, $1,000, $2,500, $5,000 and $10,000, doubling after that. The top bar and the dashboard always show the next one.

You lose in one of four ways:

- **Out of cash**: you cannot pay your bills and the banks will lend no more.
- **Fired**: the board stays furious for 6 months (see Board sentiment). There is no deadline, but the board expects the share price to keep climbing, so coasting gets you fired.
- **Worthless shares**: the share price sits at its floor of $0.01 for 6 months in a row.
- **Squeezed out**: from year 5 on, rivals sell 90% or more of all phones sold by the three companies for 3 months in a row.

The start and end numbers live in `src/rules/game.json`.

### Local costs

Poorer regions pay lower prices for your phone, but it also costs less to operate there. Production cost, salaries, shift wages, advertising upkeep and office costs in a region are scaled by its wealth: North America 100%, Europe 93%, Asia 81%, South America 70%, Africa 63%. Engineering, as the company-wide team, is paid at home-region rates, and so is the head office ($75k a month in North America).

Selling in a region costs a fixed office ($25k a month at North American prices) plus $4 for every phone sold there.

### The first two years

**Organic demand.** Some sales arrive without spending anything:

- **Your web store** is open to everyone, so reach in a region you operate in is never below 5%.
- **Word of mouth.** Every buyer becomes an owner (owners fade over 36 months as phones are replaced). Each month owners add awareness: 0.1 points for every 1% of the region's monthly market that owns your phone, more for a well-liked phone, and multiplied by the Word of mouth track. It pushes awareness up to the same ceiling advertising sets, so it gets you there sooner rather than higher. The region panel shows the owners and what they added last month.

With nobody hired this is about $27k of revenue in month 1 and $150k–$300k a month after the first year. That does not cover the bare running costs: a company that hires nobody loses $50k–$100k a month and is fired by the board around month 32. Growth takes people, advertising and more factory.

Awareness and reach at home start at zero and creep up on their own, so the first months bring a trickle of sales and a loss that depends on who you hire: about $160k a month with nobody hired (the factory, its shift and the home office), plus $20k for each team of 5. The $4M is your runway: spend it on what makes sales (advertising, sales channels), not on everything at once. Expect to dip into the credit line before the first profitable month, usually around the end of year 1. The board is patient with a young company: losses and a weak share price count against you gradually, reaching full weight after 24 months.

Two rival companies (Orbix Kinetic and Zentara Labs) buy the same upgrades and enter the same regions. They are young companies too and grow at a measured pace: about one decision every two months, level 2 of any track from the middle of year 3 and level 3 from year 6, no new region before the middle of year 3, and then at most one a year. Expect each of them to hold roughly 5–10% of the world market in year 3 and 15–20% by year 7. The pace is set in `src/rules/rivals.json`.

## The world: five regions

| Region        | Demand at start (phones/month) | Buyers' price level | Type            | Next door to                |
| ------------- | ------------------------------ | ------------------- | --------------- | --------------------------- |
| North America | 85,000                         | 1.20                | Wealthy, large  | South America, Europe       |
| Europe        | 95,000                         | 1.10                | Wealthy, large  | North America, Africa, Asia |
| Asia          | 150,000                        | 0.95                | Emerging, large | Europe, Africa              |
| South America | 35,000                         | 0.80                | Emerging, small | North America               |
| Africa        | 25,000                         | 0.70                | Emerging, small | Europe, Asia                |

- **Price level** multiplies the $400 reference price: buyers in North America expect to pay about $480, in Africa about $280. Your unit cost is the same everywhere, so emerging markets have thinner margins.
- **Type** decides which upgrades work best there (see the trees below).
- **Distance from home** decides the paperwork: a region next door to your home region needs Compliance level 1 **in your home region**, and one further away needs level 2. Compliance in the regions you enter later never affects where you can go next.
- **Next door**: entering a region next to one you already sell in costs 25% less and starts with some awareness already built.
- Asia on the map also covers Russia, the Middle East and Oceania.
- You can start in North America or Europe.

## How a sale happens

Each month, every region has a pool of buyers. Your share of that pool depends on five things:

| Lever         | What it is                                                  | How you move it                                           |
| ------------- | ----------------------------------------------------------- | --------------------------------------------------------- |
| **Awareness** | Share of buyers who know your brand                         | Online ads, Mass media, Word of mouth                     |
| **Reach**     | Share of buyers who can find your phone in a shop or online | Retail partners, Distributors, Direct store               |
| **Appeal**    | How good the phone looks next to the alternatives           | Product design, Performance, Next generation              |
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
- **Meet with Finance.** A department that is short of money does not go to the bank itself. Whenever money is what stops a purchase (a project, hiring, training, a shift, a consulting firm's fee, an officer's signing fee), the screen offers **Meet with Finance**. It opens Finance on **Budgets** when the department's fund is short, or on **Financing** (credit line, term loans, selling shares) when the company is short of cash, with the request shown across the top and a **Back** button that returns you to where you were. With no CFO the button reads "Hire a CFO".
- **Interest is 15% a year for a new company.** It falls by 1 point for each Compliance level and 1.5 points for each Audit level (Compliance is the average across your regions, rounded down; Audit is company-wide), and by 1 point for each full year in business up to 4 years, to a floor of 5%. Auditors' scrutiny at Penalty or worse adds 3 points. Treasury shows how your rate is made up.
- The credit limit is the larger of $3M or five months of revenue.
- If cash goes negative at month end, the bank lends the shortfall automatically, as long as you are under the limit. If you are at the limit, you are bankrupt.

## Department budgets

You do not spend from one pot. On day one you give each of the five funds (Marketing, Engineering, Operations, Legal and Finance) a **share of gross margin**. Every month that share is paid into the department's fund, and the department can only spend what is in its fund.

- Defaults: Marketing 30%, Engineering 10%, Operations 12%, Governance 5%.
- Each department is capped at 50%, and the four cannot total more than 100%.
- Nothing has been sold on day one, so you fund the departments out of the **starting cash itself**, in dollars (defaults: Marketing $3M, Engineering $1.3M, Operations $1.5M, Legal $600k, Finance $400k, leaving $3.2M in reserve). The funds cannot add up to more than your cash; what you do not hand out is the reserve that pays for production and running costs.
- Until sales arrive the monthly share is small. From **Budget** you can raise any fund by $100k at a time whenever you have that much cash in the bank, or lower it again. The budget is your own rule, so you may override it; a purchase still needs the cash. This is also how borrowed money reaches a department.
- Budget shows each department's **run rate** (salaries, wages and advertising upkeep) and how many months its fund covers at that rate. Every hire and every advertising level adds to it.
- Unspent money carries over. Shares can be changed at any time for free; the change applies from the next month.
- A fund is an allowance, not cash set aside. A project needs both room in the fund and cash in the bank.
- **Discretionary spending.** Money left idle in a fund gets spent on nothing: travel, agencies, things nobody planned. Each month a fund spends 10% of what it holds beyond three months of the department's running costs (payroll, consultants and, for Marketing, advertising upkeep; never less than $500k), and never more than 10% of what the fund was paid that month. It is real cash out and builds nothing. Each Audit level takes a fifth off the rate and so does a settled CFO, down to a fifth of it. Nothing is spent this way in the first 12 months. It shows under the department's budget button ("−$40k/mo discretionary"), as a column in the dashboard's budget table and a line in the income statement, and the CFO writes a memo with each department's figure. To stop it, lower that department's share or take money back out of its fund. The numbers are under `discretionary` in `src/industries/consumer-electronics.ts`.
- Whatever you do not hand to departments is what pays running costs and becomes profit.

Funds pay for payroll, recruiting, training, track levels, market entry and advertising upkeep. They do not pay for production, running costs, interest, fines or event costs.

**Factories and production lines are capital expenditure**: they are paid for from cash in the bank and never count against the Operations fund. When cash is short, **Meet with Finance** takes you to Financing to raise it first.

## Headcount

People work in **teams**, and a team belongs to one department in one place.

- **One company-wide team**: Engineering.
- **Three teams in every region you sell in**: Marketing, Operations and Governance. Entering a region opens all three empty: you hire them. The Operations team runs that region's factory projects too.

You start with **nobody on the payroll** except the 10 workers on the factory's one shift. Hire each team from its department's screen (Headcount). New teams are Entry Level. Hire or lay off in steps of 5, or by the exact number a project or the team's upkeep is short, up to 5,000 per team.

### Chief officers

Every department is opened by hiring its chief: a **CMO** for Marketing, a **CTO** for Engineering, a **COO** for Operations, and two in Governance: a **CLO** for Legal and a **CFO** for Finance. Until the seat is filled you cannot hire into the department, train its teams or start anything in it. Entering a new market needs all five seats filled. In Governance the CLO opens Compliance, Legal and the team; the CFO opens Audit. Each has its own fund: Legal pays for Compliance, Legal, the legal teams and the CLO; Finance pays for Audit and the CFO. Prices, shifts and shipping are settings, so they stay available.

**The shortlist.** An empty seat has three candidates, with names from the region your headquarters is in: a rising talent, an experienced hand and an industry star. Each brings one strength, at 6%, 10% or 15%, and is paid 80%, 100% or 135% of the going rate. Hiring costs a signing fee of three months' salary from the department's fund.

| Role | Strengths on offer                                                                                           |
| ---- | ------------------------------------------------------------------------------------------------------------ |
| CMO  | Awareness builds faster · reach grows faster · advertising costs less to run                                 |
| CTO  | New generations launch with more appeal · Engineering projects are smaller jobs · the phone ages more slowly |
| COO  | Phones cost less to make · factories and lines cost less to build · shipping between regions costs less      |
| CLO  | Lower scrutiny pressure · better odds in a contested case · cheaper settlements                              |
| CFO  | Lower interest and a bigger credit line · customers pay sooner · a higher share price                        |

**Pay.** The going rate for a chief officer is $15k a month for a new company and rises with revenue: double at $60M a year, about $37k at $100M. Each officer is paid **below market** (80%), **at market** or **above market** (125%) of their rate; you choose on their card and can change it at any time. The salary comes out of the department's fund with the rest of its payroll.

**Loyalty** runs from 0 to 100 and starts at 60. Each month it moves with pay (−2 below market, +0.5 at market, +2 above) and results (+0.5 in a profitable month, −1 in a losing one), and falls by 1 while the department's fund is overdrawn or the board is unhappy. Cutting pay costs 10 points at once, and each round of lay-offs in the department costs 4. The card shows the mood: Committed (75+), Content (50+), Restless (30+) or Looking around.

**They come to you.** From the second year, and at most once a year across the whole team, one of two requests lands on the dashboard (see **The year-end close**):

- **"Wants to renegotiate"**, after six profitable months in a row or when paid below market, and never in an officer's first 12 months in the seat. Agree (pay moves up a level, loyalty +15), offer a one-off bonus of three months' salary (loyalty +8), or refuse (loyalty −15).
- **"Has another offer"**, when an officer is Restless or worse. Match it (pay goes above market, loyalty +25), counter with a bonus (it works with a chance shown on the button, higher the more loyal they are, and is paid only if they stay), or let them go.

**When someone leaves.** An officer whose loyalty sits at 5 or below for three months resigns. Either way the seat is empty: the department keeps running, but nothing new starts there until you hire from a fresh shortlist, the board loses 3 points of confidence, and a replacement's strength takes two months to start working. An officer who left for another offer joins a named rival, which sells 5% better for two years.

### What people are for

Headcount does two things, and nothing else: it sets **how fast a team's projects get done**, and it **keeps what the team has built running**. Selling phones and running the factory do not need office staff (the factory has its own shift workers).

Both grow with **sales**. A team's size factor is last month's revenue in its region divided by a reference figure, and never less than 1. Engineering is company-wide, so it uses the whole company's revenue.

| Team                       | Size factor                       |
| -------------------------- | --------------------------------- |
| Marketing (per region)     | Region's monthly revenue ÷ $1.5M  |
| Operations (per region)    | Region's monthly revenue ÷ $2.5M  |
| Governance (per region)    | Region's monthly revenue ÷ $2.5M  |
| Engineering (company-wide) | Company's monthly revenue ÷ $2.5M |

**Keeping levels running.** Every level a team has built needs half a person, times the size factor, rounded up. A Marketing team with 6 levels in a region selling $6M a month (factor 4) needs 12 people. The Headcount tile shows `have/needed` when the team is short.

**Sales growth arrives gradually.** The size factor follows sales smoothed over about 6 months, not last month's figure, so a jump in sales (a new line, a new generation, a boom) raises the people needed step by step. While it is still climbing, the Team capacity bar reads "30 of 26 · 46 soon": what you have, what is needed today, and where it is heading if sales hold.

**Seeing it coming.** Every department screen has a **Team capacity** bar at the bottom: people on the team against the number its built levels need. A level counts from the moment you buy it, not from when it is finished, so the bar shows straight away if a purchase takes the team over ("4 of 6 once built"), and each level's Buy panel says what the team will need after it. It turns orange with no one to spare and red when short, and then shows what the consultants covering the gap cost a month. Tapping the bar opens Headcount. The clock also stops, with a message, the first month a team falls short, a scrutiny meter crosses into action or crisis, an officer is about to resign or the board turns furious.

**Consultants.** Nothing a team has built is lost when the team is too small for it. Instead consultants are brought in automatically to cover the gap, at 3 times the salary of the people they stand in for, charged every month to the department's fund. They keep what is built running and do no project work. An internal memo from the department's chief reports it in the News with a button that opens the team (it does not stop the clock), and the department screen shows how many there are and what they cost, with a one-tap "Hire N to keep it" that sends them home. Sales growth raises the number a team needs, so consultants can appear without anyone being laid off, and an overdrawn fund still blocks new purchases. Factories and lines are not part of this.

**Consulting firms.** Separate from that, an action that is under way with **more than 5 months left** can be handed to a consulting firm, once (shorter jobs show no firm button, and firms do not pitch for them): the time left is halved (never below one month) for a one-off fee from the department's fund. The fee is 80% of the action's price for the part of the whole job the firm takes over: halving an action that has just started costs 40% of its price, and one that is nearly finished costs much less. Each region has its own firm for each department (Marketing in Europe is Atelier Vasseur, Legal in Africa is Okonkwo & Mensah Attorneys, and so on); a company-wide action goes to the firm in your home region. Use **Bring in …** on the running action's tile, or on the market entry row in the region panel. Factories and lines cannot be rushed, and the team must have people on the action. A firm is a limited resource: it works on one action at a time, and after a job it helped with finishes it is unavailable for 6 months. Now and then a firm with time to spare pitches for a running action at 30% off for 3 months; the offer shows as a 🏷 tag on the project and in the news. A new phone generation finished by a firm launches less well tested: a recall is 2 times likelier for its first 6 months.

- A region with **no Marketing people at all** sells only through your web store: reach stays at 5%.
- Nothing stops you laying a team off below what its levels need; consultants then cover the gap at 3 times the price.

A company selling $100M a year with everything built needs roughly 50 people in Marketing, 25 in Operations and about 15 each in Governance and Engineering, on top of its factory workers.

A team has two properties, and they do different jobs: **skill** decides which levels it can build, and **headcount** decides how fast. Spare skill helps too: each step above what a level needs builds it 10% sooner. People are either assigned or free: keeping what is built running comes first, and only the people left over build, shared equally between the team's projects. A team that is all upkeep cannot start a project until it hires. All the numbers below live in `src/rules/staff.json` and `src/rules/actions.json` and can be edited there (see `src/rules/README.md`).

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
- **Fewer people, more time.** A project is never blocked for lack of people: it runs at the speed of the people it gets. With half the full-speed crew it takes twice as long; a project does not even need a team to start. **With nobody free on the team, its chief officer does the work alone**: one person's worth, so a project planned for 4 people takes 4 times as long, and a chief runs only one project this way at a time across all their regions (`staff.officerCrew` and `staff.officerProjects` in `src/industries/consumer-electronics.ts`). The action and its progress say "CMO working alone". Hire into the team and the team takes the project over at its own speed. A chief who is still settling in cannot do this: then Buy is greyed out and a one-tap hire button sits beside it, and a running project whose team is laid off to nothing stalls, with its progress bar saying so. Market entries are not covered: they still borrow free people from the home teams. More than the full-speed crew does not make it faster than its listed time.
- **The crew dial.** Every project that takes more than one person carries a crew dial: a slider from 1 person to the full-speed crew, with − and + either side. Before buying it starts at the people the team can put on the project today. Turn it up and the time drops, the note shows what hiring the missing people costs (recruiting, plus payroll a month), and the button becomes **Hire N and buy**: one tap hires exactly those people and starts the project. Turn it down and the project is kept to fewer people, takes longer, and leaves the rest free. On a running project the same dial hires to speed it up (**Hire N · crew of M**) or releases people back to the team (**Release N to the team**): they stay on the payroll, free for other work. When the finished level will need more people than the team has, a **Hire N to keep it running** button sits under it. Team is still where you lay off and train.
- **Free people go where they can be used.** A team shares its free people equally between its projects, no project taking more than its crew; what one project cannot use goes to the others.
- **Cancelling a project.** A running project, a factory or a line under construction can be stopped from its own screen: **Cancel project**, then **Yes, cancel it**. The share of its price not yet worked comes back to the cash and to the fund it came from (half done, half back, to the thousand); the rest is lost, as is any consulting firm's fee. Nothing of the level is kept, and it can be bought again from the start. A market entry cannot be cancelled from a screen yet.
- **Parallel projects share the team.** A team splits its people equally between what it is running, up to three projects. **Training counts as one of the three**: a team running three projects cannot be sent on training, and a team in training can start only two. Training does not take people away from the projects. A chief working alone runs one thing in all, so a project of theirs and training a team of theirs that has nobody free cannot overlap.
- **The screen tells you before you buy.** A slow project shows "Full speed needs 40 people. This team has 10: about 12 mo instead of 3", with a "Hire 30 for full speed" button. The time left on running projects updates as soon as you hire.
- **Construction and market entry are not scaled.** Factories (6 months) and lines (3 months) are built on their own schedule whatever the size of the Operations team. A line can be ordered for a factory that is still under construction; it opens when the factory does. Market entry is 10 people for 5 months, run by the Marketing team of your home region.

### Paying for it

- **Payroll** is the team's size × its skill's salary. Every team is paid from its department's fund first, before projects and advertising, and it is real cash every month.
- **Hiring** costs $10,000 per person in recruiting, from the fund. Ten more Entry Level people is $100k now and $40k a month from then on.
- **Overdrawn funds.** If a department's share of gross margin does not cover the payroll of all its teams, the fund goes negative. Salaries are still paid from cash, but the department can buy nothing, in any region, until the fund recovers.
- **Layoffs** cost two months of salary per person in cash and one point of board confidence per round.
- **Rivals** do not make hiring decisions: their teams have the skill their levels need, their projects always take the planned time, and they pay the same salaries.

Veteran teams of 10 everywhere is 160 people and $1.4M a month, before anyone hired for speed, so decide which regions deserve the higher levels.

## The four trees

Each department has **tracks** with three levels. Levels are bought in order, are permanent, and take 2, 3 and 4 months to build. Each team can run up to three projects at a time, sharing its people between them.

**Regional and company-wide.** Marketing, Operations and Compliance are built **region by region**: a level bought in Europe works only in Europe and has to be bought again in Asia. Engineering, Legal and Audit are bought once for the whole company. The department menus on the left act on the region selected on the map (your home region if none, or if you do not sell there yet), and each department screen has region chips at the top. The department menu stays on screen while a department is open, so you switch departments from it. With nothing selected, the Engineering screen shows your current phone: its generation, appeal, age and life-cycle phase. Engineering is run from headquarters, so its menu is hidden while another region is selected.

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

### Engineering (company-wide)

| Track                                              | Level 1 cost | Each level does                                                                                                                                                                                                                                                                                                                               |
| -------------------------------------------------- | ------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Product design                                     | $450k        | Appeal +5 in wealthy regions, +2 elsewhere. The phone ages 5% more slowly per level, from launch (this multiplies with the Operating system's slowing). Finishing a level is also a hardware refresh: it takes 4 months off the phone's age, never below 6 months                                                                             |
| Performance                                        | $450k        | Appeal +5 in emerging regions, +2 elsewhere                                                                                                                                                                                                                                                                                                   |
| Operating system (interface, own services, own OS) | $500k        | The phone ages 10% more slowly once it is 24 months old, so each generation lasts longer. Carries over to every new generation                                                                                                                                                                                                                |
| Ecosystem (SDK, developer program, app store)      | $500k        | Your offer pulls 6% harder in regions you have sold in for a year or more                                                                                                                                                                                                                                                                     |
| Next generation                                    | $1.2M        | Launches a new phone: higher appeal and a fresh lifecycle. Needs Product design level 1 on the current phone first, and each Product design level held when it starts makes it 10% quicker to build. Takes 6 months. Half of the old stock is written off. There is no last generation: from the fourth on, each costs the same as the fourth |

**How the Engineering screen is laid out.** Two main actions. **Phone** shows, from top to bottom: Design and Performance as icons under _This phone · G1_ (they are built for the current generation and set back by a new one), the handset itself, and one **Next generation** button, which opens its price, time and Buy button (and shows its progress once under way). The 📊 icon in the top-right corner opens the **competitor analysis**: every phone on sale, whether yours is behind, its aging and its recall risk. "‹ Phone" goes back. **Operating system** holds the platform the company keeps across generations: the system itself and the Ecosystem built on it.

**What a new generation keeps.** Product design and Performance are built for the current phone, so each starts again from zero when a new generation launches, for you and for rivals alike (the phone's class falls back to Essential until they are rebuilt). Re-fitting a lost level to the new phone costs half the usual price and takes half the usual time. Operating system and Ecosystem belong to the company and carry over in full. The Next generation tile says what a launch would set back before you buy it.

**Falling behind.** Appeal is also judged against what else is on sale. For each generation your phone is behind the newest one any other company sells, it loses 4 appeal, up to 12. The same applies to rivals when you are ahead. So new generations keep mattering after base appeal reaches its ceiling of 97: launching keeps you level, and skipping one lets rivals date your phone. Competitor analysis, under Phone on the Engineering screen, shows where you stand.

**Product lifecycle.** A phone starts at 85% of its appeal, reaches full appeal at 6 months, holds it until 24 months, then fades: down 15% by 48 months and falling further after that. Next generation is the only way to reset the clock. The Operating system slows it once the phone is past 24 months (30% slower at level 3, so the 15% fade takes until about month 58 instead of 48), and a platform-minded CTO slows it throughout.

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

| Track              | Level 1                                                         | Level 2                                                     | Level 3                                       |
| ------------------ | --------------------------------------------------------------- | ----------------------------------------------------------- | --------------------------------------------- |
| Compliance ($300k) | Unlocks entry into regions next door to home; entry 15% cheaper | Unlocks regions further from home                           | Market entry one month faster                 |
| Legal ($350k)      | Rivals' product projects take 25% longer                        | Recalls cost half; rival price wars last half as long       | Rivals' reach grows 20% slower where you sell |
| Audit ($300k)      | ERP system: interest −1.5 points per Audit level                | Internal controls: collections rise from 60% to 80% a month | Big-firm external audit: credit limit +50%    |

### Badges

Each department can earn a badge. It is not bought: it comes from what the department has built, and it is shown at the right of the department's bottom bar (grey until earned). Tap it to see what it needs and gives. With an action open, the badge shows what that action would make of it.

| Department  | Badge             | Needs                                              | Gives                                            |
| ----------- | ----------------- | -------------------------------------------------- | ------------------------------------------------ |
| Marketing   | Viral launch      | Online ads 2 + Direct store 2 in any one region    | New regions open with double the starting reach  |
| Operations  | Lean supply chain | Cost engineering 2 + Regional hubs 2 in the region | Factories and lines in that region cost 30% less |
| Engineering | Phone class       | See below                                          | A higher price that buyers accept                |

Engineering's badge has three levels, the **phone class**, from the Product design and Performance levels added together:

| Class        | Needs             | Buyers accept prices |
| ------------ | ----------------- | -------------------- |
| 🥉 Essential | Nothing           | At the reference     |
| 🥈 Signature | 2 levels in total | 3% higher            |
| 🥇 Flagship  | 4 levels in total | 6% higher            |

It applies in every region. A new generation starts Design and Performance again from zero, so the class falls back to Essential at launch until they are re-fitted.

## Regions: entry, departments and price

Click a region on the map to open its panel. It shows your position there, the region's supply (its factory, its stock, what was shipped in, the shipping switch, and a month-by-month chart of supply against demand), and the price slider. With the region selected, the Marketing, Operations and Governance menus open on that region.

A new region is a second company to build: entry, then its own Marketing levels to be known and stocked, its own Operations levels to be cheap to serve, its own Governance levels to keep your average up, and three teams on the payroll from the day you arrive.

**Entering a region** costs $700k × (1 + base demand ÷ 50,000) and takes 5 months. That is about $1.9M for North America, $2.0M for Europe, $2.8M for Asia, $1.2M for South America and $1.05M for Africa, before the next-door and Compliance discounts. You start with 10% reach and at least 5% awareness, and both grow from there.

**Price.** Each region's panel has a price slider, from 20% below to 20% above your global price in 5% steps. Changing it is free and instant, and is the quickest lever you have.

## Scrutiny

Three outside groups watch you more closely as you grow. Each has a meter from 0 to 100 that drifts every month toward a pressure level.

| Source     | Pressure comes from                                                     | Held down by | At 60+                               | At 90+                                    |
| ---------- | ----------------------------------------------------------------------- | ------------ | ------------------------------------ | ----------------------------------------- |
| Regulators | Global share (maximum at 30% share)                                     | Compliance   | New market entries frozen            | Also reach cap 15 points lower everywhere |
| Law firms  | 10 per region you sell in, 8 per Ecosystem level, 6 per new generation  | Legal        | Engineering projects take 50% longer | Also appeal −6 everywhere                 |
| Auditors   | 10 per region you sell in, plus up to 50 for debt near your credit line | Audit        | Interest +3 points                   | Also credit limit halved                  |

- **From 30**, cases become possible: lawsuits from law firms and disputes with auditors. The monthly chance is 0.4% for each point above 20 (4% at 30, 16% at 60). An ordinary case does not stop the game: it goes on the **Legal docket** of the region it belongs to (a regulator's case in the region that brought it, lawsuits and audit disputes at home; the region tabs in Legal show a ⚖ count where cases are waiting), the Legal menu shows a red ⚖ badge with the number waiting, and it sits on the warnings list. Open it from either to settle or contest. Left unanswered for 3 months, your lawyers settle it. Only a case whose settlement would take a third or more of your cash stops the game and asks you there and then.
- **Regulators bring their cases region by region.** Each region you sell in has its own regulator pressure: 100 at a 30% share of that region's sales, cut by 25% for each Compliance level **in that region**. From 30 the region can open an investigation, with the same monthly chance as above, a settlement scaled to that region's sales, and odds in court set by that region's Compliance. A region brings at most one case every 12 months. Compliance 3 in a region keeps its pressure at 25 or below, so it never brings one; a region with no Compliance and a strong share will. The Compliance tile on each region's Governance screen shows the pressure there. The company-wide regulator meter still sets the standing penalties in the table.
    - **Settle**: pay the amount, at least $100k, scaling with monthly revenue and with how high the meter is.
    - **Contest**: the case goes to court and the ruling comes 6 months later. The chance of winning is 40%, plus 15 points for each level of the matching Governance track you hold when the ruling comes, so levels built while the case runs still count. Win and you pay nothing and the meter drops 10. Lose and you pay 2.2 times the settlement and the meter rises 10. The ruling on a case that stopped the game stops it again to tell you; the ruling on a docket case goes to the news.
    - A case in court sits on the warnings list (see Reading the screen), and the same group brings no new case until it is decided.
- Each level of the matching Governance track cuts the pressure by 25%, so level 3 leaves a quarter of it.
- Rivals are not scrutinised.

The top bar shows the worst of the three meters. The Governance menu shows all three, where each is heading and what it is currently costing you.

## Events

From month 4, there is a 10% chance each month of a random event.

| Event                         | Effect                                                                                                                                            |
| ----------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| Component shortage            | Unit cost +16% for 6 months (halved by each Supply resilience level)                                                                              |
| Recession / consumer boom     | Demand in one region −22% or +22% for 8 months                                                                                                    |
| Currency slide                | Buyers in one region tolerate 15% lower prices for 6 months                                                                                       |
| Viral review                  | Awareness +10 points in one of your regions                                                                                                       |
| Price war                     | A rival cuts prices 15% in a shared region for 6 months                                                                                           |
| Battery defect (decision)     | Pay for a recall, or deny it and lose 6 appeal and a tenth of your awareness everywhere. How often it comes up depends on Engineering (see below) |
| Retail chain offer (decision) | Pay a listing fee for +15 reach in one region, or decline                                                                                         |
| Mobile expo (decision)        | Pay for the keynote for +5 awareness everywhere you sell, or skip                                                                                 |

**Recalls depend on Engineering.** A battery defect is 3 times likelier than normal in the 6 months after a new generation launches, and twice as likely while the Engineering team is smaller than its built levels need. Each Product design level makes it 25% less likely, so level 3 leaves a quarter of the risk. The factors multiply. Competitor analysis, under Phone on the Engineering screen, shows your current recall risk and why, and the recall itself says what made it likelier.

Decisions pause the game until you answer.

## Share price, IPO and dividends

The share price is the score that decides the game. It starts at $0.25 with 16 million shares. While you burn that cash the price falls, and it recovers with revenue and profit.

**What the company is worth** = annual profit × a multiple + half of annual revenue + cash − debt. Each month the price closes a quarter of the gap to that value.

| The multiple   | Effect                                                                                 |
| -------------- | -------------------------------------------------------------------------------------- |
| Base           | 10× annual profit                                                                      |
| Revenue growth | Last six months against the six before: +4 for every 10% of growth, between −8 and +20 |
| Scrutiny       | −2 for each band of your worst meter                                                   |
| Listed         | +3 once the company is public                                                          |

The multiple stays between 5 and 30. Projects are paid out of profit, so heavy investment holds the price down today and lifts it later through growth.

**A growth P/E.** Phones are a growth industry, so the board also expects the shares to trade at no less than **18 times** the last twelve months' earnings per share (14 on Easy, 22 on Hard), and falling short of it costs twice the board confidence that being behind the date does. Whichever is higher, that or the price for the date, is the expected share price. A profitable company whose shares trade at 13 times earnings is therefore behind, however far ahead of the calendar it is, and the board's Share price line and the top bar say which yardstick is asking. What investors pay for earnings rises with revenue growth and a listing, and falls with scrutiny, so the cure for a low P/E is growth, not more profit from the same sales. The numbers are `stock.expectedPE` in `src/industries/consumer-electronics.ts`.

**What the board expects.** The expected share price is a share of what strong play reaches from your home region by that date. Strong play is measured from the game itself: a scripted CEO plays 25 years from each home region, and the better end of its results is the reference. The board asks for **50% of it on Normal** (35% on Easy, 90% on Hard; the game is on Normal for now). So the expectation is always reachable, it is lower for a small home region, and it flattens when a mature company's growth does. The top bar shows it beside your price.

Expected share price on Normal, at the end of each year:

| Home region   | 1     | 2     | 3     | 4     | 5     | 6     | 7     | 8    | 10   | 15   | 20   | 25   |
| ------------- | ----- | ----- | ----- | ----- | ----- | ----- | ----- | ---- | ---- | ---- | ---- | ---- |
| North America | $0.13 | $2.21 | $6.50 | $16   | $26   | $66   | $92   | $130 | $148 | $153 | $195 | $221 |
| Europe        | $0.13 | $1.77 | $4.79 | $11   | $27   | $49   | $91   | $117 | $136 | $154 | $192 | $230 |
| Asia          | $0.13 | $0.55 | $3.27 | $3.85 | $8.50 | $25   | $40   | $98  | $143 | $178 | $218 | $256 |
| South America | $0.13 | $0.24 | $0.30 | $0.54 | $3.13 | $15   | $31   | $59  | $91  | $112 | $139 | $167 |
| Africa        | $0.13 | $0.13 | $0.29 | $0.29 | $0.76 | $2.54 | $3.13 | $20  | $68  | $108 | $134 | $160 |

After year 25 the expectation grows 3% a year.

**The IPO.** The company starts private, and no milestone counts until it is listed. The dashboard shows the checklist and the Launch button:

- Valued at $20 a share or more
- Profitable for 6 months in a row
- Selling in 2 regions or more
- Audit at level 3 (Big-firm external audit) in every region you sell in
- No scrutiny meter at 60 or above

Listing sells 20% new shares at the current price, less 5% in fees, and the cash arrives at once. The board's confidence jumps 10 points. A listed stock wobbles by up to 3% a month.

**Finance menu.** Governance has two entries in the left menu: **Legal** (Compliance, Legal, the team and the scrutiny meters) and **Finance** (Audit and the three ways to raise money below). Both are the Governance department: one fund, one team, run by the CFO.

- **Short-term: the credit line.** Draw it and repay it whenever you like, at the rate shown in Treasury. A month that ends with no cash draws on it automatically.
- **Long-term: term loans.** Three points cheaper than the credit line, at a rate fixed when you sign, repaid in equal monthly parts over 5 years. They cannot be paid off early. The bank lends as much again as the credit line this way, and only once you have Audit level 1.
- **Equity: selling shares.** Sell 5%, 10% or 20% more shares at 10% below the current price: a private round before the listing, a follow-on offering after it. Nothing to repay and no interest, but every existing share becomes a smaller part of the company, which pulls the share price down, and the board loses 3 points of confidence for each 10% sold. One round every 12 months.

All debt counts against the company's value, the board's view of your borrowing and the auditors' scrutiny.

**Dividends.** The board accepts cash of up to three months of revenue (at least $5M). Anything beyond that is idle cash, and it pulls the board's mood down until you pay it out from the dashboard. A dividend lifts confidence by up to 10 points, but the cash leaves the company's value, so the share price dips.

## Board sentiment

The board's confidence in you is a score from 0 to 100, shown as a face in the top bar and explained on the dashboard. It starts at 65 and moves a tenth of the way each month toward 60 plus these factors:

| Factor        | Effect                                                                                                                                                                                                                                                                                                                        |
| ------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Profit        | +15 after a profitable month; −20 after a loss, −30 once losses have run 6 months                                                                                                                                                                                                                                             |
| Share price   | Compared with what the board expects by now (see the table below): fast growth while the company is young, slowing each year until $100 at the ten-year mark, then 12% a year: up to +20 when ahead. Behind, −12 each time the price halves against it (half of it is −12, a quarter −24, a twentieth about −52), down to −70 |
| Falling stock | Down to −15 when the price has lost 30% or more in six months                                                                                                                                                                                                                                                                 |
| Idle cash     | Down to −20 when cash is twice what the board accepts (see Dividends)                                                                                                                                                                                                                                                         |
| Scrutiny      | −10 for each band of your worst meter (watch, action, crisis)                                                                                                                                                                                                                                                                 |
| Debt          | Up to −15 as debt approaches the credit limit                                                                                                                                                                                                                                                                                 |

| Mood         | Confidence   |
| ------------ | ------------ |
| 😄 Delighted | 85 and above |
| 🙂 Happy     | 65–84        |
| 😐 Neutral   | 45–64        |
| 😒 Annoyed   | 30–44        |
| 😠 Angry     | 15–29        |
| 🤬 Furious   | Below 15     |

**If the board is furious for 6 months, it fires you and the game ends.** The months do not have to be in a row: each furious month adds one to the firing clock and each month out of furious takes only one off, so a dividend or a single good month buys a month, not a fresh start. A share price far below what the board expected is enough on its own to make it furious, even while you are profitable. The news feed announces every change of mood, and the dashboard counts down the months you have left.

## Board warnings

When a problem has been ignored for a long time, the board writes a warning, which arrives as a board memo (in the Memos and on the dashboard) without stopping the clock. There is one for each kind of problem and never two about the same thing, so each one is worth acting on. The first six months are quiet.

| Warning             | Triggers when                                                                                     |
| ------------------- | ------------------------------------------------------------------------------------------------- |
| Losing money        | 6 months of losses in a row                                                                       |
| Scrutiny            | A meter at 60 or above for 4 months, with the matching track below level 3 and not being upgraded |
| Capacity            | Buyers wanted at least 25% more phones than you sold for 6 months, with no expansion under way    |
| Aging phone         | The phone is 30 months old with no next generation under way                                      |
| Advertising on hold | Advertising has been paused for 4 months                                                          |

If several are due in the same month, the one highest in this list is shown. Each warning has a button that opens the screen where you fix it.

## The year-end close

Nothing pops up during the year. The one scheduled stop is the **year-end close**: when a fiscal year's books close, the clock stops and the **Executive dashboard** opens, headed "Books closed · Year N". Closing a year also clears that year's memos: only memos written since the year ended stay on file. Years count from 0: the game starts in Year 0, month 1, and the first books are those of year 0. It stops at every speed.

**How long the close takes.** The weaker the Finance side, the later the close. With nothing in place the books close 6 months after the year ends, less one month for each of: a CFO settled in the seat, an experienced CFO (or an industry star), an ERP system (Audit level 1), a Finance team big enough for its work, and a Finance team trained above Entry Level. It never takes less than 1 month. Until the books close, the dashboard says the year's figures are unaudited.

**What sits on the dashboard.** It has two tabs.

- **MD&A** (management's discussion and analysis) opens first. It holds the books-closed announcement, any **decision** waiting for you, four short paragraphs on the period (results, cash, market, shareholders), the five latest **memos** as headlines with their buttons, and the three latest news headlines. An officer's request or an event with a real choice waits here while time keeps running; left unanswered for 3 months, the cautious last option is taken for you and a board memo says so.
- **Financials** holds the figures behind it: how long the next close will take and why, today's numbers, the board, the share price, the charts and the period tables.

The full memos and news are on their own screens, one tap from the MD&A.

A court verdict or a share-price milestone has nothing to choose, so it shows briefly at the bottom of the screen and is in the record. The day-one budget and the end of the game are the only screens that still stop you.

## Reading the screen

- **Top bar**: the year and month, cash, the worst scrutiny meter, the board's mood, the share price against the price the board expects by now (green when ahead, orange when behind, red at less than half; the next milestone is in the label), and global share.
- **Warnings list** (bottom left, above the projects in progress; on a phone, above the map buttons): everything going wrong that you can still act on. Orange is building up, red is about to cost you. Each row says what happens and when, with a bar showing how far along it is, and tapping it opens the screen that deals with it. It lists: cases in court and the months to the ruling (red in the last month); teams too small for the levels they hold, with the number of consultants covering and their monthly cost; a chief officer about to resign; scrutiny meters at 60 or above (red from 90) with the standing penalty; problems the board will warn you about and how long until it does (red once it has); and the board itself when it is furious.
- **Map modes**: Share, Awareness, Profit, Rivals (who leads each region) and Supply (red where a region is short of phones, blue where it has capacity to spare, with the percentage on the label).
- **Dashboard**: where you stand today (cash, share price, global share, profitable months, factory use, advertising), the board's mood and what drives it, the IPO checklist and dividend buttons, results for the last closed quarter and the last fiscal year against the period before, charts of the share price, cash, revenue, profit and market share, the three scrutiny meters, the department budget table, and last month in detail. The fiscal year is the calendar year.
- **Region panel**: tap a region to open it. It shows one view at a time, the same one the map is coloured by, and its tabs switch both together. Share: your share, units sold, **Demand here, and why**, who is winning and the region's news. Reach: awareness, reach and word of mouth (on the map each region shows its awareness and reach and is coloured by reach). Profit: profit, revenue, selling cost and the regional price. Rivals: everyone's share and price, and your price. Supply: the factory, stock, shipping and the supply and demand chart. A region you have not entered shows the entry decision instead.
- **Demand here, and why** (region panel, Share view): the number of phones buyers wanted from you last month, how much that moved, and the main reason in one line. Below it, every driver with its value now, its value before, and the phones a month its change gained or lost: buyers in the region, awareness, reach, phone appeal, your price against what buyers expect, rivals (with each rival's price, so undercutting shows), and loyalty or Marketing staffing when they matter. Compare with last month, 6 months or a year ago.
- **News** and **Memos**: two tiles on the bottom bar over the same record, newest first. **News** is what happens around you: Internal gossip and External news, and any minor lawsuit waiting for an answer. **Memos** is what is written to you as CEO: Board memos, Internal memos and Legal memos, and any major lawsuit waiting for an answer. Each has filter chips for its kinds. A memo is cleared away once it is more than 12 months old; the news is kept. The Memos tile counts the memos that have arrived since you last opened it plus major lawsuits to answer (with a ⚠ while a major lawsuit is waiting); the News tile counts minor lawsuits to answer. Each region's Share view shows its own news.
- **Internal memos**: your chief officers put their advice in writing. A memo names a problem in their own department with the figures behind it, recommends what to do, is signed by the officer, and carries a button that opens the screen that deals with it. At most one arrives every 2 months, the same officer writes at most every 4 months, and a subject is not raised again for a year. An empty seat, or an officer still settling in, writes nothing. Memos are advice only: ignoring one costs nothing by itself. The thresholds are under `memo` in `src/industries/consumer-electronics.ts`.
- **Rivals memos**: two memos, both titled **Competitor Analysis**, come with figures attached and are written again every year for as long as you are behind. The **CTO** writes when a rival's phone has at least 2 more appeal than yours (`memo.appealGap`); the memo lists every phone with its generation, appeal and age, as Phone → Rivals does. The **CMO** writes when a rival holds a larger share than you in a region you sell in; the memo lists each of your regions with your share and every rival's. The figures are those of the day the memo was written.
- **Memos in an officer's pane**: every memo an officer has on file is listed in their pane as a date, a title and the first line. Tap one to open the full text and its figures; tap again to close it. The Memos screen always shows them in full.
- **Speed**: pause, 1× (10 seconds a month), 2× and 4×.

## A reasonable opening

1. Split the starting cash and hire your chief officers: at least a CMO and a COO on day one. Hire 5 people into Marketing, then buy Online ads 1 and a first sales channel at home. Hire the other teams only when you have something for them to do. Leave the rest of the $4M in the bank: it has to carry about a year of losses.
1. When the factory sells out, add a shift first (quick and cheap), then hire Operations up to 10 and add a line.
1. Buy Compliance 1 at home before your first entry, then enter the region next door.
1. In the new region build awareness and reach. Compliance there is worth buying once regulators start paying attention.
1. Keep adding shifts, lines and factories ahead of demand. Being sold out wastes every Marketing upgrade.
1. Asia and Africa need Compliance 2 at home.
1. Launch a new generation before the current phone is 24 months old.
1. Do not enter a region you cannot afford to staff and build: each team of 5 is $20k a month, and you need all three there eventually.
1. The IPO needs Audit 3 in every region you sell in. Each region you add is another Audit track and another Veteran team.
1. Add Legal and Audit as you spread; scrutiny from law firms and auditors rises with every region.

## The CEO

Your portrait in the top bar opens your profile: time in the job, how the board sees you, and who reports to you. It also holds **lessons**. A lesson costs cash and takes months, and you study one at a time. Each one opens something you can then do in person, with a wait before you can do it again:

| Lesson              | Cost  | Months | Opens                  | Effect                                   | Each use | Wait  |
| ------------------- | ----- | ------ | ---------------------- | ---------------------------------------- | -------- | ----- |
| Public speaking     | $150k | 4      | Speak at a conference  | +4 awareness in every region you sell in | $50k     | 12 mo |
| Executive training  | $250k | 6      | Meet the board         | +8 board confidence                      | free     | 12 mo |
| Media training      | $200k | 4      | Give a press interview | −6 on each scrutiny meter                | $25k     | 12 mo |
| Leadership coaching | $200k | 5      | Hold a town hall       | +10 loyalty for every chief officer      | $25k     | 9 mo  |

These are nudges, not fixes: the board, scrutiny and awareness all drift back toward what the company's results justify.

## Opening a new market

Pick a region on the map and press **Start** on its Enter market row. That opens the project for that market: a checklist with one line for each team that has a part in it: the chief officers, an ERP system (Audit level 1, in Finance), Compliance, calm regulators, the money in the Marketing fund, people on loan from the home Marketing team (10), Operations team (3) and Legal team (2), and whether the region may be supplied from home. All of these are requirements: nothing on the list merely slows the entry down, and once it starts it runs at full speed. The people on loan are spoken for while the market opens, so they cannot build anything else, and they return to their teams the month it opens. Start is always available; the checklist is what decides. Tap a line to go and deal with it, then start the entry from the same pane once every line is in place. Shipping from home can be switched on or off here before you enter, and afterwards from the region's Supply view.

## Finance team and cases in the News

Finance has a team of its own in your home region. It builds and keeps Audit (including the ERP system), is hired and trained from the Finance screen, and is paid from the Finance fund. Legal's home team builds Compliance and Legal.

Every lawsuit waiting for an answer appears in a highlighted box with **Settle**, **Contest** and **Details**: a **Major** one (red: big enough to take a real bite out of your cash) at the top of the **Memos**, a **Minor** one (amber) at the top of the **News**. A major lawsuit does not pop up, but the clock stops when one arrives. A case you do not answer in time is settled by your lawyers.

**Audit findings.** A dispute with the auditors is not a Legal matter: it sits on the **Finance** screen under "Audit findings" and is answered there. Lawsuits and regulators' cases stay on **Legal**'s docket. Each only shows while it has something on it.
