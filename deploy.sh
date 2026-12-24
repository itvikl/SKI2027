#!/bin/sh
# Stamp a new version into the service worker, deploy, then restore the placeholder.
set -e
V=$(date +%Y%m%d%H%M%S)
sed -i "s/^const VERSION='.*';/const VERSION='$V';/" sw.js
firebase deploy --only hosting:old --project ski2027-b048d
sed -i "s/^const VERSION='.*';/const VERSION='dev';/" sw.js
echo "Deployed version $V"
