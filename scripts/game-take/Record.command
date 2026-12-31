#!/bin/sh
cd "$(dirname "$0")" || exit 1
brew=${HOMEBREW_PREFIX:-/opt/homebrew}
for bin in "$brew/bin" /usr/local/bin "$brew"/opt/node*/bin /usr/local/opt/node*/bin "$HOME/.volta/bin" "$HOME"/.nvm/versions/node/*/bin; do
  PATH="$PATH:$bin"
done
IFS=:
for bin in $PATH; do
  node=$bin/node
  [ -x "$node" ] && "$node" -e 'process.exit(parseInt(process.versions.node) < 22 ? 1 : 0)' 2>/dev/null && exec "$node" scripts/game-take/record.mjs "$@"
done
echo "Install Node 22 or newer from https://nodejs.org, then open this again."
read -r _
exit 1
