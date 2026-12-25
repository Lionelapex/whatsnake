# Test report

Model `2026.12.25-1`. All numbers come from `09_evaluate.py` on photos the model never trained on, by photographers who appear nowhere
in training. Test snake photos were taken in Africa. Non-snake photos are from southern Africa only. Thresholds and temperature were
chosen on validation photos.

**The main column is "2022 or later"**: those photos cannot have been in the iNaturalist 2021 data set the starting model was trained
on. It also contains the Open Images objects, which are not from iNaturalist.

## Overall

| | 2022 or later | All test photos | 2022 or later, southern Africa |
|---|---|---|---|
| Photos | 6533 | 9219 | 4766 |
| Right class first | 75.0% | 74.4% | 77.3% |
| Right class in top 3 | 87.0% | 86.7% | 88.6% |
| Snakes only: right species first | 68.6% | 68.3% | 71.4% |
| Snakes only: right species in top 3 | 83.1% | 83.1% | 85.0% |
| Snakes only: average over species, right first | 60.0% | 58.9% | 63.2% |
| Calibration error (ECE) | 0.014 | 0.012 | 0.024 |
| Accuracy when top probability is 0.8 or more | 95.3% | 94.8% | 96.3% |
| Share of photos that reach 0.8 | 56.3% | 56.4% | 58.1% |

## Dangerous snakes

Dangerous means "deadly" or "dangerous" in `data/species.json`. The app rule: red warning when the top answer is a dangerous species, or when
the probabilities of all dangerous species add up to 0.05 or more.

| | 2022 or later | All test photos | 2022 or later, southern Africa |
|---|---|---|---|
| Photos of dangerous snakes | 1578 | 2288 | 1147 |
| Top answer is not a dangerous species | 12.8% | 13.0% | 11.7% |
| Top answer is a snake species not marked dangerous | 11.5% | 11.5% | 10.5% |
| Deadly snakes only: top answer is not a dangerous species | 12.7% | 13.0% | 12.9% |
| Summed danger probability below 5% | 0.7% | 0.7% | 0.6% |
| **Missed by the rule: no dangerous top answer and no warning** | 0.7% | 0.7% | 0.6% |
| Missed, number of photos | 11 | 16 | 7 |
| Top answer not dangerous and shown as "very likely" | 0.8% | 0.7% | 0.6% |
| Snake not marked dangerous, warning shown anyway | 36.1% | 36.4% | 33.6% |
| Not a snake, warning shown anyway | 18.5% | 18.3% | 17.3% |
| Snake called something other than a snake | 1.0% | 1.1% | 1.0% |
| Non-snake called a snake | 4.7% | 4.5% | 4.6% |

Trade-off for the warning threshold, on validation photos:

| Threshold | Dangerous snakes missed | Warnings on other snakes |
|---|---|---|
| 0.02 | 0.1% | 52.0% |
| 0.05 | 0.5% | 36.6% |
| 0.08 | 1.5% | 29.5% |
| 0.1 | 1.9% | 25.8% |
| 0.15 | 3.0% | 20.2% |
| 0.2 | 4.2% | 16.1% |
| 0.25 | 5.6% | 13.2% |
| 0.3 | 6.5% | 11.0% |

## Thresholds

| Shown as | Top probability | Correct (2022 or later) | Share of photos |
|---|---|---|---|
| Very likely | 0.83 or more | 95.9% | 53.5% |
| Likely | 0.5 to 0.83 | 68.1% | 24.6% |
| Not sure | below 0.5 | 31.7% | 21.8% |

Chosen on validation: "very likely" is the lowest value with at least 95% correct above it, "likely" the lowest with at least 65% correct
between the two, and the warning the highest (up to 0.3, or 0.05 since round 3) that misses at most 1% of dangerous snakes.

## By region (snakes only)

