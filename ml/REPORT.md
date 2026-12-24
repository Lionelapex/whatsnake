# Test report

Model `2026.12.24-3`. All numbers come from `09_evaluate.py` on photos the model never trained on, by photographers who appear nowhere
in training. Test snake photos were taken in Africa. Non-snake photos are from southern Africa only. Thresholds and temperature were
chosen on validation photos.

**The main column is "2022 or later"**: those photos cannot have been in the iNaturalist 2021 data set the starting model was trained
on. It also contains the Open Images objects, which are not from iNaturalist.

## Overall

| | 2022 or later | All test photos | 2022 or later, southern Africa |
|---|---|---|---|
| Photos | 6533 | 9219 | 4766 |
| Right class first | 73.0% | 72.5% | 75.1% |
| Right class in top 3 | 85.9% | 85.7% | 87.3% |
| Snakes only: right species first | 65.7% | 65.7% | 68.4% |
| Snakes only: right species in top 3 | 81.8% | 81.9% | 83.6% |
| Snakes only: average over species, right first | 57.4% | 57.3% | 59.5% |
| Calibration error (ECE) | 0.015 | 0.010 | 0.019 |
| Accuracy when top probability is 0.8 or more | 95.2% | 94.6% | 95.9% |
| Share of photos that reach 0.8 | 52.4% | 52.8% | 53.9% |

## Dangerous snakes

Dangerous means "deadly" or "dangerous" in `data/species.json`. The app rule: red warning when the top answer is a dangerous species, or when
the probabilities of all dangerous species add up to 0.05 or more.

| | 2022 or later | All test photos | 2022 or later, southern Africa |
|---|---|---|---|
| Photos of dangerous snakes | 1578 | 2288 | 1147 |
| Top answer is not a dangerous species | 14.2% | 13.7% | 13.0% |
| Top answer is a snake species not marked dangerous | 12.4% | 11.8% | 11.6% |
| Deadly snakes only: top answer is not a dangerous species | 13.7% | 13.5% | 13.9% |
| Summed danger probability below 5% | 0.8% | 0.7% | 0.7% |
| **Missed by the rule: no dangerous top answer and no warning** | 0.8% | 0.7% | 0.7% |
| Missed, number of photos | 12 | 17 | 8 |
| Top answer not dangerous and shown as "very likely" | 0.7% | 0.7% | 0.6% |
| Snake not marked dangerous, warning shown anyway | 38.1% | 38.2% | 35.7% |
| Not a snake, warning shown anyway | 18.3% | 18.2% | 17.0% |
| Snake called something other than a snake | 1.5% | 1.5% | 1.4% |
| Non-snake called a snake | 4.7% | 4.3% | 4.8% |

Trade-off for the warning threshold, on validation photos:

| Threshold | Dangerous snakes missed | Warnings on other snakes |
|---|---|---|
| 0.02 | 0.3% | 53.9% |
| 0.05 | 0.8% | 37.6% |
| 0.08 | 1.9% | 30.2% |
| 0.1 | 2.1% | 26.5% |
| 0.15 | 3.3% | 20.7% |
| 0.2 | 4.5% | 16.6% |
| 0.25 | 6.3% | 13.8% |
| 0.3 | 7.8% | 11.5% |

## Thresholds

| Shown as | Top probability | Correct (2022 or later) | Share of photos |
|---|---|---|---|
| Very likely | 0.84 or more | 96.1% | 48.5% |
| Likely | 0.49 to 0.84 | 67.0% | 27.7% |
| Not sure | below 0.49 | 33.0% | 23.9% |

Chosen on validation: "very likely" is the lowest value with at least 95% correct above it, "likely" the lowest with at least 65% correct
between the two, and the warning the highest (up to 0.3) that misses at most 1% of dangerous snakes.

## By region (snakes only)

