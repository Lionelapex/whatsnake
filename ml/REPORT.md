# Test report

Model `2026.12.24-2`. All numbers come from `09_evaluate.py` on photos the model never trained on, by photographers who appear nowhere
in training. Test snake photos were taken in Africa. Non-snake photos are from southern Africa only. Thresholds and temperature were
chosen on validation photos.

**The main column is "2022 or later"**: those photos cannot have been in the iNaturalist 2021 data set the starting model was trained
on. It also contains the Open Images objects, which are not from iNaturalist.

## Overall

| | 2022 or later | All test photos | 2022 or later, southern Africa |
|---|---|---|---|
| Photos | 6533 | 9219 | 4766 |
| Right class first | 70.1% | 69.9% | 71.4% |
| Right class in top 3 | 84.4% | 84.4% | 85.3% |
| Snakes only: right species first | 61.8% | 62.1% | 63.2% |
| Snakes only: right species in top 3 | 79.6% | 80.1% | 80.7% |
| Snakes only: average over species, right first | 55.2% | 55.5% | 57.6% |
| Calibration error (ECE) | 0.019 | 0.013 | 0.022 |
| Accuracy when top probability is 0.8 or more | 95.2% | 94.6% | 95.8% |
| Share of photos that reach 0.8 | 48.1% | 48.4% | 48.5% |

## Dangerous snakes

Dangerous means "deadly" or "dangerous" in `data/species.json`. The app rule: red warning when the top answer is a dangerous species, or when
the probabilities of all dangerous species add up to 0.06 or more.

| | 2022 or later | All test photos | 2022 or later, southern Africa |
|---|---|---|---|
| Photos of dangerous snakes | 1578 | 2288 | 1147 |
| Top answer is not a dangerous species | 16.0% | 15.7% | 15.0% |
| Top answer is a snake species not marked dangerous | 13.8% | 13.0% | 12.9% |
| Deadly snakes only: top answer is not a dangerous species | 15.7% | 15.0% | 16.5% |
| Summed danger probability below 5% | 0.8% | 0.7% | 0.6% |
| **Missed by the rule: no dangerous top answer and no warning** | 1.2% | 1.1% | 1.1% |
| Missed, number of photos | 19 | 25 | 12 |
| Top answer not dangerous and shown as "very likely" | 0.6% | 0.7% | 0.5% |
| Snake not marked dangerous, warning shown anyway | 38.3% | 38.9% | 36.8% |
| Not a snake, warning shown anyway | 15.2% | 15.3% | 14.2% |
| Snake called something other than a snake | 1.9% | 2.1% | 2.0% |
| Non-snake called a snake | 4.2% | 4.0% | 4.6% |

Trade-off for the warning threshold, on validation photos:

| Threshold | Dangerous snakes missed | Warnings on other snakes |
|---|---|---|
| 0.02 | 0.3% | 58.1% |
| 0.05 | 0.7% | 41.1% |
| 0.08 | 1.3% | 33.2% |
| 0.1 | 2.0% | 30.0% |
| 0.15 | 3.7% | 23.1% |
| 0.2 | 4.7% | 18.5% |
| 0.25 | 6.5% | 15.2% |
| 0.3 | 8.3% | 12.9% |

## Thresholds

| Shown as | Top probability | Correct (2022 or later) | Share of photos |
|---|---|---|---|
| Very likely | 0.84 or more | 95.9% | 44.5% |
| Likely | 0.45 to 0.84 | 64.6% | 31.8% |
| Not sure | below 0.45 | 29.1% | 23.7% |

Chosen on validation: "very likely" is the lowest value with at least 95% correct above it, "likely" the lowest with at least 65% correct
between the two, and the warning the highest (up to 0.3) that misses at most 1% of dangerous snakes.

## By region (snakes only)