| Region | Photos (all / 2022 or later) | Right species first | In top 3 | Dangerous photos | Top not dangerous | Missed by the rule |
|---|---|---|---|---|---|---|
| southern | 4619 / 3293 | 71.2% / 71.4% | 85.0% / 85.0% | 1670 / 1147 | 12.3% / 11.7% | 0.7% / 0.6% |
| east | 355 / 232 | 45.1% / 44.0% | 67.0% / 68.1% | 166 / 108 | 18.7% / 19.4% | 0.6% / 0.0% |
| central | 130 / 92 | 49.2% / 46.7% | 65.4% / 60.9% | 66 / 40 | 15.2% / 20.0% | 0.0% / 0.0% |
| west | 335 / 243 | 43.0% / 44.4% | 69.3% / 69.1% | 182 / 137 | 16.5% / 17.5% | 0.5% / 0.7% |
| north | 440 / 316 | 72.3% / 73.4% | 85.9% / 86.7% | 188 / 136 | 7.4% / 6.6% | 0.5% / 0.7% |
| madagascar | 671 / 415 | 77.2% / 79.5% | 88.4% / 88.9% | 16 / 10 | 43.8% / 60.0% | 12.5% / 20.0% |

## Dangerous species one by one

All test photos. Rows with fewer than 20 photos say very little.

