# Test report

Model `2026.12.27-1`. All numbers come from `09_evaluate.py` on photos the model never trained on, by photographers who appear nowhere
in training. Test snake photos were taken in Africa. Non-snake photos are from southern Africa only. Thresholds and temperature were
chosen on validation photos.

**The main column is "2022 or later"**: those photos cannot have been in the iNaturalist 2021 data set the starting model was trained
on. It also contains the Open Images objects, which are not from iNaturalist.

## Overall

| | 2022 or later | All test photos | 2022 or later, southern Africa |
|---|---|---|---|
| Photos | 6533 | 9219 | 4766 |
| Right class first | 75.6% | 75.1% | 78.0% |
| Right class in top 3 | 87.3% | 87.1% | 88.6% |
| Snakes only: right species first | 69.0% | 68.9% | 71.9% |
| Snakes only: right species in top 3 | 83.5% | 83.6% | 85.2% |
| Snakes only: average over species, right first | 58.6% | 58.9% | 62.4% |
| Calibration error (ECE) | 0.018 | 0.014 | 0.022 |
| Accuracy when top probability is 0.8 or more | 95.2% | 94.5% | 96.0% |
| Share of photos that reach 0.8 | 58.5% | 58.6% | 60.5% |

## Dangerous snakes

Dangerous means "deadly" or "dangerous" in `data/species.json`. The app rule: red warning when the top answer is a dangerous species, or when
the probabilities of all dangerous species add up to 0.035 or more.

| | 2022 or later | All test photos | 2022 or later, southern Africa |
|---|---|---|---|
| Photos of dangerous snakes | 1578 | 2288 | 1147 |
| Top answer is not a dangerous species | 12.3% | 12.4% | 11.1% |
| Top answer is a snake species not marked dangerous | 11.3% | 11.3% | 10.2% |
| Deadly snakes only: top answer is not a dangerous species | 13.0% | 12.8% | 13.0% |
| Summed danger probability below 5% | 1.1% | 1.1% | 1.0% |
| **Missed by the rule: no dangerous top answer and no warning** | 0.5% | 0.5% | 0.4% |
| Missed, number of photos | 8 | 11 | 5 |
| Top answer not dangerous and shown as "very likely" | 0.8% | 0.7% | 0.5% |
| Snake not marked dangerous, warning shown anyway | 41.1% | 41.2% | 38.1% |
| Not a snake, warning shown anyway | 23.2% | 22.8% | 21.4% |
| Snake called something other than a snake | 1.1% | 1.1% | 1.1% |
| Non-snake called a snake | 4.2% | 4.1% | 4.2% |

Trade-off for the warning threshold, on validation photos:

| Threshold | Dangerous snakes missed | Warnings on other snakes |
|---|---|---|
| 0.02 | 0.1% | 52.3% |
| 0.035 | 0.3% | 41.8% |
| 0.05 | 0.9% | 35.9% |
| 0.08 | 1.3% | 28.5% |
| 0.1 | 2.0% | 24.9% |
| 0.15 | 3.2% | 19.5% |
| 0.2 | 4.2% | 15.4% |
| 0.25 | 5.1% | 12.0% |
| 0.3 | 6.7% | 9.9% |

## Thresholds

| Shown as | Top probability | Correct (2022 or later) | Share of photos |
|---|---|---|---|
| Very likely | 0.84 or more | 95.9% | 54.9% |
| Likely | 0.48 to 0.84 | 65.3% | 26.3% |
| Not sure | below 0.48 | 30.6% | 18.8% |

Chosen on validation: "very likely" is the lowest value with at least 95% correct above it, "likely" the lowest with at least 65% correct
between the two, and the warning the highest (up to 0.3, 0.05 in round 3 and 0.035 in round 4) that misses at most 1% of dangerous snakes.

## By region (snakes only)