| Region | Photos (all / 2022 or later) | Right species first | In top 3 | Dangerous photos | Top not dangerous | Missed by the rule |
|---|---|---|---|---|---|---|
| southern | 4619 / 3293 | 68.4% / 68.4% | 83.7% / 83.6% | 1670 / 1147 | 13.0% / 13.0% | 0.8% / 0.7% |
| east | 355 / 232 | 42.8% / 42.2% | 65.6% / 64.7% | 166 / 108 | 15.7% / 18.5% | 0.6% / 0.9% |
| central | 130 / 92 | 45.4% / 43.5% | 65.4% / 63.0% | 66 / 40 | 24.2% / 35.0% | 0.0% / 0.0% |
| west | 335 / 243 | 43.9% / 44.9% | 69.9% / 71.2% | 182 / 137 | 12.6% / 13.9% | 0.5% / 0.7% |
| north | 440 / 316 | 70.0% / 69.9% | 84.1% / 84.5% | 188 / 136 | 11.2% / 11.0% | 0.5% / 0.7% |
| madagascar | 671 / 415 | 73.8% / 75.9% | 87.2% / 87.5% | 16 / 10 | 62.5% / 70.0% | 6.2% / 10.0% |

## Dangerous species one by one

All test photos. Rows with fewer than 20 photos say very little.

