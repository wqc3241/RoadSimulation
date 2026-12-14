#!/bin/zsh
cd -- "${0:A:h}" || exit 1
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
node server.mjs export && open "${ROAD_DATA_DIR:-$HOME/RoadSimulation-data}"

