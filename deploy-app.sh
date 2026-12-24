#!/bin/sh
# Build the React app and deploy it to its own Hosting site. The old site is not touched.
set -e
(cd app && npm run build)
firebase deploy --only hosting:app --project ski2027-b048d