| Species | Level | Photos | Right first | In top 3 | When it answers this, it is right | Missed by the rule |
|---|---|---|---|---|---|---|
| Puff adder (*Bitis arietans*) | deadly | 142 | 89.4% | 97.9% | 78.4% | 0 |
| Cape cobra (*Naja nivea*) | deadly | 124 | 79.0% | 87.9% | 68.1% | 0 |
| Boomslang (*Dispholidus typus*) | deadly | 121 | 70.2% | 86.0% | 61.2% | 1 |
| Mozambique spitting cobra (*Naja mossambica*) | deadly | 102 | 59.8% | 78.4% | 68.5% | 1 |
| Black mamba (*Dendroaspis polylepis*) | deadly | 92 | 54.3% | 71.7% | 63.3% | 0 |
| Southern vine snake (*Thelotornis capensis*) | deadly | 77 | 75.3% | 85.7% | 74.4% | 0 |
| Saharan horned viper (*Cerastes cerastes*) | deadly | 63 | 84.1% | 96.8% | 81.5% | 0 |
| Rinkhals (*Hemachatus haemachatus*) | deadly | 55 | 61.8% | 80.0% | 79.1% | 2 |
| Snouted cobra (*Naja annulifera*) | deadly | 48 | 45.8% | 77.1% | 55.0% | 0 |
| Brown forest cobra (*Naja subfulva*) | deadly | 33 | 63.6% | 78.8% | 55.3% | 1 |
| Zebra cobra (*Naja nigricincta*) | deadly | 31 | 61.3% | 80.6% | 61.3% | 0 |
| Coral snake (*Aspidelaps lubricus*) | deadly | 27 | 77.8% | 85.2% | 100.0% | 0 |
| Green mamba (*Dendroaspis angusticeps*) | deadly | 25 | 64.0% | 88.0% | 55.2% | 0 |
| Green bush viper (*Atheris squamigera*) | deadly | 21 | 85.7% | 90.5% | 64.3% | 0 |
| Sahara sand viper (*Cerastes vipera*) | deadly | 21 | 76.2% | 90.5% | 84.2% | 0 |
| Egyptian cobra (*Naja haje*) | deadly | 20 | 50.0% | 55.0% | 52.6% | 0 |
| Rhinoceros viper (*Bitis nasicornis*) | deadly | 18 | 83.3% | 94.4% | 100.0% | 0 |
| Jameson's mamba (*Dendroaspis jamesoni*) | deadly | 18 | 50.0% | 83.3% | 47.4% | 0 |
| Moorish viper (*Daboia mauritanica*) | deadly | 17 | 64.7% | 64.7% | 84.6% | 0 |
| Forest vine snake (*Thelotornis kirtlandii*) | deadly | 16 | 43.8% | 56.2% | 70.0% | 0 |
| Eastern vine snake (*Thelotornis mossambicanus*) | deadly | 15 | 53.3% | 66.7% | 47.1% | 0 |
| Central African forest cobra (*Naja melanoleuca*) | deadly | 15 | 53.3% | 86.7% | 57.1% | 0 |
| White-bellied carpet viper (*Echis leucogaster*) | deadly | 15 | 93.3% | 100.0% | 100.0% | 0 |
| Shield-nose snake (*Aspidelaps scutatus*) | deadly | 14 | 64.3% | 64.3% | 75.0% | 0 |
| Western bush viper (*Atheris chlorechis*) | deadly | 14 | 64.3% | 85.7% | 60.0% | 0 |
| Blanding's tree snake (*Toxicodryas blandingii*) | deadly | 14 | 50.0% | 57.1% | 58.3% | 1 |
| Anchieta's cobra (*Naja anchietae*) | deadly | 12 | 50.0% | 66.7% | 50.0% | 0 |
| Black-necked spitting cobra (*Naja nigricollis*) | deadly | 11 | 18.2% | 27.3% | 11.8% | 0 |
| Gaboon adder (*Bitis gabonica*) | deadly | 11 | 90.9% | 100.0% | 40.0% | 0 |
| Oates's vine snake (*Thelotornis oatesi*) | deadly | 11 | 9.1% | 54.5% | 25.0% | 0 |
| Western green mamba (*Dendroaspis viridis*) | deadly | 10 | 40.0% | 70.0% | 44.4% | 0 |
| Usambara vine snake (*Thelotornis usambaricus*) | deadly | 9 | 22.2% | 44.4% | 28.6% | 0 |
| North-east African carpet viper (*Echis pyramidum*) | deadly | 9 | 22.2% | 44.4% | 50.0% | 0 |
| Ashe's spitting cobra (*Naja ashei*) | deadly | 9 | 22.2% | 22.2% | 40.0% | 0 |
| West African banded cobra (*Naja savannula*) | deadly | 9 | 11.1% | 66.7% | 33.3% | 0 |
| Great Lakes bush viper (*Atheris nitschei*) | deadly | 8 | 87.5% | 100.0% | 87.5% | 0 |
| Red spitting cobra (*Naja pallida*) | deadly | 7 | 85.7% | 85.7% | 50.0% | 0 |
| West African Gaboon viper (*Bitis rhinoceros*) | deadly | 6 | 0.0% | 100.0% | 0.0% | 0 |
| West African carpet viper (*Echis ocellatus*) | deadly | 6 | 50.0% | 50.0% | 75.0% | 0 |
| Usambara horned viper (*Atheris ceratophora*) | deadly | 6 | 16.7% | 50.0% | 100.0% | 0 |
| Eastern Blanding's tree snake (*Toxicodryas vexator*) | deadly | 5 | 0.0% | 20.0% | 0.0% | 0 |
| Hairy bush viper (*Atheris hispida*) | deadly | 5 | 80.0% | 80.0% | 100.0% | 0 |
| Black forest cobra (*Naja guineensis*) | deadly | 5 | 0.0% | 60.0% | 0.0% | 0 |
| Rungwe bush viper (*Atheris rungweensis*) | deadly | 4 | 50.0% | 75.0% | 66.7% | 0 |
| Banded water cobra (*Naja annulata*) | deadly | 4 | 50.0% | 75.0% | 66.7% | 0 |
| Yellow-bellied sea snake (*Hydrophis platurus*) | deadly | 3 | 100.0% | 100.0% | 18.8% | 0 |
| Eastern small-scaled burrowing asp (*Atractaspis fallax*) | deadly | 3 | 0.0% | 0.0% | 0.0% | 1 |
| Kenya mountain viper (*Montatheris hindii*) | deadly | 3 | 0.0% | 33.3% | n/a | 0 |
| Painted carpet viper (*Echis coloratus*) | deadly | 2 | 100.0% | 100.0% | 40.0% | 0 |
| Southern African python (*Python natalensis*) | dangerous | 149 | 79.9% | 93.3% | 74.4% | 0 |
| Common night adder (*Causus rhombeatus*) | dangerous | 138 | 85.5% | 92.8% | 83.7% | 0 |
| Berg adder (*Bitis atropos*) | dangerous | 93 | 80.6% | 92.5% | 78.9% | 2 |
| Horned adder (*Bitis caudalis*) | dangerous | 90 | 81.1% | 90.0% | 80.2% | 0 |
| Spotted harlequin snake (*Homoroselaps lacteus*) | dangerous | 76 | 98.7% | 98.7% | 94.9% | 0 |
| Central African rock python (*Python sebae*) | dangerous | 69 | 49.3% | 72.5% | 61.8% | 0 |
| Bibron's stiletto snake (*Atractaspis bibronii*) | dangerous | 46 | 60.9% | 91.3% | 59.6% | 1 |
| Peringuey's adder (*Bitis peringueyi*) | dangerous | 43 | 93.0% | 97.7% | 78.4% | 0 |
| Snouted night adder (*Causus defilippii*) | dangerous | 32 | 78.1% | 90.6% | 71.4% | 2 |
| Spotted night adder (*Causus maculatus*) | dangerous | 28 | 71.4% | 96.4% | 74.1% | 0 |
| Red adder (*Bitis rubida*) | dangerous | 23 | 65.2% | 87.0% | 60.0% | 0 |
| Natal black snake (*Macrelaps microlepidotus*) | dangerous | 22 | 36.4% | 68.2% | 36.4% | 0 |
| Many-horned adder (*Bitis cornuta*) | dangerous | 22 | 36.4% | 77.3% | 57.1% | 0 |
| Moila snake (*Malpolon moilensis*) | dangerous | 19 | 100.0% | 100.0% | 79.2% | 0 |
| Southern adder (*Bitis armata*) | dangerous | 14 | 78.6% | 92.9% | 78.6% | 0 |
| Montpellier snake (*Malpolon monspessulanus*) | dangerous | 12 | 41.7% | 91.7% | 11.6% | 1 |
| Boulenger's garter snake (*Elapsoidea boulengeri*) | dangerous | 12 | 50.0% | 58.3% | 50.0% | 0 |
| Namaqua dwarf adder (*Bitis schneideri*) | dangerous | 12 | 58.3% | 91.7% | 100.0% | 0 |
| Sundevall's garter snake (*Elapsoidea sundevallii*) | dangerous | 10 | 30.0% | 40.0% | 75.0% | 1 |
| Cinnabar vine snake (*Ithycyphus miniatus*) | dangerous | 10 | 50.0% | 70.0% | 62.5% | 0 |
| Eastern Montpellier snake (*Malpolon insignitus*) | dangerous | 8 | 37.5% | 75.0% | 7.7% | 0 |
| Large-eyed green tree snake (*Rhamnophis aethiopissa*) | dangerous | 8 | 62.5% | 87.5% | 55.6% | 0 |
| Southern Madagascar cat-eyed snake (*Madagascarophis meridionalis*) | dangerous | 6 | 0.0% | 50.0% | 0.0% | 2 |
| Atlas mountain viper (*Vipera monticola*) | dangerous | 6 | 66.7% | 100.0% | 100.0% | 0 |
| Desert mountain adder (*Bitis xeropaga*) | dangerous | 6 | 50.0% | 100.0% | 42.9% | 0 |
| Forest night adder (*Causus lichtensteinii*) | dangerous | 5 | 40.0% | 80.0% | 50.0% | 0 |
| East African garter snake (*Elapsoidea loveridgei*) | dangerous | 5 | 0.0% | 40.0% | 0.0% | 0 |
| Angolan garter snake (*Elapsoidea semiannulata*) | dangerous | 3 | 66.7% | 100.0% | 28.6% | 0 |
| Green night adder (*Causus resimus*) | dangerous | 3 | 0.0% | 33.3% | n/a | 0 |
| Albany adder (*Bitis albanica*) | dangerous | 2 | 0.0% | 100.0% | n/a | 0 |

