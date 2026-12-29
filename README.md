# The Corporation — Browser Prototype

An original, map-driven corporate strategy game. Act as CEO, build products, generate demand, manage cash and expand internationally. The Corporation is a working title, not a cleared commercial name.

## 1. Getting started

Requirements: Node.js 22.12+ (a supported LTS release is recommended), npm, Git and a modern browser. No backend or API keys are needed.

The prototype is implemented in this repository (milestones M1–M3, plus local save and financial charts from M4).

``` bash
npm install
npm run dev
```

Open the local URL printed by Vite. For iPhone testing on the same trusted Wi-Fi network, open the network URL printed by Vite; allow the port through your firewall if needed. Do not expose the development server publicly. Commit package-lock.json after installation.

Balance values live in src/industries/consumer-electronics.ts, market data in src/data/countries.ts and initiatives in src/data/initiatives.ts. To print how a simple scripted CEO fares across seeds and home markets, run `VITE_BALANCE=1 npx vitest run balance --reporter=verbose` (bash).

| Command            | Purpose                                   |
|--------------------|-------------------------------------------|
| npm run dev        | Development server with hot reload        |
| npm run build      | Type-check and build production assets    |
| npm run preview    | Preview production build                  |
| npm run typecheck  | TypeScript validation                     |
| npm test           | Run simulation tests (after adding tests) |
| npm run test:watch | Watch tests                               |

## 2. Technology choices

- Vue 3: HUD, menus, dialogs, department initiatives and responsive layouts.
- PixiJS 8: GPU-accelerated world map, country selection, zoom, pan and animations. Prefer WebGL initially.
- TypeScript: deterministic simulation independent of Vue and PixiJS.
- Pinia: UI-facing game state and player commands.
- D3-geo, TopoJSON client and world-atlas: geographic projections and bundled country boundaries. Use the 110m dataset initially; map IDs to your own country records and handle disputed boundaries consistently.
- ECharts: financial and product lifecycle charts.
- Howler: optional audio; initialize following a user gesture.
- IndexedDB via idb: versioned local saves.
- Vitest: simulation and regression tests.
- SCSS: styling; no additional UI framework required for the prototype.

## 3. MVP scope

Start with a fictional consumer electronics corporation, one product family, one home market, two simulated competitors and 12–20 playable markets. Display the entire world but keep non-playable markets neutral. Aim for a 20–30 minute session spanning ten simulated years. All monetary values are fictional and denominated in USD. No real company data is required.

The CEO chooses initiatives across marketing, product development, sales, operations and finance. Each initiative has a cost, duration, prerequisites and effects. Later industries (software, wholesale, automotive, pharmaceuticals) should use the same engine with configurable rules and specialized modules.

### Core gameplay loop

1.  Inspect the world map and corporate KPIs.
2.  Select a market and identify an opportunity or constraint.
3.  Allocate cash to initiatives, pricing, capacity or product development.
4.  Advance time; observe demand, sales, collections and competitor actions.
5.  Respond to events and liquidity risks; repeat until victory or defeat.

### Department mechanics

| Department | Initial initiatives                                          |
|------------|--------------------------------------------------------------|
| Marketing  | Advertising, market research, localization                   |
| Product    | R&D, quality improvement, next-generation launch             |
| Sales      | Regional market entry, distributor network, pricing          |
| Operations | Capacity expansion, supplier diversification, cost reduction |
| Finance    | Loan, repayment, working capital improvement                 |

Product lifecycle: launch, growth, maturity, decline. Product appeal decays as products age; R&D can create a successor. Marketing builds awareness, but distribution, product appeal and capacity constrain sales. Avoid guaranteed market share increases from buying upgrades.

## 4. Suggested project structure

``` text
src/
  engine/
    types.ts
    simulation.ts
    random.ts
    market.ts
    marketing.ts
    product.ts
    sales.ts
    operations.ts
    finance.ts
    competition.ts
    events.ts
    scoring.ts
  data/
    countries.json
    initiatives.json
    events.json
  industries/
    consumer-electronics.ts
  rendering/
    worldMap.ts
    mapProjection.ts
  stores/
    game.ts
  services/
    saveGame.ts
    audio.ts
  components/
    WorldMap.vue
    GameHud.vue
    CountryPanel.vue
    DepartmentPanel.vue
    FinancePanel.vue
    EventDialog.vue
  App.vue
  main.ts
  styles/
    main.scss
  tests/
    simulation.test.ts
```