| Species | Level | Photos | Right first | In top 3 | When it answers this, it is right | Missed by the rule |
|---|---|---|---|---|---|---|
| Puff adder (*Bitis arietans*) | deadly | 142 | 89.4% | 95.8% | 82.5% | 0 |
| Cape cobra (*Naja nivea*) | deadly | 124 | 72.6% | 88.7% | 70.9% | 3 |
| Boomslang (*Dispholidus typus*) | deadly | 121 | 66.1% | 84.3% | 66.7% | 1 |
| Mozambique spitting cobra (*Naja mossambica*) | deadly | 102 | 66.7% | 77.5% | 71.6% | 1 |
| Black mamba (*Dendroaspis polylepis*) | deadly | 92 | 57.6% | 73.9% | 63.9% | 0 |
| Southern vine snake (*Thelotornis capensis*) | deadly | 77 | 72.7% | 87.0% | 68.3% | 0 |
| Saharan horned viper (*Cerastes cerastes*) | deadly | 63 | 82.5% | 93.7% | 80.0% | 0 |
| Rinkhals (*Hemachatus haemachatus*) | deadly | 55 | 67.3% | 76.4% | 72.5% | 2 |
| Snouted cobra (*Naja annulifera*) | deadly | 48 | 35.4% | 75.0% | 47.2% | 0 |
| Brown forest cobra (*Naja subfulva*) | deadly | 33 | 54.5% | 72.7% | 45.0% | 1 |
| Zebra cobra (*Naja nigricincta*) | deadly | 31 | 67.7% | 74.2% | 67.7% | 0 |
| Coral snake (*Aspidelaps lubricus*) | deadly | 27 | 66.7% | 85.2% | 94.7% | 0 |
| Green mamba (*Dendroaspis angusticeps*) | deadly | 25 | 68.0% | 88.0% | 60.7% | 1 |
| Green bush viper (*Atheris squamigera*) | deadly | 21 | 85.7% | 90.5% | 69.2% | 0 |
| Sahara sand viper (*Cerastes vipera*) | deadly | 21 | 71.4% | 85.7% | 78.9% | 0 |
| Egyptian cobra (*Naja haje*) | deadly | 20 | 45.0% | 65.0% | 52.9% | 0 |
| Rhinoceros viper (*Bitis nasicornis*) | deadly | 18 | 83.3% | 94.4% | 93.8% | 0 |
| Jameson's mamba (*Dendroaspis jamesoni*) | deadly | 18 | 50.0% | 77.8% | 47.4% | 0 |
| Moorish viper (*Daboia mauritanica*) | deadly | 17 | 58.8% | 76.5% | 90.9% | 0 |
| Forest vine snake (*Thelotornis kirtlandii*) | deadly | 16 | 37.5% | 56.2% | 75.0% | 0 |
| Eastern vine snake (*Thelotornis mossambicanus*) | deadly | 15 | 46.7% | 73.3% | 35.0% | 0 |
| Central African forest cobra (*Naja melanoleuca*) | deadly | 15 | 46.7% | 86.7% | 53.8% | 0 |
| White-bellied carpet viper (*Echis leucogaster*) | deadly | 15 | 86.7% | 100.0% | 100.0% | 0 |
| Shield-nose snake (*Aspidelaps scutatus*) | deadly | 14 | 57.1% | 64.3% | 80.0% | 1 |
| Western bush viper (*Atheris chlorechis*) | deadly | 14 | 71.4% | 85.7% | 71.4% | 0 |
| Blanding's tree snake (*Toxicodryas blandingii*) | deadly | 14 | 35.7% | 71.4% | 55.6% | 1 |
| Anchieta's cobra (*Naja anchietae*) | deadly | 12 | 50.0% | 58.3% | 50.0% | 0 |
| Black-necked spitting cobra (*Naja nigricollis*) | deadly | 11 | 27.3% | 36.4% | 11.1% | 0 |
| Gaboon adder (*Bitis gabonica*) | deadly | 11 | 100.0% | 100.0% | 35.5% | 0 |
| Oates's vine snake (*Thelotornis oatesi*) | deadly | 11 | 0.0% | 63.6% | 0.0% | 0 |
| Western green mamba (*Dendroaspis viridis*) | deadly | 10 | 30.0% | 70.0% | 33.3% | 0 |
| Usambara vine snake (*Thelotornis usambaricus*) | deadly | 9 | 33.3% | 44.4% | 25.0% | 0 |
| North-east African carpet viper (*Echis pyramidum*) | deadly | 9 | 11.1% | 44.4% | 20.0% | 0 |
| Ashe's spitting cobra (*Naja ashei*) | deadly | 9 | 22.2% | 22.2% | 25.0% | 0 |
| West African banded cobra (*Naja savannula*) | deadly | 9 | 11.1% | 66.7% | 20.0% | 0 |
| Great Lakes bush viper (*Atheris nitschei*) | deadly | 8 | 87.5% | 100.0% | 100.0% | 0 |
| Red spitting cobra (*Naja pallida*) | deadly | 7 | 71.4% | 85.7% | 50.0% | 0 |
| West African Gaboon viper (*Bitis rhinoceros*) | deadly | 6 | 0.0% | 83.3% | 0.0% | 0 |
| West African carpet viper (*Echis ocellatus*) | deadly | 6 | 33.3% | 50.0% | 50.0% | 0 |
| Usambara horned viper (*Atheris ceratophora*) | deadly | 6 | 16.7% | 50.0% | 50.0% | 0 |
| Eastern Blanding's tree snake (*Toxicodryas vexator*) | deadly | 5 | 0.0% | 0.0% | 0.0% | 0 |
| Hairy bush viper (*Atheris hispida*) | deadly | 5 | 60.0% | 60.0% | 100.0% | 0 |
| Black forest cobra (*Naja guineensis*) | deadly | 5 | 20.0% | 40.0% | 50.0% | 0 |
| Rungwe bush viper (*Atheris rungweensis*) | deadly | 4 | 50.0% | 75.0% | 100.0% | 0 |
| Banded water cobra (*Naja annulata*) | deadly | 4 | 50.0% | 75.0% | 66.7% | 0 |
| Yellow-bellied sea snake (*Hydrophis platurus*) | deadly | 3 | 100.0% | 100.0% | 25.0% | 0 |
| Eastern small-scaled burrowing asp (*Atractaspis fallax*) | deadly | 3 | 0.0% | 0.0% | 0.0% | 1 |
| Kenya mountain viper (*Montatheris hindii*) | deadly | 3 | 0.0% | 33.3% | n/a | 0 |
| Painted carpet viper (*Echis coloratus*) | deadly | 2 | 100.0% | 100.0% | 28.6% | 0 |
| Southern African python (*Python natalensis*) | dangerous | 149 | 77.9% | 91.9% | 71.2% | 0 |
| Common night adder (*Causus rhombeatus*) | dangerous | 138 | 83.3% | 90.6% | 78.8% | 0 |
| Berg adder (*Bitis atropos*) | dangerous | 93 | 78.5% | 93.5% | 77.7% | 1 |
| Horned adder (*Bitis caudalis*) | dangerous | 90 | 72.2% | 90.0% | 75.6% | 0 |
| Spotted harlequin snake (*Homoroselaps lacteus*) | dangerous | 76 | 97.4% | 98.7% | 96.1% | 0 |
| Central African rock python (*Python sebae*) | dangerous | 69 | 39.1% | 69.6% | 52.9% | 0 |
| Bibron's stiletto snake (*Atractaspis bibronii*) | dangerous | 46 | 65.2% | 84.8% | 49.2% | 1 |
| Peringuey's adder (*Bitis peringueyi*) | dangerous | 43 | 93.0% | 97.7% | 74.1% | 0 |
| Snouted night adder (*Causus defilippii*) | dangerous | 32 | 65.6% | 87.5% | 65.6% | 1 |
| Spotted night adder (*Causus maculatus*) | dangerous | 28 | 75.0% | 96.4% | 75.0% | 0 |
| Red adder (*Bitis rubida*) | dangerous | 23 | 52.2% | 87.0% | 48.0% | 0 |
| Natal black snake (*Macrelaps microlepidotus*) | dangerous | 22 | 45.5% | 81.8% | 38.5% | 0 |
| Many-horned adder (*Bitis cornuta*) | dangerous | 22 | 40.9% | 72.7% | 64.3% | 0 |
| Moila snake (*Malpolon moilensis*) | dangerous | 19 | 100.0% | 100.0% | 82.6% | 0 |
| Southern adder (*Bitis armata*) | dangerous | 14 | 78.6% | 92.9% | 61.1% | 0 |
| Montpellier snake (*Malpolon monspessulanus*) | dangerous | 12 | 25.0% | 83.3% | 8.1% | 1 |
| Boulenger's garter snake (*Elapsoidea boulengeri*) | dangerous | 12 | 41.7% | 66.7% | 41.7% | 0 |
| Namaqua dwarf adder (*Bitis schneideri*) | dangerous | 12 | 58.3% | 91.7% | 100.0% | 0 |
| Sundevall's garter snake (*Elapsoidea sundevallii*) | dangerous | 10 | 20.0% | 40.0% | 40.0% | 0 |
| Cinnabar vine snake (*Ithycyphus miniatus*) | dangerous | 10 | 40.0% | 50.0% | 44.4% | 0 |
| Eastern Montpellier snake (*Malpolon insignitus*) | dangerous | 8 | 25.0% | 87.5% | 5.9% | 0 |
| Large-eyed green tree snake (*Rhamnophis aethiopissa*) | dangerous | 8 | 75.0% | 87.5% | 66.7% | 0 |
| Southern Madagascar cat-eyed snake (*Madagascarophis meridionalis*) | dangerous | 6 | 0.0% | 50.0% | 0.0% | 1 |
| Atlas mountain viper (*Vipera monticola*) | dangerous | 6 | 66.7% | 83.3% | 100.0% | 0 |
| Desert mountain adder (*Bitis xeropaga*) | dangerous | 6 | 16.7% | 66.7% | 16.7% | 0 |
| Forest night adder (*Causus lichtensteinii*) | dangerous | 5 | 60.0% | 80.0% | 60.0% | 0 |
| East African garter snake (*Elapsoidea loveridgei*) | dangerous | 5 | 0.0% | 20.0% | n/a | 0 |
| Angolan garter snake (*Elapsoidea semiannulata*) | dangerous | 3 | 66.7% | 100.0% | 28.6% | 0 |
| Green night adder (*Causus resimus*) | dangerous | 3 | 0.0% | 33.3% | 0.0% | 0 |
| Albany adder (*Bitis albanica*) | dangerous | 2 | 50.0% | 50.0% | 100.0% | 0 |