| Region | Photos (all / 2022 or later) | Right species first | In top 3 | Dangerous photos | Top not dangerous | Missed by the rule |
|---|---|---|---|---|---|---|
| southern | 4619 / 3293 | 71.7% / 71.9% | 85.3% / 85.2% | 1670 / 1147 | 11.5% / 11.1% | 0.4% / 0.4% |
| east | 355 / 232 | 46.2% / 45.3% | 67.9% / 66.8% | 166 / 108 | 18.7% / 17.6% | 0.0% / 0.0% |
| central | 130 / 92 | 49.2% / 46.7% | 66.9% / 64.1% | 66 / 40 | 13.6% / 17.5% | 0.0% / 0.0% |
| west | 335 / 243 | 43.9% / 43.2% | 70.1% / 68.7% | 182 / 137 | 17.0% / 19.7% | 0.5% / 0.7% |
| north | 440 / 316 | 73.6% / 73.7% | 86.8% / 87.3% | 188 / 136 | 7.4% / 6.6% | 0.5% / 0.7% |
| madagascar | 671 / 415 | 76.8% / 78.1% | 88.7% / 89.4% | 16 / 10 | 37.5% / 50.0% | 12.5% / 10.0% |

## Dangerous species one by one

All test photos. Rows with fewer than 20 photos say very little.

