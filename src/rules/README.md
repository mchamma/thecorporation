# Rules you can tweak

These JSON files are read by the game engine. Edit a number, save, and the running dev server reloads with the new value. Start a new game after changing them. JSON has no comments, so the fields are explained here.

## game.json

How a game starts and how it ends.

| Field                                                      | Meaning                                                                                                                                                                               |
| ---------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `start.cash`                                               | Cash on day one                                                                                                                                                                       |
| `start.playerPhoneAge`                                     | Months old the player's first phone is on day one (rivals' start six months old)                                                                                                      |
| `start.shares`, `start.sharePrice`                         | Shares and their opening price. Keep shares × price equal to the cash, since cash is all the company is worth on day one                                                              |
| `start.homeAwareness`, `start.homeReach`                   | Your awareness and reach at home on day one (0 to 1)                                                                                                                                  |
| `start.rivalHomeAwareness`, `start.rivalHomeReach`         | The same for rivals in their home regions. They start slightly ahead                                                                                                                  |
| `start.departmentFunds`                                    | The default day-one split of `start.cash` between departments, in dollars; scaled up when the player starts with more (`start.playerCash`). The player can change it before approving |
| `start.fundStep`                                           | The amount moved by one tap when shifting cash into or out of a department fund                                                                                                       |
| `start.boardGraceMonths`                                   | Months over which the board's displeasure with losses and a weak share price builds to full weight                                                                                    |
| `end.sharePriceFloor`, `end.sharePriceFloorMonths`         | The lowest the price can go, and how many months in a row at that price ends the game                                                                                                 |
| `end.rivalShareOfSales`                                    | Rivals' share of the phones sold by all three companies that ends the game                                                                                                            |
| `end.rivalShareFromMonth`, `end.rivalShareMonths`          | The month that rule starts to count, and how many months in a row it must hold                                                                                                        |
| `end.rivalShareWarning`, `end.rivalShareWarningLeadMonths` | Rivals' share at which Global share turns red, and how many months before the rule starts that red can show                                                                           |
| `organic.webStoreReach`                                    | Reach never falls below this in a region a company operates in (its own web store)                                                                                                    |
| `organic.wordOfMouthSpread`                                | Awareness added per month when owners equal one month of the region's market (0.1 = 10 points). Scales with owners, phone appeal and the Word of mouth track                          |
| `organic.ownerMonths`                                      | How long a buyer stays an owner, on average                                                                                                                                           |

Borrowing (`finance`):

| Field                                 | Meaning                                                                       |
| ------------------------------------- | ----------------------------------------------------------------------------- |
| `baseInterestRate`                    | Yearly interest for a new company with no Compliance or Audit levels          |
| `perComplianceLevel`, `perAuditLevel` | Points off the rate for each level (company-wide average, rounded down)       |
| `perYearInBusiness`, `maturityYears`  | Points off for each full year in business, and the number of years that count |
| `minInterestRate`                     | The lowest the rate can go before any scrutiny penalty                        |
| `loanRounding`                        | A loan sized to cover a purchase is rounded up to a multiple of this (rivals) |

The starting factory is `home` in supply.json, and the starting team size is `startingTeam` in staff.json.

## expectations.json

What the board measures the share price against.

| Field         | Meaning                                                                                                    |
| ------------- | ---------------------------------------------------------------------------------------------------------- |
| `reference`   | The share price strong play reaches at the end of each year (first number = end of year 1), by home region |
| `difficulty`  | The share of the reference the board expects: `easy`, `normal`, `hard`. A new game is `normal`             |
| `afterGrowth` | Yearly growth of the reference after its last year (1.03 = 3%)                                             |

The reference is measured, not designed. After a balance change that moves share prices, measure it again with `VITE_REFERENCE=1 npx vitest run balance` (slow: 40 games of 25 years) and copy the printed lines in. The numbers in the file are the 75th percentile of eight games, averaged over three years from year 8 on and never falling. South America and Africa use games that also sell shares when cash runs short, because the scripted CEO does not survive there otherwise; Africa uses its best game, since only one of eight survived.

