#!/bin/bash

# test TiddlyWiki5 for tiddlywiki.com

node ./tiddlywiki.js \
	./editions/test \
	--verbose \
	--version \
	--rendertiddler $:/core/save/all test.html text/plain \
	--test \
	|| exit 1

# every tw5.com tiddler file must sit where FileSystemPaths puts it; change notes only need the right folder
node ./tiddlywiki.js ./editions/tw5.com --checkfilesystempaths '[prefix[$:/changenotes/]]' || exit 1

if [ ! -x node_modules/.bin/playwright ]; then
	npm install --no-save playwright @playwright/test || exit 1
fi
npx playwright install chromium firefox --with-deps || exit 1

npx playwright test