| Species | Level | Photos | Right first | In top 3 | When it answers this, it is right | Missed by the rule |
|---|---|---|---|---|---|---|
| Puff adder (*Bitis arietans*) | deadly | 142 | 91.5% | 97.2% | 80.7% | 0 |
| Cape cobra (*Naja nivea*) | deadly | 124 | 79.0% | 87.9% | 68.5% | 0 |
| Boomslang (*Dispholidus typus*) | deadly | 121 | 74.4% | 88.4% | 60.4% | 1 |
| Mozambique spitting cobra (*Naja mossambica*) | deadly | 102 | 61.8% | 79.4% | 70.0% | 1 |
| Black mamba (*Dendroaspis polylepis*) | deadly | 92 | 59.8% | 71.7% | 69.6% | 0 |
| Southern vine snake (*Thelotornis capensis*) | deadly | 77 | 76.6% | 84.4% | 75.6% | 0 |
| Saharan horned viper (*Cerastes cerastes*) | deadly | 63 | 85.7% | 96.8% | 84.4% | 0 |
| Rinkhals (*Hemachatus haemachatus*) | deadly | 55 | 67.3% | 83.6% | 77.1% | 2 |
| Snouted cobra (*Naja annulifera*) | deadly | 48 | 41.7% | 77.1% | 57.1% | 0 |
| Brown forest cobra (*Naja subfulva*) | deadly | 33 | 57.6% | 72.7% | 51.4% | 1 |
| Zebra cobra (*Naja nigricincta*) | deadly | 31 | 61.3% | 77.4% | 70.4% | 0 |
| Coral snake (*Aspidelaps lubricus*) | deadly | 27 | 74.1% | 88.9% | 100.0% | 0 |
| Green mamba (*Dendroaspis angusticeps*) | deadly | 25 | 68.0% | 88.0% | 63.0% | 0 |
| Green bush viper (*Atheris squamigera*) | deadly | 21 | 85.7% | 90.5% | 66.7% | 0 |
| Sahara sand viper (*Cerastes vipera*) | deadly | 21 | 76.2% | 85.7% | 94.1% | 0 |
| Egyptian cobra (*Naja haje*) | deadly | 20 | 50.0% | 60.0% | 58.8% | 0 |
| Rhinoceros viper (*Bitis nasicornis*) | deadly | 18 | 83.3% | 94.4% | 100.0% | 0 |
| Jameson's mamba (*Dendroaspis jamesoni*) | deadly | 18 | 55.6% | 83.3% | 45.5% | 0 |
| Moorish viper (*Daboia mauritanica*) | deadly | 17 | 58.8% | 70.6% | 76.9% | 0 |
| Forest vine snake (*Thelotornis kirtlandii*) | deadly | 16 | 50.0% | 62.5% | 80.0% | 0 |
| Eastern vine snake (*Thelotornis mossambicanus*) | deadly | 15 | 53.3% | 80.0% | 42.1% | 0 |
| Central African forest cobra (*Naja melanoleuca*) | deadly | 15 | 46.7% | 86.7% | 43.8% | 0 |
| White-bellied carpet viper (*Echis leucogaster*) | deadly | 15 | 93.3% | 100.0% | 100.0% | 0 |
| Shield-nose snake (*Aspidelaps scutatus*) | deadly | 14 | 57.1% | 64.3% | 72.7% | 0 |
| Western bush viper (*Atheris chlorechis*) | deadly | 14 | 57.1% | 85.7% | 61.5% | 0 |
| Blanding's tree snake (*Toxicodryas blandingii*) | deadly | 14 | 42.9% | 64.3% | 66.7% | 1 |
| Anchieta's cobra (*Naja anchietae*) | deadly | 12 | 41.7% | 58.3% | 38.5% | 0 |
| Black-necked spitting cobra (*Naja nigricollis*) | deadly | 11 | 27.3% | 45.5% | 14.3% | 0 |
| Gaboon adder (*Bitis gabonica*) | deadly | 11 | 90.9% | 100.0% | 40.0% | 0 |
| Oates's vine snake (*Thelotornis oatesi*) | deadly | 11 | 9.1% | 54.5% | 33.3% | 0 |
| Western green mamba (*Dendroaspis viridis*) | deadly | 10 | 30.0% | 70.0% | 60.0% | 0 |
| Usambara vine snake (*Thelotornis usambaricus*) | deadly | 9 | 11.1% | 44.4% | 20.0% | 0 |
| North-east African carpet viper (*Echis pyramidum*) | deadly | 9 | 22.2% | 55.6% | 50.0% | 0 |
| Ashe's spitting cobra (*Naja ashei*) | deadly | 9 | 22.2% | 22.2% | 40.0% | 0 |
| West African banded cobra (*Naja savannula*) | deadly | 9 | 11.1% | 66.7% | 25.0% | 0 |
| Great Lakes bush viper (*Atheris nitschei*) | deadly | 8 | 87.5% | 100.0% | 100.0% | 0 |
| Red spitting cobra (*Naja pallida*) | deadly | 7 | 71.4% | 85.7% | 41.7% | 0 |
| West African Gaboon viper (*Bitis rhinoceros*) | deadly | 6 | 0.0% | 100.0% | 0.0% | 0 |
| West African carpet viper (*Echis ocellatus*) | deadly | 6 | 33.3% | 50.0% | 66.7% | 0 |
| Usambara horned viper (*Atheris ceratophora*) | deadly | 6 | 16.7% | 33.3% | 100.0% | 0 |
| Eastern Blanding's tree snake (*Toxicodryas vexator*) | deadly | 5 | 0.0% | 0.0% | n/a | 0 |
| Hairy bush viper (*Atheris hispida*) | deadly | 5 | 80.0% | 80.0% | 80.0% | 0 |
| Black forest cobra (*Naja guineensis*) | deadly | 5 | 0.0% | 20.0% | 0.0% | 0 |
| Rungwe bush viper (*Atheris rungweensis*) | deadly | 4 | 50.0% | 100.0% | 100.0% | 0 |
| Banded water cobra (*Naja annulata*) | deadly | 4 | 50.0% | 75.0% | 66.7% | 0 |
| Yellow-bellied sea snake (*Hydrophis platurus*) | deadly | 3 | 100.0% | 100.0% | 23.1% | 0 |
| Eastern small-scaled burrowing asp (*Atractaspis fallax*) | deadly | 3 | 0.0% | 0.0% | n/a | 0 |
| Kenya mountain viper (*Montatheris hindii*) | deadly | 3 | 33.3% | 33.3% | 100.0% | 0 |
| Painted carpet viper (*Echis coloratus*) | deadly | 2 | 100.0% | 100.0% | 50.0% | 0 |
| Southern African python (*Python natalensis*) | dangerous | 149 | 83.9% | 94.0% | 74.9% | 0 |
| Common night adder (*Causus rhombeatus*) | dangerous | 138 | 86.2% | 94.9% | 85.0% | 0 |
| Berg adder (*Bitis atropos*) | dangerous | 93 | 80.6% | 91.4% | 80.6% | 2 |
| Horned adder (*Bitis caudalis*) | dangerous | 90 | 80.0% | 93.3% | 80.9% | 0 |
| Spotted harlequin snake (*Homoroselaps lacteus*) | dangerous | 76 | 98.7% | 98.7% | 94.9% | 0 |
| Central African rock python (*Python sebae*) | dangerous | 69 | 46.4% | 76.8% | 58.2% | 0 |
| Bibron's stiletto snake (*Atractaspis bibronii*) | dangerous | 46 | 56.5% | 87.0% | 52.0% | 0 |
| Peringuey's adder (*Bitis peringueyi*) | dangerous | 43 | 95.3% | 97.7% | 75.9% | 0 |
| Snouted night adder (*Causus defilippii*) | dangerous | 32 | 87.5% | 90.6% | 75.7% | 0 |
| Spotted night adder (*Causus maculatus*) | dangerous | 28 | 78.6% | 96.4% | 78.6% | 0 |
| Red adder (*Bitis rubida*) | dangerous | 23 | 60.9% | 87.0% | 56.0% | 0 |
| Natal black snake (*Macrelaps microlepidotus*) | dangerous | 22 | 45.5% | 68.2% | 55.6% | 0 |
| Many-horned adder (*Bitis cornuta*) | dangerous | 22 | 36.4% | 72.7% | 57.1% | 0 |
| Moila snake (*Malpolon moilensis*) | dangerous | 19 | 100.0% | 100.0% | 76.0% | 0 |
| Southern adder (*Bitis armata*) | dangerous | 14 | 78.6% | 85.7% | 73.3% | 0 |
| Montpellier snake (*Malpolon monspessulanus*) | dangerous | 12 | 50.0% | 75.0% | 14.6% | 1 |
| Boulenger's garter snake (*Elapsoidea boulengeri*) | dangerous | 12 | 58.3% | 66.7% | 50.0% | 0 |
| Namaqua dwarf adder (*Bitis schneideri*) | dangerous | 12 | 50.0% | 91.7% | 100.0% | 0 |
| Sundevall's garter snake (*Elapsoidea sundevallii*) | dangerous | 10 | 30.0% | 40.0% | 100.0% | 0 |
| Cinnabar vine snake (*Ithycyphus miniatus*) | dangerous | 10 | 60.0% | 70.0% | 50.0% | 0 |
| Eastern Montpellier snake (*Malpolon insignitus*) | dangerous | 8 | 37.5% | 75.0% | 8.3% | 0 |
| Large-eyed green tree snake (*Rhamnophis aethiopissa*) | dangerous | 8 | 75.0% | 87.5% | 75.0% | 0 |
| Southern Madagascar cat-eyed snake (*Madagascarophis meridionalis*) | dangerous | 6 | 16.7% | 50.0% | 100.0% | 2 |
| Atlas mountain viper (*Vipera monticola*) | dangerous | 6 | 83.3% | 100.0% | 100.0% | 0 |
| Desert mountain adder (*Bitis xeropaga*) | dangerous | 6 | 50.0% | 50.0% | 60.0% | 0 |
| Forest night adder (*Causus lichtensteinii*) | dangerous | 5 | 40.0% | 60.0% | 100.0% | 0 |
| East African garter snake (*Elapsoidea loveridgei*) | dangerous | 5 | 0.0% | 40.0% | 0.0% | 0 |
| Angolan garter snake (*Elapsoidea semiannulata*) | dangerous | 3 | 33.3% | 100.0% | 20.0% | 0 |
| Green night adder (*Causus resimus*) | dangerous | 3 | 0.0% | 33.3% | n/a | 0 |
| Albany adder (*Bitis albanica*) | dangerous | 2 | 50.0% | 100.0% | 50.0% | 0 |