## rivals.json

How fast the two rival companies grow.

| Field                         | Meaning                                                                 |
| ----------------------------- | ----------------------------------------------------------------------- |
| `movesPerMonth`, `moveChance` | Decisions a rival may take each month, and the chance it takes each one |
| `firstEntryMonth`             | The earliest month a rival may start entering a second region           |
| `monthsBetweenEntries`        | The wait between one region entry and the next                          |
| `levelUnlockMonths`           | The month from which rivals may start level 1, 2 and 3 of any track     |

## staff.json

| Field                 | Meaning                                                                                                             |
| --------------------- | ------------------------------------------------------------------------------------------------------------------- |
| `startingTeam`        | People in each team on day one and when a region is entered                                                         |
| `hireStep`            | People hired or laid off per click                                                                                  |
| `maxTeam`             | Largest size of one team                                                                                            |
| `hireCostPerPerson`   | One-off recruiting cost per person hired. Hiring into a trained team also pays that team's training cost per person |
| `severanceMonths`     | Months of salary paid per person laid off                                                                           |
| `layoffBoardPenalty`  | Board confidence lost per round of layoffs                                                                          |
| `maxParallelProjects` | Most projects one team can run side by side                                                                         |
| `skillSpeed`          | Share of a project's planned time saved for each skill step the team has above what the level needs                 |

`entryDraw` is the number of people each home team lends to a market entry while it runs, by department (`governance` is the Legal team). They cannot build anything else until the market opens.

### projects

How the size of a team's work grows with sales. Headcount only sets how fast projects go and keeps built levels running.