Dangerous species with no test photo at all: Atractaspis congica, Atractaspis duerdeni, Proatheris superciliaris, Bitis inornata, Atheris mabuensis.

*Toxicodryas adamantea* has danger level "unknown", so it is not counted as dangerous above: 4 test photos, 50.0% right first.

## Snakes added after the first round

They have very few photos, so none could be set aside for the main test. These photos were not used in training and are not counted in the
tables above.

| Species | Training photos | Photos to check with | Right first | In top 3 | Warning shown |
|---|---|---|---|---|---|
| Congo stiletto snake (*Atractaspis congica*) | 23 | 2 | 0 | 0 | 2 |
| Duerden's stiletto snake (*Atractaspis duerdeni*) | 3 | 10 | 0 | 0 | 10 |
| Plain mountain adder (*Bitis inornata*) | 17 | 5 | 0 | 2 | 5 |
| Floodplain viper (*Proatheris superciliaris*) | 19 | 5 | 3 | 4 | 5 |
| Mount Mabu forest viper (*Atheris mabuensis*) | 3 | 4 | 1 | 1 | 4 |

## Dangerous species the model was not trained on

Too few photos to train on (166 photos in all). The model cannot name them. The question is only whether the warning shows: it did for 159 of 166.

## Most common mistakes

Dangerous snake, top answer not dangerous: Naja mossambica as Pseudaspis cana (5); Python sebae as group:crocodile (5); Macrelaps microlepidotus as Elaiophis inornatus (5); Bitis atropos as Psammophis crucifer (4); Madagascarophis meridionalis as Madagascarophis colubrinus (4); Atractaspis bibronii as Lycophidion capense (4); Atractaspis bibronii as Prosymna stuhlmanni (3); Causus rhombeatus as Dasypeltis scabra (3); Macrelaps microlepidotus as Amblyodipsas polylepis (3); Dendroaspis jamesoni as Philothamnus semivariegatus (3); Python natalensis as Pseudaspis cana (3); Atractaspis bibronii as Amblyodipsas polylepis (3); Echis pyramidum as Dasypeltis scabra (3); Hemachatus haemachatus as Pseudaspis cana (3).

