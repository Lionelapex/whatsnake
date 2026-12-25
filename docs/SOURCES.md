# Sources for species, groups and safety content

Checked 2026-12-24.

## How this was checked, and its limits

- Web pages could not be opened from the build environment. Facts were checked through web search results that quote the pages. The URLs come from those results. **Nobody has opened the pages or dialled the numbers for this check.** Do both before launch.
- Common name, danger level, medical note and length were checked against search extracts for most common and medically important species.
- Identification points, habitat, range, behaviour, look-alikes and most Afrikaans names are largely general field guide knowledge, not matched line by line to a page. For rare species, so are the lengths, and the source link mostly confirms only that the species exists and its name.
- A southern African snake expert should review `data/species.json` before launch, and a medical reviewer should review `data/safety.json`.
- Taxon ids and names come from the iNaturalist open data taxonomy, using active names only. The iNaturalist link on each species is built from that id.
- `adultLengthCm` is a typical small adult size and roughly the largest size reported. `null` means no figure we trust.

## Danger levels

The levels follow `docs/CONTRACT.md`. The starting point was the African Snakebite Institute (ASI) scale: https://www.africansnakebiteinstitute.com/articles/snakes-and-the-danger-levels-assigned-to-them/

We differ from it, or had to choose, here:

| Species | Our level | Why |
|---|---|---|
| Coral snake | deadly | ASI lists coral snakes with those that have not killed people. A 2023 paper confirms the death of a child in Namibia: https://pubmed.ncbi.nlm.nih.gov/38043715/ |
| Shield-nose snake | deadly | A secondary source reports rare deaths. ASI says breathing failure is rare. |
| Zebra cobra, including the black spitting cobra | deadly | A death is described at https://scielo.org.za/pdf/samj/v112n12/04.pdf. How well antivenom works is disputed. |
| Nyanga rinkhals | deadly | No bite data. Placed with the rinkhals as a precaution. Possibly extinct. |
| Berg adder | dangerous | No recorded deaths, but many patients needed a ventilator. There is a case for "deadly". |
| Floodplain viper | dangerous | One severe case with kidney failure and no recorded deaths found. There is a case for "deadly". |
| Small adders with unstudied venom | dangerous | Southern, Albany, plain mountain and red adders. Their venom is unstudied, but "unknown" would understate a viper bite. |
| Natal black snake | dangerous | One old report of collapse. Evidence is thin. |
| Garter snakes, spotted harlequin snake | dangerous | Few bites, but some had effects beyond mild swelling. |
| Southern African python | dangerous | Not venomous. Large ones cause wounds that need stitches. |
| Mole snake | harmless | Not venomous, but can cause deep cuts. The medical note says so. |
| Kalahari purple-glossed snake, three quill-snouted snakes, Gerard's burrowing snake, cream-spotted mountain snake | unknown | No information found on the effect on people. |

## First aid

- ASI: https://www.africansnakebiteinstitute.com/articles/first-aid-for-snakebite-2/ and https://www.africansnakebiteinstitute.com/snakebite-in-southern-africa/
- South African Snakebite Symposium guideline for lay people, SAMJ 2023: https://scielo.org.za/scielo.php?script=sci_arttext&pid=S0256-95742023000600004
- ASI and emergency medicine flipper chart: https://www.africansnakebiteinstitute.com/wp-content/uploads/2025/02/Snakebite-Flipper-Chart-Emergency-Care.pdf
- WHO: https://www.who.int/teams/control-of-neglected-tropical-diseases/snakebite-envenoming/treatment

No snakebite guideline published by the SAMRC itself was found.

Where sources differ:

- **Tourniquet.** We say never. The South African guideline allows one exception: a confirmed black mamba or Cape cobra bite, more than 90 minutes from care, with no pressure bandage. An Eswatini chart says 30 minutes. This is too risky to put in a public app.
- **Pressure bandage.** Only for bites that affect breathing. ASI says it needs training. We say not to use one unless trained, and never for adders or spitting cobras.
- **Raising the limb.** ASI and the South African chart advise raising it slightly. The WHO extract mentions only keeping it still.
- **Eye rinse time.** ASI says 15 to 20 minutes. Another South African site says 5 minutes per eye. We use 15 to 20.
- **Milk or other liquids in the eyes.** ASI pages disagree. We say water, with another harmless liquid only if there is no water.

## Phone numbers

The source for each number is in `data/safety.json`. Points to confirm:

- **South Africa.** 10177, 112, Netcare 911, ER24 and the Poisons Information Helpline appear in several sources. The ASI number (Johan Marais) is on its contact page, but no source says it is answered 24 hours a day. ASI's removal phone number was on an old page, so we link to the remover list instead.
- **Namibia.** Sources disagree: 112, 10111 and 10177 are all listed for an ambulance. We use 112, the City of Windhoek line and 10111. A snakebite line for Windhoek appeared on one travel site only and was left out.
- **Zimbabwe.** UK advice gives 112 (114 on NetOne). Australian advice gives 999. Older lists give 994.
- **Mozambique.** UK advice gives 848888 or 823388. Australian advice gives 117. Numbers conflict across sources.
- **Lesotho.** UK advice gives 112, with 80093030121 as a backup. Older lists give 121 or 122.
- **Eswatini.** 977 is in the national snakebite guideline. One website swaps the ambulance and fire numbers.
- **Botswana.** 997 is consistent across sources.
- No poison centre number was found for Namibia, Botswana, Zimbabwe, Mozambique or Lesotho.

## Names in dispute

- Zambezi giant blind snake: *Afrotyphlops dinga* (iNaturalist, Reptile Database) or *A. mucruso* (many books).
- Oates's vine snake: a full species on iNaturalist, a subspecies of *Thelotornis capensis* elsewhere.
- Namibian house snake: some treat it as the brown house snake.
- Olive snake: moved to the new genus *Elaiophis* in 2025.
- Cape sand snake: iNaturalist now includes the fork-marked and Namib sand snakes.
- Black spitting cobra: a subspecies of the zebra cobra on iNaturalist. Photos may be labelled as either, so both entries exist.

## Map

- Reports: GBIF.org, downloaded on 25 December 2026 through its search service. Fossils, captive animals and places with an error above 50 km are left out.
- Reports are not checked one by one. Some are wrong names or escaped pets. Busy areas have many more reports than quiet ones, so the counts do not show how common a snake is.
- Four snakes have another name in GBIF. Three were placed by hand from the range in `data/species.json`: the Nyanga rinkhals, the dagger-toothed vine snake and Field's horned viper. The speckled sand racer and Boyle's beaked blind snake are not on the map.
- Outlines: Natural Earth. Western Sahara is drawn as on United Nations maps. Somaliland is part of Somalia here, as in the rest of the app. The map takes no side in border disputes.

## Groups that are not snakes

Notes in `data/groups.json` are general safety advice. Those with a source:

- Scorpions: https://pmc.ncbi.nlm.nih.gov/articles/PMC6399994 and https://www.africansnakebiteinstitute.com/scorpion/cape-thicktail-scorpion/
- Rabies and washing wounds for 15 minutes: https://www.sanews.gov.za/node/75046 (some South African guidance says 5 to 10 minutes)