| Region | Photos (all / 2022 or later) | Right species first | In top 3 | Dangerous photos | Top not dangerous | Missed by the rule |
|---|---|---|---|---|---|---|
| southern | 4619 / 3293 | 63.7% / 63.2% | 81.2% / 80.7% | 1670 / 1147 | 15.0% / 15.0% | 1.1% / 1.0% |
| east | 355 / 232 | 42.3% / 41.8% | 67.3% / 68.1% | 166 / 108 | 19.9% / 21.3% | 1.2% / 1.9% |
| central | 130 / 92 | 41.5% / 38.0% | 63.8% / 59.8% | 66 / 40 | 22.7% / 32.5% | 1.5% / 2.5% |
| west | 335 / 243 | 46.3% / 47.3% | 68.7% / 68.7% | 182 / 137 | 12.6% / 12.4% | 1.1% / 1.5% |
| north | 440 / 316 | 67.0% / 66.1% | 85.5% / 85.8% | 188 / 136 | 13.8% / 15.4% | 0.5% / 0.7% |
| madagascar | 671 / 415 | 72.4% / 74.5% | 85.8% / 85.5% | 16 / 10 | 68.8% / 70.0% | 6.2% / 10.0% |

## Dangerous species one by one

All test photos. Rows with fewer than 20 photos say very little.