## 5. Simulation design

Keep the engine pure and independent of browser APIs. Define typed GameState, CountryState, CorporationState, ProductState, Initiative and GameCommand interfaces. Use a seeded random number generator whose state is saved. A tick function accepts state and commands and returns updated state and events. Do not mutate UI state from engine modules.

One tick represents one simulated month. At normal speed, advance one month every 10–15 real seconds; support pause, 2x and 4x. Render independently with PixiJS. Pause on backgrounding; do not accumulate unintended catch-up ticks.

Suggested tick order:

1.  Validate and apply player commands and initiative commitments.
2.  Complete due initiatives and update product appeal and awareness.
3.  Update market demand and competitor offers.
4.  Allocate demand among competitors based on relative appeal, price and reach.
5.  Limit sales by available inventory or production capacity; account for unmet demand.
6.  Record revenue, cost of sales, expenses, receivables and collections.
7.  Process supplier payments, debt, interest and cash flows.
8.  Apply events, update KPIs and evaluate victory or defeat.

Use simplified financial accounting initially, but distinguish revenue from collections and profit from cash. Track cash, receivables, inventory, debt, revenue, gross profit and operating expenses. Record initiative costs once; do not double-count cash payments. Keep money in integer cents or consistently rounded integer units.

Country state should include market size, purchasing power, growth, awareness, distribution reach, market share and local operating costs. Competitors should follow the same demand and financial constraints as the player. Use fictional normalized market parameters until real data is deliberately sourced.

### Victory and defeat

Provisional balance targets: reach at least 25% weighted global market share across playable markets, operate in at least eight markets, maintain positive cash and operating profit for 12 consecutive months, and finish within 120 months. Defeat occurs when the corporation cannot meet obligations and has no available emergency financing, or time expires. Tune these values through playtesting.

## 6. Interface

Design landscape-first, with responsive desktop and mobile layouts. World map is the main view; HUD shows cash, revenue, profit, global market share, date and speed controls. Country selection opens a contextual panel. Department buttons open initiative trees. Map modes: market share, awareness, profitability and competition. Use color plus labels or patterns for accessibility.

Initialize PixiJS 8 asynchronously in Vue onMounted, attach app.canvas to a dedicated container, and destroy the application and listeners on unmount. Use ResizeObserver and pointer events for responsive sizing and touch interaction. Avoid rebuilding map geometry every tick; update colors only when data changes. Cap rendering resolution on high-DPI devices if performance requires it.

## 7. Implementation milestones

- M1: Vue shell, Pinia store, interactive world map, country panel, time controls.
- M2: deterministic market simulation, product, pricing, sales, basic finance and competitors.
- M3: department initiatives, lifecycle, random events and win/loss conditions.
- M4: local save/load, financial charts, audio and mobile usability.
- M5: automated balancing, playtesting and visual polish.

Acceptance criteria: a player can start a game, select countries, invest in initiatives, observe changing market share and cash, pause/resume, save/reload and reach a win or loss without a backend.

## 8. Testing and balancing

Test deterministic replay, demand allocation, market share bounds, capacity constraints, cash reconciliation, initiative prerequisites, save migration and victory conditions. Add headless simulations for different strategies and seeds. Test on desktop and iPhone Safari, including rotation, touch targets, backgrounding and memory use. Prioritize fun and readable consequences over financial complexity.

## 9. Future iOS deployment

Once the browser game is enjoyable, add Capacitor in a separate milestone. Configure its webDir as dist, build the Vue app, sync the iOS project and open it in Xcode. Native packaging, signing, App Store review, in-app purchases and Game Center are out of scope for this prototype. Keep assets bundled locally to support offline play. Review third-party licenses, map attribution and the final game name before distribution.
