#!/bin/sh
# Stamp every file link with a new version (?v=N), so browsers never mix cached old files with new
# ones after an update. Run it before each push: tools/version.sh
cd "$(dirname "$0")/.." || exit 1
v=$(date +%Y%m%d%H%M)
for f in index.html js/*.js lib/addons/*/*.js; do
  perl -pi -e "s/(\\.(?:js|css))(\\?v=\\w+)?(['\"])/\$1?v=$v\$3/g" "$f"
done
echo "version $v"