| Species | Level | Photos | Right first | In top 3 | When it answers this, it is right | Missed by the rule |
|---|---|---|---|---|---|---|
| Puff adder (*Bitis arietans*) | deadly | 142 | 85.2% | 91.5% | 81.8% | 0 |
| Cape cobra (*Naja nivea*) | deadly | 124 | 64.5% | 83.1% | 69.0% | 3 |
| Boomslang (*Dispholidus typus*) | deadly | 121 | 61.2% | 79.3% | 66.7% | 0 |
| Mozambique spitting cobra (*Naja mossambica*) | deadly | 102 | 60.8% | 73.5% | 68.9% | 3 |
| Black mamba (*Dendroaspis polylepis*) | deadly | 92 | 62.0% | 71.7% | 66.3% | 0 |
| Southern vine snake (*Thelotornis capensis*) | deadly | 77 | 67.5% | 84.4% | 64.2% | 2 |
| Saharan horned viper (*Cerastes cerastes*) | deadly | 63 | 84.1% | 93.7% | 76.8% | 0 |
| Rinkhals (*Hemachatus haemachatus*) | deadly | 55 | 61.8% | 76.4% | 59.6% | 2 |
| Snouted cobra (*Naja annulifera*) | deadly | 48 | 25.0% | 68.8% | 37.5% | 0 |
| Brown forest cobra (*Naja subfulva*) | deadly | 33 | 57.6% | 81.8% | 50.0% | 1 |
| Zebra cobra (*Naja nigricincta*) | deadly | 31 | 64.5% | 77.4% | 55.6% | 0 |
| Coral snake (*Aspidelaps lubricus*) | deadly | 27 | 63.0% | 81.5% | 94.4% | 0 |
| Green mamba (*Dendroaspis angusticeps*) | deadly | 25 | 64.0% | 92.0% | 57.1% | 0 |
| Green bush viper (*Atheris squamigera*) | deadly | 21 | 71.4% | 90.5% | 71.4% | 0 |
| Sahara sand viper (*Cerastes vipera*) | deadly | 21 | 71.4% | 85.7% | 78.9% | 0 |
| Egyptian cobra (*Naja haje*) | deadly | 20 | 45.0% | 70.0% | 40.9% | 0 |
| Rhinoceros viper (*Bitis nasicornis*) | deadly | 18 | 88.9% | 94.4% | 94.1% | 0 |
| Jameson's mamba (*Dendroaspis jamesoni*) | deadly | 18 | 38.9% | 83.3% | 41.2% | 0 |
| Moorish viper (*Daboia mauritanica*) | deadly | 17 | 58.8% | 88.2% | 83.3% | 0 |
| Forest vine snake (*Thelotornis kirtlandii*) | deadly | 16 | 43.8% | 56.2% | 58.3% | 0 |
| Eastern vine snake (*Thelotornis mossambicanus*) | deadly | 15 | 46.7% | 66.7% | 31.8% | 0 |
| Central African forest cobra (*Naja melanoleuca*) | deadly | 15 | 60.0% | 86.7% | 47.4% | 0 |
| White-bellied carpet viper (*Echis leucogaster*) | deadly | 15 | 86.7% | 93.3% | 92.9% | 0 |
| Shield-nose snake (*Aspidelaps scutatus*) | deadly | 14 | 50.0% | 64.3% | 53.8% | 1 |
| Western bush viper (*Atheris chlorechis*) | deadly | 14 | 85.7% | 92.9% | 70.6% | 0 |
| Blanding's tree snake (*Toxicodryas blandingii*) | deadly | 14 | 35.7% | 78.6% | 62.5% | 1 |
| Anchieta's cobra (*Naja anchietae*) | deadly | 12 | 41.7% | 58.3% | 35.7% | 0 |
| Black-necked spitting cobra (*Naja nigricollis*) | deadly | 11 | 27.3% | 36.4% | 10.3% | 0 |
| Gaboon adder (*Bitis gabonica*) | deadly | 11 | 100.0% | 100.0% | 44.0% | 0 |
| Oates's vine snake (*Thelotornis oatesi*) | deadly | 11 | 0.0% | 72.7% | 0.0% | 0 |
| Western green mamba (*Dendroaspis viridis*) | deadly | 10 | 30.0% | 70.0% | 23.1% | 0 |
| Usambara vine snake (*Thelotornis usambaricus*) | deadly | 9 | 22.2% | 44.4% | 15.4% | 0 |
| North-east African carpet viper (*Echis pyramidum*) | deadly | 9 | 22.2% | 55.6% | 40.0% | 0 |
| Ashe's spitting cobra (*Naja ashei*) | deadly | 9 | 22.2% | 44.4% | 22.2% | 0 |
| West African banded cobra (*Naja savannula*) | deadly | 9 | 11.1% | 66.7% | 20.0% | 0 |
| Great Lakes bush viper (*Atheris nitschei*) | deadly | 8 | 87.5% | 87.5% | 87.5% | 0 |
| Red spitting cobra (*Naja pallida*) | deadly | 7 | 71.4% | 85.7% | 38.5% | 0 |
| West African Gaboon viper (*Bitis rhinoceros*) | deadly | 6 | 0.0% | 66.7% | 0.0% | 0 |
| West African carpet viper (*Echis ocellatus*) | deadly | 6 | 33.3% | 33.3% | 40.0% | 0 |
| Usambara horned viper (*Atheris ceratophora*) | deadly | 6 | 16.7% | 50.0% | 50.0% | 0 |
| Eastern Blanding's tree snake (*Toxicodryas vexator*) | deadly | 5 | 0.0% | 0.0% | 0.0% | 0 |
| Hairy bush viper (*Atheris hispida*) | deadly | 5 | 60.0% | 80.0% | 100.0% | 0 |
| Black forest cobra (*Naja guineensis*) | deadly | 5 | 20.0% | 60.0% | 50.0% | 0 |
| Rungwe bush viper (*Atheris rungweensis*) | deadly | 4 | 50.0% | 100.0% | 100.0% | 0 |
| Banded water cobra (*Naja annulata*) | deadly | 4 | 50.0% | 75.0% | 66.7% | 0 |
| Yellow-bellied sea snake (*Hydrophis platurus*) | deadly | 3 | 100.0% | 100.0% | 27.3% | 0 |
| Eastern small-scaled burrowing asp (*Atractaspis fallax*) | deadly | 3 | 0.0% | 0.0% | 0.0% | 1 |
| Kenya mountain viper (*Montatheris hindii*) | deadly | 3 | 0.0% | 33.3% | n/a | 0 |
| Painted carpet viper (*Echis coloratus*) | deadly | 2 | 100.0% | 100.0% | 22.2% | 0 |
| Southern African python (*Python natalensis*) | dangerous | 149 | 64.4% | 88.6% | 74.4% | 0 |
| Common night adder (*Causus rhombeatus*) | dangerous | 138 | 79.0% | 90.6% | 82.0% | 1 |
| Berg adder (*Bitis atropos*) | dangerous | 93 | 72.0% | 93.5% | 68.4% | 1 |
| Horned adder (*Bitis caudalis*) | dangerous | 90 | 70.0% | 87.8% | 75.0% | 0 |
| Spotted harlequin snake (*Homoroselaps lacteus*) | dangerous | 76 | 97.4% | 98.7% | 96.1% | 0 |
| Central African rock python (*Python sebae*) | dangerous | 69 | 43.5% | 68.1% | 50.0% | 2 |
| Bibron's stiletto snake (*Atractaspis bibronii*) | dangerous | 46 | 50.0% | 78.3% | 43.4% | 3 |
| Peringuey's adder (*Bitis peringueyi*) | dangerous | 43 | 90.7% | 95.3% | 72.2% | 0 |
| Snouted night adder (*Causus defilippii*) | dangerous | 32 | 65.6% | 81.2% | 60.0% | 1 |
| Spotted night adder (*Causus maculatus*) | dangerous | 28 | 75.0% | 96.4% | 67.7% | 0 |
| Red adder (*Bitis rubida*) | dangerous | 23 | 52.2% | 87.0% | 40.0% | 0 |
| Natal black snake (*Macrelaps microlepidotus*) | dangerous | 22 | 68.2% | 81.8% | 45.5% | 0 |
| Many-horned adder (*Bitis cornuta*) | dangerous | 22 | 36.4% | 72.7% | 42.1% | 0 |
| Moila snake (*Malpolon moilensis*) | dangerous | 19 | 94.7% | 100.0% | 75.0% | 0 |
| Southern adder (*Bitis armata*) | dangerous | 14 | 71.4% | 92.9% | 58.8% | 0 |
| Montpellier snake (*Malpolon monspessulanus*) | dangerous | 12 | 8.3% | 83.3% | 2.6% | 1 |
| Boulenger's garter snake (*Elapsoidea boulengeri*) | dangerous | 12 | 50.0% | 66.7% | 35.3% | 0 |
| Namaqua dwarf adder (*Bitis schneideri*) | dangerous | 12 | 41.7% | 91.7% | 100.0% | 0 |
| Sundevall's garter snake (*Elapsoidea sundevallii*) | dangerous | 10 | 10.0% | 30.0% | 16.7% | 0 |
| Cinnabar vine snake (*Ithycyphus miniatus*) | dangerous | 10 | 40.0% | 60.0% | 50.0% | 0 |
| Eastern Montpellier snake (*Malpolon insignitus*) | dangerous | 8 | 25.0% | 87.5% | 7.4% | 0 |
| Large-eyed green tree snake (*Rhamnophis aethiopissa*) | dangerous | 8 | 87.5% | 100.0% | 58.3% | 0 |
| Southern Madagascar cat-eyed snake (*Madagascarophis meridionalis*) | dangerous | 6 | 0.0% | 50.0% | 0.0% | 1 |
| Atlas mountain viper (*Vipera monticola*) | dangerous | 6 | 33.3% | 100.0% | 66.7% | 0 |
| Desert mountain adder (*Bitis xeropaga*) | dangerous | 6 | 16.7% | 16.7% | 14.3% | 0 |
| Forest night adder (*Causus lichtensteinii*) | dangerous | 5 | 60.0% | 80.0% | 75.0% | 0 |
| East African garter snake (*Elapsoidea loveridgei*) | dangerous | 5 | 0.0% | 40.0% | n/a | 0 |
| Angolan garter snake (*Elapsoidea semiannulata*) | dangerous | 3 | 66.7% | 100.0% | 33.3% | 0 |
| Green night adder (*Causus resimus*) | dangerous | 3 | 0.0% | 0.0% | 0.0% | 1 |
| Albany adder (*Bitis albanica*) | dangerous | 2 | 0.0% | 0.0% | n/a | 0 |

