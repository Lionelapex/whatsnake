#!/bin/bash
# Stream-filter the iNaturalist open data tables. Nothing big is written to disk.
# usage: 01_fetch_metadata.sh WORKDIR
set -euo pipefail
cd "$1"; mkdir -p meta
B=https://inaturalist-open-data.s3.amazonaws.com
[ -s meta/taxa.csv.gz ] || curl -sf $B/taxa.csv.gz -o meta/taxa.csv.gz
zcat meta/taxa.csv.gz | awk -F'\t' '{a="/"$2"/"$1"/"; if(a~/\/85553\//) print $1"\tS"; else if(a~/\/47126\/|\/47170\//) print $1"\tP"; else if(a~/\/(26036|20978|47119|47158|144128|3|40151|63089|47115|52319|47178)\//) print $1"\tA"}' > meta/tax_kind.tsv
# S = snakes (whole world), A = other animals (southern Africa box), P = plants/fungi (box, 3% sample)
curl -sf --retry 3 $B/observations.csv.gz | zcat | mawk -F'\t' '
 NR==FNR{k[$1]=$2;next}
 { t=k[$6]; if(t=="")next;
   if(t=="S"){ if($7!="casual")print; next }
   if($3<-35||$3>-15||$4<11||$4>41)next;
   if(t=="P"){ if($7=="research"&&rand()<0.03)print; next }
   if($7!="casual")print }' meta/tax_kind.tsv - > meta/obs.tsv
curl -sf --retry 3 $B/photos.csv.gz | zcat | mawk -F'\t' '
 NR==FNR{k[$1]=1;next} ($3 in k)' meta/obs.tsv - > meta/photos.tsv
wc -l meta/obs.tsv meta/photos.tsv
