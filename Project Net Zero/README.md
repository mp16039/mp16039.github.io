# Project Net Zero

A turn-based strategy game about decarbonising a New Zealand community. You choose one of six regions and play as its mayor from 2026 to 2050. The aim is to cut emissions without causing blackouts, hurting the local economy or losing an election.

![Gameplay](screenshots/gameplay.png)

## Why I made it

Public discussion of the energy transition often treats it as a simple choice between fossil fuels and renewables. In practice a council has to keep the existing system running while new capacity is researched, funded, built and connected. This game is my attempt to model that balance. Coal, gas and diesel stay online until something firm can replace them. Research has to happen before some technologies become affordable. A "do nothing" version of the town runs alongside your own so you can see what each decision changed.

## How to play

Open `Project Net Zero.html` in any modern browser. There is nothing to install and the game runs offline apart from two web fonts. To host it on GitHub Pages, rename the file to `index.html`.

New players can start with the tutorial on Motu Iti, a small practice island. Over three practice years your six advisors take turns showing you their part of the council. The tutorial covers every tab, incidents, the election, the map symbols, the reports and how the game can end.

![Tutorial](screenshots/tutorial.png)

Each turn is one year. You can approve up to three projects or policies per year from the tabs along the bottom of the map. Selecting a tab highlights the sites where those projects can go. Clicking a pin shows the options for that site, including cost, build time and what it does to emissions, firm capacity and approval.

The council agenda on the right lists incidents that need a decision, such as a cold snap, a gas supply warning or a request from a local business. Advisors comment on the current state of the town and point to the sites they think matter most.

At the end of each year a review shows what happened. Every number in the top bar and in the reports can be hovered to see how it was calculated.

![Hover breakdown](screenshots/hover-breakdown.png)

Elections are held every three years from 2028. If approval is below 40% at an election you are voted out and the game ends early. Blackouts, deep debt, a large pile of unspent money and controversial decisions all pull approval down.

## Regions

Each region is a fictional place built from real New Zealand figures. They differ in resources, demand and policy options.

| Region | Main challenge | Options only found here |
| --- | --- | --- |
| All-rounder, Kaharoa | A mix of industry, farms and housing with access to geothermal | None, this is the standard map |
| City, Port Kōtare | Large demand with very little local generation, so the grid link and network upgrades matter most | Community solar and time-of-use pricing |
| North Island rural, Tōtara Plains | Dairy processing and freight with good geothermal and solar | Farm solar, rail freight and geothermal process heat |
| South Island, Glenmorven | Cold winters, hydro lakes that can run low in dry years and no geothermal | Clean wood burner replacement and lake level rules |
| Remote, Kōtuku Islands | Islands far out to sea where every litre of fuel, every part and every project arrives by ship | Grid-forming controls, renewable diesel, spare parts, local trades training and infrastructure fund bids |
| Near-shore, Kōrimako Island | A small island an hour from the mainland that must choose between a costly cable and local power | An undersea cable, an electric ferry, a visitor levy and lobbying the district council |

![All-rounder](screenshots/region-all.png)
![City](screenshots/region-city.png)
![North Island rural](screenshots/region-rural.png)
![South Island](screenshots/region-south.png)
![Remote islands](screenshots/region-island.png)
![Near-shore island](screenshots/region-shore.png)

## The island regions

The two island regions cover something the mainland maps do not, which is remoteness and the need to keep a small community running on its own. The remote islands are based on the Chatham Islands and Rakiura Stewart Island. The near-shore island is based on Rakiura alone.

Both islands track every litre of fuel shipped in for power, vehicles, boats and heating. Money spent on fuel leaves the island, so cutting it also lifts the economy. When the supply ship is held up by weather for longer than the fuel tanks last, the council pays for an emergency fuel run.

A small island grid cannot run on wind and sun alone until a battery with grid-forming controls can hold it steady. Until then the diesel generators must keep running and wind and solar can supply at most 45% of power. Calm winter weeks still need the generators after that, so the last step is switching them to renewable diesel. The fishing fleet and freight are the hardest part to clean up, so islands can get close to zero but not all the way.

On the remote islands, only one big project can be built each year until local trades are trained. Shipping adds a year to every build, and turbine faults can take wind out for months unless spare parts are kept on the island. Council rates cannot pay for big projects, so the council has to bid to the Regional Infrastructure Fund, which opens every three years and pays half as a grant and half as a loan.

On the near-shore island, a community board runs the island but the district council approves big spending. District support decays each year and has to be rebuilt by making the case to councillors. A cable to the mainland removes the 45% limit and ends fuel deliveries for power, but it needs strong district support and costs about four years of revenue even with their help.

![Fuel imports breakdown](screenshots/island-fuel.png)

## What the model includes

The game uses a simple yearly model rather than an hourly dispatch simulation.

Electricity is supplied in a fixed order. Renewables are used first, then imports over the national grid link, then biomass, gas, diesel and coal. Any shortfall is counted as unserved demand.

Firm capacity is tracked separately from energy. Wind and solar contribute only a small share of their rated output at peak, while batteries contribute less each time more are added. A dry-year check warns you if the town could not meet peak demand with low hydro and low wind.

Hydro lakes carry their storage from one year to the next, so two dry years in a row are much harder than one.

Electrifying transport, buildings and industry increases demand on the local network. If the network is congested, the extra load waits in a backlog until it is upgraded.

The economy, liveability and approval scores are each built from several parts that can all be inspected in the game.

![Site options](screenshots/site-options.png)
![Event report](screenshots/event-report.png)
![Reports](screenshots/reports.png)
![Year review](screenshots/year-review.png)

## Final analysis

At the end of the game you receive a score out of 100 across emissions, economy, liveability, reliability, elections and efficiency. The analysis also shows emissions by sector against the do nothing case and lists what the run teaches about the transition.

![Final analysis](screenshots/final-analysis.png)

## Testing and balance

I used scripted bots to play each region across many random seeds to look for strategies that worked in the game but would not work in reality. An early version could be won by building only wind and batteries. The model now limits wind sites, reduces the firm value of each extra battery, raises costs when power is being spilled and penalises holding large unspent budgets. After these changes a careful plan scored between about 70 and 94 in most seeds, while a wind and battery only plan scored between 30 and 60 and doing nothing scored between 15 and 42.

The island regions were tested the same way. On the remote islands, doing nothing averaged 37 and was voted out every time, building only wind and solar averaged 61, and a planned approach using fund bids averaged 78 to 80. On the near-shore island, local power averaged 75 and a plan built around the cable averaged 81, but the cable was only finished in half of those games because it depends on winning grants and district support.

## Sources and simplifications

Figures used in the model come from public sources such as the Ministry of Business, Innovation and Employment, the Electricity Authority, Transpower, the Ministry for the Environment, regional and district councils and news reporting on the Chatham Islands and Rakiura Stewart Island. The Sources button in the top bar lists each figure with a link.

All of the towns and islands are fictional, and the numbers are scaled to a town rather than the whole country. Costs, build times, ship delays and approval effects are simplified so that the game can be played in about half an hour. The game is meant to show how the main trade-offs relate to each other and should not be read as a forecast.

## Built with

The game is one HTML file with plain JavaScript and an inline SVG map. It has no frameworks or build step. Testing used Node for the bot runs and Playwright for the screenshots.