*Toxicodryas adamantea* has danger level "unknown", so it is not counted as dangerous above: 4 test photos, 75.0% right first.

## Dangerous species the model was not trained on

Too few photos to train on (192 photos in all). The model cannot name them. The question is only whether the warning shows: it did for 181 of 192.

## Most common mistakes

Dangerous snake, top answer not dangerous: Causus rhombeatus as Dasypeltis scabra (6); Naja nivea as Pseudaspis cana (5); Dendroaspis jamesoni as Philothamnus semivariegatus (4); Naja mossambica as Psammophis mossambicus (4); Atractaspis bibronii as group:other-snake (4); Atractaspis bibronii as Lycophidion capense (4); Python sebae as group:crocodile (4); Dendroaspis polylepis as group:other (3); Atractaspis bibronii as Prosymna stuhlmanni (3); Bitis atropos as Psammophylax rhombeatus (3); Macrelaps microlepidotus as Amblyodipsas polylepis (3); Bitis arietans as group:other (3); Naja mossambica as Pseudaspis cana (3); Elapsoidea boulengeri as group:other-snake (3).

All classes: Python sebae as Python natalensis (17); Psammophis subtaeniatus as Psammophis orientalis (13); Lycodonomorphus rufulus as Elaiophis inornatus (13); Python natalensis as Python sebae (12); group:other-snake as Lycophidion capense (12); Boaedon capensis as Boaedon fuliginosus (12); Afrotyphlops bibronii as Indotyphlops braminus (11); Psammophis brevirostris as Psammophis mossambicus (11); Thelotornis oatesi as Thelotornis capensis (9); group:other-snake as Python natalensis (9); group:other-snake as Psammophis subtaeniatus (9); group:other-snake as Boaedon fuliginosus (9); Philothamnus semivariegatus as Philothamnus occidentalis (8); group:other-snake as Boaedon capensis (8).