Dangerous species with no test photo at all: Atractaspis congica, Atractaspis duerdeni, Proatheris superciliaris, Bitis inornata, Atheris mabuensis.

*Toxicodryas adamantea* has danger level "unknown", so it is not counted as dangerous above: 4 test photos, 100.0% right first.

## Snakes added after the first round

They have very few photos, so none could be set aside for the main test. These photos were not used in training and are not counted in the
tables above.

| Species | Training photos | Photos to check with | Right first | In top 3 | Warning shown |
|---|---|---|---|---|---|
| Congo stiletto snake (*Atractaspis congica*) | 23 | 2 | 0 | 0 | 2 |
| Duerden's stiletto snake (*Atractaspis duerdeni*) | 3 | 10 | 0 | 0 | 10 |
| Plain mountain adder (*Bitis inornata*) | 17 | 5 | 0 | 0 | 5 |
| Floodplain viper (*Proatheris superciliaris*) | 19 | 5 | 0 | 2 | 5 |
| Mount Mabu forest viper (*Atheris mabuensis*) | 3 | 4 | 0 | 1 | 4 |

## Dangerous species the model was not trained on

Too few photos to train on (166 photos in all). The model cannot name them. The question is only whether the warning shows: it did for 160 of 166.

## Most common mistakes

Dangerous snake, top answer not dangerous: Causus rhombeatus as Dasypeltis scabra (5); Naja mossambica as Pseudaspis cana (5); Dendroaspis jamesoni as Philothamnus semivariegatus (4); Python sebae as group:crocodile (4); Atractaspis bibronii as Prosymna stuhlmanni (3); Dispholidus typus as Pseudaspis cana (3); Macrelaps microlepidotus as Amblyodipsas polylepis (3); Python natalensis as Sanzinia madagascariensis (3); Madagascarophis meridionalis as Madagascarophis colubrinus (3); Macrelaps microlepidotus as Elaiophis inornatus (3); Atractaspis bibronii as Lycophidion capense (3); Naja nivea as Pseudaspis cana (3); Malpolon monspessulanus as Macroprotodon mauritanicus (3); Elapsoidea boulengeri as group:other-snake (3).

