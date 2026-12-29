# Rules you can tweak

These JSON files are read by the game engine. Edit a number, save, and the running dev server reloads with the new value. Start a new game after changing them. JSON has no comments, so the fields are explained here.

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
| `maxSpeed`            | How much faster than planned a project can go when extra people are on it (2 = twice as fast)                       |

### skills

The skill ladder, lowest first. Every team starts at the first skill and is trained up one step at a time. The names are the ones `actions.json` refers to.

| Field                   | Meaning                                                                                                            |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------ |
| `name`                  | Shown in the game and used in `actions.json`                                                                       |
| `salaryPerMonth`        | Monthly cost per person in a team of this skill, taken from the department's fund                                  |
| `trainingCostPerPerson` | One-off cost per person to train a team up to this skill                                                           |
| `trainingMonths`        | How long that training takes. The team keeps working meanwhile; the skill and the higher salary start when it ends |

## actions.json

One entry per action. Tracks have three entries, one per level; `capacity` and `entry` have one, used every time.

| Field    | Meaning                                                                                                                   |
| -------- | ------------------------------------------------------------------------------------------------------------------------- |
| `skill`  | The skill the team needs before it can start the action                                                                   |
| `people` | The crew the action is planned for. The team must be at least this big to start it, and cannot shrink below it afterwards |
| `months` | How long it takes with exactly that crew                                                                                  |

The work in an action is `people × months` person-months. Each month a team splits its people equally between its running projects, and each project advances by the people on it (never more than `people × maxSpeed`).

- Online ads level 1 is 10 people × 2 months = 20 person-months. A team of 10 takes 2 months; a team of 20 takes 1.
- A team of 20 running two 10-person projects puts 10 on each: both take their planned time.
- A team of 10 running two 10-person projects puts 5 on each: both take twice as long.

Rival companies are not managed team by team: their projects always take the planned months, and each of their teams has the skill its highest level needs.

## supply.json

Every region the player sells in has its own factory and its own stock. A region sells what it makes; demand it cannot meet can be filled from the home region's spare stock.

| Field                     | Meaning                                                                                           |
| ------------------------- | ------------------------------------------------------------------------------------------------- |
| `startCapacity`           | Units a month the home factory can make on day one. A newly entered region starts with no factory |
| `productionBuffer`        | A factory makes enough to hold this multiple of expected demand (1.1 = 10% spare)                 |
| `upkeepPerUnitOfCapacity` | Monthly upkeep per unit of capacity, whether it is used or not                                    |
| `expansionCostPerUnit`    | Cost of a capacity expansion per unit added                                                       |
| `expansionShare`          | An expansion adds this share of the region's current capacity (0.5 = +50%)                        |
| `minExpansionUnits`       | ...but never fewer units than this, which is also the size of a region's first factory            |
| `shippingCostPerUnit`     | Freight per phone shipped from the home region to cover another region's unmet demand             |
| `shipFromHomeByDefault`   | Whether a newly entered region has shipping from home switched on                                 |
| `shortageCostIncrease`    | How much a component shortage raises unit cost (0.16 = 16%), before Supply resilience             |