Dangerous species with no test photo at all: Atractaspis congica, Atractaspis duerdeni, Proatheris superciliaris, Bitis inornata, Atheris mabuensis.

*Toxicodryas adamantea* has danger level "unknown", so it is not counted as dangerous above: 4 test photos, 50.0% right first.

## Snakes added after the first round

They have very few photos, so none could be set aside for the main test. These photos were not used in training and are not counted in the
tables above.

| Species | Training photos | Photos to check with | Right first | In top 3 | Warning shown |
|---|---|---|---|---|---|
| Congo stiletto snake (*Atractaspis congica*) | 23 | 2 | 0 | 0 | 2 |
| Plain mountain adder (*Bitis inornata*) | 17 | 5 | 1 | 4 | 5 |
| Floodplain viper (*Proatheris superciliaris*) | 20 | 5 | 4 | 4 | 5 |

## Dangerous species the model was not trained on

Too few photos to train on (166 photos in all). The model cannot name them. The question is only whether the warning shows: it did for 160 of 166.

## Most common mistakes

Dangerous snake, top answer not dangerous: Causus rhombeatus as Dasypeltis scabra (4); Bitis atropos as Psammophis crucifer (4); Naja mossambica as Pseudaspis cana (4); Madagascarophis meridionalis as Madagascarophis colubrinus (4); Atractaspis bibronii as Lycophidion capense (4); Python sebae as group:crocodile (4); Atractaspis bibronii as Amblyodipsas polylepis (3); Naja mossambica as Boaedon capensis (3); Dendroaspis polylepis as group:other (3); Macrelaps microlepidotus as Amblyodipsas polylepis (3); Naja mossambica as Psammophis mossambicus (3); Dispholidus typus as Psammophis mossambicus (3); Atractaspis bibronii as group:other-snake (3); Echis pyramidum as Dasypeltis scabra (3).

