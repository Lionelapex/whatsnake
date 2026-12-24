# Collecting more snake photos with ChatGPT or Gemini

Paste the prompt below into ChatGPT or Gemini. Use Deep Research or agent mode if you have it. Do one region at a time:
replace the word REGION in the last line, then say "continue" to get more.

```text
I am building a dataset of REAL snake photos from all over Africa to train an image recognition model. Search the web and collect as many real photos as you can of the snakes listed below, each labelled with the correct species.

RULES
1. Real photographs only. Never generate, draw, edit or invent an image.
2. Only include a photo if the source page itself names the species. Never guess the species from the picture.
3. Never invent a link. Open every link and check that it works. If you cannot check it, write "no" in the checked column.
4. Do not use iNaturalist, or GBIF records that come from iNaturalist. I already have those.
5. Look in: Wikimedia Commons, Flickr, GBIF records from other sources, museum and university collections, Reptile Database, African Snakebite Institute, herpetology papers, reptile atlas projects, snakebite research groups and national park websites. Search in French, Portuguese and Arabic too.
6. I want photos of live snakes in different places, light, angles and distances, including young snakes and blurry phone photos. No drawings, maps, skeletons, logos or collages.
7. No duplicates. Use the largest version of each photo.
8. If you find few photos of a species, say so. Do not fill the gap with a different snake.

WEST AFRICA
Echis ocellatus, Echis romani, Echis jogeri, Echis leucogaster, Bitis rhinoceros, Dendroaspis viridis, Naja senegalensis, Naja savannula, Naja guineensis, Naja katiensis, Naja nigricollis, Pseudohaje nigra, Atheris chlorechis, Causus maculatus, Atractaspis aterrima, Atractaspis dahomeyensis, Thelotornis kirtlandii, Toxicodryas blandingii, Python regius, Python sebae

CENTRAL AFRICA
Naja melanoleuca, Naja annulata, Pseudohaje goldii, Dendroaspis jamesoni, Bitis nasicornis, Bitis gabonica, Atheris squamigera, Atheris broadleyi, Causus lichtensteinii, Causus resimus, Atractaspis irregularis, Atractaspis reticulata, Atractaspis corpulenta, Atractaspis congica, Elapsoidea semiannulata

EAST AFRICA
Naja ashei, Naja pallida, Naja haje, Echis pyramidum, Bitis parviocula, Bitis worthingtoni, Montatheris hindii, Atheris nitschei, Atheris hispida, Atheris ceratophora, Atheris rungweensis, Atheris desaixi, Atractaspis fallax, Elapsoidea loveridgei, Thelotornis usambaricus, Dendroaspis angusticeps

NORTH AFRICA
Naja nubiae, Naja haje, Cerastes cerastes, Cerastes vipera, Echis coloratus, Echis pyramidum, Daboia mauritanica, Macrovipera lebetinus, Vipera monticola, Walterinnesia aegyptia, Malpolon monspessulanus, Psammophis schokari

SOUTHERN AFRICA
Naja nigricincta woodi, Naja nigricincta, Naja anchietae, Hemachatus nyangensis, Bitis inornata, Bitis albanica, Bitis xeropaga, Bitis schneideri, Bitis armata, Bitis cornuta, Bitis rubida, Proatheris superciliaris, Atheris mabuensis, Atractaspis duerdeni, Homoroselaps dorsalis, Elapsoidea sundevallii, Elapsoidea boulengeri, Thelotornis oatesi, Thelotornis mossambicanus, Aspidelaps scutatus, Aspidelaps lubricus, Macrelaps microlepidotus, Causus defilippii

WHAT TO GIVE ME
A downloadable CSV file with one row per photo and exactly these columns:
scientific_name,common_name,image_url,page_url,photographer,licence,country,place,latitude,longitude,date_taken,named_by,checked

- image_url is the direct link to the image file. page_url is the page it came from.
- named_by is who identified the snake, such as a museum, an expert or the photographer.
- Leave a cell empty if the page does not say. Do not guess.

If you can download files, also give me a ZIP with one folder per species, named like Echis_ocellatus. Name the photos Echis_ocellatus_001.jpg, Echis_ocellatus_002.jpg and so on, and add a "file" column to the CSV with the matching file name.

Finish with a short table of how many photos you found per species. When I say "continue", carry on without repeating photos.

Do this region now: REGION
```

## What happens to the files

```mermaid
flowchart TD
    A[CSV or ZIP] --> B[Download the photos]
    B --> C[Remove broken links,<br/>copies and drawings]
    C --> D{Is the name<br/>trustworthy?}
    D -- Yes --> E[Next training round]
    D -- Not sure --> F[A snake expert checks it]
    F --> E
```