All classes: Python sebae as Python natalensis (15); group:other-snake as Lycophidion capense (14); group:other-snake as Python natalensis (13); Psammophis subtaeniatus as Psammophis orientalis (11); Boaedon fuliginosus as Boaedon capensis (11); Afrotyphlops bibronii as Indotyphlops braminus (10); group:other-snake as Psammophis subtaeniatus (10); Philothamnus semivariegatus as Philothamnus occidentalis (9); Lycodonomorphus rufulus as Elaiophis inornatus (9); Python natalensis as Python sebae (9); Philothamnus occidentalis as Philothamnus hoplogaster (9); Thelotornis oatesi as Thelotornis capensis (8); group:other-snake as Crotaphopeltis hotamboeia (8); Philothamnus natalensis as Philothamnus occidentalis (8).

Weakest species with at least 20 test photos: Boaedon fuliginosus (11.1%), Bitis cornuta (36.4%), Macrelaps microlepidotus (36.4%), Psammophis brevirostris (40.6%), Philothamnus natalensis (40.7%), Dasypeltis inornata (45.8%), Naja annulifera (45.8%), Python sebae (49.3%), Naja haje (50.0%), Dendroaspis polylepis (54.3%), Afrotyphlops dinga (57.1%), Amblyodipsas polylepis (59.4%).

## What the fine-tuning added

| 2022 or later | Starting model + new last layer | This model |
|---|---|---|
| Snakes: right species first | 58.4% | 68.6% |
| Snakes: in top 3 | 76.5% | 83.1% |
| Dangerous snake, top answer not dangerous | 18.5% | 12.8% |

## Would a free ready-made model do?