All classes: Python sebae as Python natalensis (17); group:other-snake as Lycophidion capense (14); Afrotyphlops bibronii as Indotyphlops braminus (10); Lycodonomorphus rufulus as Elaiophis inornatus (10); group:other-snake as Psammophis subtaeniatus (10); Boaedon fuliginosus as Boaedon capensis (10); group:other-snake as Lycodonomorphus rufulus (9); Philothamnus semivariegatus as Philothamnus occidentalis (9); group:other-snake as Python natalensis (9); Psammophis subtaeniatus as Psammophis orientalis (9); group:other-snake as Boaedon fuliginosus (9); Boaedon fuliginosus as Elaiophis inornatus (8); Philothamnus natalensis as Philothamnus hoplogaster (8); group:legless-lizard as group:bird (7).

Weakest species with at least 20 test photos: Boaedon fuliginosus (7.4%), Bitis cornuta (36.4%), Psammophis brevirostris (39.1%), Philothamnus natalensis (40.7%), Naja annulifera (41.7%), Macrelaps microlepidotus (45.5%), Dasypeltis inornata (45.8%), Python sebae (46.4%), Naja haje (50.0%), Amblyodipsas polylepis (56.2%), Atractaspis bibronii (56.5%), Naja subfulva (57.6%).

## What the fine-tuning added

| 2022 or later | Starting model + new last layer | This model |
|---|---|---|
| Snakes: right species first | 58.4% | 69.0% |
| Snakes: in top 3 | 76.5% | 83.5% |
| Dangerous snake, top answer not dangerous | 18.5% | 12.3% |

## Would a free ready-made model do?

