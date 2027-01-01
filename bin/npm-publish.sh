#!/bin/bash

# publish to npm

./bin/clean.sh

# Install dev dependencies (includes typescript)
npm install

# Generate TypeScript declaration files in types/core/
npm run build:types || exit 1

npm publish || exit 1