All classes: Python sebae as Python natalensis (21); group:other-snake as Python natalensis (13); group:other-snake as Lycophidion capense (13); Python natalensis as Python sebae (12); Afrotyphlops bibronii as Indotyphlops braminus (11); group:other-snake as Boaedon capensis (11); Psammophis subtaeniatus as Psammophis orientalis (11); Boaedon capensis as Boaedon fuliginosus (11); Lycodonomorphus rufulus as Elaiophis inornatus (10); group:other-snake as Psammophis subtaeniatus (10); Psammophis brevirostris as Psammophis mossambicus (10); Thelotornis oatesi as Thelotornis capensis (9); group:other-snake as Boaedon fuliginosus (9); group:other-snake as Psammophis mossambicus (8).

Weakest species with at least 20 test photos: Boaedon fuliginosus (18.5%), Naja annulifera (35.4%), Psammophis brevirostris (36.2%), Python sebae (39.1%), Philothamnus natalensis (40.7%), Bitis cornuta (40.9%), Naja haje (45.0%), Macrelaps microlepidotus (45.5%), Dasypeltis inornata (45.8%), Alopecion guttatum (50.0%), Bitis rubida (52.2%), Lycodonomorphus rufulus (53.8%).

## What the fine-tuning added

| 2022 or later | Starting model + new last layer | This model |
|---|---|---|
| Snakes: right species first | 58.4% | 65.7% |
| Snakes: in top 3 | 76.5% | 81.8% |
| Dangerous snake, top answer not dangerous | 18.5% | 14.2% |

## Would a free ready-made model do?