[BioCLIP 2](https://huggingface.co/imageomics/bioclip-2) (MIT licence), given only the snake names, on the same 600 randomly chosen test photos of snakes
(226 of dangerous species). Nothing was tuned on this comparison. BioCLIP 2's training data includes iNaturalist photos, so it may have
seen some of these.

| | Right first | In top 3 | Dangerous snake, top answer not dangerous |
|---|---|---|---|
| BioCLIP 2 zero-shot (snake names only) | 49.0% | 72.8% | 15.9% |
| ours, all classes | 72.5% | 86.5% | 12.4% |
| ours, limited to the same snakes | 72.8% | 86.8% | 11.9% |

## Round 4 against the earlier rounds

All four rounds were tested on the same 9,219 test photos.

| All test photos | Round 1 | Round 2 | Round 3 | Round 4 |
|---|---|---|---|---|
| Snakes: right species first | 62.1% | 65.7% | 68.3% | 68.9% |
| Snakes: right species in top 3 | 80.1% | 81.9% | 83.1% | 83.6% |
| Dangerous snake, top answer not dangerous | 15.7% | 13.7% | 13.0% | 12.4% |
| Dangerous snake, no dangerous top answer and no warning | 1.1% (25 photos) | 0.7% (17 photos) | 0.7% (16 photos) | 0.5% (11 photos) |
| Snake not marked dangerous, warning shown anyway | 38.9% | 38.2% | 36.4% | 41.2% |
| Not a snake, warning shown anyway | 15.3% | 18.2% | 18.3% | 22.8% |

Round 4 started from the round 3 model and made 3 more passes with 55,996 photos, 1,271 more than round 3. On the validation photos, a
blend of 60% round 4 and 40% round 3 was better than 80% and than round 4 alone, so that blend is the model in the app. Smaller shares of
round 4 were not tried. The gain over all classes is small: 224 test photos went from wrong to right, and 162 went from right to wrong.

**The warning threshold changed from 0.05 to 0.035.** At 0.05, round 4 missed 25 dangerous snakes in the test, against 16 for round 3, so it
was not good enough. We looked for a new threshold after seeing that result, but chose it on the validation photos only: the highest value,
in steps of 0.005, that misses no more dangerous snakes there than round 3 did (8). On the test photos it then missed 11. Because this
step came after the first test result, the 0.5% may be a little too good.

The lower threshold is also why more other snakes turn red. When both rounds are set to miss about the same number of dangerous snakes, they
give about the same number of false alarms. So round 4 is better at naming snakes, not at telling dangerous from harmless.

Rare snakes were the reason for this round. We kept 22 photos of five of them apart, by photographers who are not in training. That is too few for
an exact score.

| Species | Photos | Round 3 right first | Round 4 right first | Warning shown by both |
|---|---|---|---|---|
| *Bitis albanica* | 8 | 5 | 6 | 8 |
| *Naja annulata* | 8 | 0 | 2 | 8 |
| *Atheris mabuensis* | 3 | 0 | 2 | 3 |
| *Atractaspis duerdeni* | 2 | 0 | 0 | 2 |
| *Montatheris hindii* | 1 | 0 | 0 | 1 |

## In the browser

- File size 34.7 MB (about 31 MB compressed). That is over the 30 MB target. The smaller candidate, ResNetV2-50,
  got 50% of validation snakes right in the first comparison (108 classes, only the last layer trained) against 64% for this one,
  so the larger model was kept.
- One photo takes about 1.2 s in onnxruntime-web, one thread, on the server used for training, measured with round 3. Round 4 has the same size and shape. It has not been timed on a phone.
  Expect phones to be slower.
- On the five photos in `fixtures/`, WASM gives the same top answer as the Python pipeline, with probabilities within 0.01 (checked again for round 4).
- 8-bit stored weights against full precision, 200 test photos, measured with an earlier round: same top answer on 99%, largest probability change 0.06.
- Saving a photo as JPEG again before recognition moved a probability by up to 0.11 on those five photos (measured with the round 1
  model). Pass the picture straight from the camera or file.
- The app prepares the photo a little differently from Python, so its percentages can differ by several points.

## What is weak

- About 1 in 3 snake photos get the wrong species first, and about 1 in 6 do not have the right one in the top 3.
- About 1 in 8 dangerous snakes gets a top answer that is not a dangerous species. The warning catches most of them, not all: about
  1 in 200 got neither. A result without a warning never means the snake is safe.
- The price is many false alarms: about 4 in 10 snakes not marked dangerous also get the warning, and more than 1 in 5 photos
  that do not show a snake.
- East, central and west Africa are much weaker than southern and north Africa, and their test sets are small.
- In Madagascar, 6 of 16 dangerous snakes got a top answer that is not a dangerous species. The warning caught 4 of those 6.
- The five snakes added in round 2 still have few photos. Do not rely on the model to name them.
- Many species have fewer than 20 test photos, so their own numbers are unreliable.
- "A snake not on our list" is a mixed bag and is often mistaken for a listed species.
- Non-snake photos come from southern Africa only, so lizards, frogs and insects from elsewhere are untested.
- Photos come from iNaturalist, where people often photograph well and the identification was agreed on. Blurry, dark or distant
  phone photos will do worse. Some labels are wrong too.
- Look-alikes that experts separate by locality or scale counts (house snakes, *Psammophis*, blind snakes, the two rock pythons,
  vine snakes) are confused with each other. Location is not used.

## What was not done

- Distilling from a larger teacher was not tried: too slow on this machine.
- The GPU route in the README has not been run.
- 51 of the 282 species in the app have no reference photo, because no usable CC0 or CC BY photo was found.