Weakest species with at least 20 test photos: Boaedon fuliginosus (22.2%), Naja annulifera (25.0%), Psammophis brevirostris (30.4%), Bitis cornuta (36.4%), Philothamnus natalensis (40.7%), Python sebae (43.5%), Naja haje (45.0%), Dasypeltis inornata (45.8%), Lycodonomorphus rufulus (46.2%), Philothamnus punctatus (47.8%), Amblyodipsas polylepis (50.0%), Atractaspis bibronii (50.0%).

## What the fine-tuning added

| 2022 or later | Starting model + new last layer | This model |
|---|---|---|
| Snakes: right species first | 58.4% | 61.8% |
| Snakes: in top 3 | 76.5% | 79.6% |
| Dangerous snake, top answer not dangerous | 18.5% | 16.0% |

## Would a free ready-made model do?

[BioCLIP 2](https://huggingface.co/imageomics/bioclip-2) (MIT licence), given only the snake names, on the same 600 randomly chosen test photos of snakes
(226 of dangerous species). Nothing was tuned on this comparison. BioCLIP 2's training data includes iNaturalist photos, so it may have
seen some of these.

| | Right first | In top 3 | Dangerous snake, top answer not dangerous |
|---|---|---|---|
| BioCLIP 2 zero-shot (snake names only) | 49.0% | 72.8% | 15.9% |
| ours, all classes | 66.8% | 84.0% | 14.6% |
| ours, limited to the same snakes | 68.0% | 84.5% | 10.6% |

## In the browser

- File size 34.7 MB (about 31 MB compressed). That is over the 30 MB target. The smaller candidate, ResNetV2-50,
  got 50% of validation snakes right in the first comparison (108 classes, only the last layer trained) against 64% for this one,
  so the larger model was kept.
- One photo takes about 0.8 s in onnxruntime-web, one thread, on the server used for training. It has not been timed on a phone.
  Expect phones to be slower.
- On the five photos in `fixtures/`, WASM gives the same top answer as the Python pipeline, with probabilities within 0.02.
- 8-bit stored weights against full precision, 200 test photos: same top answer on 98.5%, largest probability change 0.05.
- Saving a photo as JPEG again before recognition moved a probability by up to 0.11 on those five photos. Pass the picture straight
  from the camera or file.

## What is weak

- About 4 in 10 snake photos get the wrong species first, and 1 in 5 do not have the right one in the top 3.
- About 1 in 6 dangerous snakes gets a top answer that is not a dangerous species. The warning catches most of them, not all: about
  1 in 80 got neither. A result without a warning never means the snake is safe.
- The price is many false alarms: more than a third of the snakes not marked dangerous also get the warning.
- The warning rule was tuned to miss at most 1% on validation; on test it misses slightly more.
- East, central and west Africa are much weaker than southern and north Africa, and their test sets are small.
- In Madagascar, 11 of 16 dangerous snakes got a top answer that is not a dangerous species. The warning caught 10 of those 11.
- Many species have fewer than 20 test photos, so their own numbers are unreliable.
- "A snake not on our list" is a mixed bag and is often mistaken for a listed species.
- Non-snake photos come from southern Africa only, so lizards, frogs and insects from elsewhere are untested.
- Photos come from iNaturalist, where people often photograph well and the identification was agreed on. Blurry, dark or distant
  phone photos will do worse. Some labels are wrong too.
- Look-alikes that experts separate by locality or scale counts (house snakes, *Psammophis*, blind snakes, the two rock pythons,
  vine snakes) are confused with each other. Location is not used.

## What did not work or was not done

- Fine-tuning added less than hoped: about 3 to 4 points on snakes over the starting model with a new last layer. It ran for 4.5
  passes over the training photos on 3 CPU cores. Blending 20% of the starting model back in was slightly better on validation.
- Distilling from a larger teacher and training at 384 pixels were not tried: too slow on this machine.
- The GPU route in the README has not been run.
- 51 of the 282 species in the app have no reference photo, because no usable CC0 or CC BY photo was found.