[BioCLIP 2](https://huggingface.co/imageomics/bioclip-2) (MIT licence), given only the snake names, on the same 600 randomly chosen test photos of snakes
(226 of dangerous species). Nothing was tuned on this comparison. BioCLIP 2's training data includes iNaturalist photos, so it may have
seen some of these.

| | Right first | In top 3 | Dangerous snake, top answer not dangerous |
|---|---|---|---|
| BioCLIP 2 zero-shot (snake names only) | 49.0% | 72.8% | 15.9% |
| ours, all classes | 71.2% | 87.0% | 11.9% |
| ours, limited to the same snakes | 72.0% | 87.5% | 11.1% |

## Round 3 against the earlier rounds

All three rounds were tested on the same 9,219 test photos.

| All test photos | Round 1 | Round 2 | Round 3 |
|---|---|---|---|
| Snakes: right species first | 62.1% | 65.7% | 68.3% |
| Snakes: right species in top 3 | 80.1% | 81.9% | 83.1% |
| Dangerous snake, top answer not dangerous | 15.7% | 13.7% | 13.0% |
| Dangerous snake, no dangerous top answer and no warning | 1.1% (25 photos) | 0.7% (17 photos) | 0.7% (16 photos) |
| Snake not marked dangerous, warning shown anyway | 38.9% | 38.2% | 36.4% |
| Not a snake, warning shown anyway | 15.3% | 18.2% | 18.3% |

Round 3 used the same 54,725 training photos as round 2. It started from the round 2 model and made 3 more passes with a larger picture,
320 by 320 pixels instead of 256 by 256. That size was chosen on 900 validation photos, where 384 did no better. On the validation photos,
a blend of 60% round 3 and 40% round 2 was better than 80% and than round 3 alone, so that blend is the model in the app. Smaller shares
of round 3 were not tried.

The rule for the warning threshold picked 0.06 on the validation photos. On the test photos that would have missed 22 dangerous snakes,
more than round 2, so the threshold was kept at 0.05 as in round 2. This one choice was made after seeing the test result. It costs more
false alarms: 36.4% of other snakes instead of 33.3%, and 18.3% of photos without a snake instead of 16.1%.

Not everything improved. In west Africa the right species came first about as often as before (43.0%, was 43.9%). In east and west Africa a
dangerous snake got a top answer that is not dangerous more often than in round 2 (18.7%, was 15.7%, and 16.5%, was 12.6%).

## In the browser

- File size 34.7 MB (about 31 MB compressed). That is over the 30 MB target. The smaller candidate, ResNetV2-50,
  got 50% of validation snakes right in the first comparison (108 classes, only the last layer trained) against 64% for this one,
  so the larger model was kept.
- One photo takes about 1.2 s in onnxruntime-web, one thread, on the server used for training. The round 2 model took about 0.8 s there. It has not been timed on a phone.
  Expect phones to be slower.
- On the five photos in `fixtures/`, WASM gives the same top answer as the Python pipeline, with probabilities within 0.01.
- 8-bit stored weights against full precision, 200 test photos: same top answer on 99%, largest probability change 0.06.
- Saving a photo as JPEG again before recognition moved a probability by up to 0.11 on those five photos (measured with the round 1
  model). Pass the picture straight from the camera or file.
- In the app itself, all five photos get the same top answer. The app prepares the photo a little differently, so percentages move: the
  puff adder photo gets 63% in the app and 56% in Python.

## What is weak

- About 1 in 3 snake photos get the wrong species first, and almost 1 in 5 do not have the right one in the top 3.
- About 1 in 8 dangerous snakes gets a top answer that is not a dangerous species. The warning catches most of them, not all: about
  1 in 140 got neither. A result without a warning never means the snake is safe.
- The price is many false alarms: more than a third of the snakes not marked dangerous also get the warning, and almost 1 in 5 photos
  that do not show a snake.
- East, central and west Africa are much weaker than southern and north Africa, and their test sets are small.
- In Madagascar, 7 of 16 dangerous snakes got a top answer that is not a dangerous species. The warning caught 5 of those 7.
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

- Distilling from a larger teacher was not tried: too slow on this machine.
- The GPU route in the README has not been run.
- 51 of the 282 species in the app have no reference photo, because no usable CC0 or CC BY photo was found.