| Field                  | Meaning                                                                                                                                                                                  |
| ---------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `salesPerScale`        | Per department: the monthly revenue (in the team's region; the whole company for Engineering) at which the work doubles. The size factor is revenue ÷ this figure, and never less than 1 |
| `salesSmoothingMonths` | The revenue used for the size factor moves this slowly toward last month's: each month it closes one part in this many of the gap, so a jump in sales raises the work gradually          |
| `supportPerLevel`      | People each built level needs to keep running, before the size factor (0.5 = one person per two levels in a small market)                                                                |
| `consultantMultiple`   | What a consultant costs per month, as a multiple of the salary of the person they stand in for. Consultants are brought in automatically when a team is smaller than its levels need     |

### skills

The skill ladder, lowest first. Every team starts at the first skill and is trained up one step at a time. The names are the ones `actions.json` refers to.

| Field                   | Meaning                                                                                                            |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------ |
| `name`                  | Shown in the game and used in `actions.json`                                                                       |
| `salaryPerMonth`        | Monthly cost per person in a team of this skill, taken from the department's fund                                  |
| `trainingCostPerPerson` | One-off cost per person to train a team up to this skill                                                           |
| `trainingMonths`        | How long that training takes. The team keeps working meanwhile; the skill and the higher salary start when it ends |

## officers.json

Chief officers: one per department, hired from a shortlist of three.

| Field                                                                                      | Meaning                                                                                                                                                                                                                             |
| ------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `basePayPerMonth`                                                                          | The going monthly rate for a chief officer at a company with no revenue                                                                                                                                                             |
| `payDoublesAtAnnualRevenue`                                                                | Annual revenue at which that rate has doubled. The rate is base × √(1 + 3 × annual revenue ÷ this)                                                                                                                                  |
| `signingMonths`                                                                            | Months of salary paid as a one-off fee when hiring                                                                                                                                                                                  |
| `onboardingMonths`                                                                         | Months before a replacement's trait takes effect (the founding team starts at once)                                                                                                                                                 |
| `tiers`                                                                                    | The three kinds of candidate: `name`, `strength` of the trait and `pay` relative to the going rate                                                                                                                                  |
| `payLevels`                                                                                | What below, at and above market pay as a share of the officer's rate                                                                                                                                                                |
| `loyalty`                                                                                  | Starting loyalty; the monthly change for each pay level, for a profitable or losing month, an overdrawn fund and an unhappy board; and the one-off change for a round of lay-offs and for a pay cut                                 |
| `events.quietMonths`, `events.monthsBetween`                                               | No officer asks for anything before this month, and how long the whole team stays quiet after one does                                                                                                                              |
| `discretionary` (in `src/industries/consumer-electronics.ts`)                              | Idle fund money that gets spent: the monthly rate, the cap as a share of the month's allowance, the buffer in months of running costs and its floor, the grace period, what Audit and the CFO save, and the memo threshold          |
| `close` (in `src/industries/consumer-electronics.ts`)                                      | The year-end close: months it takes, what each saving is worth, the fastest speed at which it stops the clock, and how long a decision waits                                                                                        |
| `events.raiseAfterTenure`                                                                  | Months an officer must have been in the seat before asking to renegotiate                                                                                                                                                           |
| `events.raiseChance`, `events.raiseAfterProfitMonths`                                      | Monthly chance of a raise request, and the run of profitable months that earns one                                                                                                                                                  |
| `events.raiseLoyalty`, `events.bonusMonths`, `events.bonusLoyalty`, `events.refuseLoyalty` | Loyalty gained by agreeing, the size of the bonus in months of salary and what it gains, and what refusing costs                                                                                                                    |
| `events.offerChance`, `events.restlessBelow`, `events.matchLoyalty`                        | Monthly chance of an outside offer for an officer below this loyalty, and what matching it gains                                                                                                                                    |
| `events.resignBelow`, `events.resignMonths`                                                | Loyalty at or below which an officer is on the way out, and how many months of it make them resign                                                                                                                                  |
| `departure`                                                                                | Board confidence lost when an officer leaves, and the size and length of the boost a rival gets from hiring one                                                                                                                     |
| `names`                                                                                    | Candidates' names, by region: a company's shortlists draw from the region it is headquartered in. `longHair` lists the names whose portrait is drawn with longer hair; everything else about a portrait is worked out from the name |

What each trait does is defined in `src/engine/officers.ts` (`TRAITS`), with the size taken from the tier's `strength`.

## ceo.json

What the CEO can learn and then do in person, from the CEO profile. One lesson is studied at a time.

| Field                   | Meaning                                                                |
| ----------------------- | ---------------------------------------------------------------------- |
| `cost`, `months`        | Price of the lesson, paid up front from cash, and how long it takes    |
| `action.name`           | What the lesson opens                                                  |
| `action.cost`           | Cash each use costs                                                    |
| `action.cooldownMonths` | Months before the action can be used again                             |
| `action.awareness`      | Awareness added in every region the company sells in (0.04 = 4 points) |
| `action.board`          | Board confidence added                                                 |
| `action.scrutiny`       | Points taken off each of the three scrutiny meters                     |
| `action.loyalty`        | Loyalty added to every chief officer                                   |

## actions.json

One entry per action. Tracks have three entries, one per level; `capacity` and `entry` have one, used every time.

| Field    | Meaning                                                                                                              |
| -------- | -------------------------------------------------------------------------------------------------------------------- |
| `skill`  | The skill the team needs before it can start the action                                                              |
| `people` | The crew the action is planned for in a small market. For a track level this is multiplied by the team's size factor |
| `months` | How long it takes with that crew. More people do not make it faster; fewer make it slower                            |

The work in an action is `people × months` person-months, fixed when it starts. Each month a team splits its people equally between its running projects, and each project advances by the people on it (never more than its full-speed crew). A team with nobody cannot start a project; with at least one person nothing is blocked for lack of people. Factories and lines are the exception: they take their listed months whatever the team.

- Online ads level 1 is 5 people × 2 months = 10 person-months. A team of 5 takes 2 months; a team of 2 takes 5; a team of 10 still takes 2.
- A team of 20 running two 10-person projects puts 10 on each: both take their planned time.
- A team of 10 running two 10-person projects puts 5 on each: both take twice as long.

Rival companies are not managed team by team: their projects always take the planned months, and each of their teams has the skill its highest level needs.

## supply.json

Every region the player sells in has its own factory and its own stock. A region sells what it makes; demand it cannot meet can be filled from the home region's spare stock.

| Field                     | Meaning                                                                                                                                              |
| ------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| `startCapacity`           | Units a month the home factory can make on day one. A newly entered region starts with no factory                                                    |
| `productionBuffer`        | A factory makes enough to hold this multiple of expected demand (1.1 = 10% spare)                                                                    |
| `forecastTrendCap`        | A factory plans for last month's demand plus last month's growth; the plan never differs from last month's demand by more than this share            |
| `upkeepPerUnitOfCapacity` | Monthly upkeep per unit of capacity, whether it is used or not                                                                                       |
| `localCostFloor`          | How much of a cost is the same everywhere. 0.1 means 10% is fixed and 90% follows the region's wealth (production cost, wages, advertising, offices) |
| `expansionCostPerUnit`    | Cost of a capacity expansion per unit added                                                                                                          |
| `expansionShare`          | An expansion adds this share of the region's current capacity (0.5 = +50%)                                                                           |
| `minExpansionUnits`       | ...but never fewer units than this, which is also the size of a region's first factory                                                               |
| `shippingCostPerUnit`     | Freight per phone shipped from the home region to cover another region's unmet demand                                                                |
| `factory.spareWarning`    | Asking for another factory while this share (or more) of the line slots here is empty brings an "are you sure?" first                                |
| `shipFromHomeByDefault`   | Whether a newly entered region has shipping from home switched on                                                                                    |
| `shortageCostIncrease`    | How much a component shortage raises unit cost (0.16 = 16%), before Supply resilience                                                                |

### Factories, lines and shifts (the player)

Capacity in a region = lines × shifts × output per line.

| Field                          | Meaning                                                                            |
| ------------------------------ | ---------------------------------------------------------------------------------- |
| `home`                         | What the home region starts with: `factories`, `lines`, `shifts`                   |
| `factory.cost`                 | Price of a region's first factory                                                  |
| `factory.costGrowthPerFactory` | Each further factory in the same region costs this much more (0.25 = +25% each)    |
| `factory.includedLines`        | Lines a new factory comes with                                                     |
| `factory.maxLines`             | Most lines one factory can hold                                                    |
| `factory.upkeepPerMonth`       | Fixed monthly cost per factory                                                     |
| `line.cost`                    | Price of adding one line                                                           |
| `line.unitsPerShift`           | Phones one line makes per shift a month, before productivity                       |
| `line.upkeepPerMonth`          | Fixed monthly cost per line                                                        |
| `shifts.max`                   | Most shifts a region can run                                                       |
| `shifts.workersPerLine`        | Workers one line needs for one shift                                               |
| `shifts.wagePerWorker`         | Monthly wage per worker on the first, second, third shift                          |
| `shifts.hireCostPerWorker`     | Recruiting cost per worker when a shift is added                                   |
| `shifts.severanceMonths`       | Months of wages paid per worker when a shift is dropped                            |
| `shifts.layoffBoardPenalty`    | Board confidence lost when a shift is dropped                                      |
| `automationOutputPerLevel`     | Extra output per line for each Automation level (0.15 = +15%)                      |
| `automationWorkersPerLevel`    | Share of shift workers each Automation level removes                               |
| `skillOutput`                  | Extra output per line by skill of the region's Operations team, lowest skill first |

How long a factory or a line takes to build is in `actions.json` (`factory`, `line`). `upkeepPerUnitOfCapacity`, `expansionCostPerUnit`, `expansionShare` and `minExpansionUnits` now apply only to rival companies, which still run one pooled factory.