[BioCLIP 2](https://huggingface.co/imageomics/bioclip-2) (MIT licence), given only the snake names, on the same 600 randomly chosen test photos of snakes
(226 of dangerous species). Nothing was tuned on this comparison. BioCLIP 2's training data includes iNaturalist photos, so it may have
seen some of these.

| | Right first | In top 3 | Dangerous snake, top answer not dangerous |
|---|---|---|---|
| BioCLIP 2 zero-shot (snake names only) | 49.0% | 72.8% | 15.9% |
| ours, all classes | 70.7% | 85.3% | 13.3% |
| ours, limited to the same snakes | 71.3% | 86.3% | 9.7% |

## Round 2 against round 1

Both rounds were tested on the same 9,219 test photos.

| All test photos | Round 1 | Round 2 |
|---|---|---|
| Snakes: right species first | 62.1% | 65.7% |
| Snakes: right species in top 3 | 80.1% | 81.9% |
| Dangerous snake, top answer not dangerous | 15.7% | 13.7% |
| Dangerous snake, no dangerous top answer and no warning | 1.1% (25 photos) | 0.7% (17 photos) |
| Snake not marked dangerous, warning shown anyway | 38.9% | 38.2% |
| Not a snake, warning shown anyway | 15.3% | 18.2% |

Round 2 is better on every line except the last one: it warns more often about photos that do not show a snake.
East and west Africa hardly improved. In west Africa the right species came first a little less often than in round 1.

Round 2 started from the round 1 model and made 3 more passes over 54,725 training photos. Two versions were then compared on the
validation photos: round 2 alone, and blends with round 1. A blend of 60% round 2 and 40% round 1 was the best, by a very small margin,
so that is the model in the app. Round 2 alone was also run on the test photos, but that result was not used to choose.

## In the browser

- File size 34.7 MB (about 31 MB compressed). That is over the 30 MB target. The smaller candidate, ResNetV2-50,
  got 50% of validation snakes right in the first comparison (108 classes, only the last layer trained) against 64% for this one,
  so the larger model was kept.
- One photo takes about 1 s in onnxruntime-web, one thread, on the server used for training. It has not been timed on a phone.
  Expect phones to be slower.
- On the five photos in `fixtures/`, WASM gives the same top answer as the Python pipeline, with probabilities within 0.03.
- 8-bit stored weights against full precision, 200 test photos: same top answer on 99.5%, largest probability change 0.05.
- Saving a photo as JPEG again before recognition moved a probability by up to 0.11 on those five photos (measured with the round 1
  model). Pass the picture straight from the camera or file.
- In the app itself, all five photos get the same top answer. The app prepares the photo a little differently, so percentages move: the
  boomslang photo gets 57% in the app and 77% in Python.

## What is weak

- About 1 in 3 snake photos get the wrong species first, and almost 1 in 5 do not have the right one in the top 3.
- About 1 in 7 dangerous snakes gets a top answer that is not a dangerous species. The warning catches most of them, not all: about
  1 in 130 got neither. A result without a warning never means the snake is safe.
- The price is many false alarms: more than a third of the snakes not marked dangerous also get the warning, and almost 1 in 5 photos
  that do not show a snake.
- East, central and west Africa are much weaker than southern and north Africa, and their test sets are small.
- In Madagascar, 10 of 16 dangerous snakes got a top answer that is not a dangerous species. The warning caught 9 of those 10.
- The five snakes added in round 2 have very few photos. The model got none of 26 photos of them right first, although the warning
  showed for all 26. Do not rely on it to name them.
- Many species have fewer than 20 test photos, so their own numbers are unreliable.
- "A snake not on our list" is a mixed bag and is often mistaken for a listed species.
- Non-snake photos come from southern Africa only, so lizards, frogs and insects from elsewhere are untested.
- Photos come from iNaturalist, where people often photograph well and the identification was agreed on. Blurry, dark or distant
  phone photos will do worse. Some labels are wrong too.
- Look-alikes that experts separate by locality or scale counts (house snakes, *Psammophis*, blind snakes, the two rock pythons,
  vine snakes) are confused with each other. Location is not used.

## What was not done

- Distilling from a larger teacher and training at 384 pixels were not tried: too slow on this machine.
- The GPU route in the README has not been run.
- 51 of the 282 species in the app have no reference photo, because no usable CC0 or CC BY photo was found.
